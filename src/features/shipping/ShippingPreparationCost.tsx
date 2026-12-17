import {useState} from 'react';
import {useMutation,useQueryClient} from '@tanstack/react-query';
import {Save} from 'lucide-react';
import {saveShippingPreparationCost,type ShippingPreparation,type ShippingCostSnapshot} from './shippingQuotesService';
import {formatShippingCost,formatShippingDifference,shippingCostDifference,shippingCostComparisonClass} from './shippingCostMath';
import {ShippingInfo} from './ShippingInfo';
import './shippingCosts.css';

export function ShippingPreparationCost({preparation:p,editable=false,disabled=false,onSaved,onDirtyChange,onSavingChange,integrated=false,onValueChange}:{preparation:ShippingCostSnapshot;editable?:boolean;disabled?:boolean;onSaved:(p:ShippingPreparation)=>void;onDirtyChange?:(dirty:boolean)=>void;onSavingChange?:(saving:boolean)=>void;integrated?:boolean;onValueChange?:(value:number|null)=>void}){
  const client=useQueryClient();
  const quoted=p.quoted_shipping_cost??p.proposal?.rate.total_amount??null;
  const initial=p.actual_shipping_cost??quoted;
  const currency=p.cost_currency??p.proposal?.rate.currency??'MXN';
  const [value,setValue]=useState(initial===null?'':Number(initial).toFixed(2));
  const amount=value===''?null:Number(value);
  const valid=amount!==null&&Number.isFinite(amount)&&amount>=0&&amount<=999999999999.99;
  const dirty=amount!==initial;
  const difference=shippingCostDifference(quoted,amount);
  const save=useMutation({mutationFn:()=>saveShippingPreparationCost(p.id,p.updated_at,Number(value)),onMutate:()=>onSavingChange?.(true),onSettled:()=>onSavingChange?.(false),onSuccess:({preparation})=>{
    onDirtyChange?.(false);onSaved(preparation);void client.invalidateQueries({queryKey:['shipping-preparations']});void client.invalidateQueries({queryKey:['shipping-logistics-history']});
  }});
  return <section className="shipping-cost-card" aria-label="Costo del envío"><div className="shipping-cost-card-head"><h4>Costo del envío</h4><span className={dirty?'shipping-cost-pending':p.actual_cost_confirmed_at?'shipping-cost-verified':'shipping-cost-pending'}>{dirty?'Sin guardar':p.actual_cost_confirmed_at?'Costo real registrado':'Por confirmar'}</span></div><div className="shipping-cost-fields">
    <div><span>Cotizado al vendedor · {currency}</span><strong>{formatShippingCost(quoted,currency)}</strong></div>
    <label><span>Costo real · {currency}<ShippingInfo label="Información del costo real">El importe inicial es el de la cotización. Guarda el cargo final del envío en la misma moneda; solo los costos registrados se usan en las comparaciones.</ShippingInfo></span>{editable?<input aria-label={`Costo real del envío en ${currency}`} type="number" inputMode="decimal" min="0" max="999999999999.99" step="0.01" disabled={disabled||save.isPending} value={value} onChange={event=>{setValue(event.target.value);onDirtyChange?.((event.target.value===''?null:Number(event.target.value))!==initial);onValueChange?.(event.target.value===''?null:Number(event.target.value));}}/>:<strong>{formatShippingCost(initial,currency)}</strong>}</label>
    <div><span>{dirty||!p.actual_cost_confirmed_at?'Diferencia de referencia':'Diferencia al cotizado'}</span><strong className={shippingCostComparisonClass(difference)}>{formatShippingDifference(difference===null?null:-difference,currency)}</strong></div>
  </div>{editable&&!integrated?<div className="shipping-cost-save"><button type="button" className="secondary-button" disabled={disabled||save.isPending||!valid} onClick={()=>save.mutate()}><Save size={15}/>{save.isPending?'Guardando…':'Guardar costo real'}</button></div>:null}{save.error?<p role="alert" className="form-error">{save.error.message}</p>:null}</section>;
}
