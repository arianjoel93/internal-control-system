import test from 'node:test';import assert from 'node:assert/strict';
import {shippingPreparationNames} from '../../../../supabase/functions/_shared/shipping-people.ts';
test('nombres priorizan UUID y conservan los registros originales',()=>{
 const people=[{user_id:'seller',email:'seller@example.test',full_name:' Ana Pérez '},{user_id:'warehouse',email:'warehouse@example.test',full_name:'Karla Ávila'}];
 const rows=[{id:'p',seller_id:'seller',seller_email:'warehouse@example.test',responsible_id:'warehouse',responsible_email:null}];
 const named=shippingPreparationNames(rows,people);
 assert.equal(named[0].seller_name,'Ana Pérez');assert.equal(named[0].responsible_name,'Karla Ávila');assert.equal(named[0].seller_email,rows[0].seller_email);assert.equal('seller_name' in rows[0],false);
});
test('usuarios con UUID anterior resuelven por correo sin inventar nombres',()=>{
 const people=[{user_id:'current',email:'seller@example.test',full_name:'Ana Pérez'}];
 const rows=[{seller_id:'old',seller_email:' SELLER@EXAMPLE.TEST ',responsible_email:null}];
 assert.equal(shippingPreparationNames(rows,people)[0].seller_name,'Ana Pérez');assert.equal(shippingPreparationNames(rows,people)[0].responsible_name,null);
 assert.equal(shippingPreparationNames(rows,[{...people[0],full_name:' '}])[0].seller_name,null);
 assert.equal(shippingPreparationNames(rows,[])[0].seller_name,null);
});
