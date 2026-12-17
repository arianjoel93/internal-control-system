export function shippingCostDifference(quoted:number|null|undefined,actual:number|null|undefined){
  return typeof quoted==='number'&&Number.isFinite(quoted)&&typeof actual==='number'&&Number.isFinite(actual)?Math.round((actual-quoted)*100)/100:null;
}
export function formatShippingCost(value:number|null|undefined,currency:string){
  return typeof value==='number'&&Number.isFinite(value)?new Intl.NumberFormat('es-MX',{style:'currency',currency,maximumFractionDigits:2}).format(value):'—';
}
export function formatShippingDifference(value:number|null,currency:string){
  return value===null?'—':`${value>0?'+':value<0?'−':''}${formatShippingCost(Math.abs(value),currency)}`;
}

export function shippingCostComparisonClass(difference:number|null|undefined){
 return typeof difference!=='number'||!Number.isFinite(difference)||difference===0?'shipping-cost-neutral':difference<0?'shipping-cost-under':'shipping-cost-over';
}
