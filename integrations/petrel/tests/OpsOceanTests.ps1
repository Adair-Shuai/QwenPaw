param([string]$PetrelRoot = (Join-Path $env:ProgramFiles 'Schlumberger\Petrel 2022'))
$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$root = Split-Path -Parent $PSScriptRoot
$public = Join-Path $PetrelRoot 'Public'
$references = Get-ChildItem -LiteralPath $public -File -Filter 'Slb.Ocean.*.dll' |
    ForEach-Object { "/reference:$($_.FullName)" }
$exe = Join-Path $env:TEMP ("PetrelOceanTests-" + [Guid]::NewGuid().ToString("N") + ".exe")
try {
    & $compiler /nologo /codepage:65001 /platform:x64 /warnaserror+ /r:System.Web.Extensions.dll "/out:$exe" $references "$root\*.cs" "$PSScriptRoot\OpsOceanTests.cs" "$PSScriptRoot\CommandChecks.cs"
    if ($LASTEXITCODE) { throw "Ocean test compilation failed ($LASTEXITCODE)" }
    & $exe $public
    if ($LASTEXITCODE) { throw "Ocean offline tests failed ($LASTEXITCODE)" }
} finally {
    if (Test-Path -LiteralPath $exe) { Remove-Item -LiteralPath $exe }
}
