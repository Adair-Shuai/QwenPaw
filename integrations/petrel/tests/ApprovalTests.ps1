$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$root = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $env:TEMP ("PetrelApprovalTests-" + [Guid]::NewGuid().ToString("N") + ".exe")
try {
    $sources = "$root\BridgeService.cs", "$root\Approval.cs", "$PSScriptRoot\ApprovalTests.cs"
    & $compiler /nologo /codepage:65001 /platform:x64 /warnaserror+ /r:System.Web.Extensions.dll "/out:$exe" $sources
    if ($LASTEXITCODE) { throw "Approval test compilation failed ($LASTEXITCODE)" }
    & $exe
    if ($LASTEXITCODE) { throw "Hidden WinForms tests failed ($LASTEXITCODE)" }
} finally {
    if (Test-Path -LiteralPath $exe) { Remove-Item -LiteralPath $exe }
}
