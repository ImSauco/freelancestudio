$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$payload = [Console]::In.ReadToEnd() | ConvertFrom-Json
if ($payload.thumb -notmatch '^[A-Fa-f0-9]{40}$') { throw 'Certificado incorrecto' }
$certificate = Get-Item -LiteralPath ("Cert:\CurrentUser\My\" + $payload.thumb)
if (!$certificate.HasPrivateKey -or !$certificate.Verify() -or $certificate.NotAfter -le (Get-Date) -or $certificate.NotBefore -gt (Get-Date)) {
  throw 'Certificado no verificable'
}
Add-Type -AssemblyName System.Net.Http
$handler = [System.Net.Http.HttpClientHandler]::new()
$handler.AllowAutoRedirect = $false
$handler.ClientCertificateOptions = [System.Net.Http.ClientCertificateOption]::Manual
$null = $handler.ClientCertificates.Add($certificate)
$client = [System.Net.Http.HttpClient]::new($handler)
try {
  $client.Timeout = [TimeSpan]::FromSeconds(30)
  $client.MaxResponseContentBufferSize = 2097152
  $client.DefaultRequestHeaders.Add('SOAPAction','""')
  $content = [System.Net.Http.ByteArrayContent]::new([Convert]::FromBase64String($payload.body))
  $content.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse('text/xml; charset=utf-8')
  $result = $client.PostAsync('https://prewww1.aeat.es/wlpl/TIKE-CONT/ws/SistemaFacturacion/VerifactuSOAP', $content).GetAwaiter().GetResult()
  if (!$result.IsSuccessStatusCode) { throw ('HTTP ' + [int]$result.StatusCode) }
  [Console]::Write($result.Content.ReadAsStringAsync().GetAwaiter().GetResult())
} finally {
  $client.Dispose()
}
