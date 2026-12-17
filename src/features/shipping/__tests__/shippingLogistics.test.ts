import test from 'node:test';
import assert from 'node:assert/strict';
import {validateActualPackages,validatePreparationTransition,decodeEvidencePhoto,shippingRoleCapabilities} from '../../../../supabase/functions/_shared/shipping-logistics.ts';
const pkg={name:'Caja real',length:20,width:15,height:10,weightKg:2,cut:true,unitIds:['a','b'],measured:true};
test('perfiles de logística y ventas limitan el menú y los privilegios incluso con metadatos antiguos',()=>{
 assert.deepEqual(shippingRoleCapabilities('logistics',true),{isAdmin:false,canPrepare:true,canViewHistory:false});
 assert.deepEqual(shippingRoleCapabilities('sales_agent',true),{isAdmin:false,canPrepare:false,canViewHistory:true});
 for(const role of ['owner','manager'])assert.deepEqual(shippingRoleCapabilities(role,true),{isAdmin:true,canPrepare:true,canViewHistory:true});
 assert.equal(shippingRoleCapabilities('support_agent',false).canPrepare,false);
 for(const role of ['support_agent','marketing_agent','purchase_agent','unknown'])assert.equal(shippingRoleCapabilities(role,true).isAdmin,false);
});
test('evidencias aceptan imágenes y rechazan formatos falsos o contenido inválido',()=>{
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aO6sAAAAASUVORK5CYII=';
 assert.ok(decodeEvidencePhoto(png,'image/png').length);
 assert.throws(()=>decodeEvidencePhoto(png,'image/jpeg'),/formato/);
 assert.throws(()=>decodeEvidencePhoto(btoa('<html>test</html>'),'image/png'),/formato/);
 assert.throws(()=>decodeEvidencePhoto('%%%','image/png'),/válida/);
 assert.throws(()=>decodeEvidencePhoto(png,'image/svg+xml'));
 assert.throws(()=>decodeEvidencePhoto('A'.repeat(7_000_001),'image/png'));
});
test('confirmación conserva cantidades y exige medidas físicas positivas',()=>{
 assert.equal(validateActualPackages([pkg],['a','b'])[0].measured,true);
 assert.throws(()=>validateActualPackages([{...pkg,unitIds:['a']}],['a','b']),/todos/);
 assert.throws(()=>validateActualPackages([pkg,{...pkg,unitIds:['a']}],['a','b']),/duplicadas/);
 assert.throws(()=>validateActualPackages([{...pkg,unitIds:['a','x']}],['a','b']),/desconocidas/);
 for(const weightKg of [0,-1,NaN,Infinity,'2'])assert.throws(()=>validateActualPackages([{...pkg,weightKg}],['a','b']));
});
test('flujo impide despachar sin confirmar o reescribir un despacho',()=>{
 validatePreparationTransition('PENDING','PREPARING');validatePreparationTransition('PREPARING','PREPARING');
 validatePreparationTransition('PREPARING','CONFIRMED');validatePreparationTransition('CONFIRMED','DISPATCHED');
 for(const [a,b] of [['PENDING','CONFIRMED'],['PENDING','DISPATCHED'],['DISPATCHED','PREPARING'],['CONFIRMED','PREPARING']])assert.throws(()=>validatePreparationTransition(a,b));
});
