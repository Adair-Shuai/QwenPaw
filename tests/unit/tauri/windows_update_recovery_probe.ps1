param($Assistant, $Installer, $Workspace)
$ErrorActionPreference = "Stop"
$assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes($Assistant))
$form = $assembly.GetType("UGSciUpdateAssistant+UpdateForm", $true)
$methods = [Reflection.BindingFlags]"NonPublic,Static"
$wait = $form.GetMethod("WaitForSetupExit", $methods)
$revoke = $form.GetMethod("RevokeWriter", $methods)
$read = $form.GetMethod("ReadPayloadHashes", $methods)
$cleanup = $form.GetMethod("CleanupFailedTree", $methods)
$launch = $form.GetMethod("WaitForSetupLaunch", $methods)
$approval = [Threading.Tasks.TaskCompletionSource[Diagnostics.Process]]::new()
try {
    $launch.Invoke($null, @($approval.Task, [TimeSpan]::FromMilliseconds(80)))
    throw "Approval wait exceeded its budget"
} catch {
    if ($_.Exception.GetBaseException().GetType().Name -ne "SetupStillRunningException") { throw }
} finally { $approval.SetResult($null) }
$transaction = Join-Path $Workspace "install-transaction-test-guarded.json"
$guard = "$transaction.writer"
[IO.File]::WriteAllText($guard, "")

# Run the actual elevated writer's acquisition code in a separate local
# PowerShell process. No installed application, elevation, or registry access.
$source = [IO.File]::ReadAllText($Installer)
$start = $source.IndexOf('if ($DeferredCommit -and $TransactionFile.EndsWith(')
$end = $source.IndexOf('$activeLayout = Get-Content', $start)
if ($start -lt 0 -or $end -lt $start) { throw "Missing installer writer guard" }
$body = 'param($TransactionFile); $ErrorActionPreference="Stop"; $DeferredCommit=$true' +
    [Environment]::NewLine + $source.Substring($start, $end - $start) + @'
[IO.File]::WriteAllText("$TransactionFile.ready", "")
while (-not [IO.File]::Exists("$TransactionFile.finish")) { Start-Sleep -Milliseconds 20 }
'@
$writerScript = Join-Path $Workspace "writer.ps1"
[IO.File]::WriteAllText($writerScript, $body)
$worker = Start-Process -FilePath "$PSHOME\powershell.exe" -WindowStyle Hidden -PassThru -ArgumentList @(
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ('"' + $writerScript + '"'), ('"' + $transaction + '"'))
try {
    $clock = [Diagnostics.Stopwatch]::StartNew()
    while (-not [IO.File]::Exists("$transaction.ready")) {
        if ($worker.HasExited -or $clock.Elapsed.TotalSeconds -gt 10) { throw "Writer did not start" }
        Start-Sleep -Milliseconds 25
    }
    foreach ($operation in @("wait", "revoke")) {
        try {
            if ($operation -eq "wait") {
                $wait.Invoke($null, @($worker.PSObject.BaseObject, [TimeSpan]::FromMilliseconds(100)))
            } else {
                $revoke.Invoke($null, @($guard))
            }
            throw "Active writer was accepted by $operation"
        } catch {
            if ($_.Exception.GetBaseException().GetType().Name -ne "SetupStillRunningException") { throw }
        }
    }
    if ($worker.HasExited -or -not [IO.File]::Exists($guard)) { throw "Active writer disturbed" }
} finally {
    [IO.File]::WriteAllText("$transaction.finish", "")
    if (-not $worker.WaitForExit(10000)) { throw "Writer did not finish" }
}
$wait.Invoke($null, @($worker.PSObject.BaseObject, [TimeSpan]::FromSeconds(1)))
$revoke.Invoke($null, @($guard))
if ([IO.File]::Exists($guard)) { throw "Late writer could still start" }
$late = Start-Process -FilePath "$PSHOME\powershell.exe" -WindowStyle Hidden -PassThru -ArgumentList @(
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ('"' + $writerScript + '"'), ('"' + $transaction + '"'))
if (-not $late.WaitForExit(10000) -or $late.ExitCode -eq 0) { throw "Revoked writer was allowed to run" }

$bootId = $form.GetMethod("CurrentBootId", $methods).Invoke($null, @())
$legacy = Join-Path $Workspace "legacy.writer"
[IO.File]::WriteAllText($legacy, $bootId)
try {
    $revoke.Invoke($null, [object[]]@([string]$legacy))
    throw "Unconfirmed legacy writer was accepted during the same boot"
} catch {
    if ($_.Exception.GetBaseException().GetType().Name -ne "SetupStillRunningException") { throw }
}
[IO.File]::WriteAllText($legacy, [guid]::NewGuid().ToString("N"))
$revoke.Invoke($null, [object[]]@([string]$legacy))
if ([IO.File]::Exists($legacy)) { throw "Legacy recovery not available after reboot" }

$old = Join-Path $Workspace "UGSci"
$failed = "$old.failed-test"
$outside = Join-Path $Workspace "outside"
foreach ($dir in @($old, $failed, "$old\data", "$failed\data", $outside)) {
    [IO.Directory]::CreateDirectory($dir) | Out-Null
}
[IO.File]::WriteAllText("$outside\keep", "external")
New-Item -ItemType Junction -Path "$failed\link" -Target $outside | Out-Null
[IO.File]::WriteAllText("$old\data\copy", "unchanged")
[IO.File]::WriteAllText("$failed\data\copy", "unchanged")
[IO.File]::WriteAllText("$old\data\edit", "old")
[IO.File]::WriteAllText("$failed\data\edit", "user edits")
[IO.File]::WriteAllText("$failed\UGSci.exe", "shipped")
[IO.File]::WriteAllText("$failed\unknown", "user file")
$sha = [Security.Cryptography.SHA256]::Create()
try {
    $appHash = [BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes("$failed\UGSci.exe"))).Replace("-", "")
    $editHash = [BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes("$failed\data\edit"))).Replace("-", "")
} finally { $sha.Dispose() }
$manifest = Join-Path $Workspace "checksums.sha256"
[IO.File]::WriteAllLines($manifest, @("$appHash  payload/UGSci.exe", "$editHash  payload/data/edit"))
$hashes = $read.Invoke($null, [object[]]@([string]$manifest))
$saved = $cleanup.Invoke($null, [object[]]@([string]$failed, [string]$old, $hashes.PSObject.BaseObject))
if ([IO.Directory]::Exists($failed) -or -not $saved) { throw "Failed tree was not cleaned up" }
if ([IO.File]::Exists("$saved\UGSci.exe") -or [IO.File]::Exists("$saved\data\copy")) {
    throw "Redundant package or data copies survived cleanup"
}
if ([IO.File]::ReadAllText("$saved\data\edit") -ne "user edits" -or
    [IO.File]::ReadAllText("$saved\unknown") -ne "user file" -or
    [IO.File]::ReadAllText("$outside\keep") -ne "external" -or
    [IO.File]::ReadAllText("$old\data\edit") -ne "old") { throw "Recovery data changed" }
[IO.Directory]::CreateDirectory($failed) | Out-Null
[IO.File]::WriteAllText("$failed\UGSci.exe", "shipped")
$empty = $cleanup.Invoke($null, [object[]]@([string]$failed, [string]$old, $hashes.PSObject.BaseObject))
if ($empty -or [IO.Directory]::Exists($failed)) { throw "Package-only failure tree still exists" }
