param(
    [Parameter(Mandatory = $true)][string]$InstallerSource,
    [Parameter(Mandatory = $true)][string]$Workspace
)
$ErrorActionPreference = "Stop"

# Only load function definitions from the embedded install.ps1. Do not run the
# packager, UAC bootstrap, installer, registry or application startup code.
$source = [IO.File]::ReadAllText($InstallerSource)
$start = $source.IndexOf('function Open-SetupHealth')
if ($start -lt 0) { throw "Missing Setup health functions" }
$end = $source.IndexOf('$defaultInstallDir = ', $start)
if ($end -le $start) { throw "Missing Setup health function boundary" }
$healthSource = $source.Substring($start, $end - $start)
foreach ($name in @(
    "Open-SetupHealth", "Close-SetupHealth", "Complete-SetupHealth",
    "Test-SetupHealthTree", "Restore-SetupHealthTree", "Confirm-SetupHealthRestore",
    "ConvertTo-LongIoPath", "Remove-DirectoryLongPathSafe"
)) {
    $section = if ($name -like "*SetupHealth*") { $healthSource } else { $source }
    $definition = [regex]::Match($section, "(?ms)^function $name\s*\{.*?^\}")
    if (-not $definition.Success) { throw "Missing installer function $name" }
    . ([scriptblock]::Create($definition.Value))
}

function Assert-SetupRejected([scriptblock]$Operation, [string]$Reason, [string]$ExpectedError) {
    try { & $Operation } catch {
        if ($ExpectedError -and $_.Exception.Message -notmatch $ExpectedError) { throw }
        return
    }
    throw "Setup accepted $Reason"
}

$parent = [IO.Directory]::CreateDirectory($Workspace)
$root = $parent.CreateSubdirectory("setup-health-$([guid]::NewGuid().ToString('N'))")
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$probeId = [guid]::NewGuid().ToString("N")
$probeFile = Join-Path $root.FullName "install-transaction-$probeId-health-guarded.json"
if ($null -ne (Open-SetupHealth -TransactionFile $probeFile -Silent -ExpectedInstallDir $root.FullName)) {
    throw "A non-deferred install entered the health protocol"
}
foreach ($suffix in @("guarded.json", "health-guarded.json.cleanup")) {
    $legacy = Join-Path $root.FullName "install-transaction-$probeId-$suffix"
    if ($null -ne (Open-SetupHealth -TransactionFile $legacy -DeferredCommit -Silent -ExpectedInstallDir $root.FullName)) {
        throw "An unrelated journal entered the health protocol"
    }
}
Assert-SetupRejected {
    Open-SetupHealth -TransactionFile $probeFile -DeferredCommit -Silent -ExpectedInstallDir $root.FullName
} "a guarded transaction without assistant events" "Cannot open the update session"

foreach ($scenario in @("commit", "locked", "conflict", "rollback", "timeout", "both", "invalid-backup")) {
    $id = [guid]::NewGuid().ToString("N")
    $fixture = $root.CreateSubdirectory($scenario)
    $install = $fixture.CreateSubdirectory("UGSci")
    $old = $fixture.CreateSubdirectory(".ug-b-$id")
    foreach ($dir in @($root, $fixture, $install, $old)) {
        if (-not $dir.FullName.StartsWith($parent.FullName.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase) -or
            ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "Unsafe fixture path" }
    }
    $target = $install.FullName
    $backup = $old.FullName
    $file = Join-Path $fixture.FullName "install-transaction-$id-health-guarded.json"
    [IO.File]::WriteAllText("$target\UGSci.exe", "new")
    $exe = if ($scenario -eq "timeout") { "qwenpaw-desktop.exe" } else { "UGSci.exe" }
    if ($scenario -ne "invalid-backup") { [IO.File]::WriteAllText("$backup\$exe", "previous") }
    $journal = @{schema_version=2; stage="installed"; install_dir=$target; backup_dir=$backup} | ConvertTo-Json
    [IO.File]::WriteAllText($file, $journal)
    $assistant = @{}
    $events = $null
    $lock = $null
    try {
        foreach ($key in @("ready", "commit", "rollback", "committed", "restored")) {
            $assistant[$key] = [Threading.EventWaitHandle]::new(
                $false, [Threading.EventResetMode]::ManualReset, "Local\UGSciUpdate-$sid-$id-$key")
        }
        Assert-SetupRejected {
            Open-SetupHealth -TransactionFile $file -DeferredCommit -ExpectedInstallDir $target
        } "a health update without silent mode"
        Assert-SetupRejected {
            Open-SetupHealth -TransactionFile $file -DeferredCommit -Silent
        } "a health update without its expected target"
        $events = Open-SetupHealth -TransactionFile $file -DeferredCommit -Silent -ExpectedInstallDir $target
        if (-not $events -or $events.CommitRecorded -or $assistant.ready.WaitOne(0)) {
            throw "Incorrect initial health state for $scenario"
        }
        $complete = @{Events=$events; TransactionFile=$file; BackupDir=$backup; TimeoutMilliseconds=100}
        $confirm = @{Events=$events; TransactionFile=$file; InstallDir=$target}
        if ($scenario -in @("commit", "locked")) {
            if ($scenario -eq "locked") { $lock = [IO.File]::Open("$backup\UGSci.exe", "Open", "Read", "None") }
            [void]$assistant.commit.Set()
            $observed = @{committed=$false}
            Complete-SetupHealth @complete -AfterCommit {
                $observed.committed = $events.CommitRecorded -and $assistant.committed.WaitOne(0) -and
                    -not [IO.File]::Exists($file) -and [IO.File]::Exists("$file.cleanup") -and [IO.Directory]::Exists($backup)
            }
            Assert-SetupRejected { Confirm-SetupHealthRestore @confirm } "restoration after commit"
            if (-not $observed.committed -or -not $assistant.ready.WaitOne(0) -or -not $assistant.committed.WaitOne(0) -or
                -not $events.CommitRecorded -or $assistant.restored.WaitOne(0) -or [IO.File]::Exists($file) -or
                [IO.File]::ReadAllText("$target\UGSci.exe") -ne "new") { throw "Invalid $scenario commit" }
            if ($scenario -eq "locked") {
                if (-not [IO.File]::Exists("$backup\UGSci.exe") -or [IO.File]::ReadAllText("$file.cleanup") -ne $journal) {
                    throw "Busy backup lost its cleanup receipt"
                }
            } elseif ([IO.Directory]::Exists($backup) -or [IO.File]::Exists("$file.cleanup")) {
                throw "Successful commit left cleanup pending"
            }
            continue
        }

        $expectedError = "requested rollback"
        if ($scenario -eq "conflict") {
            [IO.File]::WriteAllText("$file.cleanup", "unrelated")
            [void]$assistant.commit.Set()
            $expectedError = ""
        } elseif ($scenario -eq "timeout") {
            $expectedError = "Timed out"
        } else {
            [void]$assistant.rollback.Set()
            if ($scenario -eq "both") { [void]$assistant.commit.Set() }
        }
        Assert-SetupRejected { Complete-SetupHealth @complete } "an unsafe commit for $scenario" $expectedError
        if (-not $assistant.ready.WaitOne(0) -or $events.CommitRecorded -or
            $assistant.committed.WaitOne(0) -or $assistant.restored.WaitOne(0) -or
            [IO.File]::ReadAllText($file) -ne $journal -or -not [IO.Directory]::Exists($backup)) {
            throw "Transaction no longer recoverable after $scenario"
        }
        if ($scenario -eq "conflict") {
            if ([IO.File]::ReadAllText("$file.cleanup") -ne "unrelated") { throw "Existing receipt overwritten" }
            continue
        }
        if ($scenario -eq "invalid-backup") {
            Assert-SetupRejected { Restore-SetupHealthTree -InstallDir $target -BackupDir $backup } "an invalid backup"
            if ([IO.File]::ReadAllText("$target\UGSci.exe") -ne "new" -or
                $assistant.restored.WaitOne(0) -or -not [IO.File]::Exists($file)) { throw "Invalid backup disturbed target" }
            continue
        }
        Restore-SetupHealthTree -InstallDir $target -BackupDir $backup
        $recovered = [IO.Directory]::GetDirectories($fixture.FullName, "UGSci.recovered-*")
        if ($recovered.Length -ne 1 -or [IO.File]::ReadAllText("$($recovered[0])\UGSci.exe") -ne "new" -or
            [IO.File]::ReadAllText("$target\$exe") -ne "previous" -or [IO.Directory]::Exists($backup) -or
            $assistant.restored.WaitOne(0) -or -not [IO.File]::Exists($file)) { throw "Invalid $scenario restoration" }
        [IO.File]::Move("$target\$exe", "$target\missing")
        Assert-SetupRejected { Confirm-SetupHealthRestore @confirm } "restoration without an executable"
        if ($assistant.restored.WaitOne(0) -or -not [IO.File]::Exists($file)) { throw "Premature restore acknowledgment" }
        [IO.File]::Move("$target\missing", "$target\$exe")
        Confirm-SetupHealthRestore @confirm
        if (-not $assistant.restored.WaitOne(0) -or $assistant.committed.WaitOne(0) -or
            [IO.File]::Exists($file) -or [IO.File]::Exists("$file.cleanup")) { throw "Missing restore acknowledgment" }
    } finally {
        if ($lock) { $lock.Dispose() }
        if ($events) { Close-SetupHealth -Events $events }
        foreach ($signal in $assistant.Values) { $signal.Dispose() }
    }
}
Write-Output "WINDOWS_SETUP_HEALTH_PROBE_OK"
