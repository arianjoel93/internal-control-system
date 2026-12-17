import {UserName} from '../../components/UserName';
import {formatShippingCost} from './shippingCostMath';
import {shippingQuoteCostMxn} from '../../../supabase/functions/_shared/shipping-costs';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {getShippingPreparationPhotos,getShippingPreparationEvents,getShippingPreparationQuote,uploadShippingPreparationPhoto,type ShippingPreparation} from './shippingQuotesService';
export function PreparationEvidence({preparation:p}:{preparation:ShippingPreparation}){
 const client=useQueryClient();
 const mxn=(rate:ShippingPreparation['proposal']['rate'])=>{try{return formatShippingCost(shippingQuoteCostMxn(rate,p.cost_conversion?.rate??0),'MXN');}catch{return 'Conversión a MXN pendiente';}};
 const photos=useQuery({queryKey:['preparation-photos',p.id],queryFn:()=>getShippingPreparationPhotos(p.id),staleTime:15*60*1000});
 const events=useQuery({queryKey:['preparation-events',p.id,p.updated_at],queryFn:()=>getShippingPreparationEvents(p.id)});
 const quote=useQuery({queryKey:['preparation-quote',p.id,p.actual_quote_id],queryFn:()=>getShippingPreparationQuote(p.id),enabled:!!p.actual_quote_id});
 const upload=useMutation({mutationFn:(file:File)=>uploadShippingPreparationPhoto(p.id,file),onSuccess:()=>{void client.invalidateQueries({queryKey:['preparation-photos',p.id]});void client.invalidateQueries({queryKey:['preparation-events',p.id]});}});
 const actions:Record<string,string>={SUBMITTED:'Enviada a Logística',PREPARING:'Preparación guardada',CONFIRMED:'Embalaje confirmado',DISPATCHED:'Despachado',PHOTO_ADDED:'Foto agregada',COST_UPDATED:'Costo real actualizado',REQUOTED:'Recotizada con medidas reales'};
 return <><section className="shipping-preparation-evidence"><h4>Evidencias del embalaje</h4>{['PREPARING','CONFIRMED'].includes(p.status)?<label className="field"><span>Agregar foto · JPG, PNG o WebP · máximo 5 MB</span><input type="file" accept="image/jpeg,image/png,image/webp" disabled={upload.isPending} onChange={e=>{const file=e.target.files?.[0];if(file)upload.mutate(file);e.target.value='';}}/></label>:null}
 {upload.isPending?<p>Subiendo evidencia…</p>:null}{upload.error||photos.error?<p className="form-error" role="alert">{(upload.error??photos.error)?.message}</p>:null}
 <div className="shipping-preparation-photos">{photos.data?.photos.map(photo=><a key={photo.id} href={photo.url} target="_blank" rel="noopener noreferrer"><img loading="lazy" src={photo.url} alt={photo.file_name}/><span>{photo.file_name}</span></a>)}</div></section>
 {quote.error?<p className="form-error">{quote.error.message}</p>:null}{quote.data?.quote?<section><h4>Tarifas con embalaje real · {quote.data.quote.quote_number}</h4><p>Propuesta original: {formatShippingCost(p.quoted_shipping_cost,'MXN')} · {p.proposal.rate.service_name}. Compara el mismo servicio y moneda; son tarifas estimadas.</p>{quote.data.quote.status==='ERROR'?<p className="form-error">{quote.data.quote.error_message}</p>:null}<div className="shipping-preparation-table"><table><thead><tr><th>Servicio</th><th>Importe</th></tr></thead><tbody>{quote.data.quote.rates.map(rate=><tr key={rate.id}><td>{rate.service_name}</td><td>{mxn(rate)}</td></tr>)}</tbody></table></div></section>:null}
 <details><summary>Historial de preparación</summary>{events.error?<p className="form-error">{events.error.message}</p>:null}<ul>{events.data?.events.map(event=><li key={event.id}>{actions[event.action]??event.action} · <UserName email={event.actor_email}/> · {new Date(event.created_at).toLocaleString('es-MX')}</li>)}</ul></details></>;
}
