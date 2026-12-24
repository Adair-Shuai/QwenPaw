param(
  [Parameter(Mandatory = $true)] [string]$PortableRoot,
  [Parameter(Mandatory = $true)] [string]$ZipPath,
  [Parameter(Mandatory = $true)] [string]$Version
)

$ErrorActionPreference = "Stop"
$PortableRoot = (Resolve-Path -LiteralPath $PortableRoot).Path
$PayloadRoot = Join-Path $PortableRoot "payload"
$installPs1 = Join-Path $PortableRoot "install.ps1"
$setupExe = Join-Path $PortableRoot "Setup.exe"
$versionManifest = Join-Path $PortableRoot "version.json"
$checksumManifest = Join-Path $PortableRoot "checksums.sha256"
$uninstallPs1 = Join-Path $PayloadRoot "uninstall.ps1"
$uninstallCleanupPs1 = Join-Path $PayloadRoot "uninstall-cleanup.ps1"
$pathHelper = Join-Path $PayloadRoot "update-qwenpaw-path.ps1"

if (-not (Test-Path -LiteralPath $PayloadRoot -PathType Container)) {
  throw "Portable package payload directory not found: $PayloadRoot"
}

foreach ($required in @(
  "UGSci.exe",
  "binaries\state\active.json",
  "binaries\cli\qwenpaw.exe",
  "binaries\update-assistant\UGSciUpdateAssistant.exe"
)) {
  if (-not (Test-Path -LiteralPath (Join-Path $PayloadRoot $required))) {
    throw "Portable installer payload is incomplete: $required"
  }
}

$activeLayoutPath = Join-Path $PayloadRoot "binaries\state\active.json"
$activeLayout = Get-Content -LiteralPath $activeLayoutPath -Raw -Encoding UTF8 |
  ConvertFrom-Json
$backendComponent = $activeLayout.components.backend
$backendRelative = if ($backendComponent) {
  ([string]$backendComponent.path).Replace('/', '\')
} else {
  ""
}
if (-not $backendRelative.StartsWith("binaries\", [StringComparison]::OrdinalIgnoreCase) -or
    [IO.Path]::IsPathRooted($backendRelative) -or
    $backendRelative.Split('\') -contains '..') {
  throw "Portable installer backend component is invalid"
}
$backendLayer = [IO.Path]::GetFullPath((Join-Path $PayloadRoot $backendRelative))
$payloadPrefix = [IO.Path]::GetFullPath($PayloadRoot).TrimEnd('\') + '\'
if (-not $backendLayer.StartsWith($payloadPrefix, [StringComparison]::OrdinalIgnoreCase) -or
    -not (Test-Path -LiteralPath $backendLayer -PathType Container)) {
  throw "Portable installer backend component escapes or is missing"
}

# The frozen backend is the source of truth for bundled managed plugins.  A
# portable package without this tree can start the shell but cannot populate
# FlowForge/UGSci and the other built-in plugin UIs on first launch.  Fail the
# build rather than publishing a deceptively usable-looking package.
$bundledPluginRoot = Join-Path $backendLayer "qwenpaw\plugins_bundle"
if (-not (Test-Path -LiteralPath $bundledPluginRoot -PathType Container)) {
  throw "Portable installer payload is missing layered bundled plugins: $bundledPluginRoot"
}
$requiredPluginIds = @("flowforge", "ugsci", "ugsci_research")
foreach ($pluginId in $requiredPluginIds) {
  $manifest = Join-Path $bundledPluginRoot "$pluginId\plugin.json"
  if (-not (Test-Path -LiteralPath $manifest -PathType Leaf)) {
    throw "Portable installer payload is missing bundled plugin manifest: $pluginId"
  }
}

Copy-Item -LiteralPath (Join-Path $PSScriptRoot "..\..\console\src-tauri\nsis\update-qwenpaw-path.ps1") `
  -Destination $pathHelper -Force

$installerTemplate = @'
param(
  [switch]$Silent,
  [switch]$NoCliPath,
  [switch]$NoDesktopShortcut,
  [switch]$DeferredCommit,
  [switch]$Elevated,
  [string]$ElevationLogPath,
  [string]$TransactionFile,
  [string]$ExpectedInstallDir,
  [switch]$ConsumePrivatePayload,
  [string]$PackageRoot,
  [string]$InstallDir
)
$ErrorActionPreference = "Stop"
$utf8Encoding = New-Object Text.UTF8Encoding($false)
[Console]::InputEncoding = $utf8Encoding
[Console]::OutputEncoding = $utf8Encoding
$OutputEncoding = $utf8Encoding
$installerScriptPath = $MyInvocation.MyCommand.Path
if ($ElevationLogPath) {
  Start-Transcript -LiteralPath $ElevationLogPath -Force | Out-Null
}
$sourceRoot = if ($PackageRoot) { [IO.Path]::GetFullPath($PackageRoot) } else { Split-Path -Parent $installerScriptPath }
$payloadRoot = Join-Path $sourceRoot "payload"
$checksumManifest = Join-Path $sourceRoot "checksums.sha256"
$versionManifest = Join-Path $sourceRoot "version.json"

$installerPhaseClocks = @{}
function Start-InstallerPhase([string]$Name) {
  $script:installerPhaseClocks[$Name] = [Diagnostics.Stopwatch]::StartNew()
  Write-Host "[UGSCI-INSTALL] $Name..."
  Write-Host "[UGSCI-PHASE] $Name|start"
}
function Complete-InstallerPhase([string]$Name) {
  $clock = $script:installerPhaseClocks[$Name]
  $clock.Stop()
  Write-Host ("[UGSCI-INSTALL] {0} finished in {1:N1}s" -f $Name, $clock.Elapsed.TotalSeconds)
  Write-Host "[UGSCI-PHASE] $Name|end"
}

function Get-NormalizedDirectoryPath([string]$Path) {
  $full = [IO.Path]::GetFullPath($Path)
  $volumeRoot = [IO.Path]::GetPathRoot($full)
  if ($full.Equals($volumeRoot, [StringComparison]::OrdinalIgnoreCase)) {
    return $volumeRoot
  }
  return $full.TrimEnd('\')
}

function Test-CurrentProcessElevated {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = New-Object Security.Principal.WindowsPrincipal($identity)
  return $principal.IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator
  )
}

function Quote-ProcessArgument([string]$Value) {
  return '"' + $Value.Replace('"', '\"') + '"'
}

function Wait-InstallerProcessWithLog {
  param(
    [Parameter(Mandatory = $true)] [Diagnostics.Process]$Process,
    [Parameter(Mandatory = $true)] [string]$LogPath
  )
  # Keep the handle alive so ExitCode remains available after a short-lived
  # child exits. Tail a single shared stream instead of rereading the log.
  $processHandle = $Process.Handle
  $reader = $null
  try {
    do {
      if (-not $reader -and [IO.File]::Exists($LogPath)) {
        $stream = [IO.File]::Open($LogPath, [IO.FileMode]::Open, [IO.FileAccess]::Read,
          ([IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete))
        $reader = [IO.StreamReader]::new($stream, [Text.Encoding]::UTF8, $true)
      }
      if ($reader) {
        # Write preserves partial lines across polls. The parent receives a
        # line as soon as the transcript flushes it, even before the UAC child
        # finishes copying a large runtime or user-data backup.
        [Console]::Write($reader.ReadToEnd())
        [Console]::Out.Flush()
      }
      if ($Process.HasExited) { break }
      Start-Sleep -Milliseconds 250
    } while ($true)
    $Process.WaitForExit()
    # A very short-lived child can create its log and exit between the file
    # existence check and HasExited above. Open that final log before draining.
    if (-not $reader -and [IO.File]::Exists($LogPath)) {
      $stream = [IO.File]::Open($LogPath, [IO.FileMode]::Open, [IO.FileAccess]::Read,
        ([IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete))
      $reader = [IO.StreamReader]::new($stream, [Text.Encoding]::UTF8, $true)
    }
    if ($reader) {
      [Console]::Write($reader.ReadToEnd())
      [Console]::Out.Flush()
    }
  } finally {
    if ($reader) { $reader.Dispose() }
  }
}

function Invoke-ElevatedInstaller([string]$ResolvedInstallDir) {
  $powershell = Join-Path $env:SystemRoot (
    "System32\WindowsPowerShell\v1.0\powershell.exe"
  )
  $logPath = Join-Path $env:TEMP (
    "ugsci-elevated-setup-" + [Guid]::NewGuid().ToString("N") + ".log"
  )
  $arguments = @(
    "-NoProfile",
    "-NonInteractive",
    "-ExecutionPolicy", "Bypass",
    "-File", (Quote-ProcessArgument $installerScriptPath),
    "-Elevated",
    "-ElevationLogPath", (Quote-ProcessArgument $logPath),
    "-InstallDir", (Quote-ProcessArgument $ResolvedInstallDir)
  )
  if ($PackageRoot) { $arguments += "-PackageRoot"; $arguments += Quote-ProcessArgument $sourceRoot.TrimEnd([char]92) }
  if ($Silent) { $arguments += "-Silent" }
  if ($NoCliPath) { $arguments += "-NoCliPath" }
  if ($NoDesktopShortcut) { $arguments += "-NoDesktopShortcut" }
  if ($DeferredCommit) {
    $arguments += "-DeferredCommit"
    $arguments += "-TransactionFile"
    $arguments += Quote-ProcessArgument $TransactionFile
    if ($ExpectedInstallDir) {
      $arguments += "-ExpectedInstallDir"
      $arguments += Quote-ProcessArgument $ExpectedInstallDir
    }
  }
  Write-Host "Administrator approval is required to install UGSci."
  $start = @{
    FilePath = $powershell
    ArgumentList = ($arguments -join " ")
    Verb = "RunAs"
    PassThru = $true
    WindowStyle = "Hidden"
  }
  try {
    $process = Start-Process @start
  } catch [ComponentModel.Win32Exception] {
    throw "Administrator approval was cancelled or could not be started."
  }
  Wait-InstallerProcessWithLog -Process $process -LogPath $logPath
  exit $process.ExitCode
}

if ($DeferredCommit -and $TransactionFile.EndsWith("-guarded.json", [StringComparison]::OrdinalIgnoreCase)) {
  # Keep the stream rooted for this writer's lifetime, including rollback. A
  # supervisor that exits unexpectedly must not allow overlapping recovery.
  $script:setupWriterGuard = [IO.File]::Open(
    "$TransactionFile.writer", [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
}
$activeLayout = Get-Content -LiteralPath (Join-Path $PayloadRoot "binaries\state\active.json") `
  -Raw -Encoding UTF8 | ConvertFrom-Json
if ($activeLayout.schemaVersion -ne 1 -or -not $activeLayout.components) {
  throw "Portable installer active runtime layout is invalid"
}
function Resolve-PayloadComponent([string]$Id) {
  $component = $activeLayout.components.$Id
  $relative = if ($component) { ([string]$component.path).Replace('/', '\') } else { "" }
  if (-not $relative.StartsWith("binaries\", [StringComparison]::OrdinalIgnoreCase) -or
      [IO.Path]::IsPathRooted($relative) -or $relative.Split('\') -contains '..') {
    throw "Portable installer active component is invalid: $Id"
  }
  $candidate = [IO.Path]::GetFullPath((Join-Path $PayloadRoot $relative))
  $prefix = [IO.Path]::GetFullPath($PayloadRoot).TrimEnd('\') + '\'
  if (-not $candidate.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase) -or
      -not (Test-Path -LiteralPath $candidate -PathType Container)) {
    throw "Portable installer active component escapes or is missing: $Id"
  }
  return $candidate
}
$backendLayer = Resolve-PayloadComponent "backend"
$pythonLayer = Resolve-PayloadComponent "python-runtime"
if (-not (Test-Path -LiteralPath (Join-Path $pythonLayer "python\python.exe") -PathType Leaf)) {
  throw "Portable installer layered Python runtime is incomplete"
}
if (-not (Test-Path -LiteralPath (Join-Path $backendLayer "qwenpaw\tauri\entry.py") -PathType Leaf)) {
  throw "Portable installer layered backend is incomplete"
}

function Get-DirectoryPrefix([string]$Path) {
  $normalized = Get-NormalizedDirectoryPath -Path $Path
  if ($normalized.EndsWith('\')) { return $normalized }
  return $normalized + '\'
}

function Test-PackageIntegrity {
  $required = @(
    "Setup.exe", "install.ps1", "version.json", "payload\Setup.exe", "payload\Uninstall.exe",
    "payload\UGSci.exe", "payload\binaries\state\active.json",
    "payload\binaries\cli\qwenpaw.exe",
    "payload\binaries\update-assistant\UGSciUpdateAssistant.exe"
  )
  if (-not $ConsumePrivatePayload) { $required += "payload\MicrosoftEdgeWebView2RuntimeInstallerX64.exe" }
  [UGSciInstallerIO]::VerifyPackage($sourceRoot, [string[]]$required)
}


$packageVersion = Get-Content -LiteralPath $versionManifest -Raw -Encoding UTF8 | ConvertFrom-Json
if ($packageVersion.schema -ne 1 -or $packageVersion.product -ne "UGSci Desktop" -or
    $packageVersion.payload -ne "payload" -or -not $packageVersion.version) {
  throw "version.json is invalid"
}

function Resolve-InstalledComponent([string]$Root, [string]$Id) {
  $activePath = Join-Path $Root "binaries\state\active.json"
  if (-not (Test-Path -LiteralPath $activePath -PathType Leaf)) {
    throw "Installed active runtime layout is missing"
  }
  $layout = Get-Content -LiteralPath $activePath -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($layout.schemaVersion -ne 1 -or -not $layout.components.$Id.path) {
    throw "Installed active component is invalid: $Id"
  }
  $relative = ([string]$layout.components.$Id.path).Replace('/', '\')
  if ([IO.Path]::IsPathRooted($relative) -or $relative.Split('\') -contains '..') {
    throw "Installed active component path is unsafe: $Id"
  }
  $rootFull = [IO.Path]::GetFullPath($Root).TrimEnd('\')
  $candidate = [IO.Path]::GetFullPath((Join-Path $rootFull $relative))
  if (-not $candidate.StartsWith($rootFull + '\', [StringComparison]::OrdinalIgnoreCase) -or
      -not (Test-Path -LiteralPath $candidate -PathType Container)) {
    throw "Installed active component escapes or is missing: $Id"
  }
  return $candidate
}

function Test-ExistingUGSciInstall {
  param([Parameter(Mandatory = $true)] [string]$Root)
  if (-not (Test-Path -LiteralPath $Root -PathType Container)) { return $false }
  $desktopExists = (Test-Path -LiteralPath (Join-Path $Root "UGSci.exe") -PathType Leaf) -or
    (Test-Path -LiteralPath (Join-Path $Root "qwenpaw-desktop.exe") -PathType Leaf)
  $backendExists = Test-Path -LiteralPath (Join-Path $Root "binaries\qwenpaw-backend\qwenpaw-backend.exe") -PathType Leaf
  $layeredExists = Test-Path -LiteralPath (Join-Path $Root "binaries\state\active.json") -PathType Leaf
  if ($desktopExists -and ($backendExists -or $layeredExists)) { return $true }

  $versionPath = Join-Path $Root "version.json"
  if (-not (Test-Path -LiteralPath $versionPath -PathType Leaf)) { return $false }
  try {
    $installedVersion = Get-Content -LiteralPath $versionPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($installedVersion.product -ne "UGSci Desktop") { return $false }
  } catch { return $false }
  foreach ($marker in @("UGSci.exe", "qwenpaw-desktop.exe", "binaries", "Uninstall.exe", "uninstall.ps1")) {
    if (Test-Path -LiteralPath (Join-Path $Root $marker)) { return $true }
  }
  return $false
}

function Get-RegisteredUGSciInstallLocation {
  param([string]$Value)
  if ([string]::IsNullOrWhiteSpace($Value)) { return $null }
  $candidate = $Value.Trim()
  # Older NSIS releases stored the directory with surrounding double quotes.
  if ($candidate.Length -ge 2 -and $candidate.StartsWith('"') -and $candidate.EndsWith('"')) {
    $candidate = $candidate.Substring(1, $candidate.Length - 2).Trim()
  }
  try {
    if (-not [IO.Path]::IsPathRooted($candidate)) { return $null }
    $candidate = Get-NormalizedDirectoryPath -Path $candidate
    $desktopExists = (Test-Path -LiteralPath (Join-Path $candidate "UGSci.exe") -PathType Leaf) -or
      (Test-Path -LiteralPath (Join-Path $candidate "qwenpaw-desktop.exe") -PathType Leaf)
    # A failed old uninstaller can leave its own executable and version marker.
    # Match the native Setup discovery: an active registration needs the app.
    if ($desktopExists -and (Test-ExistingUGSciInstall -Root $candidate)) {
      return $candidate
    }
  } catch {
    # A removed or malformed legacy registration must not abort discovery.
  }
  return $null
}

function Get-UnrelatedInstallEntries {
  param([Parameter(Mandatory = $true)] [string]$Root)
  $ownedFiles = @(
    "UGSci.exe", "qwenpaw-desktop.exe", "qwenpaw-desktop-debug.cmd", "qwenpaw-desktop-debug.ps1",
    "version.json", "Setup.exe", "Uninstall.exe", "uninstall.ps1", "uninstall-cleanup.ps1",
    "update-qwenpaw-path.ps1", "cli-path.txt",
    "MicrosoftEdgeWebView2RuntimeInstallerX64.exe", "MicrosoftEdgeWebview2Setup.exe",
    "webview2-missing.txt"
  )
  $ownedDirectories = @(
    "binaries", "execution-runtime", "optional-components", "engines", "data", "state",
    "user-data", "workspace", "models", "logs"
  )
  $unrelated = @()
  foreach ($entry in Get-ChildItem -LiteralPath $Root -Force -ErrorAction Stop) {
    if ($entry.PSIsContainer) {
      if ($ownedDirectories -notcontains $entry.Name) { $unrelated += $entry.Name }
    } elseif ($ownedFiles -notcontains $entry.Name) {
      $unrelated += $entry.Name
    }
  }
  return @($unrelated)
}

function Get-UnrecognizedNonEmptyFolderMessage {
  return @"
The selected folder is not empty and is not a recognized UGSci installation.

A recognized install has UGSci.exe (or the legacy name qwenpaw-desktop.exe) plus binaries\state\active.json or a legacy backend; or a trusted version.json plus one of those program markers.

Choose an empty folder, or remove extra files and retry. Windows Explorer may have created desktop.ini in this folder, which also counts as extra content.
"@
}

function Get-UnrelatedInstallEntriesMessage([string]$Preview) {
  return @"
The existing UGSci folder also contains unrelated files or folders that Setup will not delete: $Preview.

Move or remove those items (including desktop.ini or other files you added), then retry, or choose a different empty folder.
"@
}

function Get-AlreadyInstalledElsewhereMessage([string]$ExistingDir) {
  return @"
UGSci is already installed at:
$ExistingDir

Setup cannot install to a second location. Uninstall the existing copy from Windows Settings first, or go back and keep the folder above to upgrade in place.
"@
}

# Only a health-aware assistant opts in. Legacy deferred updates still let
# their assistant commit or restore the installation after Setup has exited.
function Open-SetupHealth {
  param(
    [string]$TransactionFile, [switch]$DeferredCommit, [switch]$Silent,
    [string]$ExpectedInstallDir
  )
  if (-not $DeferredCommit -or [IO.Path]::GetFileName($TransactionFile) -cnotmatch
      '^install-transaction-([a-f0-9]{32})-health-guarded\.json$') { return $null }
  if (-not $Silent -or -not [IO.Path]::IsPathRooted($ExpectedInstallDir) -or
      -not [IO.Path]::IsPathRooted($TransactionFile)) {
    throw "A health-checked update requires silent mode, the original installation and an absolute transaction path."
  }
  # The assistant creates all five events before elevating Setup. A different
  # administrator account must not install into its own profile instead.
  $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  $prefix = "Local\UGSciUpdate-$sid-$($Matches[1])-"
  $events = @{ CommitRecorded = $false }
  try {
    foreach ($name in @("ready", "commit", "rollback", "committed", "restored")) {
      $events[$name] = [Threading.EventWaitHandle]::OpenExisting($prefix + $name)
    }
    return $events
  } catch {
    Close-SetupHealth -Events $events
    throw "Cannot open the update session. Approve Setup as the same Windows user. $($_.Exception.Message)"
  }
}

function Close-SetupHealth {
  param([hashtable]$Events)
  if ($Events) {
    foreach ($handle in $Events.Values) {
      if ($handle -is [Threading.EventWaitHandle]) { $handle.Dispose() }
    }
  }
}

function Complete-SetupHealth {
  param(
    [hashtable]$Events, [string]$TransactionFile, [string]$BackupDir,
    [int]$TimeoutMilliseconds = 300000, [scriptblock]$AfterCommit
  )
  if (-not $Events.ready.Set()) { throw "Could not signal setup readiness." }
  # Rollback wins if both decisions are signalled. No reply, including an
  # assistant crash, must never be treated as a healthy startup.
  $decision = [Threading.WaitHandle]::WaitAny(
    [Threading.WaitHandle[]]@($Events.rollback, $Events.commit), $TimeoutMilliseconds)
  if ($decision -eq [Threading.WaitHandle]::WaitTimeout) {
    throw "Timed out waiting for UGSci startup verification."
  }
  if ($decision -ne 1 -or $Events.rollback.WaitOne(0)) {
    throw "UGSci startup verification requested rollback."
  }

  # The rename is the irreversible commit point. No path is read from the
  # user-writable receipt: Setup owns the original transaction in memory.
  $receipt = "$TransactionFile.cleanup"
  [IO.File]::Move($TransactionFile, $receipt)
  $Events.CommitRecorded = $true
  try {
    if (-not $Events.committed.Set()) { throw "Could not signal the committed installation." }
    if ($AfterCommit) { & $AfterCommit }
    if ([IO.File]::GetAttributes($BackupDir) -band [IO.FileAttributes]::ReparsePoint) {
      throw "The backup directory is a link."
    }
    Remove-DirectoryLongPathSafe -Path $BackupDir
    if ([IO.Directory]::Exists($BackupDir)) { throw "The backup is still present." }
    [IO.File]::Delete($receipt)
  } catch {
    Write-Warning "UGSci was committed. Cleanup is pending at $receipt for $BackupDir. $_"
  }
}

function Test-SetupHealthTree {
  param([string]$Root)
  if (-not [IO.Directory]::Exists($Root) -or
      ([IO.File]::GetAttributes($Root) -band [IO.FileAttributes]::ReparsePoint)) { return $false }
  foreach ($name in @("UGSci.exe", "qwenpaw-desktop.exe")) {
    $path = [IO.Path]::Combine($Root, $name)
    if ([IO.File]::Exists($path) -and
        -not ([IO.File]::GetAttributes($path) -band [IO.FileAttributes]::ReparsePoint)) { return $true }
  }
  return $false
}

function Restore-SetupHealthTree {
  param([string]$InstallDir, [string]$BackupDir)
  if (-not (Test-SetupHealthTree -Root $BackupDir)) {
    throw "Cannot restore the previous installation from $BackupDir."
  }
  # Startup may have written user files. Preserve the entire failed tree,
  # and put it back at the original path if restoring the backup fails.
  $recovered = "$InstallDir.recovered-" + [Guid]::NewGuid().ToString("N")
  [IO.Directory]::Move($InstallDir, $recovered)
  try {
    [IO.Directory]::Move($BackupDir, $InstallDir)
  } catch {
    $restoreError = $_
    [IO.Directory]::Move($recovered, $InstallDir)
    throw $restoreError
  }
  Write-Host "Startup files preserved at $recovered"
}

function Confirm-SetupHealthRestore {
  param([hashtable]$Events, [string]$TransactionFile, [string]$InstallDir)
  if ($Events.CommitRecorded -or -not (Test-SetupHealthTree -Root $InstallDir)) {
    throw "Cannot confirm a restored installation at $InstallDir."
  }
  [IO.File]::Delete($TransactionFile)
  if ([IO.File]::Exists($TransactionFile) -or -not $Events.restored.Set()) {
    throw "Cannot confirm that the installation was restored."
  }
}

$defaultInstallDir = Join-Path $env:ProgramFiles "UGSci"
$existingInstallDir = $null
$legacyUninstallKey = $null
$legacyUninstallKeyPath = $null
Get-ChildItem "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall" -ErrorAction SilentlyContinue |
  ForEach-Object {
    $entry = Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue
    $candidate = Get-RegisteredUGSciInstallLocation -Value ([string]$entry.InstallLocation)
    if (-not $existingInstallDir -and $entry.DisplayName -match "QwenPaw|UGSci" -and
        $candidate) {
      # The user may have selected any writable volume in the installer UI,
      # not only %LOCALAPPDATA%.  The per-user uninstall hive plus a matching
      # UGSci executable is the trust boundary for discovering that location.
      $existingInstallDir = $candidate
      $legacyUninstallKey = $_.PSPath
      $legacyUninstallKeyPath = "Software\Microsoft\Windows\CurrentVersion\Uninstall\$($_.PSChildName)"
    }
  }
$requestedInstallDir = if ($InstallDir) {
  if (-not [IO.Path]::IsPathRooted($InstallDir.Trim())) {
    throw "The installation folder must be an absolute path"
  }
  Get-NormalizedDirectoryPath -Path $InstallDir.Trim()
} else { $null }
if ($DeferredCommit -and (-not $TransactionFile -or -not [IO.Path]::IsPathRooted($TransactionFile))) {
  throw "Deferred update commit requires an absolute transaction file path"
}
if ($existingInstallDir -and $requestedInstallDir -and
    -not $requestedInstallDir.Equals($existingInstallDir, [StringComparison]::OrdinalIgnoreCase)) {
  throw (Get-AlreadyInstalledElsewhereMessage -ExistingDir $existingInstallDir)
}
$installDir = if ($requestedInstallDir) { $requestedInstallDir } elseif ($existingInstallDir) { $existingInstallDir } else { $defaultInstallDir }
$installDir = Get-NormalizedDirectoryPath -Path $installDir
if ($DeferredCommit -and $ExpectedInstallDir -and
    -not $installDir.Equals($ExpectedInstallDir, [StringComparison]::OrdinalIgnoreCase)) {
  throw "The registered installation changed after the update permission check. Reopen UGSci and retry."
}
$installRoot = Get-NormalizedDirectoryPath -Path ([IO.Path]::GetPathRoot($installDir))
if ($installDir.Equals($installRoot, [StringComparison]::OrdinalIgnoreCase)) {
  throw "UGSci cannot be installed directly into a drive root"
}
$installParent = Split-Path -Parent $installDir
if (-not $installParent -or -not [IO.Path]::IsPathRooted($installParent)) {
  throw "The installation folder has an invalid parent path"
}
if (-not $Elevated -and -not (Test-CurrentProcessElevated)) {
  Invoke-ElevatedInstaller -ResolvedInstallDir $installDir
}
if ($Elevated -and -not (Test-CurrentProcessElevated)) {
  throw "The elevated installer did not receive administrator permissions."
}
# Compile and verify only in the process that will perform installation.
# A direct unelevated script delegates first; the elevated process always
# performs its own fresh full verification before any installation mutation.
Start-InstallerPhase "Preparing file operations"
# The helper source is embedded, so setup still runs from a self-contained,
# checksum-covered install.ps1 without loading a mutable external assembly.
Add-Type -TypeDefinition ([Text.Encoding]::UTF8.GetString(
  [Convert]::FromBase64String("__UGSCI_INSTALLER_IO_BASE64__")
))
Complete-InstallerPhase "Preparing file operations"
# Verify every installed file in this process before touching the existing installation.
Start-InstallerPhase "Verifying package"
$verifiedPackage = Test-PackageIntegrity
Complete-InstallerPhase "Verifying package"

$transactionParent = if (
  -not $DeferredCommit -and (Test-CurrentProcessElevated) -and $installRoot -match '^[A-Za-z]:\\$'
) {
  $installRoot
} else {
  $installParent
}
$sourceFull = Get-NormalizedDirectoryPath -Path $sourceRoot
$sourcePrefix = Get-DirectoryPrefix -Path $sourceFull
$installPrefix = $installDir + '\'
if ($installDir.Equals($sourceFull, [StringComparison]::OrdinalIgnoreCase) -or
    $installPrefix.StartsWith($sourcePrefix, [StringComparison]::OrdinalIgnoreCase) -or
    $sourcePrefix.StartsWith($installPrefix, [StringComparison]::OrdinalIgnoreCase)) {
  throw "The installation folder must be separate from the extracted setup package"
}
if (Test-Path -LiteralPath $installDir -PathType Leaf) {
  throw "The selected installation path is an existing file. Choose a folder."
}
if ((Test-Path -LiteralPath $installDir -PathType Container) -and
    @(Get-ChildItem -LiteralPath $installDir -Force -ErrorAction Stop).Count -gt 0) {
  if (-not (Test-ExistingUGSciInstall -Root $installDir)) {
    throw (Get-UnrecognizedNonEmptyFolderMessage)
  }
  $unrelatedEntries = @(Get-UnrelatedInstallEntries -Root $installDir)
  if ($unrelatedEntries.Count -gt 0) {
    $preview = ($unrelatedEntries | Select-Object -First 5) -join ", "
    if ($unrelatedEntries.Count -gt 5) { $preview += ", ..." }
    throw (Get-UnrelatedInstallEntriesMessage -Preview $preview)
  }
  if (-not $existingInstallDir) { $existingInstallDir = $installDir }
}
# Authenticate the assistant's user and decision channel before creating
# directories, stopping the application or writing any transaction state.
$healthArgs = @{
  TransactionFile = $TransactionFile
  DeferredCommit = $DeferredCommit
  Silent = $Silent
  ExpectedInstallDir = $ExpectedInstallDir
}
$setupHealth = Open-SetupHealth @healthArgs
if ($setupHealth -and (-not $existingInstallDir -or -not (Test-SetupHealthTree -Root $installDir))) {
  Close-SetupHealth -Events $setupHealth
  throw "A health-checked update requires the previous UGSci installation at $installDir."
}
# A first-level destination such as C:\UGSci has C:\ as its parent.  Some
# Windows PowerShell / filesystem-provider combinations reject directory
# already existing volume root with CreateDirectoryArgumentError.  Never ask
# the provider to recreate an existing root (or any existing parent).
if (-not (Test-Path -LiteralPath $installParent -PathType Container)) {
  [IO.Directory]::CreateDirectory($installParent) | Out-Null
}
if (-not (Test-Path -LiteralPath $installParent -PathType Container)) {
  throw "The installation folder parent could not be created: $installParent"
}
$appExe = Join-Path $installDir "UGSci.exe"
$transactionId = [Guid]::NewGuid().ToString("N")
$stagingDir = Join-Path $transactionParent ".ug-i-$transactionId"
$backupDir = Join-Path $transactionParent ".ug-b-$transactionId"
$mutex = New-Object Threading.Mutex($false, "Local\UGSciDesktopPortableInstaller")
$mutexAcquired = $false
try {
try {
  $mutexAcquired = $mutex.WaitOne(0)
} catch [Threading.AbandonedMutexException] {
  # The previous installer process died; Windows has transferred ownership.
  $mutexAcquired = $true
}
if (-not $mutexAcquired) { throw "Another UGSci installation is already running" }
$previousUserPath = [Environment]::GetEnvironmentVariable("Path", "User")
$uninstallKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\UGSci Desktop"
$canonicalUninstallKeyPath = "Software\Microsoft\Windows\CurrentVersion\Uninstall\UGSci Desktop"
$previousUninstall = if (Test-Path -LiteralPath $uninstallKey) {
  Get-ItemProperty -LiteralPath $uninstallKey -ErrorAction SilentlyContinue
} else { $null }
$shortcutName = if ($DeferredCommit) { "UGSci Desktop.lnk" } else { "UGSci.lnk" }
$startMenuShortcutPath = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\$shortcutName"
$desktopShortcutPath = Join-Path ([Environment]::GetFolderPath("Desktop")) $shortcutName
$previousStartMenuShortcut = if (Test-Path -LiteralPath $startMenuShortcutPath -PathType Leaf) {
  [IO.File]::ReadAllBytes($startMenuShortcutPath)
} else { $null }
$previousDesktopShortcut = if (Test-Path -LiteralPath $desktopShortcutPath -PathType Leaf) {
  [IO.File]::ReadAllBytes($desktopShortcutPath)
} else { $null }

function Get-UninstallRegistrySnapshot {
  param([string]$KeyPath)
  if (-not $KeyPath) { return @() }
  $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($KeyPath)
  if (-not $key) { return @() }
  try {
    return @($key.GetValueNames() | ForEach-Object {
      $name = $_
      $kind = $key.GetValueKind($name).ToString()
      $value = $key.GetValue($name, $null, [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
      [ordered]@{ name = $name; kind = $kind; value = $value }
    })
  } finally { $key.Dispose() }
}

$previousUninstallKeyPath = if ($legacyUninstallKeyPath) { $legacyUninstallKeyPath } elseif (Test-Path -LiteralPath $uninstallKey) { $canonicalUninstallKeyPath } else { $null }
$previousUninstallValues = @(Get-UninstallRegistrySnapshot -KeyPath $previousUninstallKeyPath)
$canonicalUninstallPreviouslyExisted = Test-Path -LiteralPath $uninstallKey

function Write-InstallTransaction {
  param([Parameter(Mandatory = $true)] [string]$Stage)
  if (-not $DeferredCommit) { return }
  $transactionParent = Split-Path -Parent ([IO.Path]::GetFullPath($TransactionFile))
  New-Item -ItemType Directory -Path $transactionParent -Force | Out-Null
  $temporary = "$TransactionFile.$PID.tmp"
  $transactionState.stage = $Stage
  $transactionState.updated_at = (Get-Date).ToUniversalTime().ToString("o")
  $transactionState | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $temporary -Encoding UTF8
  Move-Item -LiteralPath $temporary -Destination $TransactionFile -Force
}

function Stop-ScopedApplication {
  param(
    [Parameter(Mandatory = $true)] [string[]]$Root,
    [int[]]$ExcludePids
  )
  $prefixes = New-Object 'System.Collections.Generic.List[string]'
  foreach ($item in @($Root)) {
    if (-not $item) { continue }
    try {
      $prefixes.Add(([IO.Path]::GetFullPath($item).TrimEnd('\') + '\'))
    } catch { }
  }
  if ($prefixes.Count -eq 0) { return }
  $excluded = @($PID)
  foreach ($pidValue in @($ExcludePids)) {
    if ($pidValue -gt 0) { $excluded += [int]$pidValue }
  }
  $processes = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
    if (-not $_.ExecutablePath) { return $false }
    if ($excluded -contains [int]$_.ProcessId) { return $false }
    $executable = [string]$_.ExecutablePath
    foreach ($prefix in $prefixes) {
      if ($executable.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
        return $true
      }
    }
    return $false
  })
  $taskkill = Join-Path $env:SystemRoot "System32\taskkill.exe"
  foreach ($process in $processes) {
    if (Test-Path -LiteralPath $taskkill) {
      Start-Process -FilePath $taskkill -ArgumentList @(
        "/PID", [string]$process.ProcessId, "/T", "/F"
      ) -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue | Out-Null
    }
    Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
  }
  $waitIds = @($processes | ForEach-Object { [int]$_.ProcessId })
  if ($waitIds.Count -gt 0) {
    Wait-Process -Id $waitIds -Timeout 8 -ErrorAction SilentlyContinue
    if (Get-Process -Id $waitIds -ErrorAction SilentlyContinue) { throw "UGSci is still running. Close it and retry." }
    Start-Sleep -Milliseconds 500
  }
}

function Resolve-UserPath {
  param([string]$Value)
  if (-not $Value) { return $null }
  $expanded = [Environment]::ExpandEnvironmentVariables($Value.Trim())
  if ($expanded -eq "~") { $expanded = $env:USERPROFILE }
  elseif ($expanded.StartsWith("~\") -or $expanded.StartsWith("~/")) {
    $expanded = Join-Path $env:USERPROFILE $expanded.Substring(2)
  }
  return [IO.Path]::GetFullPath($expanded)
}

function ConvertTo-LongIoPath {
  param([Parameter(Mandatory = $true)] [string]$Path)
  $full = [IO.Path]::GetFullPath($Path)
  if ($full.StartsWith('\\?\', [StringComparison]::Ordinal)) { return $full }
  if ($full.StartsWith('\\', [StringComparison]::Ordinal)) {
    return '\\?\UNC\' + $full.Substring(2)
  }
  return '\\?\' + $full
}

function Get-DirectorySizeBytes {
  param([string]$Path)
  return [UGSciInstallerIO]::DirectorySize($Path)
}

function Format-InstallerByteCount([int64]$Bytes) {
  if ($Bytes -ge 1GB) { return ('{0:N2} GB' -f ($Bytes / 1GB)) }
  if ($Bytes -ge 1MB) { return ('{0:N1} MB' -f ($Bytes / 1MB)) }
  return ('{0:N0} KB' -f ([Math]::Ceiling($Bytes / 1KB)))
}

function Get-AvailableFreeSpaceBytes([string]$Path) {
  $full = [IO.Path]::GetFullPath($Path)
  $root = [IO.Path]::GetPathRoot($full)
  if (-not $root) {
    throw "Cannot determine the volume for disk-space preflight: $Path"
  }
  try {
    return [int64]([IO.DriveInfo]::new($root).AvailableFreeSpace)
  } catch {
    throw "Cannot determine available disk space for $root. $($_.Exception.Message)"
  }
}

function Assert-SufficientDiskSpace {
  param([Parameter(Mandatory = $true)] [object[]]$Requirement)
  $volumes = @{}
  foreach ($item in @($Requirement)) {
    if (-not $item -or [int64]$item.Bytes -le 0) { continue }
    $full = [IO.Path]::GetFullPath([string]$item.Path)
    $root = [IO.Path]::GetPathRoot($full)
    if (-not $root) {
      throw "Cannot determine the volume for disk-space preflight: $($item.Path)"
    }
    $key = $root.ToUpperInvariant()
    if (-not $volumes.ContainsKey($key)) {
      $volumes[$key] = @{
        Path = $full
        Root = $root
        Bytes = [int64]0
        Purposes = New-Object 'Collections.Generic.List[string]'
      }
    }
    $volumes[$key].Bytes += [int64]$item.Bytes
    if ($item.Purpose) { $volumes[$key].Purposes.Add([string]$item.Purpose) }
  }
  foreach ($volume in $volumes.Values) {
    $contentBytes = [int64]$volume.Bytes
    $headroom = [int64][Math]::Max(512MB, [Math]::Ceiling($contentBytes * 0.05))
    $requiredBytes = $contentBytes + $headroom
    $availableBytes = Get-AvailableFreeSpaceBytes -Path $volume.Path
    $purpose = ($volume.Purposes | Select-Object -Unique) -join ', '
    if ($availableBytes -lt $requiredBytes) {
      throw (
        "Insufficient disk space on $($volume.Root) for $purpose. " +
        "Setup needs at least $(Format-InstallerByteCount $requiredBytes) free " +
        "($(Format-InstallerByteCount $contentBytes) data plus " +
        "$(Format-InstallerByteCount $headroom) safety headroom), but only " +
        "$(Format-InstallerByteCount $availableBytes) is available. " +
        "Free disk space or choose an installation location on another drive, then retry."
      )
    }
    Write-Host (
      "Disk-space preflight passed for $($volume.Root): " +
      "$(Format-InstallerByteCount $availableBytes) available, " +
      "$(Format-InstallerByteCount $requiredBytes) required for $purpose."
    )
  }
}

function Test-BackupPathInside([string]$Candidate, [string]$Parent) {
  if (-not $Parent) { return $false }
  $candidateFull = [IO.Path]::GetFullPath($Candidate).TrimEnd('\')
  $parentFull = [IO.Path]::GetFullPath($Parent).TrimEnd('\')
  return $candidateFull.Equals($parentFull, [StringComparison]::OrdinalIgnoreCase) -or
    $candidateFull.StartsWith($parentFull + '\', [StringComparison]::OrdinalIgnoreCase)
}

function Get-UpdateDataBackupPlan {
  param([string]$ReleaseVersion, [string]$InstallDir)
  $configuredWorkingDir = if ($env:QWENPAW_WORKING_DIR) {
    $env:QWENPAW_WORKING_DIR
  } elseif ($env:COPAW_WORKING_DIR) {
    $env:COPAW_WORKING_DIR
  } else { $null }
  $workingDir = if ($configuredWorkingDir) {
    Resolve-UserPath $configuredWorkingDir
  } elseif (Test-Path (Join-Path $env:USERPROFILE ".copaw")) {
    Join-Path $env:USERPROFILE ".copaw"
  } else {
    Join-Path $env:USERPROFILE ".qwenpaw"
  }
  $secretDir = if ($env:QWENPAW_SECRET_DIR) {
    Resolve-UserPath $env:QWENPAW_SECRET_DIR
  } elseif ($env:COPAW_SECRET_DIR) {
    Resolve-UserPath $env:COPAW_SECRET_DIR
  } else { "$workingDir.secret" }

  $stamp = Get-Date -Format "yyyyMMdd-HHmmss-fff"
  $safeReleaseVersion = [regex]::Replace([string]$ReleaseVersion, '[^0-9A-Za-z._-]', '_')
  if (-not $safeReleaseVersion) { $safeReleaseVersion = "unknown" }
  $backupName = "$stamp-$PID-$safeReleaseVersion"
  $backupRoot = $null
  foreach ($backupBase in @(
      (Join-Path $env:LOCALAPPDATA "UGSci\update-backups"),
      (Join-Path $env:LOCALAPPDATA "UGSci-backups\update-backups"),
      (Join-Path $env:USERPROFILE "UGSci Backups\update-backups")
    )) {
    $candidate = Join-Path $backupBase $backupName
    if (-not (Test-BackupPathInside -Candidate $candidate -Parent $InstallDir) -and
        -not (Test-BackupPathInside -Candidate $candidate -Parent $workingDir) -and
        -not (Test-BackupPathInside -Candidate $candidate -Parent $secretDir)) {
      $backupRoot = $candidate
      break
    }
  }
  if (-not $backupRoot) {
    throw "No safe update backup location is available outside the installation and user data directories"
  }

  $installLocalNames = @(
    "execution-runtime", "optional-components", "engines", "data", "state",
    "user-data", "workspace", "models"
  )
  $workingBytes = Get-DirectorySizeBytes -Path $workingDir
  $secretBytes = Get-DirectorySizeBytes -Path $secretDir
  $installLocalBytes = [int64]0
  foreach ($preserved in $installLocalNames) {
    $installLocalBytes += Get-DirectorySizeBytes -Path (Join-Path $InstallDir $preserved)
  }
  return [pscustomobject]@{
    Root = $backupRoot
    WorkingDir = $workingDir
    SecretDir = $secretDir
    InstallLocalNames = $installLocalNames
    InstallLocalBytes = $installLocalBytes
    TotalBytes = [int64]($workingBytes + $secretBytes + $installLocalBytes)
  }
}

function New-UpdateDataBackup {
  param([string]$ReleaseVersion, [string]$InstallDir, [Parameter(Mandatory = $true)] [object]$Plan)
  $workingDir = [string]$Plan.WorkingDir
  $secretDir = [string]$Plan.SecretDir
  $backupRoot = [string]$Plan.Root
  New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
  $backedUpAnything = $false
  if ($workingDir -and (Test-Path -LiteralPath $workingDir -PathType Container)) {
    & robocopy.exe $workingDir (Join-Path $backupRoot "working-dir") /E /COPY:DAT /DCOPY:DAT /XJ /MT:4 /R:2 /W:1 /NFL /NDL /NP | Out-Null
    if ($LASTEXITCODE -gt 7) { throw "User data backup failed (robocopy exit $LASTEXITCODE)" }
    $backedUpAnything = $true
  }
  if (Test-Path -LiteralPath $secretDir) {
    & robocopy.exe $secretDir (Join-Path $backupRoot "secret-dir") /E /COPY:DAT /DCOPY:DAT /XJ /MT:4 /R:2 /W:1 /NFL /NDL /NP | Out-Null
    if ($LASTEXITCODE -gt 7) { throw "Secret data backup failed (robocopy exit $LASTEXITCODE)" }
    $backedUpAnything = $true
  }
  $installLocalRoot = Join-Path $backupRoot "install-local"
  foreach ($preserved in @($Plan.InstallLocalNames)) {
    $oldPath = Join-Path $InstallDir $preserved
    if (Test-Path -LiteralPath $oldPath -PathType Container) {
      & robocopy.exe $oldPath (Join-Path $installLocalRoot $preserved) /E /COPY:DAT /DCOPY:DAT /XJ /MT:4 /R:2 /W:1 /NFL /NDL /NP | Out-Null
      if ($LASTEXITCODE -gt 7) { throw "Installed user data backup failed for $preserved (robocopy exit $LASTEXITCODE)" }
      $backedUpAnything = $true
    }
  }
  [ordered]@{
    version = $ReleaseVersion
    created_at = (Get-Date).ToUniversalTime().ToString("o")
    working_dir = $workingDir
    secret_dir = $secretDir
    install_dir = $InstallDir
    install_local = @($Plan.InstallLocalNames)
  } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $backupRoot "backup.json") -Encoding UTF8
  if ($backedUpAnything) { return $backupRoot }
  Remove-Item -LiteralPath $backupRoot -Recurse -Force -ErrorAction SilentlyContinue
  return $null
}

function Test-WebView2RuntimeInstalled {
  $clients = @(
    "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
    "HKLM:\SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
    "HKCU:\Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
  )
  foreach ($client in $clients) {
    $version = (Get-ItemProperty -LiteralPath $client -Name pv -ErrorAction SilentlyContinue).pv
    if ($version -and $version -ne "0.0.0.0") { return $true }
  }
  return $false
}

function Assert-MicrosoftSignedWebView2Installer([string]$Path) {
  $signature = Get-AuthenticodeSignature -FilePath $Path
  if ($signature.Status -ne "Valid" -or $signature.SignerCertificate.Subject -notmatch "Microsoft Corporation") {
    throw "WebView2 installer does not have a valid Microsoft signature: $Path"
  }
}

function Get-WebView2RemainingMilliseconds {
  return [int][Math]::Max(0, 300000 - $script:webView2Budget.ElapsedMilliseconds)
}

function Install-WebView2Runtime([string]$Installer) {
  if ((Get-WebView2RemainingMilliseconds) -le 0) {
    throw "WebView2 shared installation wait budget is exhausted"
  }
  Assert-MicrosoftSignedWebView2Installer -Path $Installer
  $remaining = Get-WebView2RemainingMilliseconds
  if ($remaining -le 0) { throw "WebView2 shared installation wait budget is exhausted" }
  $process = Start-Process -FilePath $Installer -ArgumentList "/silent", "/install" -PassThru -WindowStyle Hidden
  try {
    $remaining = Get-WebView2RemainingMilliseconds
    if ($remaining -le 0 -or -not $process.WaitForExit($remaining)) {
      Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
      # Registration can complete just before the installer wrapper times out.
      if (Test-WebView2RuntimeInstalled) { return }
      throw "WebView2 installation timed out; shared wait budget exhausted"
    }
    if (Test-WebView2RuntimeInstalled) { return }
    if ($process.ExitCode -ne 0) {
      throw "WebView2 installation failed (exit $($process.ExitCode))"
    }
    for ($attempt = 0; $attempt -lt 15; $attempt++) {
      $remaining = Get-WebView2RemainingMilliseconds
      if ($remaining -le 0) { break }
      Start-Sleep -Milliseconds ([Math]::Min(2000, $remaining))
      if (Test-WebView2RuntimeInstalled) { return }
    }
    if (Test-WebView2RuntimeInstalled) { return }
    if ((Get-WebView2RemainingMilliseconds) -le 0) {
      throw "WebView2 registration timed out; shared wait budget exhausted"
    }
    throw "WebView2 installer finished but the runtime is not registered"
  } finally {
    $process.Dispose()
  }
}

function Get-WebView2MissingMessage {
  return @"
Microsoft WebView2 Runtime could not be installed. UGSci Setup will continue.

The desktop window and visualization stay unavailable until WebView2 is installed. The QwenPaw CLI and backend are still installed and can be used. Install WebView2 from Microsoft, or rerun the bundled installer in the application folder, then start UGSci again.
"@
}

function Clear-WebView2MissingMarker([string]$DestinationDir) {
  if (-not $DestinationDir) { return }
  Remove-Item -LiteralPath (Join-Path $DestinationDir "webview2-missing.txt") -Force -ErrorAction SilentlyContinue
}

function Write-WebView2MissingMarker([string]$DestinationDir) {
  Write-Host (Get-WebView2MissingMessage)
  if (-not $DestinationDir -or -not (Test-Path -LiteralPath $DestinationDir -PathType Container)) { return }
  Set-Content -LiteralPath (Join-Path $DestinationDir "webview2-missing.txt") -Value (Get-WebView2MissingMessage) -Encoding UTF8
}

function Select-WebView2Installer([string]$Destination, [string]$Bundled) {
  if ($Destination -and (Test-Path -LiteralPath $Destination -PathType Leaf)) { return $Destination }
  if ($Bundled -and (Test-Path -LiteralPath $Bundled -PathType Leaf)) { return $Bundled }
  return $null
}

function Save-WebView2Bootstrapper {
  param(
    [string]$Destination,
    [int]$TimeoutMilliseconds,
    [string]$Uri = "https://go.microsoft.com/fwlink/p/?LinkId=2124703"
  )
  if ($TimeoutMilliseconds -le 0) { throw "WebView2 shared download wait budget is exhausted" }
  $client = [Net.WebClient]::new()
  try {
    # Windows PowerShell Invoke-WebRequest -TimeoutSec does not bound slow
    # response-body reads. Wait on the entire async download and abort it when
    # its share of the phase budget expires.
    $download = $client.DownloadFileTaskAsync([Uri]$Uri, $Destination)
    if (-not $download.Wait($TimeoutMilliseconds)) {
      try { $client.CancelAsync() } catch { }
      throw "WebView2 bootstrapper download timed out"
    }
    $download.GetAwaiter().GetResult()
  } finally {
    try { $client.Dispose() } catch { }
  }
}

function Ensure-WebView2 {
  param([string]$DestinationDir)
  # One budget for every explicit wait, including download, installers and
  # registration polling. Signature checks and OS scheduling are not a hard
  # wall-clock guarantee, but their elapsed time reduces what remains.
  $script:webView2Budget = [Diagnostics.Stopwatch]::StartNew()
  if (Test-WebView2RuntimeInstalled) {
    Write-Host "[UGSCI-INSTALL] WebView2 runtime already installed; no installer needed"
    Clear-WebView2MissingMarker $DestinationDir
    return
  }
  $bundledStandalone = Join-Path $payloadRoot "MicrosoftEdgeWebView2RuntimeInstallerX64.exe"
  $bundledBootstrapper = Join-Path $payloadRoot "MicrosoftEdgeWebview2Setup.exe"
  $destinationStandalone = if ($DestinationDir) {
    Join-Path $DestinationDir "MicrosoftEdgeWebView2RuntimeInstallerX64.exe"
  } else { $null }
  $destinationBootstrapper = if ($DestinationDir) {
    Join-Path $DestinationDir "MicrosoftEdgeWebview2Setup.exe"
  } else { $null }

  # The payload has already been copied. Choose one copy of each kind; never
  # recopy or execute both the source and destination installer copies.
  $standalone = Select-WebView2Installer $destinationStandalone $bundledStandalone
  $bootstrapper = Select-WebView2Installer $destinationBootstrapper $bundledBootstrapper
  if ($standalone) {
    try {
      Write-Host "[UGSCI-INSTALL] Installing bundled offline WebView2 runtime"
      Install-WebView2Runtime -Installer $standalone
      Clear-WebView2MissingMarker $DestinationDir
      return
    } catch {
      Write-Host "[UGSCI-INSTALL] Offline WebView2 installer failed: $($_.Exception.Message)"
    }
  }
  if (Test-WebView2RuntimeInstalled) {
    Clear-WebView2MissingMarker $DestinationDir
    return
  }
  if ((Get-WebView2RemainingMilliseconds) -le 0) {
    Write-Host "[UGSCI-INSTALL] WebView2 shared wait budget exhausted; skipping online fallback"
    Write-WebView2MissingMarker $DestinationDir
    return
  }
  $downloaded = $null
  try {
    if (-not $bootstrapper) {
      $remaining = Get-WebView2RemainingMilliseconds
      $downloadTimeout = [int][Math]::Min(120000, $remaining)
      if ($downloadTimeout -le 0) { throw "WebView2 shared download wait budget is exhausted" }
      $downloaded = Join-Path $env:TEMP ("MicrosoftEdgeWebview2Setup-" + [Guid]::NewGuid().ToString("N") + ".exe")
      Write-Host "[UGSCI-INSTALL] Downloading official WebView2 bootstrapper (one online fallback)"
      Save-WebView2Bootstrapper -Destination $downloaded -TimeoutMilliseconds $downloadTimeout
      $bootstrapper = $downloaded
    }
    if ((Get-WebView2RemainingMilliseconds) -le 0) { throw "WebView2 shared installation wait budget is exhausted" }
    Write-Host "[UGSCI-INSTALL] Installing WebView2 with one online fallback"
    Install-WebView2Runtime -Installer $bootstrapper
    # Retain only a successful, signature-verified downloaded installer.
    if ($downloaded -and $destinationBootstrapper) {
      try { Copy-Item -LiteralPath $downloaded -Destination $destinationBootstrapper -Force } catch {
        Write-Host "[UGSCI-INSTALL] WebView2 installed; could not retain bootstrapper: $($_.Exception.Message)"
      }
    }
    Clear-WebView2MissingMarker $DestinationDir
    return
  } catch {
    Write-Host "[UGSCI-INSTALL] Online WebView2 fallback failed: $($_.Exception.Message)"
    if (Test-WebView2RuntimeInstalled) {
      Clear-WebView2MissingMarker $DestinationDir
      return
    }
    Write-WebView2MissingMarker $DestinationDir
    return
  } finally {
    if ($downloaded) { Remove-Item -LiteralPath $downloaded -Force -ErrorAction SilentlyContinue }
    $script:webView2Budget.Stop()
  }
}

if (-not (Test-Path $payloadRoot)) { throw "Portable package payload directory not found" }
if (-not (Test-Path -LiteralPath (Join-Path $payloadRoot "UGSci.exe"))) {
  throw "Portable package is missing UGSci.exe"
}
$payloadBackend = Resolve-InstalledComponent -Root $payloadRoot -Id "backend"
$payloadPython = Resolve-InstalledComponent -Root $payloadRoot -Id "python-runtime"
if (-not (Test-Path -LiteralPath (Join-Path $payloadBackend "qwenpaw\tauri\entry.py") -PathType Leaf)) {
  throw "Portable package is missing the layered Python backend"
}

function Move-DirectoryWithRetry {
  param(
    [Parameter(Mandatory = $true)] [string]$Source,
    [Parameter(Mandatory = $true)] [string]$Destination,
    [int]$Attempts = 30,
    [int]$DelayMilliseconds = 500
  )
  $lastError = $null
  for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
    try {
      Move-Item -LiteralPath $Source -Destination $Destination -Force -ErrorAction Stop
      return
    } catch {
      $lastError = $_
      if ($attempt -lt $Attempts) { Start-Sleep -Milliseconds $DelayMilliseconds }
    }
  }
  throw "Cannot move the existing UGSci installation after $Attempts attempts. A process is still using its files. $lastError"
}

function Copy-DirectoryLongPathSafe {
  param(
    [Parameter(Mandatory = $true)] [string]$Source,
    [Parameter(Mandatory = $true)] [string]$Destination,
    [switch]$AllowSourceRootLink
  )
  [UGSciInstallerIO]::CopyDirectory($Source, $Destination, [bool]$AllowSourceRootLink) | Out-Null
}

function Remove-DirectoryLongPathSafe {
  param([Parameter(Mandatory = $true)] [string]$Path)
  $ioPath = ConvertTo-LongIoPath $Path
  if ([IO.Directory]::Exists($ioPath)) { [IO.Directory]::Delete($ioPath, $true) }
}
if (-not (Test-Path -LiteralPath (Join-Path $payloadPython "python\python.exe") -PathType Leaf)) {
  throw "Portable package is missing the layered Python runtime"
}
$releaseVersion = [string]$packageVersion.version
$hasExistingUserData = $env:QWENPAW_WORKING_DIR -or $env:COPAW_WORKING_DIR -or
  (Test-Path -LiteralPath (Join-Path $env:USERPROFILE ".copaw")) -or
  (Test-Path -LiteralPath (Join-Path $env:USERPROFILE ".qwenpaw"))
Start-InstallerPhase "Checking backup and disk space"
$backupPlan = if ($existingInstallDir -or $hasExistingUserData) {
  Get-UpdateDataBackupPlan -ReleaseVersion $releaseVersion -InstallDir $installDir
} else { $null }
# Counted from the same file streams used for full integrity verification.
$payloadBytes = [int64]$verifiedPackage.PayloadBytes
$versionBytes = [int64](Get-Item -LiteralPath $versionManifest).Length
# Only the single-file bootstrap creates this protected, disposable directory.
# A manually extracted portable tree is always copied, even on the same disk.
$programFilesRoot = [Environment]::GetFolderPath([Environment+SpecialFolder]::ProgramFiles)
$canMovePayload = $ConsumePrivatePayload -and $PackageRoot -and
  (Split-Path -Parent $sourceFull) -eq $programFilesRoot -and
  (Split-Path -Leaf $sourceFull) -cmatch '^\.ugsci-bundle-[0-9a-f]{32}$' -and
  -not ((Get-Item -LiteralPath $sourceFull -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) -and
  [UGSciInstallerIO]::SameLocalVolume($sourceFull, $transactionParent)
$installBytes = $versionBytes
if (-not $canMovePayload) { $installBytes += $payloadBytes }
if ($backupPlan) {
  # Preserved install-local directories are copied from the renamed old tree
  # into the new tree before the old tree can be deleted, so they require
  # temporary capacity on the installation volume as well as in the backup.
  $installBytes += [int64]$backupPlan.InstallLocalBytes
}
$spaceRequirements = @(
  [pscustomobject]@{
    Path = $transactionParent
    Bytes = $installBytes
    Purpose = "application staging and preserved install data"
  }
)
if ($backupPlan -and [int64]$backupPlan.TotalBytes -gt 0) {
  $spaceRequirements += [pscustomobject]@{
    Path = [string]$backupPlan.Root
    Bytes = [int64]$backupPlan.TotalBytes
    Purpose = "user-data rollback backup"
  }
}
# This is deliberately before process shutdown, staging creation, backup, or
# any installation-tree mutation. Requirements sharing a volume are summed so
# two individually valid copies cannot overcommit the same disk.
Assert-SufficientDiskSpace -Requirement $spaceRequirements
Complete-InstallerPhase "Checking backup and disk space"

$installerParentPid = 0
$installerProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$PID" -ErrorAction SilentlyContinue
if ($installerProcess -and $installerProcess.ParentProcessId) {
  $installerParentPid = [int]$installerProcess.ParentProcessId
}
Stop-ScopedApplication -Root @($installDir, $sourceRoot) -ExcludePids @(
  $PID, $installerParentPid
)

# GUID-scoped transaction directories are never pre-deleted.  An existing path
# indicates corruption or an impossible collision; it may be recovery material
# from an interrupted update and must not be destroyed.
if ((Test-Path -LiteralPath $stagingDir) -or (Test-Path -LiteralPath $backupDir)) {
  throw "A unique installer transaction path already exists; setup will not overwrite recovery data"
}
Start-InstallerPhase "Copying application files"
if ($canMovePayload) {
  [IO.Directory]::Move($payloadRoot, $stagingDir)
} else {
  New-Item -ItemType Directory -Path $stagingDir -Force | Out-Null
  [UGSciInstallerIO]::CopyDirectory($payloadRoot, $stagingDir, $false, $payloadBytes) | Out-Null
}
Copy-Item -LiteralPath $versionManifest -Destination (Join-Path $stagingDir "version.json") -Force
Complete-InstallerPhase "Copying application files"

$dataBackup = $null
if ($backupPlan -and [int64]$backupPlan.TotalBytes -gt 0) {
  Start-InstallerPhase "Backing up user data"
  $dataBackup = New-UpdateDataBackup -ReleaseVersion $releaseVersion -InstallDir $installDir -Plan $backupPlan
  if ($dataBackup) { Write-Host "User data backed up to $dataBackup" }
  Complete-InstallerPhase "Backing up user data"
} else {
  Write-Host "[UGSCI-INSTALL] No existing user data requires backup"
}
Start-InstallerPhase "Checking WebView2 runtime"
Ensure-WebView2 -DestinationDir $stagingDir
Complete-InstallerPhase "Checking WebView2 runtime"

$previousVersion = if ($previousUninstall -and $previousUninstall.DisplayVersion) {
  [string]$previousUninstall.DisplayVersion
} elseif (Test-Path -LiteralPath (Join-Path $installDir "version.json") -PathType Leaf) {
  try { [string](Get-Content -LiteralPath (Join-Path $installDir "version.json") -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch { "" }
} else { "" }
$transactionState = [ordered]@{
  schema_version = 2
  stage = "prepared"
  install_dir = $installDir
  backup_dir = $backupDir
  staging_dir = $stagingDir
  target_version = $releaseVersion
  previous_version = $previousVersion
  previous_user_path = $previousUserPath
  previous_uninstall_key_path = $previousUninstallKeyPath
  previous_uninstall_values = $previousUninstallValues
  canonical_uninstall_previously_existed = [bool]$canonicalUninstallPreviouslyExisted
  start_menu_shortcut_path = $startMenuShortcutPath
  start_menu_shortcut_base64 = if ($previousStartMenuShortcut) { [Convert]::ToBase64String($previousStartMenuShortcut) } else { "" }
  desktop_shortcut_path = $desktopShortcutPath
  desktop_shortcut_base64 = if ($previousDesktopShortcut) { [Convert]::ToBase64String($previousDesktopShortcut) } else { "" }
  created_at = (Get-Date).ToUniversalTime().ToString("o")
  updated_at = (Get-Date).ToUniversalTime().ToString("o")
}
if ($DeferredCommit) { Write-InstallTransaction -Stage "prepared" }

$previousTreeMoved = $false
$newTreeActivated = $false
try {
  $sdkRoot = Join-Path $stagingDir "binaries\channel-runtime"
  if (($existingInstallDir -or $hasExistingUserData) -and (Test-Path -LiteralPath (Join-Path $sdkRoot "channel-sdks.json"))) {
    Start-InstallerPhase "Preparing installed channels"
    $stagedPython = Resolve-InstalledComponent -Root $stagingDir -Id "python-runtime"
    $site = Join-Path $sdkRoot "site"
    & (Join-Path $stagedPython "python\python.exe") -I -S -B (Join-Path $site "qwenpaw\plugins\channel_sdk_packs.py") $site (Join-Path $backupPlan.WorkingDir "config.json") (Join-Path $installDir "binaries\channel-runtime")
    if ($LASTEXITCODE -ne 0) { throw "Could not prepare enabled channels. Retry or use the offline installer." }
    Complete-InstallerPhase "Preparing installed channels"
  }
  Start-InstallerPhase "Activating installation"
  # Moving the previous tree is the first destructive mutation and therefore
  # must be covered by the rollback handler below.
  if (Test-Path $installDir) {
    Move-DirectoryWithRetry -Source $installDir -Destination $backupDir
    $previousTreeMoved = $true
    if ($DeferredCommit) { Write-InstallTransaction -Stage "old-moved" }
  }
  Move-Item -LiteralPath $stagingDir -Destination $installDir -Force
  $newTreeActivated = $true
  if ($DeferredCommit) { Write-InstallTransaction -Stage "new-activated" }
  $installedBackend = Resolve-InstalledComponent -Root $installDir -Id "backend"
  $installedPython = Resolve-InstalledComponent -Root $installDir -Id "python-runtime"
  if (-not (Test-Path -LiteralPath $appExe) -or
      -not (Test-Path -LiteralPath (Join-Path $installedBackend "qwenpaw\tauri\entry.py")) -or
      -not (Test-Path -LiteralPath (Join-Path $installedPython "python\python.exe"))) {
    throw "Installed application payload failed validation"
  }

  Complete-InstallerPhase "Activating installation"
  Start-InstallerPhase "Preserving installed user data"
  if (Test-Path $backupDir) {
    foreach ($preserved in @("execution-runtime", "optional-components", "engines", "data", "state", "user-data", "workspace", "models")) {
      $oldPath = Join-Path $backupDir $preserved
      $newPath = Join-Path $installDir $preserved
      if (Test-Path $oldPath) {
        if (Test-Path $newPath) { Remove-DirectoryLongPathSafe -Path $newPath }
        Copy-DirectoryLongPathSafe -Source $oldPath -Destination $newPath -AllowSourceRootLink
      }
    }
  }

  Complete-InstallerPhase "Preserving installed user data"
  Start-InstallerPhase "Registering application"
  $runtimeDir = Join-Path $installDir "execution-runtime"
  New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
  if (-not (Test-Path (Join-Path $runtimeDir "selection.txt"))) {
    Set-Content -LiteralPath (Join-Path $runtimeDir "selection.txt") -Value "builtin" -Encoding UTF8
  }
  $cliScripts = Join-Path $installDir "binaries\cli"
  $legacyCliScripts = Join-Path $installDir "binaries\python-runtime\python\Scripts"
  & (Join-Path $installDir "update-qwenpaw-path.ps1") -Action Remove -Path $legacyCliScripts
  $enableCliPath = -not $NoCliPath
  if ($DeferredCommit -and $existingInstallDir -and -not $NoCliPath) {
    $previousCliPaths = @($previousUserPath -split ';' | ForEach-Object {
      [Environment]::ExpandEnvironmentVariables($_.Trim().Trim('"')).TrimEnd('\', '/')
    })
    $enableCliPath = ($previousCliPaths -contains $cliScripts) -or
      ($previousCliPaths -contains $legacyCliScripts)
  }
  if (-not $Silent -and -not $NoCliPath) {
    $answer = Read-Host "Add the QwenPaw CLI to your user PATH? [Y/n]"
    $enableCliPath = -not ($answer -match "^(n|no)$")
  }
  if ($enableCliPath -and (Test-Path -LiteralPath (Join-Path $cliScripts "qwenpaw.exe"))) {
    & (Join-Path $installDir "update-qwenpaw-path.ps1") -Action Add -Path $cliScripts
    Set-Content -LiteralPath (Join-Path $installDir "cli-path.txt") -Value $cliScripts -Encoding UTF8
  } else {
    & (Join-Path $installDir "update-qwenpaw-path.ps1") -Action Remove -Path $cliScripts
    Remove-Item -LiteralPath (Join-Path $installDir "cli-path.txt") -Force -ErrorAction SilentlyContinue
  }

  $version = [string]$packageVersion.version
  New-Item -Path $uninstallKey -Force | Out-Null
  New-ItemProperty -Path $uninstallKey -Name DisplayName -Value "UGSci" -PropertyType String -Force | Out-Null
  New-ItemProperty -Path $uninstallKey -Name DisplayVersion -Value $version -PropertyType String -Force | Out-Null
  New-ItemProperty -Path $uninstallKey -Name Publisher -Value "UGSci" -PropertyType String -Force | Out-Null
  New-ItemProperty -Path $uninstallKey -Name InstallLocation -Value $installDir -PropertyType String -Force | Out-Null
  New-ItemProperty -Path $uninstallKey -Name DisplayIcon -Value "`"$appExe`",0" -PropertyType String -Force | Out-Null
  $uninstallLauncher = Join-Path $installDir "Uninstall.exe"
  New-ItemProperty -Path $uninstallKey -Name UninstallString -Value "`"$uninstallLauncher`" --uninstall" -PropertyType String -Force | Out-Null
  New-ItemProperty -Path $uninstallKey -Name QuietUninstallString -Value "`"$uninstallLauncher`" --uninstall --silent" -PropertyType String -Force | Out-Null
  New-ItemProperty -Path $uninstallKey -Name NoModify -Value 1 -PropertyType DWord -Force | Out-Null
  New-ItemProperty -Path $uninstallKey -Name NoRepair -Value 1 -PropertyType DWord -Force | Out-Null
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut($startMenuShortcutPath)
  $shortcut.TargetPath = $appExe
  $shortcut.WorkingDirectory = $installDir
  $shortcut.IconLocation = "$appExe,0"
  $shortcut.Save()
  $createDesktopShortcut = (-not $NoDesktopShortcut) -and
    ((-not $DeferredCommit) -or (-not $existingInstallDir) -or ($null -ne $previousDesktopShortcut))
  if ($createDesktopShortcut) {
    $desktopShortcut = $shell.CreateShortcut($desktopShortcutPath)
    $desktopShortcut.TargetPath = $appExe
    $desktopShortcut.WorkingDirectory = $installDir
    $desktopShortcut.IconLocation = "$appExe,0"
    $desktopShortcut.Save()
  } else {
    Remove-Item -LiteralPath $desktopShortcutPath -Force -ErrorAction SilentlyContinue
  }

  [UGSciInstallerIO]::RefreshShellIcons($appExe, [string[]]@($startMenuShortcutPath, $desktopShortcutPath))
  Complete-InstallerPhase "Registering application"
  Start-InstallerPhase "Committing installation"
  $cleanupRegistration = {
    if ($legacyUninstallKey -and $legacyUninstallKey -ne (Get-Item -LiteralPath $uninstallKey).PSPath) {
      Remove-Item -LiteralPath $legacyUninstallKey -Recurse -Force -ErrorAction Stop
    }
  }
  if ($DeferredCommit) {
    if (-not $previousTreeMoved -or -not (Test-Path -LiteralPath $backupDir -PathType Container)) {
      throw "Deferred update commit requires a recoverable previous installation"
    }
    Write-InstallTransaction -Stage "registered"
    if ($setupHealth) {
      Complete-SetupHealth -Events $setupHealth -TransactionFile $TransactionFile -BackupDir $backupDir -AfterCommit $cleanupRegistration
    }
  } elseif (Test-Path $backupDir) {
    try { Remove-DirectoryLongPathSafe -Path $backupDir } catch { }
  }
  if (-not $setupHealth) {
    try { & $cleanupRegistration } catch { Write-Warning "Could not remove the old uninstall entry: $_" }
  }
  Complete-InstallerPhase "Committing installation"
} catch {
  $installError = $_
  if ($setupHealth -and $setupHealth.CommitRecorded) {
    # Notification or logging failures after the durable commit cannot
    # invalidate the new installation or permit another rollback.
    Write-Warning "The installation was committed. Follow-up failed: $installError"
    exit 0
  }
  # Never delete the original tree when the initial old -> backup rename
  # failed.  That was the b6 rollback bug: a locked UGSci.exe made Move-Item
  # fail, then the catch block removed the still-original installation and
  # incorrectly claimed it had restored it.
  $rollbackError = $null
  try {
    if ($newTreeActivated -and (Test-Path -LiteralPath $installDir)) {
      if ($setupHealth) {
        if (-not $previousTreeMoved) { throw "The previous installation was not backed up." }
        Stop-ScopedApplication -Root @($installDir) -ExcludePids @($PID, $installerParentPid)
        Restore-SetupHealthTree -InstallDir $installDir -BackupDir $backupDir
        $previousTreeMoved = $false
      } else {
        Remove-DirectoryLongPathSafe -Path $installDir
      }
      $newTreeActivated = $false
    }
    if ($previousTreeMoved) {
      if (-not (Test-Path -LiteralPath $backupDir -PathType Container)) {
        throw "rollback cannot find the previous installation at $backupDir"
      }
      Move-Item -LiteralPath $backupDir -Destination $installDir -Force
      $previousTreeMoved = $false
      if (-not (Test-Path -LiteralPath (Join-Path $installDir "UGSci.exe") -PathType Leaf)) {
        throw "rollback restored an invalid application tree"
      }
    }
  } catch {
    $rollbackError = $_
  }
  [Environment]::SetEnvironmentVariable("Path", $previousUserPath, "User")
  if ($setupHealth -and (Test-Path -LiteralPath $uninstallKey)) {
    Remove-Item -LiteralPath $uninstallKey -Recurse -Force -ErrorAction Stop
  } else {
    Remove-Item -LiteralPath $uninstallKey -Recurse -Force -ErrorAction SilentlyContinue
  }
  if ($previousUninstall) {
    New-Item -Path $uninstallKey -Force | Out-Null
    foreach ($name in @("DisplayName", "DisplayVersion", "Publisher", "InstallLocation", "DisplayIcon", "UninstallString", "QuietUninstallString", "NoModify", "NoRepair")) {
      if ($null -ne $previousUninstall.$name) {
        $kind = if ($name -in @("NoModify", "NoRepair")) { "DWord" } else { "String" }
        New-ItemProperty -Path $uninstallKey -Name $name -Value $previousUninstall.$name -PropertyType $kind -Force | Out-Null
      }
    }
  }
  try {
    if ($previousStartMenuShortcut) {
      [IO.File]::WriteAllBytes($startMenuShortcutPath, $previousStartMenuShortcut)
    } elseif ($setupHealth) {
      [IO.File]::Delete($startMenuShortcutPath)
    } else {
      Remove-Item -LiteralPath $startMenuShortcutPath -Force -ErrorAction SilentlyContinue
    }
    if ($previousDesktopShortcut) {
      [IO.File]::WriteAllBytes($desktopShortcutPath, $previousDesktopShortcut)
    } elseif ($setupHealth) {
      [IO.File]::Delete($desktopShortcutPath)
    } else {
      Remove-Item -LiteralPath $desktopShortcutPath -Force -ErrorAction SilentlyContinue
    }
  } catch {
    # Legacy installers treated shortcuts as best effort. Never report
    # restored to the waiting assistant if a protected-state restore failed.
    if ($setupHealth -and -not $rollbackError) { $rollbackError = $_ }
  }
  $rollbackState = if ($rollbackError) {
    "rollback failed: $rollbackError"
  } elseif (Test-Path -LiteralPath (Join-Path $installDir "UGSci.exe") -PathType Leaf) {
    "the previous installation is available"
  } elseif ($previousTreeMoved) {
    "the previous installation could not be restored"
  } else {
    "the original installation was not modified"
  }
  if (-not $rollbackError -and $DeferredCommit) {
    if ($setupHealth) {
      Confirm-SetupHealthRestore -Events $setupHealth -TransactionFile $TransactionFile -InstallDir $installDir
    } else {
      Remove-Item -LiteralPath $TransactionFile -Force -ErrorAction SilentlyContinue
    }
  }
  [UGSciInstallerIO]::RefreshShellIcons($appExe, [string[]]@($startMenuShortcutPath, $desktopShortcutPath))
  throw "Portable installation failed; $rollbackState. $installError"
}
} finally {
  Close-SetupHealth -Events $setupHealth
  Start-InstallerPhase "Cleaning staging files"
  try { Remove-DirectoryLongPathSafe -Path $stagingDir } catch { }
  Complete-InstallerPhase "Cleaning staging files"
  if ($mutexAcquired) { $mutex.ReleaseMutex() }
  $mutex.Dispose()
}

Write-Host "UGSci $version installed to $installDir"
if (-not $DeferredCommit) {
  # Remove old aliases only after commit and only when they target this install.
  foreach ($legacyShortcut in @(
    (Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\UGSci Desktop.lnk"),
    (Join-Path ([Environment]::GetFolderPath("Desktop")) "UGSci Desktop.lnk")
  )) {
    if (Test-Path -LiteralPath $legacyShortcut -PathType Leaf) {
      try {
        if ($shell.CreateShortcut($legacyShortcut).TargetPath -eq $appExe) {
          Remove-Item -LiteralPath $legacyShortcut -Force
        }
      } catch { Write-Warning "Could not remove the old application shortcut: $_" }
    }
  }
}
if (-not $Silent) { Write-Host "You can launch it from the Start menu or desktop shortcut." }
# Native tools such as robocopy use successful non-zero status codes.  Do not
# let PowerShell propagate the last native status and make Setup.exe report a
# false installation failure after the transaction committed successfully.
exit 0
'@
$installerIoSource = [IO.File]::ReadAllBytes((Join-Path $PSScriptRoot "windows_installer_io.cs"))
$installerTemplate.Replace(
  "__UGSCI_INSTALLER_IO_BASE64__", [Convert]::ToBase64String($installerIoSource)
) | Set-Content -LiteralPath $installPs1 -Encoding UTF8

@'
param(
  [Parameter(Mandatory = $true)] [string]$InstallDir,
  [string]$CleanupScript,
  [int]$LauncherPid
)
$ErrorActionPreference = "Stop"
$installDir = [IO.Path]::GetFullPath($InstallDir).TrimEnd('\')
$installRoot = [IO.Path]::GetPathRoot($installDir).TrimEnd('\')
if ($installDir.Equals($installRoot, [StringComparison]::OrdinalIgnoreCase)) {
  throw "Refusing to uninstall a drive root"
}
$versionPath = Join-Path $installDir "version.json"
if (-not (Test-Path -LiteralPath $versionPath -PathType Leaf)) {
  throw "UGSci version marker is missing"
}
$installedVersion = Get-Content -LiteralPath $versionPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($installedVersion.product -ne "UGSci Desktop") {
  throw "The selected folder is not a recognized UGSci installation"
}
if (-not (Test-Path -LiteralPath (Join-Path $installDir "UGSci.exe") -PathType Leaf) -and
    -not (Test-Path -LiteralPath (Join-Path $installDir "qwenpaw-desktop.exe") -PathType Leaf) -and
    -not (Test-Path -LiteralPath (Join-Path $installDir "Uninstall.exe") -PathType Leaf)) {
  throw "UGSci application markers are missing"
}
$prefix = $installDir + '\'
$waitPids = @()
if ($LauncherPid -gt 0) { $waitPids += $LauncherPid }
$launcherProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$LauncherPid" -ErrorAction SilentlyContinue
if ($launcherProcess -and $launcherProcess.ParentProcessId) {
  $launcherParent = Get-CimInstance Win32_Process -Filter "ProcessId=$($launcherProcess.ParentProcessId)" -ErrorAction SilentlyContinue
  if ($launcherParent.ExecutablePath -and
      $launcherParent.ExecutablePath.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
    $waitPids += [int]$launcherParent.ProcessId
  }
}
Get-CimInstance Win32_Process | Where-Object {
  $_.ExecutablePath -and
  $_.ExecutablePath.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase) -and
  ($waitPids -notcontains [int]$_.ProcessId)
} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
$cliPathFile = Join-Path $installDir "cli-path.txt"
if (Test-Path -LiteralPath $cliPathFile) {
  $cliPath = (Get-Content -LiteralPath $cliPathFile -Raw).Trim()
  & (Join-Path $installDir "update-qwenpaw-path.ps1") -Action Remove -Path $cliPath
}
Remove-Item -LiteralPath "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\UGSci Desktop" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath (Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\UGSci Desktop.lnk") -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath (Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\UGSci.lnk") -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath("Desktop")) "UGSci Desktop.lnk") -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath("Desktop")) "UGSci.lnk") -Force -ErrorAction SilentlyContinue
& (Join-Path $installDir "update-qwenpaw-path.ps1") -Action Remove -Path (Join-Path $installDir "binaries\python-runtime\python\Scripts")
$cleanupScript = if ($CleanupScript) { $CleanupScript } else { Join-Path $installDir "uninstall-cleanup.ps1" }
if (Test-Path -LiteralPath $cleanupScript) {
  $waitPidValue = ($waitPids | Select-Object -Unique) -join ","
  $cleanupProcess = Start-Process powershell.exe -ArgumentList @(
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$cleanupScript`"",
    "-InstallDir", "`"$installDir`"", "-WaitPids", "`"$waitPidValue`""
  ) -WorkingDirectory ([IO.Path]::GetTempPath()) -WindowStyle Hidden -PassThru
  if (-not $cleanupProcess) { throw "UGSci cleanup process did not start" }
} else {
  throw "UGSci cleanup script is missing"
}
'@ | Set-Content -LiteralPath $uninstallPs1 -Encoding UTF8

@'
param(
  [Parameter(Mandatory = $true)] [string]$InstallDir,
  [string]$WaitPids
)
$installDir = [IO.Path]::GetFullPath($InstallDir).TrimEnd('\')
$installRoot = [IO.Path]::GetPathRoot($installDir).TrimEnd('\')
if ($installDir.Equals($installRoot, [StringComparison]::OrdinalIgnoreCase)) { exit 2 }
# The helper must not hold a directory handle inside the tree it removes.
Set-Location -LiteralPath ([IO.Path]::GetTempPath()) -ErrorAction Stop
[Environment]::CurrentDirectory = [IO.Path]::GetTempPath()
if ([IO.File]::GetAttributes($installDir) -band [IO.FileAttributes]::ReparsePoint) { exit 2 }
$versionPath = Join-Path $installDir "version.json"
try {
  $installedVersion = Get-Content -LiteralPath $versionPath -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($installedVersion.product -ne "UGSci Desktop") { exit 2 }
} catch { exit 2 }
if (-not (Test-Path -LiteralPath (Join-Path $installDir "UGSci.exe") -PathType Leaf) -and
    -not (Test-Path -LiteralPath (Join-Path $installDir "qwenpaw-desktop.exe") -PathType Leaf) -and
    -not (Test-Path -LiteralPath (Join-Path $installDir "Uninstall.exe") -PathType Leaf)) { exit 2 }
foreach ($pidText in @($WaitPids -split ',')) {
  $waitPid = 0
  if ([int]::TryParse($pidText, [ref]$waitPid) -and $waitPid -gt 0) {
    Wait-Process -Id $waitPid -ErrorAction SilentlyContinue
  }
}
function Clear-ReadOnlyPayloadFiles([string]$directory) {
  foreach ($entry in [IO.Directory]::EnumerateFileSystemEntries($directory)) {
    $attributes = [IO.File]::GetAttributes($entry)
    # Never traverse junctions or change attributes of linked targets.
    if ($attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
    if ($attributes -band [IO.FileAttributes]::Directory) {
      Clear-ReadOnlyPayloadFiles $entry
    } elseif ($attributes -band [IO.FileAttributes]::ReadOnly) {
      [IO.File]::SetAttributes($entry, ($attributes -bxor [IO.FileAttributes]::ReadOnly))
    }
  }
}
$ErrorActionPreference = 'Stop'
$lastFailure = 'Application tree still exists'
for ($attempt = 0; $attempt -lt 5 -and (Test-Path -LiteralPath $installDir); $attempt++) {
  try {
    $ioPath = if ($installDir.StartsWith('\\')) {
      '\\?\UNC\' + $installDir.Substring(2)
    } else { '\\?\' + $installDir }
    if ([IO.File]::GetAttributes($ioPath) -band [IO.FileAttributes]::ReparsePoint) { exit 2 }
    # Normally no second traversal is needed. A read-only runtime file
    # can survive Directory.Delete even on an elevated install.
    if ($attempt -eq 1) { Clear-ReadOnlyPayloadFiles $ioPath }
    [IO.Directory]::Delete($ioPath, $true)
  } catch { $lastFailure = $_.Exception.GetBaseException().Message }
  if (Test-Path -LiteralPath $installDir) { Start-Sleep -Seconds 1 }
}
if (Test-Path -LiteralPath $installDir) {
  $lastFailure | Set-Content -LiteralPath ($MyInvocation.MyCommand.Path + '.log') -Encoding UTF8
  exit 1
}
Remove-Item -LiteralPath $MyInvocation.MyCommand.Path -Force -ErrorAction SilentlyContinue
'@ | Set-Content -LiteralPath $uninstallCleanupPs1 -Encoding UTF8

[ordered]@{
  schema = 1
  product = "UGSci Desktop"
  version = $Version
  platform = "windows-x86_64"
  entrypoint = "Setup.exe"
  setup_writer_protocol = 1
  setup_health_protocol = 1
  payload = "payload"
} | ConvertTo-Json | Set-Content -LiteralPath $versionManifest -Encoding UTF8

$bootstrapSource = Join-Path $PSScriptRoot "windows_portable_bootstrap.cs"
$styleSource = Join-Path $PSScriptRoot "windows_installer_style.cs"
if (-not (Test-Path -LiteralPath $bootstrapSource -PathType Leaf)) {
  throw "Portable Setup bootstrap source not found: $bootstrapSource"
}
if (-not (Test-Path -LiteralPath $styleSource -PathType Leaf)) {
  throw "Installer style source is missing: $styleSource"
}
Remove-Item -LiteralPath $setupExe -Force -ErrorAction SilentlyContinue
$frameworkCompilers = @(
  (Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319\csc.exe"),
  (Join-Path $env:WINDIR "Microsoft.NET\Framework\v4.0.30319\csc.exe")
)
$csc = $frameworkCompilers | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
if (-not $csc) { throw "Windows .NET Framework C# compiler was not found" }
$iconPath = Join-Path $PSScriptRoot "..\pack\assets\icon.ico"
if (-not (Test-Path -LiteralPath $iconPath -PathType Leaf)) {
  throw "Setup icon was not found: $iconPath"
}
$setupManifest = Join-Path $PSScriptRoot "windows_portable_setup.manifest"
if (-not (Test-Path -LiteralPath $setupManifest -PathType Leaf)) {
  throw "Portable Setup elevation manifest was not found: $setupManifest"
}
& $csc /nologo /codepage:65001 /target:winexe /optimize+ "/out:$setupExe" `
  "/win32icon:$iconPath" `
  "/win32manifest:$setupManifest" "/resource:$installPs1,UGSci.Install.ps1" `
  /reference:System.dll /reference:System.Core.dll /reference:System.Drawing.dll /reference:System.Windows.Forms.dll `
  $bootstrapSource $styleSource
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $setupExe -PathType Leaf)) {
  throw "Portable Setup bootstrap compilation failed (exit $LASTEXITCODE)"
}
$uninstallLauncher = Join-Path $PayloadRoot "Uninstall.exe"
$temporaryRoot = if ($env:RUNNER_TEMP) { $env:RUNNER_TEMP } else { $env:TEMP }
$uninstallLauncherSource = Join-Path $temporaryRoot "qwenpaw-portable-uninstall-bootstrap.cs"
@'
using System;
using System.Diagnostics;
using System.IO;

internal static class PortableUninstallBootstrap
{
    private static int Main(string[] args)
    {
        string setup = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "Setup.exe");
        if (!File.Exists(setup)) return 3;
        bool silent = false;
        foreach (string arg in args)
            if (string.Equals(arg, "--silent", StringComparison.OrdinalIgnoreCase)) silent = true;
        var start = new ProcessStartInfo {
            FileName = setup,
            Arguments = "--uninstall" + (silent ? " --silent" : ""),
            WorkingDirectory = AppDomain.CurrentDomain.BaseDirectory,
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden
        };
        using (Process process = Process.Start(start)) {
            if (process == null) return 3;
            process.WaitForExit();
            return process.ExitCode;
        }
    }
}
'@ | Set-Content -LiteralPath $uninstallLauncherSource -Encoding UTF8
try {
  & $csc /nologo /target:winexe /optimize+ "/out:$uninstallLauncher" `
    "/win32icon:$iconPath" "/win32manifest:$setupManifest" `
    /reference:System.dll /reference:System.Core.dll `
    $uninstallLauncherSource
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $uninstallLauncher -PathType Leaf)) {
    throw "Portable uninstall bootstrap compilation failed (exit $LASTEXITCODE)"
  }
} finally {
  Remove-Item -LiteralPath $uninstallLauncherSource -Force -ErrorAction SilentlyContinue
}

# The manifest and the updater signature must cover the signed files.
& (Join-Path $PSScriptRoot "sign_windows_artifacts.ps1") -Paths @(
  $setupExe, $uninstallLauncher, (Join-Path $PayloadRoot "UGSci.exe")
)
Copy-Item -LiteralPath $setupExe -Destination (Join-Path $PayloadRoot "Setup.exe") -Force

# Bundle the Evergreen Standalone installer so Setup can install WebView2
# offline. The small bootstrapper still requires the internet.
$webviewStandaloneName = "MicrosoftEdgeWebView2RuntimeInstallerX64.exe"
$webviewStandalonePath = Join-Path $PayloadRoot $webviewStandaloneName
$webviewStandaloneUrl = "https://go.microsoft.com/fwlink/?linkid=2124701"
function Assert-PackedWebView2Installer([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
    throw "WebView2 standalone installer is missing: $Path"
  }
  if ((Get-Item -LiteralPath $Path).Length -lt 10MB) {
    throw "WebView2 standalone installer is too small to be the offline package: $Path"
  }
  $signature = Get-AuthenticodeSignature -FilePath $Path
  if ($signature.Status -ne "Valid" -or $signature.SignerCertificate.Subject -notmatch "Microsoft Corporation") {
    throw "WebView2 standalone installer does not have a valid Microsoft signature: $Path"
  }
}
if (Test-Path -LiteralPath $webviewStandalonePath -PathType Leaf) {
  Assert-PackedWebView2Installer -Path $webviewStandalonePath
} else {
  Write-Host "Downloading Microsoft WebView2 Evergreen Standalone installer for offline Setup..."
  $tempInstaller = Join-Path $env:TEMP ("ugsci-webview2-" + [Guid]::NewGuid().ToString("N") + ".exe")
  try {
    Invoke-WebRequest -Uri $webviewStandaloneUrl -OutFile $tempInstaller -UseBasicParsing -TimeoutSec 300
    Assert-PackedWebView2Installer -Path $tempInstaller
    Copy-Item -LiteralPath $tempInstaller -Destination $webviewStandalonePath -Force
  } finally {
    Remove-Item -LiteralPath $tempInstaller -Force -ErrorAction SilentlyContinue
  }
}

# Python bytecode caches are machine-local, reproducible and unnecessary in
# the installer. Compress-Archive can silently omit sufficiently deep .pyc
# paths while leaving them in the checksum manifest, producing a ZIP that is
# guaranteed to fail Setup verification. Remove them before hashing and use a
# ZIP builder that verifies the final member set and CRCs.
python (Join-Path $PSScriptRoot "prepare_windows_portable_tree.py") `
  --root $PortableRoot --manifest $checksumManifest
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $checksumManifest -PathType Leaf)) {
  throw "Portable tree preparation and checksum generation failed (exit $LASTEXITCODE)"
}

$ZipPath = [IO.Path]::GetFullPath($ZipPath)
$zipParent = Split-Path -Parent $ZipPath
New-Item -ItemType Directory -Path $zipParent -Force | Out-Null
if (Test-Path $ZipPath) { Remove-Item -LiteralPath $ZipPath -Force }
$zipBuilder = Join-Path $PSScriptRoot "build_windows_portable_zip.py"
if (-not (Test-Path -LiteralPath $zipBuilder -PathType Leaf)) {
  throw "Verified portable ZIP builder was not found: $zipBuilder"
}
& python $zipBuilder --root $PortableRoot --output $ZipPath
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $ZipPath -PathType Leaf)) {
  throw "Verified portable ZIP creation failed (exit $LASTEXITCODE)"
}
Write-Host "Portable Windows installer created: $ZipPath"
