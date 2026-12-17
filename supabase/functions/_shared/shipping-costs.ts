export function normalizeShippingCost(value:unknown):number{
 if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>999999999999.99)throw new Error('Introduce un costo real válido, mayor o igual a cero.');
 return Math.round((value+Number.EPSILON)*100)/100;
}
export function shippingQuoteCostMxn(rate:{total_amount:number;currency:string;raw_summary?:Record<string,unknown>},usdMxn:number){
 const currency=rate.currency.toUpperCase();
 if(currency==='MXN')return normalizeShippingCost(Number(rate.total_amount));
 if(currency!=='USD'||!Number.isFinite(usdMxn)||usdMxn<=0)throw new Error('No se pudo convertir el costo a MXN.');
 const raw=rate.raw_summary??{};
 const carrier=Number(raw.fedexTotalAmount??rate.total_amount);
 const packaging=Math.max(Number(raw.finalPackagingMaterialCost)||0,Number(raw.finalPackagingMaterialCostPendingMxn)||0);
 return normalizeShippingCost(carrier*usdMxn+packaging);
}
export async function fetchShippingUsdMxn(){
 const response=await fetch('https://api.frankfurter.dev/v2/rate/USD/MXN',{signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw new Error('No se pudo consultar el tipo de cambio para guardar el costo en MXN.');
 const data=await response.json();
 if(!Number.isFinite(data.rate)||data.rate<=0||typeof data.date!=='string')throw new Error('Tipo de cambio no válido.');
 return {rate:data.rate as number,date:data.date as string,source:'Frankfurter'};
}
export function normalizeShippingCostFilters(body:Record<string,unknown>){
 const currency=typeof body.currency==='string'?body.currency.trim().toUpperCase():'MXN';
 if(!/^[A-Z]{3}$/.test(currency))throw new Error('Selecciona una moneda válida.');
 const date=(value:unknown)=>{
  if(value===null||value===undefined||value==='')return null;
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new Error('Selecciona una fecha válida.');
  const parsed=new Date(value+'T12:00:00Z');
  if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==value)throw new Error('Selecciona una fecha válida.');
  return value;
 };
 const dateFrom=date(body.dateFrom),dateTo=date(body.dateTo);
 if(dateFrom&&dateTo&&dateTo<dateFrom)throw new Error('La fecha final debe ser posterior a la inicial.');
 return {currency,dateFrom,dateTo,search:typeof body.search==='string'?body.search.trim().slice(0,100):'',
 page:Number.isFinite(Number(body.page))?Math.min(100000,Math.max(1,Math.trunc(Number(body.page)||1))):1,pageSize:Math.min(50,Math.max(1,Math.trunc(Number(body.pageSize)||20)))};
}
