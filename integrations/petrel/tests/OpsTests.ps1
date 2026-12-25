$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$root = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $env:TEMP ("PetrelOperationTests-" + [Guid]::NewGuid().ToString("N") + ".exe")
try {
    $sources = "$root\BridgeService.cs", "$root\Operations.Inputs.cs", "$PSScriptRoot\OpsTests.cs"
    & $compiler /nologo /codepage:65001 /platform:x64 /warnaserror+ /r:System.Web.Extensions.dll "/out:$exe" $sources
    if ($LASTEXITCODE) { throw "Operation test compilation failed ($LASTEXITCODE)" }
    & $exe
    if ($LASTEXITCODE) { throw "Operation tests failed ($LASTEXITCODE)" }
} finally {
    if (Test-Path -LiteralPath $exe) { Remove-Item -LiteralPath $exe }
}
