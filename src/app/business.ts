export type StockProduct = { id:string; name:string; stock:number; unlimited:boolean };
export type StockLine = { productId?:string; quantity:number };

export function nextInvoiceNumber(items:{type:string;number?:string}[],year:number,counter=0,prefix=""){
  const pattern=new RegExp(`^(?:[A-Z]+-)?${year}-(\\d+)$`,`i`);
  const highest=items.reduce((max,item)=>{if(item.type!=="invoice")return max;const match=item.number?.match(pattern);return match?Math.max(max,Number(match[1])):max},0);
  const cleanPrefix=prefix.trim().toUpperCase().replace(/[^A-Z0-9_-]/g,"").replace(/-+$/,"");
  return `${cleanPrefix?`${cleanPrefix}-`:""}${year}-${String(Math.max(highest,counter)+1).padStart(3,"0")}`;
}

export function invoiceSequence(number:string|undefined,year:number){
  const match=number?.match(new RegExp(`^(?:[A-Z0-9_-]+-)?${year}-(\\d+)$`,`i`));
  return match?Number(match[1]):0;
}

export function requestedStock(lines:StockLine[]=[]){
  const requested=new Map<string,number>();
  lines.forEach(line=>{if(line.productId)requested.set(line.productId,(requested.get(line.productId)||0)+line.quantity)});
  return requested;
}

export function insufficientProduct<T extends StockProduct>(products:T[],lines:StockLine[]=[]){
  const requested=requestedStock(lines);
  return products.find(product=>!product.unlimited&&(requested.get(product.id)||0)>product.stock);
}

export function applyStock<T extends StockProduct>(products:T[],lines:StockLine[]=[],direction:-1|1){
  const quantities=requestedStock(lines);
  return products.map(product=>product.unlimited?product:{...product,stock:Math.max(0,product.stock+direction*(quantities.get(product.id)||0))});
}

export function escapeHtml(value:unknown){
  return String(value??"").replace(/[&<>'"]/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[char]!));
}

export function parseCsv(text:string){
  const rows:string[][]=[];let row:string[]=[],cell="",quoted=false;
  for(let i=0;i<text.length;i++){const char=text[i];if(char==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++}else quoted=!quoted}else if(char===','&&!quoted){row.push(cell);cell=""}else if((char==='\n'||char==='\r')&&!quoted){if(char==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(Boolean))rows.push(row);row=[];cell=""}else cell+=char}
  row.push(cell);if(row.some(Boolean))rows.push(row);return rows;
}

export function parseSpanishNumber(value:string){
  const clean=value.replace(/[^\d,.-]/g,"").replace(/\.(?=\d{3}(?:\D|$))/g,"").replace(",",".");
  const parsed=Number(clean);return Number.isFinite(parsed)?parsed:0;
}

export async function sha256(value:string){
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,"0")).join("");
}

export function nextRecurringDate(date:string,frequency:"monthly"|"quarterly"|"yearly"){
  const next=new Date(`${date}T12:00:00`);next.setMonth(next.getMonth()+(frequency==="monthly"?1:frequency==="quarterly"?3:12));return next.toISOString().slice(0,10);
}
