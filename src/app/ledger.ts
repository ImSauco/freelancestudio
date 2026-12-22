import type {MoneyItem} from "./types";
export const paid=(x:MoneyItem)=>x.paidAmount??(x.paid?x.amount:0);
export const left=(x:MoneyItem)=>Math.max(0,Math.round((x.amount-paid(x))*100)/100);
export const labels={draft:"Borrador",sent:"Pendiente",partial:"Parcial",paid:"Cobrada",overdue:"Vencida",cancelled:"Anulada"};
export function state(x:MoneyItem,day:string){
 if(x.status==="cancelled"||x.status==="draft")return x.status;
 if(x.type==="expense")return x.paid?"paid":"sent";
 if(!left(x))return "paid";
 if(x.status==="overdue"||x.dueDate&&x.dueDate<day)return "overdue";
 return paid(x)>0?"partial":"sent";
}
