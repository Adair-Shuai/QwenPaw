param($Assistant, $Workspace, $Installer)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes($Assistant))
$form = $assembly.GetType("UGSciUpdateAssistant+UpdateForm", $true)
$flags = [Reflection.BindingFlags]"NonPublic,Static"
$assess = $form.GetMethod("FindProtectedTransactionPath", $flags)
$read = $form.GetMethod("ReadTransaction", $flags)
$commit = $form.GetMethod("CommitTransaction", $flags)
$prepare = $form.GetMethod("PrepareVerifiedFullInstaller", $flags)
$state = [IO.Directory]::CreateDirectory("$Workspace\state").FullName
$parent = [IO.Directory]::CreateDirectory("$Workspace\programs").FullName
$target = [IO.Directory]::CreateDirectory("$parent\UGSci").FullName
$backup = [IO.Directory]::CreateDirectory("$parent\.ug-b-$([guid]::NewGuid().ToString('N'))").FullName
$staging = "$parent\.ug-i-$([IO.Path]::GetFileName($backup).Substring(6))"
$sourceCode = [IO.File]::ReadAllText($Installer)
$start = $sourceCode.IndexOf('if ($DeferredCommit -and $ExpectedInstallDir -and')
$end = $sourceCode.IndexOf("`n}", $start)
$targetGuard = [scriptblock]::Create($sourceCode.Substring($start, $end - $start + 2))
$installDir = $target
$ExpectedInstallDir = $target
$DeferredCommit = $true
& $targetGuard
$ExpectedInstallDir = "$target-changed"
try {
    & $targetGuard
    throw "Changed installation passed the target guard"
} catch {
    if ($_.Exception.Message -notlike "*changed after the update permission check*") { throw }
}
[IO.File]::WriteAllText("$target\UGSci.exe", "original")
[IO.File]::WriteAllText("$backup\retain", "last working version")
if ($assess.Invoke($null, @($state, $target))) { throw "Writable installation incorrectly blocked" }
$receipt = "$state\install-transaction-test.json"
$transaction = @{
    schema_version=2; stage="prepared"; install_dir=$target
    backup_dir=$backup; staging_dir=$staging
    previous_uninstall_values=@(@{name="InstallLocation"; kind="String"; value=$target})
}
$limited = [IO.Directory]::GetAccessControl($parent)
$user = [Security.Principal.WindowsIdentity]::GetCurrent().User
$deny = [Security.AccessControl.FileSystemAccessRule]::new(
    $user, [Security.AccessControl.FileSystemRights]"CreateDirectories,DeleteSubdirectoriesAndFiles",
    [Security.AccessControl.AccessControlType]::Deny)
$limited.AddAccessRule($deny)
try {
    [IO.Directory]::SetAccessControl($parent, $limited)
    $blocked = $assess.Invoke($null, @($state, $target))
    if (-not $blocked -or $blocked.Directory -ne $target -or $blocked.Journal) {
        throw "Protected installation did not offer the separate full installer"
    }
    $transaction | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 $receipt
    $existing = $assess.Invoke($null, @($state, $target))
    if ($existing.Journal -ne $receipt -or $existing.Backup -ne $backup) {
        throw "Protected transaction incorrectly offered a new installation"
    }
    if ([IO.File]::ReadAllText("$target\UGSci.exe") -ne "original" -or
        [IO.File]::ReadAllText("$backup\retain") -ne "last working version") { throw "Preflight mutated installation" }
    [IO.File]::Move($receipt, "$receipt.invalid-probe")
    $damaged = $assess.Invoke($null, @($state, $target))
    if ($damaged.Journal -ne "$receipt.invalid-probe") { throw "Isolated transaction allowed full Setup" }
    [IO.File]::Move("$receipt.invalid-probe", $receipt)
} finally {
    $limited.RemoveAccessRuleSpecific($deny)
    [IO.Directory]::SetAccessControl($parent, $limited)
}

$tx = $read.Invoke($null, @($receipt))
$lock = [IO.File]::Open("$backup\retain", "Open", "Read", "None")
try {
    $pending = $commit.Invoke($null, @($tx))
    if (-not $pending -or -not $pending.Contains($backup) -or
        [IO.File]::Exists($receipt) -or -not [IO.File]::Exists("$receipt.cleanup")) { throw "Cleanup evidence lost" }
    if ($assess.Invoke($null, @($state, $target))) { throw "Committed cleanup was treated as pending rollback" }
} finally { $lock.Dispose() }
if ([IO.File]::ReadAllText("$backup\retain") -ne "last working version") { throw "Locked backup changed" }
$next = "$state\install-transaction-next.json"
$transaction.backup_dir = [IO.Directory]::CreateDirectory("$parent\.ug-b-$([guid]::NewGuid().ToString('N'))").FullName
$transaction.staging_dir = "$parent\.ug-i-$([IO.Path]::GetFileName($transaction.backup_dir).Substring(6))"
$transaction | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 $next
$nextTx = $read.Invoke($null, @($next))
if ($commit.Invoke($null, @($nextTx)) -or [IO.File]::Exists("$next.cleanup") -or
    [IO.File]::Exists($next) -or [IO.Directory]::Exists($transaction.backup_dir)) { throw "Normal cleanup did not finish" }
$source = [IO.Directory]::CreateDirectory("$Workspace\release").FullName
[IO.Directory]::CreateDirectory("$source\payload") | Out-Null
foreach ($item in @("Setup.exe", "checksums.sha256", "version.json", "install.ps1", "payload\UGSci.exe")) {
    [IO.File]::WriteAllText("$source\$item", "signed fixture $item")
}
$archive = "$Workspace\release.zip"
[IO.Compression.ZipFile]::CreateFromDirectory($source, $archive)
$sha = [Security.Cryptography.SHA256]::Create()
try { $digest = [BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes($archive))).Replace("-", "") }
finally { $sha.Dispose() }
$report = [Action[int,string]] { param($n, $name) }
$ready = $prepare.Invoke($null, @($archive, $digest, "$Workspace\verified", $report))
if ([IO.File]::ReadAllText($ready) -ne "signed fixture Setup.exe") { throw "Incorrect installer handoff" }
[IO.File]::AppendAllText($archive, "changed after initial verification")
try {
    $prepare.Invoke($null, @($archive, $digest, "$Workspace\changed", $report))
    throw "Changed package was prepared"
} catch {
    if ($_.Exception.GetBaseException() -isnot [IO.InvalidDataException]) { throw }
}
if ([IO.Directory]::Exists("$Workspace\changed")) { throw "Unverified files were extracted" }
