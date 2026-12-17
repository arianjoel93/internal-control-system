import type {PackingPlan,PackingLine} from '../../../supabase/functions/_shared/shipping-packing';
import {ShippingPackingViewer} from './ShippingPackingViewer';
export function ShippingSavedPackingViewer({snapshot,warehouse=false}:{snapshot:Record<string,unknown>|PackingPlan|null|undefined;warehouse?:boolean}){
 const data=snapshot as Record<string,unknown>|null|undefined;
 const packages=data?.packages;
 if(!Array.isArray(packages)||!packages.length||!data?.metrics||packages.some(p=>!p||!Array.isArray(p.items)||!p.externalDimensions||!p.internalDimensions))
   return <p className="shipping-quotes-muted">Esta cotización no conserva una distribución 3D. Sus medidas y tarifas aparecen en el detalle.</p>;
 const plan=data as unknown as PackingPlan;
 return <section className="shipping-saved-packing"><div className="shipping-saved-packing-heading"><h3>{warehouse?'Así se propone preparar el envío':'Distribución de la cotización'}</h3><span>Propuesta guardada</span></div><ShippingPackingViewer warehouse={warehouse} plan={plan} lines={Array.isArray(data.lines)?data.lines as PackingLine[]:[]} disabledHeightCuts={plan.packages.map(p=>p.id)}/></section>;
}
