import {useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useQuery} from '@tanstack/react-query';
import L from 'leaflet';
import {MapPin,Truck,Eye,RefreshCw} from 'lucide-react';
import type {ShippingQuoteRow} from '../../lib/types';
import {UserName} from '../../components/UserName';
import {loadShippingPostalLocations} from './shippingRouteService';
import {routeMidpoint,type RoutePoint} from './shippingRouteMath';
import 'leaflet/dist/leaflet.css';
import './shippingRouteMap.css';
import './shippingHistoryMap.css';
const car='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m5 8 2-5h10l2 5M5 8h14l2 4v6H3v-6zM5 18v3m14-3v3M3 12h18"/><circle cx="7" cy="15" r="1"/><circle cx="17" cy="15" r="1"/></svg>';
const money=(n:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(n);
export default function ShippingHistoryMap({rows,loading,error,onSelect}:{rows:ShippingQuoteRow[];loading:boolean;error?:string;onSelect:(id:string)=>void}){
 const node=useRef<HTMLDivElement>(null),mapRef=useRef<L.Map|null>(null);
 const markers=useRef(new Map<string,()=>void>());
 const popupRef=useRef<L.Popup|null>(null);
 const [selected,setSelected]=useState<ShippingQuoteRow|null>(null);
 const host=useMemo(()=>document.createElement('div'),[]);
 const postal=useQuery({queryKey:['shipping-postal-locations'],queryFn:loadShippingPostalLocations,staleTime:Infinity,retry:1});
 const located=useMemo(()=>rows.flatMap(quote=>{
  const from=quote.origin?.countryCode?.toUpperCase()==='MX'?postal.data?.[quote.origin.postalCode]:undefined;
  const to=quote.destination?.countryCode?.toUpperCase()==='MX'?postal.data?.[quote.destination.postalCode]:undefined;
  return from&&to?[{quote,from,to}]:[];
 }),[rows,postal.data]);
 useEffect(()=>{
  if(!node.current||!located.length)return;
  const map=L.map(node.current,{scrollWheelZoom:false,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false});mapRef.current=map;const registry=markers.current;
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'}).addTo(map);
  const groups=new Map<string,{count:number;index:number}>();
  for(const item of located){const key=JSON.stringify([item.from,item.to]);const group=groups.get(key)??{count:0,index:0};group.count++;groups.set(key,group);}
  for(const {quote,from,to} of located){
   const group=groups.get(JSON.stringify([from,to]))!;const index=group.index++;const fraction=(index+1)/(group.count+1);
   const vehiclePoint:RoutePoint=group.count===1?routeMidpoint([from,to]):[from[0]+(to[0]-from[0])*fraction,from[1]+(to[1]-from[1])*fraction];
   const dispatched=quote.logistics_status==='DISPATCHED',color=dispatched?'#16a34a':'#d69b13';
   const line=L.polyline([from,to],{color,weight:3,opacity:.65,dashArray:dispatched?undefined:'7 7'}).addTo(map);
   L.circleMarker(from,{radius:5,color:'#fff',weight:2,fillColor:color,fillOpacity:1}).addTo(map);
   L.circleMarker(to,{radius:6,color:'#fff',weight:2,fillColor:color,fillOpacity:1}).addTo(map);
   const marker=L.marker(vehiclePoint,{icon:L.divIcon({className:'shipping-route-vehicle shipping-history-car '+(dispatched?'is-dispatched':'is-pending'),html:car,iconSize:[40,40],iconAnchor:[20,20]}),title:`${quote.odoo_order_name??quote.quote_number} · ${dispatched?'Despachada':'Pendiente de despacho'}`,alt:`Ver envío ${quote.odoo_order_name??quote.quote_number}`}).addTo(map);
   const open=()=>{marker.setZIndexOffset(1000);setSelected(quote);const popup=L.popup({className:'shipping-route-popup',maxWidth:330,minWidth:220,maxHeight:300,autoPanPadding:L.point(20,20)}).setLatLng(marker.getLatLng()).setContent(host).openOn(map);popupRef.current=popup;};
   registry.set(quote.id,open);marker.on('mouseover click',open);marker.getElement()?.addEventListener('focus',open);line.on('click',open);
  }
  let mounted=true;
  const fit=()=>map.fitBounds(L.latLngBounds(located.flatMap(x=>[x.from,x.to]) as RoutePoint[]),{padding:[40,45],maxZoom:11,animate:false});fit();
  const observer=new ResizeObserver(()=>{if(mounted){map.invalidateSize({pan:false,animate:false});fit();}});observer.observe(node.current);
  return()=>{mounted=false;observer.disconnect();registry.clear();popupRef.current=null;map.stop();map.closePopup();map.remove();mapRef.current=null;};
 },[located,host]);
 // React fills the shared popup after selection; recalculate its size and pan once content exists.
 useEffect(()=>{popupRef.current?.update();},[selected]);
 const dispatched=rows.filter(q=>q.logistics_status==='DISPATCHED').length;
 return <section className="shipping-history-map" aria-label="Mapa de cotizaciones enviadas a Logística">
  <div className="shipping-history-map-legend"><span><i className="is-dispatched"/>{dispatched} despachados</span><span><i className="is-pending"/>{rows.length-dispatched} pendientes de despacho</span>{loading?<span><RefreshCw size={14}/>Cargando envíos…</span>:null}</div>
  {error||postal.error?<p role="alert" className="form-error">{error??'No se pudieron cargar las ubicaciones del mapa.'}</p>:null}
  {located.length?<div ref={node} className="shipping-route-map shipping-history-map-stage" role="region" aria-label="Mapa interactivo de todos los envíos del periodo"/>:<div className="shipping-route-empty"><MapPin size={28}/><strong>{loading||postal.isFetching?'Cargando envíos…':rows.length?'Sin ubicaciones disponibles':'No hay envíos en este periodo'}</strong><span>{rows.length?'Las ubicaciones se obtienen de los códigos postales del envío.':'Los envíos aparecerán aquí al enviarlos a Logística.'}</span></div>}
  {rows.length?<details className="shipping-history-map-index"><summary>Seleccionar envío ({rows.length})</summary><div>{rows.map(row=><button type="button" key={row.id} onClick={()=>{const open=markers.current.get(row.id);if(open)open();else onSelect(row.id);}}><i className={row.logistics_status==='DISPATCHED'?'is-dispatched':'is-pending'}/><span><strong>{row.odoo_order_name??row.quote_number}</strong><small>{row.destination.city??row.destination.postalCode} · {row.logistics_status==='DISPATCHED'?'Despachada':'Pendiente de despacho'}</small></span></button>)}</div></details>:null}
  <p className="shipping-history-map-caption">Conexiones aproximadas entre zonas postales; sin seguimiento en vivo. {located.length} de {rows.length} envíos ubicados. {rows.length-located.length>0&&!postal.isFetching?`${rows.length-located.length} sin coordenadas disponibles.`:''} <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a></p>
  {selected?createPortal(<div className="shipping-route-shipment"><div className="shipping-route-popup-title"><span><Truck size={16}/>{selected.logistics_status==='DISPATCHED'?'Despachada':'Pendiente de despacho'}</span><small>{selected.quote_number}</small></div><h4>{selected.odoo_order_name??'Sin orden'}</h4><dl><div><dt>Vendedor</dt><dd><UserName name={selected.user_name} email={selected.user_email}/></dd></div><div><dt>Destino</dt><dd>{[selected.destination.city,selected.destination.postalCode].filter(Boolean).join(' · ')}</dd></div><div><dt>Servicio</dt><dd>{selected.submitted_rate?.service_name??selected.best_service_name??'Sin servicio'}</dd></div><div><dt>Paquetes</dt><dd>{selected.package_count}</dd></div><div><dt>Peso facturable</dt><dd>{selected.total_billable_weight} {selected.weight_unit}</dd></div><div><dt>Enviado a Logística</dt><dd>{new Date(selected.submitted_at??selected.created_at).toLocaleDateString('es-MX',{timeZone:'America/Mexico_City'})}</dd></div></dl><div className="shipping-route-popup-price"><span>Costo cotizado al enviar</span><strong>{selected.submitted_cost_mxn!=null?money(selected.submitted_cost_mxn):'Sin costo registrado'}</strong></div><button type="button" className="shipping-history-map-detail" onClick={()=>onSelect(selected.id)}><Eye size={16}/>Ver información completa</button></div>,host):null}
 </section>;
}
