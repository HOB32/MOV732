# Build a fresh native client and only export it after Authenticode verification.
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidatePattern('^[a-fA-F0-9]{40}$')]
    [string] $Thumbprint,
    [ValidateSet('CurrentUser', 'LocalMachine')]
    [string] $Store = 'CurrentUser',
    [switch] $VerifyOnly
)
$ErrorActionPreference = 'Stop'
$destination = Join-Path $PSScriptRoot '..\WeeMovies-Windows.exe'

function Confirm-WeeMoviesSignature([string] $Path) {
    $signature = Get-AuthenticodeSignature -LiteralPath $Path
    if ($signature.Status -ne 'Valid' -or $signature.SignatureType -ne 'Authenticode') {
        throw "Release blocked. Expected valid Authenticode signature, got $($signature.Status)."
    }
    if ($signature.SignerCertificate.Thumbprint -ne $Thumbprint) {
        throw 'Release blocked. Signer does not match the selected publisher certificate.'
    }
    if (!$signature.TimeStamperCertificate) {
        throw 'Release blocked. The signature needs a trusted timestamp.'
    }
}

if (!$VerifyOnly) {
    $certificate = Get-ChildItem -Path "Cert:\$Store\My" -CodeSigningCert |
        Where-Object { $_.Thumbprint -eq $Thumbprint }
    if (!$certificate -or !$certificate.HasPrivateKey -or
        $certificate.Subject -eq $certificate.Issuer -or !$certificate.Verify()) {
        throw 'A trusted code-signing certificate with an accessible private key is required.'
    }
    $tool = (Get-Command signtool.exe -CommandType Application -ErrorAction SilentlyContinue |
        Select-Object -First 1).Source
    if (!$tool) {
        $tool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\signtool.exe" -ErrorAction SilentlyContinue |
            Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
    }
    if (!$tool) { throw 'Install Windows SDK Signing Tools before building a release.' }
    $folder = Join-Path $PSScriptRoot ('bin\sign-' + [guid]::NewGuid().ToString('N'))
    $file = Join-Path $folder 'WeeMovies.exe'
    dotnet publish (Join-Path $PSScriptRoot 'WeeMovies.csproj') -c Release -o $folder
    if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $file)) { throw 'Build failed.' }
    $scope = @()
    if ($Store -eq 'LocalMachine') { $scope = @('/sm') }
    & $tool sign @scope /s My /sha1 $Thumbprint /fd SHA256 /tr 'http://timestamp.digicert.com' /td SHA256 /d 'WeeMovies' $file
    if ($LASTEXITCODE -ne 0) { throw 'Signing or timestamping failed.' }
    & $tool verify /pa /all /tw $file
    if ($LASTEXITCODE -ne 0) { throw 'SignTool verification failed.' }
    Confirm-WeeMoviesSignature $file
    Copy-Item -LiteralPath $file -Destination $destination -Force
}
Confirm-WeeMoviesSignature $destination
Get-FileHash -LiteralPath $destination -Algorithm SHA256
