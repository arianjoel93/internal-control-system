import {ShippingInfo} from './ShippingInfo';
import {packingLineIssues} from './packingLineValidation';
import {isServicePackingLine} from '../../../supabase/functions/_shared/shipping-packing';
import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Box, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { createPortal } from 'react-dom';
import type { ShippingPackageType } from '../../lib/types';
import { packagingDisplayName, assignmentsFromPlan, buildPresentationAlternatives, normalizePackingLines, resolveShippingQuantity, type PackingAssignment, type PackingLine, type PackingPlan, type PackingStrategy, type PackingEngine, DEFAULT_PACKING_ENGINE, PACKING_ENGINE_LABELS } from '../../../supabase/functions/_shared/shipping-packing';
import { saveShippingProductDimension, type ShippingOrderLine, type ShippingPhysicalRules } from './shippingQuotesService';
import './shippingPacking.css';

import { packingStrategyLabels, packingStrategyDescriptions, fmtPacking } from './packingPreview';
import { normalizeLogisticsMetadata } from '../../../supabase/functions/_shared/shipping-catalog';
import { ShippingLogisticsFields } from './ShippingLogisticsFields';
import { ShippingPackingViewer } from './ShippingPackingViewer';

export function PackingModal({ title, children, onClose, autoFocus = false }: { title: string; children: React.ReactNode; onClose: () => void; autoFocus?: boolean }) {
  return createPortal(<div className="shipping-packing-modal-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="shipping-packing-modal" role="dialog" aria-modal="true" aria-label={title} onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
      <div className="shipping-packing-toolbar"><h3>{title}</h3><button type="button" className="secondary-button" aria-label="Cerrar" autoFocus={autoFocus} onClick={onClose}>Cerrar</button></div>
      {children}
    </div>
  </div>, document.body);
}

export function PackingNumber({ label, value, onChange, min = 0, required = true }: { label: string; value: number | null; onChange: (value: number | null) => void; min?: number; required?: boolean }) {
  return <label className="field"><span>{label}</span><input type="number" step="any" min={min} required={required} value={value ?? ''} onChange={e => onChange(e.target.value === '' ? null : Number(e.target.value))} /></label>;
}

export function PhysicalRulesFields({ value, onChange }: { value: ShippingPhysicalRules; onChange: (patch: ShippingPhysicalRules) => void }) {
  return <div className="shipping-physical-rules">
    <div className="shipping-packing-checks">
      {([
        ['can_rotate', 'Permite rotación', true], ['stackable', 'Apilable', true], ['fragile', 'Frágil', false],
        ['requires_individual_package', 'Paquete individual', false], ['can_combine', 'Puede combinarse', true],
      ] as const).map(([key,label,fallback]) => <label key={key}><input type="checkbox" checked={value[key] ?? fallback} onChange={e => onChange({ [key]: e.target.checked })} />{label}</label>)}
    </div>
    <div className="shipping-packing-fields">
      <label className="field"><span>Grupo compatible (opcional)</span><input value={value.packaging_group ?? ''} onChange={e => onChange({ packaging_group: e.target.value || null })} placeholder="Ej. consumibles" /></label>
      <PackingNumber label="Protección por lado (cm)" value={value.protection_margin_cm ?? 0} onChange={v => onChange({ protection_margin_cm: v ?? 0 })} />
      <label className="field"><span>Observaciones</span><input value={value.notes ?? ''} onChange={e => onChange({ notes: e.target.value })} /></label>
    </div>
  </div>;
}

export function ShippingProductInputs({ lines, isAdmin, simplifyForSales = false, onChange }: { lines: ShippingOrderLine[]; isAdmin: boolean; simplifyForSales?: boolean; onChange: (line: ShippingOrderLine) => void }) {
  const [editing, setEditing] = useState<ShippingOrderLine | null>(null);
  const [permanent, setPermanent] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const client = useQueryClient();
  const save = useMutation({ mutationFn: saveShippingProductDimension, onSuccess: ({ product }) => {
    if (editing) onChange({ ...editing, physicalProductId: product.id });
    setEditing(null); void client.invalidateQueries({ queryKey: ['shipping-product-dimensions'] });
  } });
  const visible = lines.filter(l => `${l.productName} ${l.sku ?? ''}`.toLocaleLowerCase('es-MX').includes(search.toLocaleLowerCase('es-MX')));
  const safePage = Math.min(page, Math.max(0,Math.ceil(visible.length/8)-1));
  return <section className="shipping-packing-products">
    <div className="shipping-packing-toolbar"><h3>Productos de la orden</h3><span>{lines.length} líneas</span></div>
    {lines.length > 8 ? <input aria-label="Buscar producto" placeholder="Buscar producto o referencia" value={search} onChange={e => { setSearch(e.target.value);setPage(0); }} /> : null}
    <div className="shipping-packing-product-list">
      {visible.slice(safePage*8,safePage*8+8).map(line => {
        const missing = packingLineIssues(line).length > 0;
        const conversion = resolveShippingQuantity(line);
        return <div key={line.lineId} className="shipping-packing-product">
          <div><span>{line.productName}</span><small>{line.sku || 'Sin referencia'} · {line.quantity} {line.uom || 'unidades comerciales'}</small>
            {conversion.error ? <small className="form-error" role="alert">{conversion.error}</small> : <small>{line.quantity} {line.uom || 'unidades'} → {conversion.physicalQuantity} {conversion.physicalUnit === 'ROLLO' ? 'rollo(s)' : conversion.physicalUnit === 'CAJA' ? 'caja(s)' : 'pieza(s)'} para envío{conversion.prepacked ? ' · empaque original cerrado' : ''}</small>}
            {!simplifyForSales && line.logisticsMetadata ? <small>Peso: {line.logisticsMetadata.weight_origin === 'ESTIMATED' ? 'estimado' : line.logisticsMetadata.weight_origin === 'MEASURED' ? 'medido' : 'declarado / sin verificar'} · Medidas: {line.logisticsMetadata.dimensions_origin === 'ESTIMATED' ? 'estimadas' : line.logisticsMetadata.dimensions_origin === 'MEASURED' ? 'medidas' : 'declaradas / sin verificar'}</small> : null}
            {!simplifyForSales?<small className={missing ? 'form-error' : ''}>{missing ? 'Datos físicos incompletos' : `${line.lengthCm} × ${line.widthCm} × ${line.heightCm} cm · ${line.weightKg} kg por unidad`}</small>:missing?<small className="form-error">Pendiente de completar</small>:null}</div>
          <button type="button" className="secondary-button" onClick={() => {save.reset();setEditing({...line});setPermanent(false);}}><Pencil size={14} />{missing ? 'Completar' : 'Editar'}</button>
        </div>;
      })}
    </div>
    {visible.length>8?<div className="shipping-packing-toolbar"><button type="button" disabled={!safePage} onClick={()=>setPage(safePage-1)}>Anterior</button><span>{safePage+1} / {Math.ceil(visible.length/8)}</span><button type="button" disabled={(safePage+1)*8>=visible.length} onClick={()=>setPage(safePage+1)}>Siguiente</button></div>:null}
    {editing ? <PackingModal title="Datos físicos del producto" onClose={() => { if(!save.isPending)setEditing(null); }}>
      <form onSubmit={e => {
        e.preventDefault();
        if(packingLineIssues(editing).length)return;
        if(permanent) save.mutate({ id: editing.physicalProductId ?? undefined, sku: editing.sku!, product_name: editing.productName,
          length_cm: editing.lengthCm!,width_cm:editing.widthCm!,height_cm:editing.heightCm!,unit_weight_kg:editing.weightKg,
          can_rotate:editing.canRotate,stackable:editing.canStack,fragile:editing.fragile,requires_individual_package:editing.shipAlone,
          can_combine:editing.canCombine,packaging_group:editing.packingGroup,protection_margin_cm:editing.protectionMarginCm,
          logistics_metadata: { ...(editing.logisticsMetadata ?? normalizeLogisticsMetadata(null, {length_cm:editing.lengthCm,width_cm:editing.widthCm,height_cm:editing.heightCm,unit_weight_kg:editing.weightKg})), commercial_unit: editing.uom } });
        else {onChange(editing);setEditing(null);}
      }}>
        <p>{editing.productName} · {editing.sku ?? 'Sin referencia'}</p>
        <div className="shipping-packing-fields"><PackingNumber label="Cantidad comercial de esta cotización" min={0.000001} value={editing.quantity} onChange={v=>setEditing({...editing,quantity:v??0})}/>
          <label className="field"><span>Unidad comercial de la cantidad</span><select value={editing.uom??''} onChange={e=>setEditing({...editing,uom:e.target.value,logisticsMetadata:{...(editing.logisticsMetadata??normalizeLogisticsMetadata(null,{length_cm:editing.lengthCm,width_cm:editing.widthCm,height_cm:editing.heightCm,unit_weight_kg:editing.weightKg})),commercial_unit:e.target.value}})}>
            {editing.uom&&!['Millares','Rollos','Unidades','Cajas','Servicio'].includes(editing.uom)?<option value={editing.uom}>{editing.uom}</option>:null}<option value="">Seleccionar unidad</option><option>Millares</option><option>Rollos</option><option>Unidades</option><option>Cajas</option><option>Servicio</option></select></label></div>
        <p className="shipping-product-editor-help">La cantidad se ajusta solo en esta cotización. Al guardar en la base de productos, también se conserva la unidad comercial para próximas consultas. No se modifica Odoo.</p>
        {isServicePackingLine(editing) ? <p className="shipping-product-editor-help" role="status">Este producto es un servicio: no se incluirá en el embalaje ni sumará peso o volumen al envío.</p> : <>
        <div className="shipping-packing-fields">
          <PackingNumber label="Largo (cm)" min={0.001} value={editing.lengthCm} onChange={v=>setEditing({...editing,lengthCm:v})} />
          <PackingNumber label="Ancho (cm)" min={0.001} value={editing.widthCm} onChange={v=>setEditing({...editing,widthCm:v})} />
          <PackingNumber label="Alto (cm)" min={0.001} value={editing.heightCm} onChange={v=>setEditing({...editing,heightCm:v})} />
          <PackingNumber label={resolveShippingQuantity(editing).physicalUnit === 'CAJA' ? 'Peso bruto por caja cerrada (kg)' : 'Peso físico por rollo o pieza (kg)'} value={editing.weightKg} onChange={v=>setEditing({...editing,weightKg:v})} />
        </div>
        <ShippingLogisticsFields sku={editing.sku} productName={editing.productName} value={editing.logisticsMetadata ?? normalizeLogisticsMetadata(null, { length_cm: editing.lengthCm, width_cm: editing.widthCm, height_cm: editing.heightCm, unit_weight_kg: editing.weightKg })} onChange={metadata => setEditing({ ...editing, logisticsMetadata: metadata })} />
        <PhysicalRulesFields value={{can_rotate:editing.canRotate,stackable:editing.canStack,fragile:editing.fragile,requires_individual_package:editing.shipAlone,
          can_combine:editing.canCombine,packaging_group:editing.packingGroup,protection_margin_cm:editing.protectionMarginCm}}
          onChange={p=>setEditing({...editing,canRotate:p.can_rotate??editing.canRotate,canStack:p.stackable??editing.canStack,fragile:p.fragile??editing.fragile,
            shipAlone:p.requires_individual_package??editing.shipAlone,canCombine:p.can_combine??editing.canCombine,
            packingGroup:p.packaging_group!==undefined?p.packaging_group:editing.packingGroup,protectionMarginCm:p.protection_margin_cm??editing.protectionMarginCm})} />
        </>}
        {isAdmin && editing.sku ? <label className="shipping-packing-checks"><input type="checkbox" checked={permanent} onChange={e=>setPermanent(e.target.checked)} />Guardar también en la base de productos de Supabase</label>:null}
        <p className="shipping-quotes-muted">Los cambios temporales se usan en esta cotización. El peso debe ser físico, sin sustituirlo por el peso volumétrico.</p>
        {packingLineIssues(editing).map(issue=><p key={issue} role="alert" className="form-error">{issue}</p>)}
        {save.error?<p className="form-error">{save.error.message}</p>:null}
        <div className="shipping-packing-actions"><button disabled={save.isPending} type="submit"><Save size={16}/>{save.isPending?'Guardando...':'Aplicar datos'}</button></div>
      </form>
    </PackingModal>:null}
  </section>;
}

export function ShippingPackingWorkspace({plan,lines,assignments,packageTypes,strategy,engine=DEFAULT_PACKING_ENGINE,onStrategy,onAssignments,onRecalculate,disabledHeightCuts,onHeightCut}: {
  disabledHeightCuts:string[]; onHeightCut:(id:string,enabled:boolean)=>void;
  plan:PackingPlan; lines:PackingLine[]; assignments:PackingAssignment[]; packageTypes:ShippingPackageType[]; strategy:PackingStrategy; engine?:PackingEngine;
  onStrategy:(s:PackingStrategy)=>void; onAssignments:(a:PackingAssignment[])=>void; onRecalculate:()=>void;
}) {
  const [newBox,setNewBox]=useState('');
  const [presentationsOpen,setPresentationsOpen]=useState(false);
  const [ownUnit,setOwnUnit]=useState<string|null>(null);
  const [page,setPage]=useState(0);
  const units=normalizePackingLines(lines).units;
  const unitMap=new Map(units.map(u=>[u.id,u]));
  const alternatives = useMemo(() => engine === 'LUNA_1_0' ? buildPresentationAlternatives(lines, packageTypes, strategy) : null, [lines, packageTypes, strategy, engine]);
  const active=packageTypes.filter(t=>t.is_active);
  const nextId=()=>`manual-${crypto.randomUUID()}`;
  const safePage=Math.min(page,Math.max(0,Math.ceil(assignments.length/5)-1));
  function move(unitId:string,target:string){
    const next=assignments.map(a=>({...a,unitIds:a.unitIds.filter(id=>id!==unitId)}));
    let prioritizedId=target;
    const dest=next.find(a=>a.id===target);if(dest)dest.unitIds.push(unitId);
    else if(target.startsWith('new:')){const created={id:nextId(),packagingTypeId:target.slice(4),unitIds:[unitId]};next.unshift(created);prioritizedId=created.id;}
    const prioritized=next.find(a=>a.id===prioritizedId);
    onAssignments((prioritized?[prioritized,...next.filter(a=>a.id!==prioritizedId)]:next).filter(a=>a.unitIds.length));
  }
  function moveSelect(unitId:string,current=''){
    return <select aria-label={`Mover ${unitMap.get(unitId)?.productName ?? 'artículo'}`} value="" onChange={e=>{if(e.target.value==='own')setOwnUnit(unitId);else if(e.target.value)move(unitId,e.target.value);}}>
      <option value="">Mover a…</option>{assignments.filter(a=>a.id!==current&&a.packagingTypeId).map((a,i)=><option key={a.id} value={a.id}>Paquete {i+1} · {packageTypes.find(t=>t.id===a.packagingTypeId) ? packagingDisplayName(packageTypes.find(t=>t.id===a.packagingTypeId)!) : "Dimensiones propias"}</option>)}
      {active.map(t=><option key={t.id} value={`new:${t.id}`}>Nueva caja · {packagingDisplayName(t)}</option>)}<option value="own">Separar: dimensiones propias</option>
    </select>;
  }
  return <section className="shipping-packing-workspace">
    {plan.errors.map((error, index) => <p role="alert" className="form-error" key={index}>{error}</p>)}
    <div className="shipping-packing-toolbar"><div><h3 className="shipping-heading-info">Distribución propuesta del envío<ShippingInfo label="Información sobre presentaciones">La comparación se activa cuando la cantidad alcanza una presentación completa configurada. En los datos físicos del producto puedes registrar los rollos por caja, medidas exteriores y peso bruto del proveedor.</ShippingInfo></h3><p>{PACKING_ENGINE_LABELS[engine]} · Valida el contenido de cada caja antes de cotizar.</p></div><Box size={24}/></div>
    {alternatives?<div className="shipping-presentation-action"><button type="button" className="secondary-button" aria-haspopup="dialog" onClick={()=>setPresentationsOpen(true)}><Box size={17}/>Comparar cajas y sobrantes</button></div>:null}
    {alternatives && presentationsOpen ? <PackingModal title="Cajas completas y rollos sobrantes" autoFocus onClose={()=>setPresentationsOpen(false)}><section className="shipping-presentation-options" aria-label="Alternativas de presentación completa y sobrantes">
      <p>Propuestas aproximadas, sin comparación de tarifas. Las cajas del proveedor permanecen cerradas.</p>
      <div className="shipping-packing-fields">{([
        ['Una caja exterior', alternatives.outer], ['Presentaciones separadas y sobrantes', alternatives.separate],
      ] as const).map(([label, candidate]) => <div key={label}>
        <strong>{label}</strong>
        {candidate?.status === 'READY_FOR_QUOTE' ? <>
          <p>{candidate.metrics.packageCount} paquete(s) · {fmtPacking(candidate.metrics.grossWeight)} kg brutos · {fmtPacking(candidate.metrics.volumetricWeight)} kg volumétricos</p>
          {candidate.packages.map(p => <small key={p.id}>{p.packagingName}: {p.externalDimensions.length} × {p.externalDimensions.width} × {p.externalDimensions.height} cm · {fmtPacking(p.totalWeight)} kg<br /></small>)}
          <button type="button" className="secondary-button" onClick={() => {onAssignments(assignmentsFromPlan(candidate));setPresentationsOpen(false);}}>Usar esta distribución</button>
        </> : <p>No se encontró un acomodo válido con los datos y cajas disponibles.</p>}
      </div>)}</div>
    </section></PackingModal> : null}
    <ShippingPackingViewer plan={plan} lines={lines} disabledHeightCuts={disabledHeightCuts} onHeightCut={onHeightCut} />
    <div className="shipping-packing-toolbar">
      <label className="field"><span className="shipping-heading-info">Estrategia<ShippingInfo label="Información sobre la estrategia">{packingStrategyDescriptions[strategy]}</ShippingInfo></span><select aria-label="Estrategia" value={strategy} onChange={e=>onStrategy(e.target.value as PackingStrategy)}>{Object.entries(packingStrategyLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <button type="button" className="secondary-button" onClick={onRecalculate}>Volver a optimizar</button>
    </div>
    <div className="shipping-packing-metrics"><span>{plan.metrics.articleCount} artículos</span><span>{plan.metrics.packageCount} paquetes</span><span>{fmtPacking(plan.metrics.grossWeight)} kg brutos</span><span>{fmtPacking(plan.metrics.averageUtilization)} % ocupación</span><span>{plan.metrics.unpackedCount} pendientes</span></div>
    <div className="shipping-packing-actions"><select aria-label="Tipo de caja nueva" value={newBox} onChange={e=>setNewBox(e.target.value)}><option value="">Elegir embalaje</option>{active.map(t=><option key={t.id} value={t.id}>{packagingDisplayName(t)}</option>)}</select><button type="button" className="secondary-button" disabled={!newBox} onClick={()=>{onAssignments([...assignments,{id:nextId(),packagingTypeId:newBox,unitIds:[]}]);setPage(Math.floor(assignments.length/5));}}><Plus size={16}/>Crear caja</button></div>
    <div className="shipping-packing-box-list" aria-label="Embalajes de la distribución">
    {assignments.slice(safePage*5,safePage*5+5).map((a,index)=>{
      const p=plan.packages.find(p=>p.id===a.id);
      const packageErrors=p?.errors ?? [];
      const invalidPackage=p?.status === 'INVALID_PACKING' || packageErrors.length > 0;
      const displayedUnitIds=p?.items.map(item=>item.unit.id) ?? a.unitIds;
      return <article className={`shipping-packed-box${invalidPackage ? ' is-invalid' : ''}`} key={a.id}>
        <div className="shipping-packing-toolbar"><h4>Paquete {safePage*5+index+1} · {p?.packagingName ?? 'Pendiente'}</h4><button type="button" className="secondary-button" disabled={p?.items.some(item => item.unit.prepacked)} aria-label="Eliminar caja y dejar sus artículos pendientes" onClick={()=>onAssignments(assignments.filter(x=>x.id!==a.id))}><Trash2 size={15}/></button></div>
        <label className="field"><span>Tipo de embalaje</span><select value={a.packagingTypeId??''} disabled={!a.packagingTypeId} onChange={e=>{const selected={...a,packagingTypeId:e.target.value};onAssignments([selected,...assignments.filter(x=>x.id!==a.id)]);setPage(0);}}><option value="">Dimensiones propias</option>{active.map(t=><option key={t.id} value={t.id}>{packagingDisplayName(t)}</option>)}</select></label>
        {invalidPackage ? <div className="shipping-packing-box-error" role="alert">
          <strong>Embalaje no recomendado</strong>
          <span>{packageErrors.join(' ') || 'La distribución actual no es válida para este embalaje. Selecciona otro o ajusta los artículos.'}</span>
        </div> : null}
        {p?<><p className="shipping-packed-box-size">{fmtPacking(p.externalDimensions.length)} × {fmtPacking(p.externalDimensions.width)} × {fmtPacking(p.externalDimensions.height)} cm externos · {fmtPacking(p.totalWeight)} kg</p><small>Contenido {fmtPacking(p.productsWeight)} kg + caja {fmtPacking(p.packagingWeight)} kg</small><progress max={100} value={p.utilizationPercentage} aria-label="Ocupación actual de la caja"/><small>{fmtPacking(p.utilizationPercentage)} % de ocupación · {displayedUnitIds.length} unidades actuales</small></>:null}
        <details><summary>Contenido: {displayedUnitIds.length} unidades · editar distribución</summary><div className="shipping-packed-items">{displayedUnitIds.map(id=><div key={id}><span>{unitMap.get(id)?.productName} <small>unidad {unitMap.get(id)?.unitIndex}</small></span>{moveSelect(id,a.id)}</div>)}</div></details>
        {p?<details><summary>Por qué se eligió esta distribución</summary><p>{p.explanation}</p>{p.warnings.map(w=><p key={w}>{w}</p>)}</details>:null}
      </article>;
    })}
    </div>
    {assignments.length>5?<div className="shipping-packing-toolbar"><button type="button" disabled={!safePage} onClick={()=>setPage(safePage-1)}>Anterior</button><span>{safePage+1} / {Math.ceil(assignments.length/5)}</span><button type="button" disabled={(safePage+1)*5>=assignments.length} onClick={()=>setPage(safePage+1)}>Siguiente</button></div>:null}
    {plan.unpackedItems.length?<details open className="shipping-packing-pending"><summary>Artículos pendientes ({plan.unpackedItems.length})</summary>{plan.unpackedItems.slice(0,50).map(({unit,reason})=><div className="shipping-packing-product" key={unit.id}><div>{unit.productName}<small>{reason}</small></div>{moveSelect(unit.id)}</div>)}{plan.unpackedItems.length>50?<p>Se muestran los primeros 50. Asigna estos artículos para continuar con los siguientes.</p>:null}</details>:null}
    {ownUnit?<PackingModal title="Confirmar paquete individual" onClose={()=>setOwnUnit(null)}><p>Confirma que {unitMap.get(ownUnit)?.productName} puede enviarse con sus dimensiones propias y sin caja adicional. Se mantendrá como una sola unidad.</p><div className="shipping-packing-actions"><button type="button" onClick={()=>{const remaining=assignments.map(a=>({...a,unitIds:a.unitIds.filter(id=>id!==ownUnit)})).filter(a=>a.unitIds.length);onAssignments([{id:nextId(),packagingTypeId:null,ownPackageConfirmed:true,unitIds:[ownUnit]},...remaining]);setOwnUnit(null);}}>Confirmar paquete individual</button></div></PackingModal>:null}
  </section>;
}

