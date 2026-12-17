import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Box, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import type { ShippingPackageType } from '../../lib/types';
import { deleteShippingPackageType, saveShippingPackageType, saveShippingPackingEngine, type ShippingBootstrap, type ShippingPackageTypeDraft } from './shippingQuotesService';
import { PackingModal, PackingNumber } from './ShippingPackingWorkspace';
import { fmtPacking } from './packingPreview';
import { DEFAULT_PACKING_ENGINE, PACKING_ENGINE_LABELS, type PackingEngine } from '../../../supabase/functions/_shared/shipping-packing';

const engines = [
  { id:'LUNA_1_0', description:'Motor original. Mantiene las reglas y estrategias actuales.' },
  { id:'SOL_1_1', description:'Compara el pedido completo: cajas propias, presentaciones cerradas y combinaciones de embalaje. Por defecto utiliza la estrategia Equilibrado.' },
] as const;

function PackingEngineSettings({config}: {config: ShippingBootstrap['config']}) {
  const active = config?.packing_engine ?? DEFAULT_PACKING_ENGINE;
  const localPreview = Boolean(config?.packing_engine_local_preview);
  const canSave = Boolean(config?.packing_engine);
  const [selected, setSelected] = useState<PackingEngine>(active);
  const client = useQueryClient();
  useEffect(() => { setSelected(active); }, [active]);
  const save = useMutation({
    mutationFn: (engine: PackingEngine) => saveShippingPackingEngine(engine, config),
    onSuccess: ({config: updated}) => {
      client.setQueriesData<ShippingBootstrap>({queryKey:['shipping-quotes-bootstrap']},
        previous => previous ? {...previous,config:updated} : previous);
      setSelected(updated.packing_engine ?? DEFAULT_PACKING_ENGINE);
      void client.invalidateQueries({queryKey:['shipping-quotes-bootstrap']});
    },
  });
  return <section className="shipping-engine-settings" aria-labelledby="shipping-engine-title">
    <div className="shipping-engine-heading">
      <div><h3 id="shipping-engine-title">Motor de embalaje</h3><p>{localPreview ? 'Prueba ambos motores en este navegador sin modificar producción.' : 'Selecciona el motor que utilizará el cotizador para las nuevas cotizaciones de todos los usuarios.'}</p></div>
      <span className="shipping-engine-active">{localPreview ? 'Prueba local' : 'Activo'}: {PACKING_ENGINE_LABELS[active]}</span>
    </div>
    <div className="shipping-engine-select-field">
      <label className="field" htmlFor="shipping-packing-engine"><span>Modelo del motor</span>
        <select id="shipping-packing-engine" value={selected} disabled={save.isPending || !canSave} aria-describedby="shipping-engine-description" onChange={event=>{save.reset();setSelected(event.target.value as PackingEngine);}}>
          {engines.map(({id})=><option key={id} value={id}>{PACKING_ENGINE_LABELS[id]}</option>)}
        </select>
      </label>
      <small id="shipping-engine-description">{engines.find(({id})=>id===selected)?.description}</small>
    </div>
    <div className="shipping-engine-footer">
      <div aria-live="polite">{!config ? <small>Guarda primero la configuración de FedEx.</small> :
        !canSave ? <small>La función de selección global todavía no está habilitada en el servidor.</small> :
        save.error ? <p className="form-error">{save.error.message}</p> :
        save.isSuccess && selected===active ? <small>{localPreview ? 'Motor guardado para pruebas locales.' : 'Motor guardado correctamente.'}</small> :
        selected!==active ? <small>Cambio pendiente de guardar.</small> : <small>Las cotizaciones anteriores no se modifican.</small>}</div>
      <button type="button" disabled={!canSave || selected===active || save.isPending} onClick={()=>save.mutate(selected)}><Save size={16}/>{save.isPending?'Guardando...':'Guardar motor'}</button>
    </div>
  </section>;
}


function newDraft(): ShippingPackageTypeDraft {
  return { name:'',internal_code:'',description:null,length:null,width:null,height:null,
    internal_length:null,internal_width:null,internal_height:null,external_length:null,external_width:null,external_height:null,
    empty_weight:0,max_weight:null,max_fill_percent:90,box_cost:0,dimension_unit:'CM',weight_unit:'KG',
    sort_order:100,is_active:true,fedex_packaging_type:'YOUR_PACKAGING' };
}
export function ShippingPackagingSettings({packageTypes,config}: {packageTypes:ShippingPackageType[];config:ShippingBootstrap['config']}) {
  const [draft,setDraft]=useState<ShippingPackageTypeDraft|null>(null);
  const [removing,setRemoving]=useState<ShippingPackageType|null>(null);
  const [search,setSearch]=useState('');
  const client=useQueryClient();
  const save=useMutation({mutationFn:saveShippingPackageType,onSuccess:()=>{setDraft(null);void client.invalidateQueries({queryKey:['shipping-quotes-bootstrap']});}});
  const remove=useMutation({mutationFn:deleteShippingPackageType,onSuccess:()=>{setRemoving(null);void client.invalidateQueries({queryKey:['shipping-quotes-bootstrap']});}});
  const filtered=packageTypes.filter(t=>`${t.name} ${t.internal_code}`.toLocaleLowerCase('es-MX').includes(search.toLocaleLowerCase('es-MX')));
  function update(p:Partial<ShippingPackageTypeDraft>){setDraft(d=>d?{...d,...p}:d);}
  return <article className="panel shipping-packaging-settings">
    <div className="panel-header"><div><h2>Embalajes</h2><p>Medidas internas para acomodar los productos. Medidas externas y peso bruto para FedEx.</p></div><Box size={24}/></div>
    <div className="shipping-packing-toolbar"><input aria-label="Buscar embalaje" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar nombre o código"/><button type="button" onClick={()=>{save.reset();setDraft(newDraft());}}><Plus size={16}/>Nuevo embalaje</button></div>
    <div className="table-wrap shipping-mobile-records"><table role="table" className="records-table shipping-packing-catalog"><thead><tr><th>Embalaje</th><th>Medidas internas / externas</th><th>Peso vacío / máximo</th><th>Ocupación</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
      {filtered.map(t=><tr key={t.id}><td data-label="Embalaje">{t.name}<small>{t.internal_code}</small></td><td data-label="Medidas internas / externas">{t.internal_length??t.length} × {t.internal_width??t.width} × {t.internal_height??t.height}<small>{t.external_length??t.length} × {t.external_width??t.width} × {t.external_height??t.height} {t.dimension_unit.toLowerCase()}</small></td>
        <td data-label="Peso vacío / máximo">{fmtPacking(Number(t.empty_weight))} / {fmtPacking(Number(t.max_weight))} {t.weight_unit.toLowerCase()}</td><td data-label="Ocupación">{t.max_fill_percent??100} %</td><td data-label="Estado">{t.is_active?'Activo':'Inactivo'}</td><td data-label="Acciones"><div className="shipping-packing-actions"><button type="button" className="shipping-catalog-icon" aria-label={`Editar ${t.name}`} title="Editar" onClick={()=>{save.reset();setDraft({...newDraft(),...t});}}><Pencil size={16}/></button><button type="button" className="shipping-catalog-icon shipping-delete-action" aria-label={`Borrar ${t.name}`} title="Borrar" onClick={()=>{remove.reset();setRemoving(t);}}><Trash2 size={16}/></button></div></td></tr>)}
    </tbody></table></div>
    {!filtered.length?<p>No hay embalajes que coincidan. Agrega uno con las medidas reales de tus cajas.</p>:null}
    <PackingEngineSettings config={config} />
    {draft?<PackingModal title={draft.id?'Editar embalaje':'Nuevo embalaje'} onClose={()=>{if(!save.isPending)setDraft(null);}}>
      <form onSubmit={e=>{e.preventDefault();save.mutate({...draft,length:draft.internal_length,width:draft.internal_width,height:draft.internal_height});}}>
        <div className="shipping-packing-fields"><label className="field"><span>Nombre</span><input required value={draft.name} onChange={e=>update({name:e.target.value})}/></label><label className="field"><span>Código interno</span><input required value={draft.internal_code} onChange={e=>update({internal_code:e.target.value})}/></label>
          <label className="field"><span>Unidad de medidas</span><select value={draft.dimension_unit} onChange={e=>update({dimension_unit:e.target.value as 'CM'|'IN'})}><option value="CM">Centímetros</option><option value="IN">Pulgadas</option></select></label>
          <label className="field"><span>Unidad de peso</span><select value={draft.weight_unit} onChange={e=>update({weight_unit:e.target.value as 'KG'|'LB'})}><option value="KG">Kilogramos</option><option value="LB">Libras</option></select></label></div>
        <h4>Dimensiones internas · espacio útil</h4><div className="shipping-packing-fields">{(['length','width','height'] as const).map((k,i)=><PackingNumber key={k} label={['Largo','Ancho','Alto'][i]} value={draft[`internal_${k}`]} min={0.01} onChange={v=>update({[`internal_${k}`]:v})}/>)}</div>
        <h4>Dimensiones externas · cotización FedEx</h4><div className="shipping-packing-fields">{(['length','width','height'] as const).map((k,i)=><PackingNumber key={k} label={['Largo','Ancho','Alto'][i]} value={draft[`external_${k}`]} min={draft[`internal_${k}`]??0.01} onChange={v=>update({[`external_${k}`]:v})}/>)}</div>
        <div className="shipping-packing-fields"><PackingNumber label="Peso del embalaje vacío" value={draft.empty_weight} onChange={v=>update({empty_weight:v})}/><PackingNumber label="Peso bruto máximo" value={draft.max_weight} min={0.001} onChange={v=>update({max_weight:v})}/><label className="field"><span>Ocupación máxima (%)</span><input required type="number" min="1" max="100" step="any" value={draft.max_fill_percent??90} onChange={e=>update({max_fill_percent:Number(e.target.value)})}/></label><PackingNumber label="Costo del embalaje (MXN, opcional)" value={draft.box_cost} onChange={v=>update({box_cost:v})} required={false}/><PackingNumber label="Prioridad (menor primero)" value={draft.sort_order} onChange={v=>update({sort_order:v??100})}/><label className="field"><span>Observaciones</span><input value={draft.description??''} onChange={e=>update({description:e.target.value})}/></label></div>
        <label className="shipping-packing-checks"><input type="checkbox" checked={draft.is_active} onChange={e=>update({is_active:e.target.checked})}/>Embalaje activo</label>
        {save.error?<p className="form-error">{save.error.message}</p>:null}<div className="shipping-packing-actions"><button type="submit" disabled={save.isPending}><Save size={16}/>{save.isPending?'Guardando...':'Guardar embalaje'}</button></div>
      </form>
    </PackingModal>:null}
    {removing?<PackingModal title="Eliminar embalaje" onClose={()=>{if(!remove.isPending)setRemoving(null);}}><p>¿Eliminar {removing.name}? Dejará de estar disponible para nuevos planes. Las cotizaciones guardadas conservarán su información.</p>{remove.error?<p className="form-error">{remove.error.message}</p>:null}<div className="shipping-packing-actions"><button type="button" disabled={remove.isPending} onClick={()=>remove.mutate(removing.id)}>{remove.isPending?'Eliminando...':'Confirmar eliminación'}</button></div></PackingModal>:null}
  </article>;
}
