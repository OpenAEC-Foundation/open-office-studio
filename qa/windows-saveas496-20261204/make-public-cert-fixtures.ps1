# Pure parser fixtures. No certificate-store operation, private-key export or trust alteration.
param([Parameter(Mandatory)][string]$OutputPath)
$ErrorActionPreference='Stop'
$subjects=@(
 @{name='exact-holder';subject='CN=Impertio Studio B.V., O=Impertio Studio B.V.';accept=$true},
 @{name='quoted-OU-only-target-O';subject='CN=Impertio Studio B.V., O=Another organization, OU="memo, O=Impertio Studio B.V., trailing"';accept=$false},
 @{name='duplicate-conflicting-O';subject='CN=Impertio Studio B.V., O=Impertio Studio B.V., O=Another organization';accept=$false},
 @{name='duplicate-conflicting-CN';subject='CN=Impertio Studio B.V., O=Impertio Studio B.V., CN=Another signer';accept=$false},
 @{name='duplicate-identical-O';subject='CN=Impertio Studio B.V., O=Impertio Studio B.V., O=Impertio Studio B.V.';accept=$false}
)
$key=[Security.Cryptography.RSA]::Create(2048);$certs=@()
try{
 foreach($s in $subjects){
  $dn=[Security.Cryptography.X509Certificates.X500DistinguishedName]::new($s.subject)
  $request=[Security.Cryptography.X509Certificates.CertificateRequest]::new($dn,$key,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)
  $cert=$request.CreateSelfSigned([DateTimeOffset]::UtcNow.AddDays(-1),[DateTimeOffset]::UtcNow.AddDays(1))
  try{$der=$cert.Export([Security.Cryptography.X509Certificates.X509ContentType]::Cert);$certs+=@{name=$s.name;inputSubject=$s.subject;displaySubject=$cert.Subject;expectedAccept=$s.accept;derBase64=[Convert]::ToBase64String($der)}}finally{$cert.Dispose()}
 }
}finally{$key.Dispose()}
@{scope='Synthetic public DER fixtures for X.500 parser only. Not Authenticode/Windows trust/native evidence. Ephemeral key disposed; no store/private-key file.';cases=$certs}|ConvertTo-Json -Depth 10|Set-Content -LiteralPath $OutputPath -Encoding utf8
