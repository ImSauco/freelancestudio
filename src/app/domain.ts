export function invoiceTotal(base:number,tax:number,withholding:number){
  if (![base,tax,withholding].every(Number.isFinite) || base < 0) throw new Error("Valores de factura no válidos");
  return Math.round(base*(1+tax/100-withholding/100)*100)/100;
}

export function effectiveRate(income:number,seconds:number){
  return seconds>0 ? income/(seconds/3600) : 0;
}

export function percentage(value:number,total:number){
  return total>0 ? Math.min(100,Math.max(0,value/total*100)) : 0;
}
