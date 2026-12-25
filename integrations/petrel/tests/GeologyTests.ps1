param(
    [string]$PetrelRoot = (Join-Path $env:ProgramFiles 'Schlumberger\Petrel 2022'),
    [string[]]$Tsv = @()
)
$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$root = Split-Path -Parent $PSScriptRoot
$public = Join-Path $PetrelRoot 'Public'
$references = Get-ChildItem -LiteralPath $public -File -Filter 'Slb.Ocean.*.dll' |
    ForEach-Object { "/reference:$($_.FullName)" }
$exe = Join-Path $env:TEMP ("PetrelGeologyTests-" + [Guid]::NewGuid().ToString("N") + ".exe")
try {
    & $compiler /nologo /utf8output /codepage:65001 /platform:x64 /warnaserror+ /r:System.Web.Extensions.dll "/out:$exe" $references "$root\*.cs" "$PSScriptRoot\GeologyTests.cs"
    if ($LASTEXITCODE) { throw "Geology test compilation failed ($LASTEXITCODE)" }
    & $exe $public $Tsv
    if ($LASTEXITCODE) { throw "Geology tests failed ($LASTEXITCODE)" }
} finally {
    if (Test-Path -LiteralPath $exe) { Remove-Item -LiteralPath $exe }
}
