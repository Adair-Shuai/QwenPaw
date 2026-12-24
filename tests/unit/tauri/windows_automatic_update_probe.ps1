param(
    [Parameter(Mandatory)][string]$Assistant,
    [Parameter(Mandatory)][string]$Workspace
)
$ErrorActionPreference = "Stop"
$assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes($Assistant))
$form = $assembly.GetType("UGSciUpdateAssistant+UpdateForm", $true)
$sessionType = $form.GetNestedType("SetupHealthSession", [Reflection.BindingFlags]"NonPublic")
$constructor = $sessionType.GetConstructor([type[]]@([string]))
$supports = $form.GetMethod("SupportsSetupHealth", [Reflection.BindingFlags]"NonPublic,Static")
$root = [IO.Directory]::CreateDirectory("$Workspace\health").FullName

function Test-Protocol([string]$Metadata, [bool]$Expected) {
    [IO.File]::WriteAllText("$root\version.json", $Metadata)
    if ($supports.Invoke($null, [object[]]@($root)) -ne $Expected) {
        throw "Unexpected health protocol support for $Metadata"
    }
}
Test-Protocol '{}' $false
Test-Protocol '{"setup_writer_protocol":1}' $false
Test-Protocol '{"setup_health_protocol":1}' $false
Test-Protocol '{"setup_writer_protocol":2,"setup_health_protocol":1}' $false
Test-Protocol '{"setup_writer_protocol":1,"setup_health_protocol":2}' $false
Test-Protocol '{"setup_writer_protocol":1,"setup_health_protocol":"1"}' $false
Test-Protocol '{"setup_writer_protocol":true,"setup_health_protocol":1}' $false
Test-Protocol '{"setup_writer_protocol":1,"setup_health_protocol":1}' $true

# A separate, non-elevating process opens the same named signals as Setup.
# The extra "verified" event belongs only to the probe. It lets the child
# reject any commit received before the assistant's callback has succeeded.
$source = @'
using System;
using System.Threading;

static class SetupProbe {
    static int Main(string[] args) {
        string key = args[0], scenario = args[1];
        using (var ready = EventWaitHandle.OpenExisting(key + "ready"))
        using (var commit = EventWaitHandle.OpenExisting(key + "commit"))
        using (var rollback = EventWaitHandle.OpenExisting(key + "rollback"))
        using (var committed = EventWaitHandle.OpenExisting(key + "committed"))
        using (var restored = EventWaitHandle.OpenExisting(key + "restored"))
        using (var verified = EventWaitHandle.OpenExisting(key + "verified")) {
            if (scenario == "no-ready") return 0;
            if (scenario != "timeout") ready.Set();
            int choice = WaitHandle.WaitAny(new WaitHandle[] { commit, rollback }, 8000);
            if (choice == 1) {
                if (verified.WaitOne(0)) return 41;
                restored.Set();
                return 0;
            }
            if (choice != 0 || !verified.WaitOne(0)) return 42;
            if (scenario != "no-receipt") committed.Set();
            if (scenario == "contradiction") restored.Set();
            return scenario == "failed-exit" ? 7 : 0;
        }
    }
}
'@
[IO.File]::WriteAllText("$root\probe.cs", $source)
$compiler = @(
    "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe",
    "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe"
) | Where-Object { [IO.File]::Exists($_) } | Select-Object -First 1
$exe = "$root\SetupProbe.exe"
# csc embeds its default asInvoker manifest. Do not use the real Setup manifest.
& $compiler /nologo /target:winexe "/out:$exe" "$root\probe.cs"
if ($LASTEXITCODE -ne 0) { throw "Cannot compile the isolated health probe" }

$owner = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
function Test-SetupSession(
    [string]$Scenario, [int]$Checks, [string]$Decision, [string]$Receipt,
    [string]$Failure = "", [int]$ExitCode = 0
) {
    $id = [guid]::NewGuid().ToString("N")
    $key = "Local\UGSciUpdate-$owner-$id-"
    $path = "$root\install-transaction-$id-health-guarded.json"
    $session = $constructor.Invoke([object[]]@($path))
    $signals = @{}
    $child = $null
    try {
        foreach ($name in @("ready", "commit", "rollback")) {
            $signals[$name] = [Threading.EventWaitHandle]::OpenExisting($key + $name)
        }
        $signals.verified = [Threading.EventWaitHandle]::new($false, "ManualReset", $key + "verified")
        $calls = @{ count = 0 }
        $verify = [Action] {
            $calls.count++
            if (-not $signals.ready.WaitOne(0) -or $signals.commit.WaitOne(0) -or
                $signals.rollback.WaitOne(0) -or $session.Committed -or $session.Restored) {
                throw "Unexpected event order during startup verification"
            }
            if ($Scenario -eq "unhealthy") { throw [IO.InvalidDataException]::new("Unhealthy fixture") }
            [void]$signals.verified.Set()
        }
        $start = [Diagnostics.ProcessStartInfo]::new($exe, "$key $Scenario")
        $start.UseShellExecute = $false
        $start.CreateNoWindow = $true
        $start.WorkingDirectory = $root
        $child = [Diagnostics.Process]::Start($start)
        $budget = if ($Scenario -eq "timeout") { 150 } else { 5000 }
        $errorType = ""
        try { $session.Monitor($child, [TimeSpan]::FromMilliseconds($budget), $verify) }
        catch { $errorType = $_.Exception.GetBaseException().GetType().Name }
        if ($errorType -ne $Failure) { throw "$Scenario expected '$Failure', got '$errorType'" }
        if ($Scenario -ne "timeout" -and -not $child.HasExited) {
            throw "$Scenario returned before the child exited"
        }
        if (-not $child.WaitForExit(5000) -or $child.ExitCode -ne $ExitCode) {
            throw "$Scenario child did not finish with exit code $ExitCode"
        }
        if ($calls.count -ne $Checks -or
            $signals.commit.WaitOne(0) -ne ($Decision -eq "commit") -or
            $signals.rollback.WaitOne(0) -ne ($Decision -eq "rollback") -or
            $session.Committed -ne ($Receipt -in "committed", "both") -or
            $session.Restored -ne ($Receipt -in "restored", "both")) {
            throw "Unexpected verification count, decision or receipt for $Scenario"
        }
    } finally {
        if ($child) { $child.Dispose() }
        foreach ($signal in $signals.Values) { $signal.Dispose() }
        $session.Dispose()
    }
}

Test-SetupSession "healthy"       1 "commit"   "committed"
Test-SetupSession "unhealthy"     1 "rollback" "restored"  "InvalidDataException"
Test-SetupSession "no-ready"      0 "none"     "none"      "InvalidOperationException"
Test-SetupSession "no-receipt"    1 "commit"   "none"      "InvalidOperationException"
Test-SetupSession "contradiction" 1 "commit"   "both"      "InvalidOperationException"
Test-SetupSession "failed-exit"   1 "commit"   "committed" "InvalidOperationException" 7
Test-SetupSession "timeout"       0 "rollback" "restored"  "SetupStillRunningException"

# Occupy the last signal, so rejection also has to dispose earlier signals.
$id = [guid]::NewGuid().ToString("N")
$transaction = "$root\install-transaction-$id-health-guarded.json"
$stale = [Threading.EventWaitHandle]::new($true, "ManualReset", "Local\UGSciUpdate-$owner-$id-restored")
try {
    $rejected = $false
    try { $constructor.Invoke([object[]]@($transaction)).Dispose() }
    catch {
        if ($_.Exception.GetBaseException() -isnot [InvalidOperationException]) { throw }
        $rejected = $true
    }
    if (-not $rejected) { throw "An existing receipt was reused by a new session" }
} finally { $stale.Dispose() }
$fresh = $constructor.Invoke([object[]]@($transaction))
try {
    if ($fresh.Committed -or $fresh.Restored) { throw "Fresh session inherited a receipt" }
} finally { $fresh.Dispose() }

# Exercise the production installer functions and compiled assistant together.
# No elevated process, registry or real installation participates.
$installer = [IO.File]::ReadAllText((Join-Path $PSScriptRoot "..\..\..\scripts\pack-tauri\create_windows_portable_installer.ps1"))
$worker = @('$ErrorActionPreference = "Stop"')
foreach ($name in @("Open-SetupHealth", "Close-SetupHealth", "Complete-SetupHealth",
    "Test-SetupHealthTree", "Restore-SetupHealthTree", "Confirm-SetupHealthRestore",
    "ConvertTo-LongIoPath", "Remove-DirectoryLongPathSafe")) {
    $definition = [regex]::Match($installer, "(?ms)^function $name\s*\{.*?^\}")
    if (-not $definition.Success) { throw "Missing installed worker function $name" }
    $worker += $definition.Value
}
$worker += @'
$receipt = [IO.Directory]::GetFiles($PSScriptRoot, "*.json")[0]
$target = Join-Path $PSScriptRoot "app"
$backup = Join-Path $PSScriptRoot "backup"
$events = Open-SetupHealth -TransactionFile $receipt -ExpectedInstallDir $target -Silent -DeferredCommit
try {
    Complete-SetupHealth -Events $events -TransactionFile $receipt -BackupDir $backup -TimeoutMilliseconds 10000
} catch {
    if ($_.Exception.Message -notmatch "requested rollback") { throw }
    Restore-SetupHealthTree -InstallDir $target -BackupDir $backup
    Confirm-SetupHealthRestore -Events $events -TransactionFile $receipt -InstallDir $target
    exit 1
} finally { Close-SetupHealth -Events $events }
'@
foreach ($fail in @($false, $true)) {
    $dir = [IO.Directory]::CreateDirectory("$root\combined $fail").FullName
    $receipt = "$dir\install-transaction-$([guid]::NewGuid().ToString('N'))-health-guarded.json"
    [IO.File]::WriteAllText($receipt, "registered")
    [IO.File]::WriteAllLines("$dir\worker.ps1", [string[]]$worker, [Text.Encoding]::UTF8)
    foreach ($folder in @("app", "backup")) {
        [void][IO.Directory]::CreateDirectory("$dir\$folder")
        [IO.File]::WriteAllText("$dir\$folder\UGSci.exe", $folder)
    }
    $session = $constructor.Invoke([object[]]@($receipt))
    $child = $null
    try {
        $start = [Diagnostics.ProcessStartInfo]::new("$PSHOME\powershell.exe",
            ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "{0}\worker.ps1"' -f $dir))
        $start.UseShellExecute = $false
        $start.CreateNoWindow = $true
        $child = [Diagnostics.Process]::Start($start)
        $verify = [Action]{
            if (-not [IO.File]::Exists($receipt) -or -not [IO.Directory]::Exists("$dir\backup")) {
                throw "Backup discarded before startup verification"
            }
            if ($fail) { throw [IO.InvalidDataException]::new("Fixture rejected startup") }
        }
        try { $session.Monitor($child, [TimeSpan]::FromSeconds(15), $verify) }
        catch {
            if (-not $fail -or $_.Exception.GetBaseException().Message -ne "Fixture rejected startup") { throw }
        }
        $expected = if ($fail) { "backup" } else { "app" }
        if ($session.Restored -ne $fail -or $session.Committed -eq $fail -or
            [IO.File]::Exists($receipt) -or [IO.File]::Exists("$receipt.cleanup") -or
            [IO.Directory]::Exists("$dir\backup") -or [IO.File]::ReadAllText("$dir\app\UGSci.exe") -ne $expected) {
            throw "Assistant and Setup disagreed on the installed tree"
        }
    } finally {
        if ($child) { $child.Dispose() }
        $session.Dispose()
    }
}
