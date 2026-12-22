import { escapeHtml } from "../business";
import type { MoneyItem, Profile } from "../types";
import { moneyFormatter } from "../format";
export function invoiceHtml(x: MoneyItem, p: Profile, preview = false, currency = "EUR") {
  const lines = x.lines?.length
    ? x.lines
    : [
        {
          id: "legacy",
          description: x.concept,
          quantity: 1,
          unitPrice: x.amount / (1 + (x.tax || 0) / 100 - (x.withholding || 0) / 100),
        },
      ];
  const subtotal = lines.reduce((a, l) => a + l.quantity * l.unitPrice, 0),
    discountAmount = (subtotal * ((x.discount || 0) + (x.personalDiscount || 0))) / 100,
    base = subtotal - discountAmount;
  const color = (value: string | undefined, fallback: string) =>
      /^#[0-9a-f]{6}$/i.test(value || "") ? value! : fallback,
    primary = color(x.primaryColor, "#6556c9"),
    accent = color(x.accentColor, "#ed5a45");
  const logo = x.issuerLogo || p.logo,
    safeLogo = logo?.startsWith("data:image/") ? logo : undefined,
    format = (value: number) => moneyFormatter(currency)(value, x.currency),
    multiline = (value: unknown) => escapeHtml(value).replace(/\n/g, "<br>");
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escapeHtml(x.number || "Factura")}</title><style>body{font-family:Arial;color:#173449;padding:60px;max-width:750px;margin:auto}header{display:flex;justify-content:space-between;border-bottom:4px solid ${primary};padding-bottom:25px}h1,h2,h4{color:${accent}}h1{font-size:42px}small{color:#68757c}.meta{display:flex;justify-content:space-between;margin:40px 0}.line{display:grid;grid-template-columns:1fr 70px 100px 100px;gap:10px;padding:14px 0;border-bottom:1px solid #ddd}.line>*:not(:first-child){text-align:right}.line:first-of-type{background:${primary};color:white;padding:12px}.totals{margin:25px 0 0 auto;width:300px}.totals p{display:flex;justify-content:space-between}.total{font-size:24px;font-weight:bold;color:${primary}}button{padding:10px 15px;display:${preview ? "none" : "inline-block"}}body{overflow-wrap:anywhere}@media screen and (max-width:620px){body{padding:14px;font-size:12px}.line{grid-template-columns:1fr 36px 64px 64px;gap:4px}h1{font-size:24px}.meta{display:block}.totals{max-width:100%}}@media print{button{display:none}}</style></head><body><header><div><h2>${escapeHtml(x.issuerBusiness || p.business)}</h2><small>${escapeHtml(x.issuerName || p.name)}</small><p>${escapeHtml(x.issuerTaxId || p.taxId || "")}</p><small>${multiline(x.issuerAddress || p.address || "")}</small></div>${safeLogo ? `<img alt="Logotipo" src="${escapeHtml(safeLogo)}" style="width:80px;height:80px;object-fit:contain">` : ""}</header><div class="meta"><div><h1>${escapeHtml(x.invoiceTitle || "Factura")}</h1><b>${escapeHtml(x.number || "Sin número")}</b></div><div><p>Fecha: ${escapeHtml(x.date)}</p><p>Vencimiento: ${escapeHtml(x.dueDate || "—")}</p><p>Cliente: <b>${escapeHtml(x.client || "—")}</b></p><small>${escapeHtml(x.clientTaxId || "")}<br>${multiline(x.clientAddress || "")}</small></div></div><div class="line"><b>Descripción</b><b>Cant.</b><b>Precio</b><b>Total</b></div>${lines.map((l) => `<div class="line"><span>${escapeHtml(l.description)}</span><span>${escapeHtml(l.quantity)}</span><span>${format(l.unitPrice)}</span><b>${format(l.quantity * l.unitPrice)}</b></div>`).join("")}<div class="totals"><p><span>Subtotal</span><b>${format(subtotal)}</b></p>${x.discount ? `<p><span>Descuento ${escapeHtml(x.discount)}%</span><b>-${format((subtotal * x.discount) / 100)}</b></p>` : ""}${x.personalDiscount ? `<p><span>Descuento personal ${escapeHtml(x.personalDiscount)}%</span><b>-${format((subtotal * x.personalDiscount) / 100)}</b></p>` : ""}<p><span>Base imponible</span><b>${format(base)}</b></p>${x.withholding ? `<p><span>IRPF ${escapeHtml(x.withholding)}%</span><b>-${format((base * x.withholding) / 100)}</b></p>` : ""}<p><span>IVA ${escapeHtml(x.tax || 0)}%</span><b>${format((base * (x.tax || 0)) / 100)}</b></p><p class="total"><span>Total</span><span>${format(x.amount)}</span></p></div>${x.notes ? `<h4>Notas</h4><p>${multiline(x.notes)}</p>` : ""}<button onclick="print()">Imprimir / Guardar PDF</button></body></html>`;
  return x.status === "draft"
    ? html.replace("<body>",'<body><p style="font-weight:bold;text-align:center">BORRADOR · SIN VALIDEZ FISCAL</p>')
    : html;
}
