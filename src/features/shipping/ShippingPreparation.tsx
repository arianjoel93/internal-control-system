import {UserName} from '../../components/UserName';
import {shippingPollingOptions} from './shippingQueryPolicy';
import {Search,SlidersHorizontal,RefreshCw,X,Package,UserRound,Truck,Coins,CircleCheck,UserRoundCheck,Clock3,ChevronRight,MapPin} from 'lucide-react';
import {formatShippingCost} from './shippingCostMath';
import {useEffect,useRef,useState} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {listShippingPreparations,submitShippingPreparation,type ShippingPreparation} from './shippingQuotesService';
import type {ShippingQuoteDetail} from '../../lib/types';
import {PreparationEditor,type PreparationStep} from './ShippingPreparationEditor';
import './shippingPreparation.css';
const initials=(name:string)=>name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase();
const labels={PENDING:'Pendiente',PREPARING:'En preparación',CONFIRMED:'Embalaje confirmado',DISPATCHED:'Despachada'};
export function SendToLogistics({quote,onSubmitted,selectedRateId,onBusyChange}:{quote:ShippingQuoteDetail;onSubmitted?:(quote:ShippingQuoteDetail)=>void;selectedRateId?:string;onBusyChange?:(busy:boolean)=>void}){
 const client=useQueryClient();
 const [localRateId,setRateId]=useState(quote.best_rate_id??quote.rates[0]?.id??'');
 const rateId=selectedRateId??localRateId;
 const mutation=useMutation({mutationFn:()=>submitShippingPreparation(quote.id,rateId,quote.submission_token),onSuccess:({preparation})=>{onSubmitted?.({...quote,submission_token:null,quote_number:preparation.proposal.quoteNumber});void client.invalidateQueries({queryKey:['shipping-preparations']});void client.invalidateQueries({queryKey:['shipping-quotes-history']});}});
 useEffect(()=>{onBusyChange?.(mutation.isPending||mutation.isSuccess);},[mutation.isPending,mutation.isSuccess,onBusyChange]);
 if(quote.status!=='SUCCESS'||!quote.rates.length)return null;
 return <div className="shipping-preparation-send">{selectedRateId===undefined?<label className="field"><span>Servicio elegido para preparar</span><select value={rateId} onChange={e=>setRateId(e.target.value)} disabled={mutation.isSuccess}>{quote.rates.map(r=><option key={r.id} value={r.id}>{r.service_name} · {r.total_amount} {r.currency}</option>)}</select></label>:null}<button type="button" disabled={mutation.isPending||mutation.isSuccess||!rateId} onClick={()=>mutation.mutate()}>{mutation.isSuccess?'Enviada a Logística':'Enviar a Logística'}</button>{mutation.error?<p role="alert" className="form-error">{mutation.error.message}</p>:null}</div>;
}
export function ShippingPreparationQueue(){
 const [status,setStatus]=useState(''),[search,setSearch]=useState(''),[selected,setSelected]=useState<ShippingPreparation|null>(null);
 const [page,setPage]=useState(1);
 const [openTool,setOpenTool]=useState<'search'|'filters'|null>(null);
 const searchRef=useRef<HTMLInputElement>(null),filterRef=useRef<HTMLSelectElement>(null);
 useEffect(()=>{if(openTool==='search')searchRef.current?.focus();if(openTool==='filters')filterRef.current?.focus();},[openTool]);
 const [editorStep,setEditorStep]=useState<PreparationStep>(1);
 const [activePackage,setActivePackage]=useState(0);
 const detailRef=useRef<HTMLDivElement>(null);
 const selectedId=selected?.id;
 useEffect(()=>{if(selectedId)detailRef.current?.scrollIntoView({block:'start'});},[selectedId]);
 const query=useQuery({queryKey:['shipping-preparations',status,page,search],queryFn:()=>listShippingPreparations(status,page,search),enabled:!selected,...shippingPollingOptions});
 const rows=query.data?.preparations??[];
 const total=query.data?.total??rows.length;
 if(selected)return <div ref={detailRef} className="shipping-preparation-detail"><PreparationEditor step={editorStep} onStepChange={setEditorStep} packageIndex={activePackage} setPackageIndex={setActivePackage} key={`${selected.id}:${selected.updated_at}`} preparation={selected} onClose={()=>setSelected(null)} onSaved={p=>{if(selected.status==='PENDING'&&p.status==='PREPARING')setEditorStep(2);if(p.status==='CONFIRMED'||p.status==='DISPATCHED')setEditorStep(3);setSelected(p);void query.refetch();}}/></div>;
 return <article className="panel shipping-preparation"><h3>Preparación de envíos</h3><div className="shipping-preparation-tools" onKeyDown={event=>{if(event.key==='Escape')setOpenTool(null);}}>
 <div className="shipping-preparation-toolbar">
 <button type="button" className="shipping-preparation-tool" aria-label="Buscar envíos" title="Buscar envíos" aria-expanded={openTool==='search'} aria-controls="preparation-search" data-active={openTool==='search'||!!search} onClick={()=>setOpenTool(openTool==='search'?null:'search')}><Search size={18}/>{search?<i/>:null}</button>
 <button type="button" className="shipping-preparation-tool" aria-label="Filtrar envíos" title="Filtrar envíos" aria-expanded={openTool==='filters'} aria-controls="preparation-filters" data-active={openTool==='filters'||!!status} onClick={()=>setOpenTool(openTool==='filters'?null:'filters')}><SlidersHorizontal size={18}/>{status?<i/>:null}</button>
 <button type="button" className="secondary-button shipping-preparation-refresh" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw size={16} className={query.isFetching?'is-refreshing':''}/>Actualizar</button>
 </div>
 <div id="preparation-search" className="shipping-preparation-reveal" data-open={openTool==='search'} aria-hidden={openTool!=='search'}><div><div className="shipping-preparation-search-field"><Search size={17}/><input ref={searchRef} disabled={openTool!=='search'} aria-label="Buscar envío" placeholder="Orden o vendedor" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/>{search?<button type="button" disabled={openTool!=='search'} aria-label="Limpiar búsqueda" onClick={()=>{setSearch('');setPage(1);searchRef.current?.focus();}}><X size={15}/></button>:null}<button type="button" disabled={openTool!=='search'} aria-label="Cerrar buscador" onClick={()=>setOpenTool(null)}><X size={17}/></button></div></div></div>
 <div id="preparation-filters" className="shipping-preparation-reveal" data-open={openTool==='filters'} aria-hidden={openTool!=='filters'}><div><div className="shipping-preparation-filter-field"><label htmlFor="preparation-status">Estado del envío</label><select id="preparation-status" ref={filterRef} disabled={openTool!=='filters'} value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="">Todos</option>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>{status?<button type="button" className="shipping-preparation-reset" disabled={openTool!=='filters'} onClick={()=>{setStatus('');setPage(1);}}>Limpiar</button>:null}<button type="button" className="shipping-preparation-close" disabled={openTool!=='filters'} aria-label="Cerrar filtros" onClick={()=>setOpenTool(null)}><X size={17}/></button></div></div></div>
 </div>
 {query.isLoading?<p>Cargando envíos…</p>:null}{query.error?<p role="alert" className="form-error">{query.error.message}</p>:null}
 <div className="shipping-preparation-table shipping-preparation-queue-table"><table role="table" aria-label="Envíos para preparación"><thead><tr><th scope="col"><span><Package size={14}/>Orden</span></th><th scope="col"><span><UserRound size={14}/>Vendedor y destino</span></th><th scope="col"><span><Truck size={14}/>Servicio</span></th><th scope="col" className="shipping-queue-money"><span><Coins size={14}/>Cotizado</span></th><th scope="col"><span><CircleCheck size={14}/>Estado</span></th><th scope="col"><span><UserRoundCheck size={14}/>Responsable</span></th><th scope="col"><span><Clock3 size={14}/>Actualización</span></th><th scope="col"><span className="shipping-queue-action-heading">Acciones</span></th></tr></thead><tbody>{rows.map(p=><tr key={p.id}>
 <td data-label="Orden"><strong className="shipping-queue-order">{p.order_name??'Sin orden'}</strong><small className="shipping-queue-quote">{p.proposal.quoteNumber}</small></td>
 <td data-label="Vendedor y destino"><div className="shipping-queue-person"><span className="shipping-queue-avatar" aria-hidden="true">{p.seller_name?initials(p.seller_name):<UserRound size={15}/>}</span><strong><UserName name={p.seller_name} email={p.seller_email} fallback="Vendedor sin nombre"/></strong></div><small className="shipping-queue-destination"><MapPin size={12}/>{[p.destination.city,p.destination.postalCode].filter(Boolean).join(' · ')||'Destino por revisar'}</small></td>
 <td data-label="Servicio"><span className="shipping-queue-service">{p.proposal.rate.service_name}</span></td>
 <td data-label="Cotizado" className="shipping-queue-money"><strong>{formatShippingCost(p.quoted_shipping_cost??p.proposal.rate.total_amount,p.cost_currency??p.proposal.rate.currency)}</strong><small>{p.cost_currency??p.proposal.rate.currency}</small></td>
 <td data-label="Estado"><span className={`shipping-preparation-status shipping-preparation-status-${p.status.toLowerCase()}`}>{labels[p.status]}</span></td>
 <td data-label="Responsable"><div className={`shipping-queue-person shipping-queue-assignee${!p.responsible_name?' is-unassigned':''}`}><span className="shipping-queue-avatar" aria-hidden="true">{p.responsible_name?initials(p.responsible_name):<UserRound size={15}/>}</span><span><UserName name={p.responsible_name} email={p.responsible_email} fallback={p.responsible_id||p.responsible_email?'Responsable sin nombre':'Sin asignar'}/></span></div></td>
 <td data-label="Actualización" className="shipping-queue-updated"><time dateTime={p.updated_at}>{new Date(p.updated_at).toLocaleDateString('es-MX',{day:'2-digit',month:'short',year:'numeric',timeZone:'America/Mexico_City'})}</time><small>{new Date(p.updated_at).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'America/Mexico_City'})}</small></td>
 <td data-label="Acciones"><button type="button" className="shipping-queue-review" onClick={()=>{setEditorStep(1);setActivePackage(0);setSelected(p);}}>Revisar<ChevronRight size={14}/></button></td>
 </tr>)}</tbody></table></div>{!query.isLoading&&!rows.length?<p>No hay envíos en esta vista.</p>:null}
 <div className="pagination-row"><span>Página {page} · {total} envíos</span><div><button type="button" className="secondary-button" disabled={page<=1} onClick={()=>setPage(page-1)}>Anterior</button><button type="button" className="secondary-button" disabled={page*20>=total} onClick={()=>setPage(page+1)}>Siguiente</button></div></div>
 </article>;
}
