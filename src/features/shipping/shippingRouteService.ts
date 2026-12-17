import {distanceKm,parseRoadRoute,type RoutePoint,type ShippingRoute} from './shippingRouteMath';

type PostalLookup=Record<string,RoutePoint>;
let postalPromise:Promise<PostalLookup>|undefined;
export function loadShippingPostalLocations(){
  if(!postalPromise)postalPromise=fetch(`${import.meta.env.BASE_URL??'/'}data/shipping-mx-postal.json`).then(async r=>{
    if(!r.ok)throw new Error('No se pudieron cargar las ubicaciones.');
    return await r.json() as PostalLookup;
  }).catch(error=>{postalPromise=undefined;throw error;});
  return postalPromise;
}
const routeCache=new Map<string,Promise<ShippingRoute>>();
let queue:Promise<unknown>=Promise.resolve();
let lastRequest=0;
// Public FOSSGIS service: modest interactive use, one request/second per client,
// repeated routes deduplicated. Only postal coordinates leave the application.
export function getShippingRoute(origin:RoutePoint,destination:RoutePoint):Promise<ShippingRoute>{
  const base=import.meta.env.VITE_SHIPPING_ROUTING_URL??'https://routing.openstreetmap.de/routed-car/route/v1/driving';
  const key=JSON.stringify([base,origin,destination]);
  const existing=routeCache.get(key);if(existing)return existing;
  const fallback:ShippingRoute={points:[origin,destination],distanceKm:distanceKm(origin,destination),kind:'direct'};
  const request=queue.catch(()=>{}).then(async()=>{
    if(!base||fallback.distanceKm<.1)return fallback;
    const pause=Math.max(0,1100-(Date.now()-lastRequest));
    if(pause)await new Promise(resolve=>setTimeout(resolve,pause));
    lastRequest=Date.now();
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),12000);
    try{
      const coords=[origin,destination].map(p=>`${p[1]},${p[0]}`).join(';');
      const url=`${base.replace(/\/$/,'')}/${coords}?overview=simplified&geometries=geojson&steps=false`;
      const response=await fetch(url,{signal:controller.signal});
      if(!response.ok)return fallback;
      const route=parseRoadRoute(await response.json());
      // Reject mismatched endpoints instead of drawing a stale or unrelated route.
      if(!route||distanceKm(route.points[0],origin)>20||distanceKm(route.points.at(-1)!,destination)>20)return fallback;
      return route;
    }catch{return fallback;}finally{clearTimeout(timeout);}
  });
  queue=request;routeCache.set(key,request);
  if(routeCache.size>80)routeCache.delete(routeCache.keys().next().value!);
  // Do not retain failures indefinitely; a later visit can try again.
  void request.then(route=>{if(route.kind==='direct')routeCache.delete(key);});
  return request;
}
