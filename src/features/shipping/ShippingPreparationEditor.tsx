import {ShippingPreparationPrint} from './ShippingPreparationPrint';
import {ShippingPreparationCost} from './ShippingPreparationCost';
import {useState} from 'react';
import {useMutation,useQueryClient} from '@tanstack/react-query';
import {ArrowLeft,ArrowRight,Check,CheckCircle2,Package,Printer,Ruler,Scale,Truck} from 'lucide-react';
import {validateActualPackages,type ActualPackage} from '../../../supabase/functions/_shared/shipping-logistics';
import {saveShippingPreparationCost,saveShippingPreparation,quoteShippingPreparation,type ShippingPreparation} from './shippingQuotesService';
import {ShippingSavedPackingViewer} from './ShippingSavedPackingViewer';
import {PreparationEvidence} from './ShippingPreparationEvidence';
import './shippingWarehouse.css';

export type PreparationStep=1|2|3;
const titles=['Revisar distribución','Medir y pesar','Confirmar envío'];
const descriptions=['Revisa la caja y el contenido antes de comenzar.','Registra las medidas exteriores y el peso de cada paquete terminado.','Comprueba el resultado y confirma el embalaje.'];
const fmt=(value:number)=>new Intl.NumberFormat('es-MX',{maximumFractionDigits:3}).format(value);
const measured=(pkg:ActualPackage)=>pkg.measured===true&&pkg.unitIds.length>0&&[pkg.length,pkg.width,pkg.height,pkg.weightKg].every(n=>Number.isFinite(n)&&n>0);

export function PreparationEditor({preparation:p,step,onStepChange,packageIndex,setPackageIndex,onClose,onSaved,backLabel='Preparación de envíos'}:{preparation:ShippingPreparation;step:PreparationStep;onStepChange:(step:PreparationStep)=>void;packageIndex:number;setPackageIndex:(index:number)=>void;onClose:()=>void;onSaved:(p:ShippingPreparation)=>void;backLabel?:string}){
  const client=useQueryClient();
  const initial:ActualPackage[]=p.proposal.plan.packages.map(pkg=>({name:pkg.packagingName,length:pkg.externalDimensions.length,width:pkg.externalDimensions.width,height:pkg.externalDimensions.height,weightKg:pkg.totalWeight,cut:pkg.explanation.includes('Recorte superior aplicado'),unitIds:pkg.items.map(i=>i.unit.id),measured:false}));
  const saved=p.actual_packages.length?p.actual_packages:initial;
  const [packages,setPackages]=useState(saved),[notes,setNotes]=useState(p.notes);
  const [costDirty,setCostDirty]=useState(false);
  const [actualCost,setActualCost]=useState<number|null>(p.actual_shipping_cost??p.quoted_shipping_cost??null);
  const costValid=actualCost!==null&&Number.isFinite(actualCost)&&actualCost>=0&&actualCost<=999999999999.99;
  const editable=p.status==='PREPARING';
  const activeStep=p.status==='PENDING'?1:step;
  const currentIndex=Math.min(packageIndex,Math.max(0,packages.length-1));
  const current=packages[currentIndex];
  const units=p.proposal.plan.packages.flatMap(pkg=>pkg.items.map(i=>i.unit));
  const unitMap=new Map(units.map(unit=>[unit.id,unit]));
  const completed=packages.filter(measured).length;
  let validationError='';
  try{validateActualPackages(packages,units.map(unit=>unit.id));}catch(error){validationError=error instanceof Error?error.message:'Revisa los paquetes.';}
  const ready=packages.length>0&&completed===packages.length&&!validationError;
  const mutation=useMutation({mutationFn:(status:string)=>status==='COST'?saveShippingPreparationCost(p.id,p.updated_at,actualCost!):saveShippingPreparation({id:p.id,updatedAt:p.updated_at,status,actualPackages:packages,notes,...(status==='CONFIRMED'||status==='DISPATCHED'?{actualCost:actualCost!}:{})}),onSuccess:({preparation})=>{onSaved(preparation);void client.invalidateQueries({queryKey:['shipping-preparations']});void client.invalidateQueries({queryKey:['shipping-logistics-history']});void client.invalidateQueries({queryKey:['shipping-quotes-history']});}});
  const requote=useMutation({mutationFn:()=>quoteShippingPreparation(p.id,p.updated_at),onSuccess:({preparation})=>onSaved(preparation)});
  const busy=mutation.isPending||requote.isPending;
  const dirty=costDirty||JSON.stringify(packages)!==JSON.stringify(saved)||notes!==p.notes;
  const patch=(update:Partial<ActualPackage>)=>setPackages(packages.map((pkg,i)=>i===currentIndex?{...pkg,...update}:pkg));
  const move=(id:string,target:number)=>setPackages(packages.map((pkg,i)=>({...pkg,unitIds:i===target?[...pkg.unitIds.filter(v=>v!==id),id]:pkg.unitIds.filter(v=>v!==id),measured:false})));
  const leave=()=>{if(!dirty||window.confirm('Hay cambios sin guardar. ¿Quieres volver a la bandeja?'))onClose();};
  const print=()=>{const previousTitle=document.title;document.title=`Ficha de envío - ${p.order_name??p.proposal.quoteNumber}`;try{window.print();}finally{document.title=previousTitle;}};
  const totalWeight=packages.reduce((sum,pkg)=>sum+pkg.weightKg,0);
  const totalVolumetric=packages.reduce((sum,pkg)=>sum+Math.ceil(pkg.length)*Math.ceil(pkg.width)*Math.ceil(pkg.height)/5000,0);
  const statusText=p.status==='DISPATCHED'?'Despachado':p.status==='CONFIRMED'?'Embalaje confirmado':p.status==='PREPARING'?'En preparación':'Pendiente';
  const grouped=[...(current?.unitIds??[]).reduce((groups,id)=>{
    const unit=unitMap.get(id);if(!unit)return groups;
    const key=`${unit.productId}:${unit.physicalUnit}:${unit.presentationQuantity??0}`;
    const previous=groups.get(key);groups.set(key,{name:unit.productName,count:(previous?.count??0)+1,unit:unit.physicalUnit});return groups;
  },new Map<string,{name:string;count:number;unit?:string}>()).values()];

  return <article className="warehouse-workflow shipping-preparation-editor">
    <header className="warehouse-header"><div><button className="warehouse-back" type="button" onClick={leave} disabled={busy}><ArrowLeft size={15}/>{backLabel}</button><h3>{p.order_name??p.proposal.quoteNumber}</h3><p>{p.destination.city||'Destino por revisar'} · CP {p.destination.postalCode}</p></div><div className="warehouse-header-actions"><span className={`warehouse-status warehouse-status-${p.status.toLowerCase()}`}>{statusText}</span><button type="button" className="warehouse-print" aria-label="Imprimir preparación" onClick={print}><Printer size={17}/></button></div></header>

    <nav className="warehouse-steps" aria-label="Pasos de preparación">{titles.map((title,index)=>{
      const next=(index+1) as PreparationStep;
      return <button key={title} type="button" disabled={busy||costDirty||(p.status==='PENDING'&&next!==1)||(next===3&&!ready&&editable)} aria-current={activeStep===next?'step':undefined} onClick={()=>onStepChange(next)}><span>{activeStep>next?<Check size={16}/>:next}</span><strong>{title}</strong></button>;
    })}</nav>

    <section className="warehouse-step-body" aria-label={titles[activeStep-1]}>
      <div className="warehouse-step-intro"><span>Paso {activeStep} de 3</span><h4>{titles[activeStep-1]}</h4><p>{activeStep===3&&p.status==='DISPATCHED'?'Consulta el embalaje registrado para este envío.':activeStep===3&&p.status==='CONFIRMED'?'Marca el despacho cuando los paquetes salgan del almacén.':descriptions[activeStep-1]}</p></div>

      {activeStep===1?<>
        <ShippingSavedPackingViewer snapshot={p.proposal.plan} warehouse/>
        <ShippingPreparationCost preparation={p} onSaved={onSaved}/>
        <div className="warehouse-reference"><Package size={18}/><span><strong>{initial.length} paquete(s) propuestos</strong><small>Elige cada paquete en el simulador para revisar su contenido.</small></span></div>
      </>:null}

      {activeStep===2&&current?<>
        <div className="warehouse-progress-header"><div className="warehouse-measure-progress"><span><strong>{completed} de {packages.length}</strong> paquetes verificados</span><progress max={Math.max(packages.length,1)} value={completed}/></div>{editable?<button type="button" className="secondary-button" disabled={busy||!!validationError} onClick={()=>mutation.mutate('PREPARING')}>{mutation.isPending?'Guardando…':'Guardar avance'}</button>:null}</div>
        <div className="warehouse-package-tabs" aria-label="Paquete a medir">{packages.map((pkg,index)=><button key={index} type="button" aria-pressed={index===currentIndex} onClick={()=>setPackageIndex(index)}><span>{measured(pkg)?<CheckCircle2 size={17}/>:<Package size={17}/>}Paquete {index+1}</span><small>{measured(pkg)?'Verificado':'Por verificar'}</small></button>)}</div>
        <section className="warehouse-package-card"><header><div><span>Paquete {currentIndex+1}</span><h4>{current.name}</h4></div><span className="warehouse-content-count">{current.unitIds.length} unidades de envío</span></header>
          <div className="warehouse-product-chips">{grouped.map((item,index)=><span key={index}><strong>{item.count} {item.unit==='ROLLO'?'rollo(s)':item.unit==='CAJA'?'caja(s)':'pieza(s)'}</strong>{item.name}</span>)}</div>
          {!current.unitIds.length?<p className="warehouse-notice">Paquete vacío. Abre otro paquete y usa “Cambiar caja o distribuir productos” para mover su contenido aquí.</p>:null}
          {editable?<p className="warehouse-measure-hint"><Ruler size={17}/>Los valores son de referencia. Mide la caja cerrada y pésala antes de verificarlos.</p>:null}
          <div className="warehouse-measurements">{(['length','width','height','weightKg'] as const).map((key,index)=><label key={key}><span>{index===3?<Scale size={16}/>:<Ruler size={16}/>} {['Largo','Ancho','Alto','Peso bruto'][index]}</span><div><input aria-label={`${['Largo','Ancho','Alto','Peso bruto'][index]} del paquete ${currentIndex+1}`} type="number" inputMode="decimal" min="0.001" step="any" disabled={!editable||busy} value={current[key]||''} onChange={e=>patch({[key]:Number(e.target.value),measured:false})}/><span>{index===3?'kg':'cm'}</span></div></label>)}</div>
          <div className="warehouse-package-checks"><label><input type="checkbox" disabled={!editable||busy} checked={current.cut} onChange={e=>patch({cut:e.target.checked,measured:false})}/>La caja se recortó</label><label className={`warehouse-verified${current.measured?' is-verified':''}`}><input type="checkbox" disabled={!editable||busy||!current.unitIds.length||![current.length,current.width,current.height,current.weightKg].every(n=>n>0)} checked={current.measured===true} onChange={e=>patch({measured:e.target.checked})}/><span><strong>Peso y medidas verificados</strong><small>Confirmo que corresponden al paquete terminado.</small></span></label></div>
          <details className="warehouse-adjustments"><summary>Cambiar caja o distribuir productos</summary><label className="field"><span>Nombre del embalaje</span><input disabled={!editable||busy} value={current.name} onChange={e=>patch({name:e.target.value})}/></label><ul>{current.unitIds.map(id=><li key={id}><span>{unitMap.get(id)?.productName??id}</span>{editable?<select aria-label={`Mover ${id}`} value={currentIndex} disabled={busy} onChange={e=>move(id,Number(e.target.value))}>{packages.map((target,index)=><option key={index} value={index}>Paquete {index+1} · {target.name}</option>)}</select>:null}</li>)}</ul>{editable?<button type="button" className="secondary-button" disabled={busy||!!current.unitIds.length||packages.length<=1} onClick={()=>{setPackages(packages.filter((_,i)=>i!==currentIndex));setPackageIndex(0);}}>Eliminar paquete vacío</button>:null}</details>
        </section>
        <div className="warehouse-package-navigation">{editable?<button className="warehouse-text-button" type="button" disabled={busy} onClick={()=>{setPackages([...packages,{name:'Caja adicional',length:0,width:0,height:0,weightKg:0,cut:false,unitIds:[],measured:false}]);setPackageIndex(packages.length);}}>+ Agregar otro paquete</button>:<span/>}{currentIndex+1<packages.length?<button type="button" className="secondary-button" onClick={()=>setPackageIndex(currentIndex+1)}>Siguiente paquete<ArrowRight size={15}/></button>:null}</div>
        {validationError?<p role="status" className="warehouse-notice">{validationError}</p>:null}
      </>:null}

      {activeStep===3?<>
        {p.status==='CONFIRMED'||p.status==='DISPATCHED'?<div className="warehouse-success"><CheckCircle2 size={23}/><div><strong>{p.status==='DISPATCHED'?'Envío despachado':'Embalaje confirmado'}</strong><span>{p.status==='DISPATCHED'?'La preparación quedó registrada.':'Los datos reales quedaron guardados.'}</span></div></div>:null}
        <ShippingPreparationCost preparation={p} editable disabled={mutation.isPending||requote.isPending} onSaved={onSaved} onDirtyChange={setCostDirty} integrated onValueChange={setActualCost}/>
        <div className="warehouse-final-metrics"><div><span>Paquetes</span><strong>{packages.length}</strong></div><div><span>Peso bruto</span><strong>{fmt(totalWeight)} <small>kg</small></strong></div><div><span>Peso volumétrico</span><strong>{fmt(totalVolumetric)} <small>kg</small></strong></div></div>
        <div className="warehouse-final-packages">{packages.map((pkg,index)=><div key={index}><Package size={19}/><div><strong>Paquete {index+1} · {pkg.name}</strong><span>{fmt(pkg.length)} × {fmt(pkg.width)} × {fmt(pkg.height)} cm · {fmt(pkg.weightKg)} kg{pkg.cut?' · Caja recortada':''}</span></div>{measured(pkg)?<CheckCircle2 size={19}/>:null}</div>)}</div>
        {editable?<label className="field warehouse-notes"><span>Observaciones (opcional)</span><textarea value={notes} maxLength={5000} placeholder="Anota un cambio de caja o alguna indicación para el envío." onChange={e=>setNotes(e.target.value)}/></label>:notes?<p className="warehouse-notice">{notes}</p>:null}
        <details className="warehouse-extra"><summary>Servicio de envío y comparación</summary><p>{p.proposal.rate.service_name}</p><p className="shipping-quotes-muted">La tarifa original puede cambiar con las medidas reales.</p>{p.status==='CONFIRMED'?<button type="button" className="secondary-button" disabled={busy} onClick={()=>requote.mutate()}>{requote.isPending?'Consultando FedEx…':'Cotizar con medidas reales'}</button>:null}<p className="shipping-quotes-muted">Propuesta: {initial.length} paquete(s) · {fmt(initial.reduce((sum,pkg)=>sum+Math.ceil(pkg.length)*Math.ceil(pkg.width)*Math.ceil(pkg.height)/5000,0))} kg volumétricos.</p></details>
        <details className="warehouse-extra" open={!!p.actual_quote_id}><summary>Fotos y seguimiento (opcional)</summary><PreparationEvidence preparation={p}/></details>
      </>:null}
    </section>

    {mutation.error||requote.error?<p role="alert" className="form-error">{(mutation.error??requote.error)?.message}</p>:null}
    <footer className="warehouse-step-footer"><div>{activeStep>1?<button type="button" className="secondary-button" disabled={busy||costDirty} onClick={()=>onStepChange((activeStep-1) as PreparationStep)}><ArrowLeft size={16}/>Atrás</button>:null}</div><div className="warehouse-footer-actions">
      {activeStep===1?<button type="button" disabled={busy} onClick={()=>p.status==='PENDING'?mutation.mutate('PREPARING'):onStepChange(2)}>{mutation.isPending?'Iniciando…':p.status==='PENDING'?'Iniciar preparación':'Continuar al embalaje'}<ArrowRight size={16}/></button>:null}
      {activeStep===2?<button type="button" disabled={busy||!ready} onClick={()=>onStepChange(3)}>Revisar y confirmar<ArrowRight size={16}/></button>:null}
      {activeStep===3&&editable?<button type="button" disabled={busy||!costValid||!ready} onClick={()=>mutation.mutate('CONFIRMED')}>{mutation.isPending?'Confirmando…':'Confirmar embalaje real'}<Check size={16}/></button>:null}
      {activeStep===3&&p.status==='CONFIRMED'?<button type="button" disabled={busy||!costValid} onClick={()=>mutation.mutate('DISPATCHED')}>Marcar despachado<Truck size={16}/></button>:null}
      {activeStep===3&&p.status==='DISPATCHED'&&costDirty?<button type="button" disabled={busy||!costValid} onClick={()=>mutation.mutate('COST')}>Guardar cambios<Check size={16}/></button>:null}
      {activeStep===3&&p.status==='DISPATCHED'?<button type="button" disabled={busy||costDirty} onClick={leave}>{backLabel==='Historial de envíos'?'Volver al historial':'Volver a envíos'}<ArrowRight size={16}/></button>:null}
      {activeStep===3&&!costValid?<small>Introduce un costo real válido en MXN.</small>:null}
      {activeStep===2&&!ready?<small>Verifica los {packages.length} paquetes para continuar.</small>:null}
    </div></footer>
    <ShippingPreparationPrint preparation={p} packages={packages} notes={notes} actualCost={actualCost} costDirty={costDirty}/>
  </article>;
}
