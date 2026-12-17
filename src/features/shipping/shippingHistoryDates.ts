export type ShippingHistoryPeriod='currentMonth'|'lastMonth'|'currentYear';
export function shippingHistoryDates(period:ShippingHistoryPeriod,now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const year=Number(parts.find(p=>p.type==='year')!.value),month=Number(parts.find(p=>p.type==='month')!.value);
 const day=(y:number,m:number,d:number)=>new Date(Date.UTC(y,m,d)).toISOString().slice(0,10);
 if(period==='lastMonth')return {dateFrom:day(year,month-2,1),dateTo:day(year,month-1,0)};
 return {dateFrom:day(year,period==='currentYear'?0:month-1,1),dateTo:day(year,period==='currentYear'?12:month,0)};
}
