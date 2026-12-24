param(
    [Parameter(Mandatory)][string]$Source,
    [Parameter(Mandatory)][string]$Workspace
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Windows.Forms

# Compile the shipping logic with isolated Windows boundaries. No process
# may escape the probe, including a fallback launcher or a recovered app.
$styleSource = Join-Path (Split-Path -Parent $Source) "windows_installer_style.cs"
$code = [IO.File]::ReadAllText($Source)
$local = [regex]'Environment\.GetFolderPath\(\s*Environment\.SpecialFolder\.LocalApplicationData\)'
$install = [regex]'FindTrustedRegisteredInstallLocation\(\) \?\? Path\.Combine\(\s*Environment\.GetFolderPath\(Environment\.SpecialFolder\.ProgramFiles\), "UGSci"\)'
if ($local.Matches($code).Count -lt 2 -or $install.Matches($code).Count -ne 1 -or
    -not $code.Contains("Process.Start(start)")) {
    throw "Cannot safely isolate the update assistant's Windows boundaries"
}
$code = $local.Replace($code, "Probe.Local")
$code = $install.Replace($code, "Probe.Target")
$code = $code.Replace("Process.Start(", "Probe.Start(")
$code = $code.Replace('Local\\UGSciDesktopPortableSetup', 'Local\\UGSciDesktopPortableSetup-' + [guid]::NewGuid().ToString("N"))
$code += @'

public static class Probe {
    public static string Local, Target, Writer;
    public static ProcessStartInfo Last;
    public static int Count;
    public static Process Start(ProcessStartInfo info) {
        Last = info;
        Count++;
        string[] writers = Directory.GetFiles(Path.Combine(Local, "UGSci", "updates"), "*.writer");
        Writer = writers.Length == 1 ? writers[0] : null;
        if (!File.Exists(info.FileName)) throw new FileNotFoundException("Missing launch target");
        throw new System.ComponentModel.Win32Exception(1223);
    }
}
'@
[IO.File]::WriteAllText("$Workspace\assistant.cs", $code, [Text.Encoding]::UTF8)
$compiler = @(
    "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe",
    "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe"
) | Where-Object { [IO.File]::Exists($_) } | Select-Object -First 1
$references = @("System", "System.Core", "System.Drawing", "System.Windows.Forms",
    "System.IO.Compression", "System.IO.Compression.FileSystem", "System.Web.Extensions") |
    ForEach-Object { "/reference:$_.dll" }
& $compiler /nologo /codepage:65001 /optimize+ /target:library "/out:$Workspace\assistant.dll" @references "$Workspace\assistant.cs" $styleSource
if ($LASTEXITCODE -ne 0) { throw "Could not compile isolated update assistant" }
$assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes("$Workspace\assistant.dll"))
$probe = $assembly.GetType("Probe", $true)
$formType = $assembly.GetType("UGSciUpdateAssistant+UpdateForm", $true)
$options = [Activator]::CreateInstance($assembly.GetType("UGSciUpdateAssistant+Options", $true), $true)
$probe::Local = [IO.Directory]::CreateDirectory("$Workspace\local").FullName
$state = "$($probe::Local)\UGSci\updates"
$parent = [IO.Directory]::CreateDirectory("$Workspace\Program Files").FullName
$target = [IO.Directory]::CreateDirectory("$parent\UGSci").FullName
$probe::Target = $target
[IO.File]::WriteAllText("$target\UGSci.exe", "original")

function Get-ProbeDigest([string]$Path) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes($Path))).Replace("-", "") }
    finally { $sha.Dispose() }
}
$package = [IO.Directory]::CreateDirectory("$Workspace\package").FullName
[IO.Directory]::CreateDirectory("$package\payload") | Out-Null
[IO.File]::WriteAllText("$package\version.json", '{"setup_writer_protocol":1,"setup_health_protocol":1}')
[IO.File]::WriteAllText("$package\Setup.exe", "inert Setup fixture")
[IO.File]::WriteAllText("$package\install.ps1", "# inert fixture")
[IO.File]::WriteAllText("$package\payload\UGSci.exe", "replacement")
$checksums = foreach ($name in @("version.json", "Setup.exe", "install.ps1", "payload/UGSci.exe")) {
    (Get-ProbeDigest "$package\$name") + "  " + $name
}
[IO.File]::WriteAllLines("$package\checksums.sha256", [string[]]$checksums)
$options.PackagePath = "$Workspace\release.zip"
[IO.Compression.ZipFile]::CreateFromDirectory($package, $options.PackagePath)
$options.ExpectedSha256 = Get-ProbeDigest $options.PackagePath
$options.TargetVersion = "999.999.987-test-fixture"
$options.ParentPid = [int]::MaxValue  # Simulate a parent that has exited.
$options.ReadyFile = "$Workspace\assistant.ready"

function Wait-UpdateStop([int]$Starts) {
    $clock = [Diagnostics.Stopwatch]::StartNew()
    do {
        [Windows.Forms.Application]::DoEvents()
        if ($close.Enabled) { break }
        if ($clock.Elapsed.TotalSeconds -gt 10) { throw "Automatic handoff did not finish" }
        Start-Sleep -Milliseconds 10
    } while ($true)
    $journal = [IO.File]::ReadAllText("$state\update-journal.json") | ConvertFrom-Json
    if ($form.ResultCode -eq 0 -or $form.Controls["continueInstall"] -or $probe::Count -ne $Starts) {
        throw "Expected $Starts direct launches, saw $($probe::Count) at $($journal.stage): $($journal.error)"
    }
    if ([IO.Directory]::GetFiles($state, "install-transaction-*").Length -ne 0 -or
        [IO.File]::ReadAllText("$target\UGSci.exe") -ne "original") {
        throw "Cancellation left transaction files or changed the old installation"
    }
    return $journal
}

# Deny new sibling directories in this temporary Program Files analogue.
# The real permission preflight must choose the protected installation path.
$acl = [IO.Directory]::GetAccessControl($parent)
$deny = [Security.AccessControl.FileSystemAccessRule]::new(
    [Security.Principal.WindowsIdentity]::GetCurrent().User,
    [Security.AccessControl.FileSystemRights]"CreateDirectories,DeleteSubdirectoriesAndFiles",
    [Security.AccessControl.AccessControlType]::Deny)
$acl.AddAccessRule($deny)
try {
    [IO.Directory]::SetAccessControl($parent, $acl)
    $form = [Activator]::CreateInstance($formType, [object[]]@($options))
    try {
        $close = $formType.GetField("closeButton", [Reflection.BindingFlags]"NonPublic,Instance").GetValue($form)
        $form.StartPosition = "Manual"
        $form.Location = [Drawing.Point]::new(-10000, -10000)
        $form.ShowInTaskbar = $false
        $form.Opacity = 0
        $form.Show()  # Shown runs the normal handoff. No user action yet.
        $previous = $null
        foreach ($attempt in 1, 2) {
            $journal = Wait-UpdateStop $attempt
            $launch = $probe::Last
            $id = [IO.Path]::GetFileName($launch.WorkingDirectory)
            $transaction = "$state\install-transaction-$id-health-guarded.json"
            $expected = '--silent --deferred-commit --transaction-file "' + $transaction +
                '" --expected-install-dir "' + $target + '"'
            if (-not [IO.File]::Exists($options.ReadyFile) -or $id -cnotmatch '^[a-f0-9]{32}$' -or
                $id -eq $previous -or $probe::Writer -ne "$transaction.writer" -or
                $launch.FileName -ne "$($probe::Local)\UGSci\u\$id\Setup.exe" -or
                $launch.Arguments -cne $expected -or $launch.Verb -ne "runas" -or
                -not $launch.UseShellExecute -or [IO.Directory]::Exists($launch.WorkingDirectory)) {
                throw "Incorrect automatic launch, transaction identity or staging cleanup"
            }
            $previous = $id
            $retry = $form.Controls["retryUpdate"]
            if (-not $retry.CanSelect) { throw "No usable retry after cancelling Windows approval" }
            if ($attempt -eq 2) { [IO.File]::AppendAllText($options.PackagePath, "changed after approval") }
            $retry.PerformClick()
        }
        $rejected = Wait-UpdateStop 2
        if ($rejected.stage -ne "failed" -or $rejected.error -notmatch "SHA-256") {
            throw "Digest mismatch failed to stop a third launch"
        }
    } finally { $form.Dispose() }
} finally {
    $acl.RemoveAccessRuleSpecific($deny)
    [IO.Directory]::SetAccessControl($parent, $acl)
}
