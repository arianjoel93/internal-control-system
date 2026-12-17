import {UserName} from '../../components/UserName';
import {useLayoutEffect,useMemo,useRef} from 'react';
import {createPortal} from 'react-dom';
import type {ShippingPreparation} from './shippingQuotesService';
import type {ActualPackage} from '../../../supabase/functions/_shared/shipping-logistics';
import type {PackingPackage,PhysicalUnit} from '../../../supabase/functions/_shared/shipping-packing';
import {drawScene} from './ShippingPackingViewer';
import {buildPackingScene,packingProductColors} from './shippingPackingScene';
import {formatShippingCost,formatShippingDifference,shippingCostDifference,shippingCostComparisonClass} from './shippingCostMath';
import './shippingPreparationPrint.css';

const number=(value:number)=>new Intl.NumberFormat('es-MX',{maximumFractionDigits:3}).format(value);
const date=(value:string)=>!Number.isFinite(new Date(value).getTime())?'—':new Date(value).toLocaleString('es-MX',{timeZone:'America/Mexico_City',dateStyle:'medium',timeStyle:'short'});
const statuses={PENDING:'Pendiente',PREPARING:'En preparación',CONFIRMED:'Embalaje confirmado',DISPATCHED:'Despachada'};
const physical={ROLLO:'rollo(s)',CAJA:'caja(s)',PIEZA:'pieza(s)'};
function PackageImage({pkg,colors}:{pkg:PackingPackage;colors:Map<string,string>}){
 const canvas=useRef<HTMLCanvasElement>(null),image=useRef<HTMLImageElement>(null);
 useLayoutEffect(()=>{if(!canvas.current||!image.current)return;drawScene(canvas.current,pkg,{yaw:-.6,pitch:.5,zoom:1},true,null,buildPackingScene(pkg),colors);image.current.src=canvas.current.toDataURL('image/png');},[pkg,colors]);
 return <><canvas ref={canvas} className="dispatch-render-canvas"/><img ref={image} className="dispatch-package-image" alt={`Distribución propuesta de ${pkg.packagingName}, ${pkg.items.length} unidades`}/></>;
}
export function ShippingPreparationPrint({preparation:p,packages,notes,actualCost,costDirty}:{preparation:ShippingPreparation;packages:ActualPackage[];notes:string;actualCost:number|null;costDirty:boolean}){
 const plan=p.proposal.plan;
 const colors=useMemo(()=>packingProductColors(plan.packages),[plan.packages]);
 const units=plan.packages.flatMap(pkg=>pkg.items.map(item=>item.unit));
 const grouped=new Map<string,{unit:PhysicalUnit;count:number;packageNumbers:Set<number>}>();
 const map=new Map(units.map(unit=>[unit.id,unit]));
 packages.forEach((pkg,index)=>pkg.unitIds.forEach(id=>{const unit=map.get(id);if(!unit)return;const key=`${unit.productId}:${unit.sku}:${unit.physicalUnit}:${unit.presentationQuantity??0}`;const row=grouped.get(key)??{unit,count:0,packageNumbers:new Set<number>()};row.count++;row.packageNumbers.add(index+1);grouped.set(key,row);}));
 const quoted=p.quoted_shipping_cost??null,currency=p.cost_currency??'MXN';
 const gross=packages.reduce((sum,pkg)=>sum+pkg.weightKg,0);
 const volumetric=packages.reduce((sum,pkg)=>sum+Math.ceil(pkg.length)*Math.ceil(pkg.width)*Math.ceil(pkg.height)/5000,0);
 return createPortal(<div className="shipping-dispatch-report" aria-hidden="true">
  <header className="dispatch-report-header"><div><span className="dispatch-brand">CORPORACIÓN TECTRONIC</span><h1>Ficha de envío</h1><p>Logística · Preparación y control de despacho</p></div><div className="dispatch-document-id"><strong>{p.order_name??p.proposal.quoteNumber}</strong><span className={`dispatch-badge dispatch-badge-${p.status.toLowerCase()}`}>{statuses[p.status]}</span><small>{p.proposal.quoteNumber}</small></div></header>
  <section className="dispatch-info-grid"><div><h2>Referencia del envío</h2><dl><dt>Orden en Odoo</dt><dd>{p.order_name??'Sin orden vinculada'}</dd><dt>Cotización</dt><dd>{p.proposal.quoteNumber}</dd><dt>Vendedor</dt><dd><UserName email={p.seller_email} name={p.seller_name} fallback="Vendedor sin nombre"/></dd><dt>Responsable</dt><dd><UserName email={p.responsible_email} name={p.responsible_name} fallback={p.responsible_email?'Responsable sin nombre':'Sin asignar'}/></dd><dt>Servicio</dt><dd>{p.proposal.rate.service_name}</dd></dl></div><div><h2>Destino y seguimiento</h2><dl>{p.destination.street?<><dt>Dirección</dt><dd>{p.destination.street}</dd></>:null}{p.destination.neighborhood?<><dt>Colonia</dt><dd>{p.destination.neighborhood}</dd></>:null}<dt>Destino</dt><dd>{[p.destination.city,p.destination.stateOrProvinceCode,p.destination.countryCode].filter(Boolean).join(', ')}</dd><dt>Código postal</dt><dd>{p.destination.postalCode}</dd><dt>Registrado</dt><dd>{date(p.created_at)}</dd><dt>Actualización</dt><dd>{date(p.updated_at)}</dd></dl></div></section>
  <div className="dispatch-summary"><div><span>Paquetes</span><strong>{packages.length}</strong></div><div><span>Unidades de envío</span><strong>{packages.reduce((sum,pkg)=>sum+pkg.unitIds.length,0)}</strong></div><div><span>Peso bruto</span><strong>{number(gross)} <small>kg</small></strong></div><div><span>Peso volumétrico</span><strong>{number(volumetric)} <small>kg</small></strong></div></div>
  <section className="dispatch-visual-section"><h2><span>01</span> Distribución del embalaje</h2><p className="dispatch-caption">Vista 3D de la propuesta guardada · Las medidas registradas se detallan en los paquetes.</p><div className="dispatch-scene-grid">{plan.packages.map((pkg,index)=><figure key={pkg.id}><figcaption><strong>Propuesta {index+1} · {pkg.packagingName}</strong><span>{number(pkg.externalDimensions.length)} × {number(pkg.externalDimensions.width)} × {number(pkg.externalDimensions.height)} cm</span></figcaption><PackageImage pkg={pkg} colors={colors}/><div className="dispatch-legend">{[...new Map(pkg.items.map(item=>[String(item.unit.productId||item.unit.sku||item.unit.id),item.unit])).entries()].map(([key,unit])=><span key={key}><i style={{background:colors.get(key)}}/>{unit.sku??unit.productName}</span>)}</div></figure>)}</div></section>
  <section><h2><span>02</span> Productos del envío</h2><table><thead><tr><th>Producto / Código</th><th>Cantidad física</th><th>Contenido por caja</th><th>Paquete</th></tr></thead><tbody>{[...grouped].map(([key,{unit,count,packageNumbers}])=><tr key={key}><td><strong>{unit.productName}</strong><small>{unit.sku??'Sin código'}</small></td><td>{count} {physical[unit.physicalUnit??'PIEZA']}</td><td>{unit.presentationQuantity?`${number(unit.presentationQuantity)} unidades`:'—'}</td><td>{[...packageNumbers].join(', ')}</td></tr>)}</tbody></table></section>
  <section><h2><span>03</span> Paquetes y medidas registradas</h2><table><thead><tr><th>Paquete / Embalaje</th><th>Largo × Ancho × Alto</th><th>Peso bruto</th><th>Verificación</th></tr></thead><tbody>{packages.map((pkg,index)=><tr key={index}><td><strong>{index+1} · {pkg.name}</strong><small>{pkg.unitIds.length} unidades{pkg.cut?' · Caja recortada':''}</small></td><td>{number(pkg.length)} × {number(pkg.width)} × {number(pkg.height)} cm</td><td>{number(pkg.weightKg)} kg</td><td>{pkg.measured?'Verificado':'Por verificar'}</td></tr>)}</tbody></table></section>
  <section className="dispatch-cost-section"><h2><span>04</span> Costos del envío <small>{currency}</small></h2><div className="dispatch-cost-grid"><div><span>Cotizado al vendedor</span><strong>{formatShippingCost(quoted,currency)}</strong></div><div><span>Costo real</span><strong>{formatShippingCost(actualCost,currency)}</strong><small>{costDirty?'Cambio sin guardar':p.actual_cost_confirmed_at?'Registrado':'Por confirmar'}</small></div><div><span>Diferencia</span><strong className={shippingCostComparisonClass(shippingCostDifference(quoted,actualCost))}>{formatShippingDifference(shippingCostDifference(actualCost,quoted),currency)}</strong></div></div></section>
  {notes?<section className="dispatch-notes"><h2>Observaciones</h2><p>{notes}</p></section>:null}
  <footer className="dispatch-report-footer"><span>Corporación Tectronic · Cotizador de Envíos</span><span>{p.order_name??p.proposal.quoteNumber} · {date(p.updated_at)}</span></footer>
 </div>,document.body);
}
