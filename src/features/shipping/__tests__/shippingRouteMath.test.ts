import assert from 'node:assert/strict';
import {test} from 'node:test';
import {distanceKm,parseRoadRoute,routeMidpoint} from '../shippingRouteMath.ts';
test('distance and midpoint use route lengths, not vertex indexes',()=>{
 assert.equal(distanceKm([20,-103],[20,-103]),0);
 assert.ok(Math.abs(distanceKm([0,0],[0,1])-111.195)<.1);
 assert.deepEqual(routeMidpoint([[0,0],[0,.1],[0,1]]),[0,.5]);
 assert.deepEqual(routeMidpoint([[20,-103],[20,-103]]),[20,-103]);
});
test('OSRM routes validate status, units, geometry and finite coordinates',()=>{
 const data={code:'Ok',routes:[{distance:12340,geometry:{coordinates:[[-103,20],[-100,21]]}}]};
 assert.deepEqual(parseRoadRoute(data),{distanceKm:12.34,points:[[20,-103],[21,-100]],kind:'road'});
 for(const invalid of [null,{}, {...data,code:'NoRoute'}, {code:'Ok',routes:[{distance:-1,geometry:{coordinates:[[1,2],[3,4]]}}]}, {code:'Ok',routes:[{distance:10,geometry:{coordinates:[[181,2],[3,4]]}}]}])assert.equal(parseRoadRoute(invalid),null);
});
