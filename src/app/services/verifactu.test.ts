import { it, expect } from "vitest";
import { appendTrial, fiscalHash, prepareInvoice, trialXml } from "./verifactu";
import type { MoneyItem } from "../types";

// AEAT, especificaciones de huella, ejemplos de alta inicial, alta posterior y anulación.
it("reproduce las tres huellas de referencia de la AEAT",async () => {
  const input = {nif:"89890001K",number:"12345678/G33",date:"01-01-2024",
    amounts:{vat:"12.35",total:"123.45"},time:"2024-01-01T19:20:30+01:00",previous:""};
  const first = await fiscalHash(input);
  expect(first).toBe("3C464DAF61ACB827C65FDA19F352A4E3BDC2C640E9E9FC4CC058073F38F12F60");
  const second = {...input,number:"12345679/G34",time:"2024-01-01T19:20:35+01:00",previous:first};
  const next = await fiscalHash(second);
  expect(next).toBe("F7B94CFD8924EDFF273501B01EE5153E4CE8F259766F88CF6ACB8935802A2B97");
  expect(await fiscalHash({...second,time:"2024-01-01T19:20:40+01:00",previous:next,amounts:undefined}))
    .toBe("177547C0D57AC74748561D054A9CEC14B4C4EA23D1BEFD6F2E69E3A388F90C68");
});

const invoice:MoneyItem = {
  id:"a",type:"invoice",issuerTaxId:"89890001K",issuerName:"Ana & Luis",
  client:"Cliente",clientTaxId:"12345678Z",concept:"A < B",paid:false,
  number:"F1",date:"2026-03-15",tax:21,currency:"EUR",amount:121,
  lines:[{id:"1",description:"Servicio",quantity:1,unitPrice:100}],
};
it("exporta una cadena de alta y anulación y escapa los valores",async () => {
  const first = await appendTrial([],invoice);
  const both = await appendTrial(first,invoice,true);
  const xml = await trialXml(both);
  expect(xml).toContain("Ana &amp; Luis");
  expect(xml).toContain("A &lt; B");
  expect(xml).toContain("<i:RegistroAnulacion>");
  expect(xml).toContain("<i:ImporteTotal>121.00");
  expect(both[1].previous).toBe(first[0].hash);
  await expect(appendTrial(first,invoice)).rejects.toThrow();
  await expect(appendTrial(both,invoice,true)).rejects.toThrow();
  await expect(appendTrial([],invoice,true)).rejects.toThrow();
  await expect(trialXml([{...first[0],hash:"wrong"}])).rejects.toThrow();
});
it("impide simular datos incompatibles",() => {
  for (const patch of [{date:"2026-02-31"},{amount:100},{currency:"USD"},{withholding:15},
    {tax:0},{issuerTaxId:""},{clientTaxId:"xyz"},{lines:[]}])
    expect(() => prepareInvoice({...invoice,...patch})).toThrow();
});
