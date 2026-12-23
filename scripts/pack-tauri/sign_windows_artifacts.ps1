# Sign the final PE bytes before creating any enclosing archive or digest.
# The certificate is selected explicitly. Never choose an arbitrary local key.
param(
  [Parameter(Mandatory = $true)] [string[]]$Paths,
  [switch]$VerifyOnly
)
$ErrorActionPreference = "Stop"
$thumbprint = ([string]$env:UGSCI_WINDOWS_SIGNING_THUMBPRINT).Trim()
if (-not $thumbprint) {
  if ($env:QWENPAW_REQUIRE_PLATFORM_SIGNING -match '^(1|true|yes)$') {
    throw "Windows signing required but UGSCI_WINDOWS_SIGNING_THUMBPRINT is missing"
  }
  Write-Warning "Windows Authenticode is not configured. This development build has no verified publisher."
  return
}
if ($thumbprint -notmatch '^[0-9a-fA-F]{40}$') {
  throw "Invalid UGSCI_WINDOWS_SIGNING_THUMBPRINT"
}

$sdk = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
$tool = Get-ChildItem -Path "$sdk\*\x64\signtool.exe" -File |
  Sort-Object { [version]$_.Directory.Parent.Name } -Descending |
  Select-Object -First 1 -ExpandProperty FullName
if (-not $tool) { throw "Install the Windows SDK x64 SignTool to verify Windows packages" }
if (-not $VerifyOnly) {
  $cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert |
    Where-Object { $_.Thumbprint -eq $thumbprint -and $_.HasPrivateKey }
  if (-not $cert) { throw "The selected code signing certificate is unavailable in CurrentUser\My" }
}

foreach ($file in $Paths) {
  $path = (Resolve-Path -LiteralPath $file -ErrorAction Stop).ProviderPath
  if (-not $VerifyOnly) {
    & $tool sign /s My /sha1 $thumbprint /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 $path
    if ($LASTEXITCODE -ne 0) { throw "Authenticode signing failed for $path" }
  }
  & $tool verify /pa /all /tw $path
  if ($LASTEXITCODE -ne 0) { throw "Authenticode verification failed for $path" }
  $signature = Get-AuthenticodeSignature -LiteralPath $path
  if ($signature.Status -ne "Valid" -or $signature.SignerCertificate.Thumbprint -ne $thumbprint -or
      -not $signature.TimeStamperCertificate) {
    throw "Invalid Authenticode publisher or timestamp for $path"
  }
}
