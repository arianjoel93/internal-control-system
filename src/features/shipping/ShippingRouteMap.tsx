import {useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useQuery} from '@tanstack/react-query';
import L from 'leaflet';
import {CarFront,MapPin,Route,Package,Navigation,Maximize2} from 'lucide-react';
import type {ShippingAddressSnapshot,ShippingQuoteDetail} from '../../lib/types';
import {UserName} from '../../components/UserName';
import {getShippingRoute,loadShippingPostalLocations} from './shippingRouteService';
import {routeMidpoint,type RoutePoint} from './shippingRouteMath';
import 'leaflet/dist/leaflet.css';
import './shippingRouteMap.css';

type Props={
  origin:ShippingAddressSnapshot;destination:ShippingAddressSnapshot;quote:ShippingQuoteDetail|null;
  products:string[];orderName:string;customerName?:string|null;seller?:string|null;productCount:number;
  packageCount:number;grossWeight:number;billableWeight:number;priceLabel:string;
};
const format=(n:number)=>new Intl.NumberFormat('es-MX',{maximumFractionDigits:1}).format(n);
const address=(a:ShippingAddressSnapshot)=>[a.city,a.stateOrProvinceCode,a.postalCode,a.countryCode].filter(Boolean).join(', ');
const carSvg='<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 2-5h10l2 5M5 8h14l2 4v6H3v-6zM5 18v3m14-3v3M3 12h18"/><circle cx="7" cy="15" r="1"/><circle cx="17" cy="15" r="1"/></svg>';

export default function ShippingRouteMap(props:Props){
  const {origin,destination,quote}=props;
  const mapNode=useRef<HTMLDivElement>(null),mapRef=useRef<L.Map|null>(null);
  const [tileError,setTileError]=useState(false);
  const popupNode=useMemo(()=>document.createElement('div'),[]);
  const locations=useQuery({queryKey:['shipping-postal-locations'],queryFn:loadShippingPostalLocations,staleTime:Infinity,retry:1});
  const from=origin.countryCode?.toUpperCase()==='MX'?locations.data?.[origin.postalCode??'']:undefined;
  const to=destination.countryCode?.toUpperCase()==='MX'?locations.data?.[destination.postalCode??'']:undefined;
  const routeQuery=useQuery({queryKey:['shipping-map-route',from,to],queryFn:()=>getShippingRoute(from!,to!),enabled:!!from&&!!to,staleTime:24*60*60*1000,retry:false});
  const route=routeQuery.data;
  const points=useMemo(()=>route?.points??(from&&to?[from,to]:null),[route,from,to]);
  const bestRate=quote?.rates.find(r=>r.id===quote.best_rate_id)??null;
  const service=quote?.best_service_name??bestRate?.service_name??'Tarifa por consultar';
  const delivery=quote?.best_delivery_label??bestRate?.delivery_label;
  function fit(){if(mapRef.current&&points)mapRef.current.fitBounds(L.latLngBounds(points),{padding:[35,45],maxZoom:12});}
  useEffect(()=>{
    if(!mapNode.current||!points||!from||!to)return;
    const map=L.map(mapNode.current,{scrollWheelZoom:false,zoomControl:true});mapRef.current=map;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    }).on('tileerror',()=>setTileError(true)).on('tileload',()=>setTileError(false)).addTo(map);
    L.polyline(points,{color:'#fff',weight:9,opacity:.9}).addTo(map);
    L.polyline(points,{color:'#286f7e',weight:5,opacity:.95,dashArray:route?.kind==='road'?undefined:'8 9'}).addTo(map);
    const endpoint=(point:RoutePoint,label:string,kind:string)=>L.marker(point,{icon:L.divIcon({className:`shipping-route-pin ${kind}`,html:'<span></span>',iconSize:[22,22],iconAnchor:[11,11]}),title:label,alt:label}).bindTooltip(label,{direction:'top',offset:[0,-12]}).addTo(map);
    endpoint(from,'Origen · Corporación Tectronic','is-origin');endpoint(to,'Destino · zona postal','is-destination');
    const vehicle=L.marker(routeMidpoint(points),{icon:L.divIcon({className:'shipping-route-vehicle',html:carSvg,iconSize:[48,48],iconAnchor:[24,24]}),title:'Ver resumen del envío',alt:'Ver resumen del envío',keyboard:true}).addTo(map);
    vehicle.bindPopup(popupNode,{className:'shipping-route-popup',maxWidth:330,minWidth:220,maxHeight:Math.max(220,mapNode.current.clientHeight-110),autoPanPadding:L.point(15,15),offset:L.point(0,-20)});
    vehicle.on('mouseover',()=>vehicle.openPopup());
    const el=vehicle.getElement();const focus=()=>vehicle.openPopup();el?.addEventListener('focus',focus);
    map.fitBounds(L.latLngBounds(points),{padding:[35,45],maxZoom:12});
    const observer=new ResizeObserver(()=>{map.invalidateSize();map.fitBounds(L.latLngBounds(points),{padding:[35,45],maxZoom:12});});observer.observe(mapNode.current);
    return()=>{observer.disconnect();el?.removeEventListener('focus',focus);map.remove();mapRef.current=null;};
  },[points,from,to,route?.kind,popupNode]);

  const distance=route?`${format(route.distanceKm)} km`:routeQuery.isFetching?'Calculando distancia…':'—';
  return <article className="panel shipping-route-card" aria-label="Mapa del envío">
    <header className="shipping-route-heading"><div><span className="shipping-route-eyebrow"><Route size={15}/>ORIGEN Y DESTINO</span><h3>El recorrido de tu envío</h3></div><span className="shipping-route-distance"><Navigation size={15}/>{distance}</span></header>
    <div className="shipping-route-addresses"><div><i className="is-origin"/><span><small>Salida</small><strong>Corporación Tectronic</strong><span>{address(origin)}</span></span></div><div><i className="is-destination"/><span><small>Entrega</small><strong>{props.customerName||destination.city||'Destino'}</strong><span>{address(destination)}</span></span></div></div>
    {points?<div className="shipping-route-stage"><div ref={mapNode} className="shipping-route-map" role="region" aria-label="Mapa interactivo de origen y destino"/><button type="button" className="shipping-route-fit" onClick={fit} aria-label="Ver recorrido completo" title="Ver recorrido completo"><Maximize2 size={18}/></button>{tileError?<span className="shipping-route-tile-error" role="status">El fondo del mapa no está disponible.</span>:null}</div>:<div className="shipping-route-empty" role="status"><MapPin size={28}/><strong>{locations.isFetching?'Preparando el mapa…':'Ubicación no disponible'}</strong><span>{locations.isFetching?'Localizando las zonas postales del envío.':'No se encontraron coordenadas para ambos códigos postales. La cotización sigue disponible.'}</span></div>}
    <footer className="shipping-route-footer"><span><CarFront size={16}/>{routeQuery.isFetching?'Calculando ruta de referencia…':route?.kind==='road'?'Ruta estimada por carretera':'Conexión en línea recta'}. Ubicaciones aproximadas por C.P.; sin seguimiento en vivo.</span><span>Datos: <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a>{route?.kind==='road'?<> · <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">OSRM / FOSSGIS</a></>:null} · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Corregir mapa</a></span></footer>
    {createPortal(<div className="shipping-route-shipment"><div className="shipping-route-popup-title"><span><Package size={17}/>Resumen del envío</span><small>{quote?.quote_number??'Nueva cotización'}</small></div><h4>{props.orderName}</h4>{props.customerName?<p>{props.customerName}</p>:null}<dl><div><dt>Vendedor</dt><dd><UserName name={props.seller?.includes('@')?null:props.seller} email={props.seller?.includes('@')?props.seller:null} fallback="Sin asignar"/></dd></div><div><dt>Servicio de referencia</dt><dd>{service}</dd></div>{delivery?<div><dt>Entrega estimada FedEx</dt><dd>{delivery}</dd></div>:null}<div><dt>Productos / paquetes</dt><dd>{props.productCount} / {props.packageCount}</dd></div><div><dt>Peso bruto</dt><dd>{format(props.grossWeight)} kg</dd></div><div><dt>Peso facturable</dt><dd>{format(props.billableWeight)} kg</dd></div><div><dt>Distancia {route?.kind==='road'?'por carretera':'en línea recta'}</dt><dd>{distance}</dd></div></dl><div className="shipping-route-popup-price"><span>Mejor tarifa cotizada</span><strong>{props.priceLabel}</strong></div><details className="shipping-route-popup-products"><summary>Productos incluidos ({props.productCount})</summary><ul>{props.products.map((name,index)=><li key={index}>{name}</li>)}</ul></details>{quote?.packages.length?<details className="shipping-route-popup-products"><summary>Medidas de los paquetes ({quote.packages.length})</summary><ul>{quote.packages.map((p,index)=><li key={p.id??index}>Paquete {index+1} · {format(p.length)} × {format(p.width)} × {format(p.height)} {p.dimension_unit}</li>)}</ul></details>:null}<small className="shipping-route-popup-note">Recorrido orientativo; puede diferir del utilizado por FedEx.</small></div>,popupNode)}
  </article>;
}
