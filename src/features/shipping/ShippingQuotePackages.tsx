import {Box,Package,Ruler,Scale,ChevronDown} from 'lucide-react';
import type {ShippingQuoteDetail} from '../../lib/types';
import './shippingQuotePackages.css';
const number=(value:number)=>new Intl.NumberFormat('es-MX',{maximumFractionDigits:3}).format(value);
const record=(value:unknown):Record<string,unknown>=>value!==null&&typeof value==='object'?value as Record<string,unknown>:{};
const text=(value:unknown)=>typeof value==='string'?value:'';
function contents(value:unknown){
 const items=record(value).items;
 const groups=new Map<string,{name:string;sku:string;count:number;unit:string;presentation:number;commercial:string}>();
 if(!Array.isArray(items))return [];
 for(const item of items){
  const unit=record(record(item).unit);if(!Object.keys(unit).length)continue;
  const name=text(unit.productName)||'Producto sin nombre',sku=text(unit.sku),kind=text(unit.physicalUnit);
  const key=JSON.stringify([unit.lineId,unit.productId,sku,name,kind,unit.presentationQuantity]);
  const previous=groups.get(key);
  if(previous){previous.count++;continue;}
  groups.set(key,{name,sku,count:1,unit:kind,presentation:typeof unit.presentationQuantity==='number'?unit.presentationQuantity:0,commercial:typeof unit.commercialQuantity==='number'?`${number(unit.commercialQuantity)} ${text(unit.commercialUom)||'unidades'}`:''});
 }
 return [...groups.entries()];
}
const unitLabel=(kind:string,count:number)=>kind==='ROLLO'?(count===1?'rollo':'rollos'):kind==='CAJA'?(count===1?'caja':'cajas'):kind==='PIEZA'?(count===1?'pieza':'piezas'):(count===1?'unidad':'unidades');
export function ShippingQuotePackages({quote}:{quote:ShippingQuoteDetail}){
 const stored=Array.isArray(quote.selected_packing_plan?.packages)?quote.selected_packing_plan.packages:[];
 return <details className="shipping-quote-packages" aria-label="Paquetes del envío"><summary className="shipping-quote-packages-heading"><h3><Package size={18}/>Paquetes del envío</h3><span>{quote.packages.length} paquete(s)<ChevronDown size={17} className="shipping-packages-toggle"/></span></summary><div className="shipping-quote-package-grid">{quote.packages.map(item=>{
  const snapshot=record(stored[item.package_index-1]),products=contents(snapshot),units=products.reduce((sum,[,product])=>sum+product.count,0);
  const name=text(item.package_snapshot.name)||text(snapshot.packagingName)||'Embalaje guardado';
  return <article key={item.id} className="shipping-quote-package"><header><div className="shipping-quote-package-icon"><Box size={22}/></div><div><span>Paquete {item.package_index}</span><h4>{name}</h4></div>{units?<span className="shipping-quote-unit-count">{units} unidades</span>:null}</header>
   <div className="shipping-quote-package-size"><Ruler size={16}/><div>{[['Largo',item.length],['Ancho',item.width],['Alto',item.height]].map(([label,value])=><span key={String(label)}><small>{label}</small><strong>{number(Number(value))}<em>{item.dimension_unit.toLowerCase()}</em></strong></span>)}</div></div>
   <div className="shipping-quote-package-weights"><span><Scale size={14}/>Peso · {item.weight_unit.toLowerCase()}</span><dl><div><dt>Contenido</dt><dd>{number(item.content_weight)}</dd></div><div><dt>Tara</dt><dd>{number(item.tare_weight)}</dd></div><div><dt>Facturable</dt><dd>{number(item.billable_weight)}</dd></div></dl></div>
   <details className="shipping-quote-products" open><summary><span><Package size={15}/>Productos incluidos <small>{products.length}</small></span><ChevronDown size={16}/></summary>{products.length?<div className="shipping-quote-products-scroll"><table><thead><tr><th scope="col">Producto</th><th scope="col">Cantidad física</th></tr></thead><tbody>{products.map(([key,product])=><tr key={key}><td><strong>{product.name}</strong>{product.sku?<code>{product.sku}</code>:null}{product.commercial?<small>Línea Odoo: {product.commercial}</small>:null}{product.unit==='CAJA'&&product.presentation>0?<small>{number(product.presentation)} unidades por caja</small>:null}</td><td><span>{product.count} {unitLabel(product.unit,product.count)}</span></td></tr>)}</tbody></table></div>:<p className="shipping-quote-products-empty">Sin detalle de productos guardado.</p>}</details>
  </article>;
 })}</div>{!quote.packages.length?<p className="shipping-quote-products-empty">No hay paquetes registrados en esta cotización.</p>:null}</details>;
}
