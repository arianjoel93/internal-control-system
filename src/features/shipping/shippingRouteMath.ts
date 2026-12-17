export type RoutePoint = [number, number]; // latitude, longitude
export type ShippingRoute = {points: RoutePoint[]; distanceKm: number; kind: 'road' | 'direct'};

export function distanceKm(a: RoutePoint, b: RoutePoint) {
  const rad = Math.PI / 180;
  const value = Math.sin((b[0]-a[0])*rad/2)**2 + Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((b[1]-a[1])*rad/2)**2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, value))));
}
export function routeMidpoint(points: RoutePoint[]): RoutePoint {
  if (!points.length) throw new Error('La ruta no tiene puntos.');
  const total = points.slice(1).reduce((sum,p,i)=>sum+distanceKm(points[i],p),0);
  let travelled=0;
  for(let i=1;i<points.length;i++){
    const segment=distanceKm(points[i-1],points[i]);
    if(travelled+segment>=total/2&&segment>0){
      const fraction=(total/2-travelled)/segment;
      return [points[i-1][0]+(points[i][0]-points[i-1][0])*fraction, points[i-1][1]+(points[i][1]-points[i-1][1])*fraction];
    }
    travelled+=segment;
  }
  return points[0];
}
export function parseRoadRoute(data: unknown): ShippingRoute | null {
  const route=(data as {code?:string;routes?:Array<{distance?:number;geometry?:{coordinates?:number[][]}}>})?.routes?.[0];
  if((data as {code?:string})?.code!=='Ok'||!route||typeof route.distance!=='number'||!Number.isFinite(route.distance)||route.distance<0)return null;
  const coords=route.geometry?.coordinates;
  if(!Array.isArray(coords)||coords.length<2||coords.length>100000)return null;
  if(coords.some(p=>!Array.isArray(p)||p.length<2||!Number.isFinite(p[0])||!Number.isFinite(p[1])||Math.abs(p[0])>180||Math.abs(p[1])>90))return null;
  return {points:coords.map(p=>[p[1],p[0]]),distanceKm:route.distance/1000,kind:'road'};
}
