const { X509Certificate } = require("node:crypto");

function inspectCertificate(bytes, now = Date.now()) {
  if (!(bytes instanceof Uint8Array) || bytes.length > 65536 || !bytes.length) throw Error("invalid");
  const buffer = Buffer.from(bytes);
  const text = buffer.toString("ascii").trim();
  if (text.startsWith("-----BEGIN CERTIFICATE-----") &&
      !/^-----BEGIN CERTIFICATE-----[A-Za-z0-9+/=\r\n]+-----END CERTIFICATE-----$/.test(text))
    throw Error("invalid");
  const cert = new X509Certificate(buffer);
  if (!text.startsWith("-----BEGIN CERTIFICATE-----") && !buffer.equals(cert.raw)) throw Error("invalid");
  const from = Date.parse(cert.validFrom), until = Date.parse(cert.validTo);
  if (!Number.isFinite(from) || !Number.isFinite(until)) throw Error("invalid");
  return {subject:cert.subject,issuer:cert.issuer,from,until,ca:cert.ca,
    state:now < from ? "future" : now > until ? "expired" : "current"};
}
function installed() {
  if (process.platform !== "win32") throw Error("Solo disponible en Windows");
  const {execFile} = require("node:child_process");
  const script = [
    "$ErrorActionPreference='Stop'",
    "$certs = @(Get-ChildItem Cert:\\CurrentUser\\My | Where-Object { $_.HasPrivateKey -and -not $_.Archived } | ForEach-Object { [Convert]::ToBase64String($_.RawData) })",
    "ConvertTo-Json -Compress -InputObject $certs",
  ].join("; ");
  const exe = require("node:path").join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe");
  return new Promise((resolve,reject) => {
    execFile(exe,["-NoProfile","-NonInteractive","-Command",script],
      {windowsHide:true,timeout:15000,maxBuffer:4194304},(error,out) => {
        if (error) return reject(error);
        try {
          resolve(JSON.parse(out).map(encoded=>inspectCertificate(Buffer.from(encoded,"base64")))
            .filter(info=>!info.ca));
        } catch (e) {reject(e);}
      });
  });
}
module.exports = {inspectCertificate,installed};
