param(
    [Parameter(Mandatory)][string]$Assistant,
    [Parameter(Mandatory)][string]$Workspace,
    [Parameter(Mandatory)][ValidateSet("en-US", "zh-CN")][string]$Culture
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Windows.Forms
$locale = [Globalization.CultureInfo]::GetCultureInfo($Culture)
[Globalization.CultureInfo]::DefaultThreadCurrentUICulture = $locale
[Threading.Thread]::CurrentThread.CurrentUICulture = $locale

# The only executable in the archive is a non-elevating, windowless stand-in.
# One file per invocation also exposes accidental concurrent launches.
$package = [IO.Directory]::CreateDirectory("$Workspace\package").FullName
$manifest = @'
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <assemblyIdentity version="1.0.0.0" name="UGSci.SetupProbe" type="win32" />
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
    <security><requestedPrivileges>
      <requestedExecutionLevel level="asInvoker" uiAccess="false" />
    </requestedPrivileges></security>
  </trustInfo>
</assembly>
'@
[IO.File]::WriteAllText("$Workspace\probe.manifest", $manifest)
$setup = @"
using System;
using System.IO;
using System.Reflection;
static class SetupProbe {
    static int Main(string[] args) {
        string exe = Assembly.GetExecutingAssembly().Location;
        var state = Directory.GetParent(Path.GetDirectoryName(exe));
        if (!String.Equals(state.Parent.FullName, @"$Workspace", StringComparison.OrdinalIgnoreCase))
            return 2;
        int code = state.Name == "unconfirmed" ? 0 : 1;
        File.WriteAllLines(Path.Combine(state.FullName, Guid.NewGuid().ToString("N") + ".launch"),
            new[] { exe, args.Length.ToString(), code.ToString() });
        return code;
    }
}
"@
[IO.File]::WriteAllText("$Workspace\probe.cs", $setup, [Text.Encoding]::UTF8)
$compiler = @(
    "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe",
    "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe"
) | Where-Object { [IO.File]::Exists($_) } | Select-Object -First 1
& $compiler /nologo /target:winexe "/out:$package\Setup.exe" "/win32manifest:$Workspace\probe.manifest" "$Workspace\probe.cs"
if ($LASTEXITCODE -ne 0) { throw "Cannot compile the isolated Setup fixture" }
[IO.Directory]::CreateDirectory("$package\payload") | Out-Null
foreach ($name in @("checksums.sha256", "install.ps1", "version.json", "payload\UGSci.exe")) {
    [IO.File]::WriteAllText("$package\$name", "fixture")
}
$archive = "$Workspace\update.zip"
[IO.Compression.ZipFile]::CreateFromDirectory($package, $archive)

$assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes($Assistant))
$formType = $assembly.GetType("UGSciUpdateAssistant+UpdateForm", $true)
$optionsType = $assembly.GetType("UGSciUpdateAssistant+Options", $true)
$options = [Activator]::CreateInstance($optionsType, $true)
$options.PackagePath = $archive
$sha = [Security.Cryptography.SHA256]::Create()
try { $options.ExpectedSha256 = [BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes($archive))).Replace("-", "") }
finally { $sha.Dispose() }
$options.TargetVersion = "999.999.987-test-fixture"
$private = [Reflection.BindingFlags]"NonPublic,Instance"
$constructor = $formType.GetConstructor($private, $null, [type[]]@($optionsType, [string]), $null)
$offer = $formType.GetMethod("OfferFullInstaller", $private)
# Read the target only for the assistant's identity check. Never run its
# startup, recovery or automatic installation flow against the real machine.
$resolve = $formType.GetMethod("ResolveInstallTarget", [Reflection.BindingFlags]"NonPublic,Static")
$target = $resolve.Invoke($null, $null)

function Assert-InstallerAction {
    if (-not $button.CanSelect -or -not $form.ClientRectangle.Contains($button.Bounds)) {
        throw "No usable interactive installer action"
    }
    foreach ($control in @($stage, $detail, $button)) {
        # The next line of the offer can contain a localized installation path.
        $text = $control.Text.Split([char]10)[0]
        if (-not $control.Visible -or [string]::IsNullOrWhiteSpace($text) -or
            (($text -match '[\u4e00-\u9fff]') -ne ($Culture -eq "zh-CN"))) {
            throw "Unexpected $Culture prompt: $text"
        }
    }
}

function Wait-InstallerStage([string]$Expected, [int]$Launches) {
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $journal = $null
    do {
        [Windows.Forms.Application]::DoEvents()
        if ($close.Enabled) {
            # Closing the assistant is also allowed while the wizard runs.
            # Keep atomic journal replacement possible during the read.
            $stream = [IO.File]::Open("$state\update-journal.json", "Open", "Read", "ReadWrite,Delete")
            $reader = [IO.StreamReader]::new($stream)
            try { $journal = $reader.ReadToEnd() | ConvertFrom-Json }
            finally { $reader.Dispose() }
            if ($journal.stage -eq "full-installer-busy" -and $Expected -ne "full-installer-offered") {
                if ($button.CanSelect) { break }
            } elseif ($journal.stage -eq $Expected -and
                ($Expected -ne "full-installer-incomplete" -or $button.Enabled)) { break }
        }
        if ($clock.Elapsed.TotalSeconds -gt 10) {
            throw "Expected $Expected, last stage $($journal.stage)"
        }
        Start-Sleep -Milliseconds 10
    } while ($true)
    if ($journal.stage -eq $Expected -and [IO.Directory]::GetFiles($state, "*.launch").Length -ne $Launches) {
        throw "Expected $Launches Setup launches at $Expected"
    }
    if ($form.ResultCode -eq 0 -or $progress.Value -eq $progress.Maximum) {
        throw "Unfinished interactive installation presented as a completed update"
    }
    return $journal
}

function Invoke-InstallerAction([string]$Expected, [int]$Launches, [switch]$DoubleClick) {
    $before = [IO.Directory]::GetFiles($state, "*.launch").Length
    $clock = [Diagnostics.Stopwatch]::StartNew()
    do {
        $offset = [IO.File]::ReadAllText($logPath).Length
        $button.PerformClick()
        if ($button.Enabled) { throw "Handoff did not lock the install action" }
        if ($DoubleClick) { $button.PerformClick() }
        $journal = Wait-InstallerStage $Expected $Launches
        if ($journal.stage -ne "full-installer-busy") { return $journal }

        # Parallel probes may briefly own the real Setup mutex. Only retry
        # confirmed contention on this click, never a failed launch or install.
        $trace = [IO.File]::ReadAllText($logPath).Substring($offset)
        if (-not $trace.Contains("SetupStillRunningException") -or
            [IO.Directory]::GetFiles($state, "*.launch").Length -ne $before) {
            throw "Busy indication without a pre-launch Setup mutex conflict"
        }
        Assert-InstallerAction
        if ($Expected -eq "full-installer-busy") { return $journal }
        if ($clock.Elapsed.TotalSeconds -ge 5) { throw "Setup remained busy before $Expected" }
        Start-Sleep -Milliseconds 100
    } while ($true)
}

function Assert-SetupLaunch($Journal, [int]$Code) {
    $path = [IO.Path]::GetFullPath($Journal.fullInstallerPath)
    if (-not $path.StartsWith("$state\", [StringComparison]::OrdinalIgnoreCase)) {
        throw "Setup must stay inside the temporary staging folder"
    }
    foreach ($marker in [IO.Directory]::GetFiles($state, "*.launch")) {
        $launch = [IO.File]::ReadAllLines($marker)
        if ($launch[0] -ne $path -or $launch[1] -ne "0" -or $launch[2] -ne [string]$Code) {
            throw "Expected an argument-free launch of the fixture returning $Code"
        }
    }
    return $path
}

foreach ($scenario in @("retry", "pending", "unconfirmed")) {
    $state = [IO.Directory]::CreateDirectory("$Workspace\$scenario").FullName
    $form = $constructor.Invoke([object[]]@($options, $state))
    try {
        # PerformClick requires a visible control and a message pump.
        $form.StartPosition = "Manual"
        $form.Location = [Drawing.Point]::new(-10000, -10000)
        $form.ShowInTaskbar = $false
        $form.Opacity = 0
        $form.Show()
        $close = $formType.GetField("closeButton", $private).GetValue($form)
        $progress = $formType.GetField("progress", $private).GetValue($form)
        $stage = $formType.GetField("stageLabel", $private).GetValue($form)
        $detail = $formType.GetField("detailLabel", $private).GetValue($form)
        $logPath = $formType.GetField("logPath", $private).GetValue($form)
        $offer.Invoke($form, [object[]]@($target))
        Wait-InstallerStage "full-installer-offered" 0 | Out-Null
        $button = $form.Controls["continueInstall"]
        Assert-InstallerAction

        if ($scenario -eq "unconfirmed") {
            # A successful exit alone cannot establish the requested version.
            $journal = Invoke-InstallerAction "full-installer-unconfirmed" 1
            Assert-SetupLaunch $journal 0 | Out-Null
            if ($journal.targetVersion -ne $options.TargetVersion -or
                [string]::IsNullOrWhiteSpace($journal.error) -or
                -not [IO.File]::ReadAllText($logPath).Contains("Interactive Setup exit code: 0")) {
                throw "A zero exit must still trigger installed-version verification"
            }
            continue
        }

        if ($scenario -eq "pending") {
            # Another update leaves a receipt after the offer was rendered.
            $receipt = "$state\install-transaction-test.json"
            $id = [guid]::NewGuid().ToString("N")
            $record = @{
                schema_version = 2; stage = "prepared"; install_dir = "$Workspace\UGSci"
                backup_dir = "$Workspace\.ug-b-$id"; staging_dir = "$Workspace\.ug-i-$id"
                previous_uninstall_values = @(@{name="InstallLocation"; kind="String"; value="$Workspace\UGSci"})
            } | ConvertTo-Json -Depth 4
            [IO.File]::WriteAllText($receipt, $record)
            Invoke-InstallerAction "protected-recovery-required" 0 | Out-Null
            if ([IO.File]::ReadAllText($receipt) -ne $record) { throw "Pending receipt modified" }
            if (-not [IO.File]::ReadAllText($logPath).Contains([IO.Path]::GetFileName($receipt))) {
                throw "Recovery instructions omitted the pending transaction"
            }
            continue
        }

        # Own Setup's mutex on the UI thread for one worker attempt only.
        $gate = [Threading.Mutex]::new($false, "Local\UGSciDesktopPortableSetup")
        $owned = $false
        try {
            try { $owned = $gate.WaitOne(5000) }
            catch [Threading.AbandonedMutexException] { $owned = $true }
            if (-not $owned) { throw "Could not stage the concurrent Setup check" }
            Invoke-InstallerAction "full-installer-busy" 0 | Out-Null
        } finally {
            if ($owned) { $gate.ReleaseMutex() }
            $gate.Dispose()
        }
        foreach ($attempt in 1, 2) {
            $journal = Invoke-InstallerAction "full-installer-incomplete" $attempt -DoubleClick
            Assert-InstallerAction
        }
        $path = Assert-SetupLaunch $journal 1
        [IO.File]::AppendAllText($path, "changed after cancellation")
        Invoke-InstallerAction "full-installer-verification-failed" 2 | Out-Null
    } finally {
        $form.Dispose()
    }
}
