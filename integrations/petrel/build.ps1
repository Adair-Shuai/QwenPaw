[CmdletBinding()]
param(
    [string]$PetrelRoot = (Join-Path $env:ProgramFiles 'Schlumberger\Petrel 2022'),
    [switch]$CompileOnly
)

# Local development build only. There is no install or registration action.
$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$packager = Join-Path $PetrelRoot 'PluginPackager.exe'
$petrel = Join-Path $PetrelRoot 'Petrel.exe'
$public = Join-Path $PetrelRoot 'Public'
$version = (Get-Item -LiteralPath (Join-Path $public 'Slb.Ocean.Petrel.dll')).VersionInfo
if ($version.FileMajorPart -ne 22 -or $version.FileMinorPart -ne 2) {
    throw "This source targets Ocean 2022.2. Found $($version.FileVersion) at $public"
}

$references = @('Core','Basics','Data','Geometry','Petrel','Petrel.Configuration',
    'Petrel.Modeling','Petrel.Well','Petrel.ReservoirEngineering','Petrel.Seismic',
    'Petrel.DomainObject.FrameworkModeling','Units','Coordinates') |
    ForEach-Object { "/reference:$public\Slb.Ocean.$_.dll" }
$sourceFiles = Get-ChildItem -LiteralPath $PSScriptRoot -File -Filter '*.cs' |
    Sort-Object Name | Select-Object -ExpandProperty FullName
$build = Join-Path $PSScriptRoot 'build'
# PluginPackager packages everything in the assembly directory. Always stage
# in a new directory and verify both the ZIP entries and the DLL contents.
New-Item -ItemType Directory -Path $build -Force | Out-Null
# Petrel's .NET Framework loader can reject redirected Documents paths.
# Compile our own sources into a fresh local temp directory without changing
# the host's loading policy or writing to the Petrel installation.
$run = Join-Path ([IO.Path]::GetTempPath()) ('UGSci-Petrel-' + [Guid]::NewGuid().ToString('N'))
$staging = Join-Path $run 'staging'
New-Item -ItemType Directory -Path $staging | Out-Null
$dllName = 'UGSci.PetrelBridge.dll'
$dll = Join-Path $staging $dllName
$package = Join-Path $run 'UGSci.PetrelBridge.pip'
& $compiler /nologo /codepage:65001 /optimize+ /platform:x64 /target:library /warnaserror+ /r:System.Web.Extensions.dll "/out:$dll" $references $sourceFiles
if ($LASTEXITCODE) { throw "Ocean bridge compilation failed ($LASTEXITCODE)" }
if ($CompileOnly) { Write-Output $dll; return }

& $packager /p $dll $package $petrel
if ($LASTEXITCODE) { throw "PluginPackager failed ($LASTEXITCODE)" }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($package)
try {
    $manifest = 'UGSci.PetrelBridge_Manifest.xml'
    $expected = @('Plugin.xml', $manifest, $dllName)
    if ($zip.Entries.Count -ne 3 -or (Compare-Object -CaseSensitive $expected $zip.Entries.FullName)) {
        throw 'Unexpected files in PIP'
    }
    foreach ($name in @('Plugin.xml', $manifest)) {
        $reader = New-Object System.IO.StreamReader($zip.GetEntry($name).Open())
        try { [xml]$document = $reader.ReadToEnd() } finally { $reader.Dispose() }
        if ($name -eq 'Plugin.xml') {
            $plugin = $document.InstalledPlugins.Plugin
            if ($plugin.PluginId -ne '://UGSci.PetrelBridge/1.5.1.0' -or
                $plugin.AppVersion -ne '2022.2' -or $plugin.StartMode -ne 'Startup' -or
                $plugin.PluginTypeName -notlike 'UGSci.PetrelBridge.BridgePlugin, UGSci.PetrelBridge,*' -or
                $plugin.Modules.Module.TypeName -notlike 'UGSci.PetrelBridge.BridgeModule, UGSci.PetrelBridge,*') {
                throw 'PIP plugin registration mismatch'
            }
        } elseif ($document.Deployment.Files.File.Name -ne $dllName) {
            throw 'PIP deployment manifest mismatch'
        }
    }
    $stream = $zip.GetEntry($dllName).Open()
    try { $hash = Get-FileHash -InputStream $stream -Algorithm SHA256 } finally { $stream.Dispose() }
    if ($hash.Hash -ne (Get-FileHash -LiteralPath $dll -Algorithm SHA256).Hash) {
        throw 'PIP binary differs from compiled DLL'
    }
} finally { $zip.Dispose() }
Copy-Item -LiteralPath $package -Destination $build -Force
Get-FileHash -LiteralPath (Join-Path $build 'UGSci.PetrelBridge.pip') -Algorithm SHA256 | Format-List
