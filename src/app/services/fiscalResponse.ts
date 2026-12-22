const states = {Correcto:"Aceptado",AceptadoConErrores:"Aceptado con errores",Incorrecto:"Rechazado"};
function child(element:Element,name:string) {
  return Array.from(element.children).find(node => node.localName === name);
}
function value(element:Element,name:string) {
  return child(element,name)?.textContent?.trim() || "";
}

export function readFiscalResponse(xml:string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error("XML no admitido.");
  const document = new DOMParser().parseFromString(xml,"application/xml");
  if (document.querySelector("parsererror")) throw Error("El archivo XML está incompleto o no es válido.");
  const root = document.documentElement;
  const response = root.localName === "Envelope" ? child(root,"Body")?.firstElementChild : root;
  if (response?.localName === "Fault") throw Error("Error SOAP · " + (value(response,"faultstring") || "Solicitud rechazada"));
  if (!response || !["Correcto","ParcialmenteCorrecto","Incorrecto"].includes(value(response,"EstadoEnvio")))
    throw Error("No se reconoce la respuesta de facturación.");
  const lines = Array.from(response.children).filter(row => row.localName === "RespuestaLinea");
  if (!lines.length || lines.length > 1000) throw Error("No hay un lote de respuestas válido.");
  return lines.map(row => {
    const id = child(row,"IDFactura"), operation = child(row,"Operacion");
    const state = value(row,"EstadoRegistro");
    const number = id && (value(id,"NumSerieFactura") || value(id,"NumSerieFacturaAnulada"));
    const action = operation && value(operation,"TipoOperacion");
    if (!number || !Object.hasOwn(states,state) || (action !== "Alta" && action !== "Anulacion"))
      throw Error("Hay registros sin identificar o con un estado desconocido.");
    return {number,action:action === "Alta" ? "Alta" : "Anulación",status:states[state as keyof typeof states],
      error:[value(row,"CodigoErrorRegistro"),value(row,"DescripcionErrorRegistro")].filter(Boolean).join(" · ")};
  });
}
