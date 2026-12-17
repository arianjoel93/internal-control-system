import {test} from 'node:test';import assert from 'node:assert/strict';
import {signShippingDraft,verifyShippingDraft} from '../../../../supabase/functions/_shared/shipping-draft.ts';
import {shippingHistoryDates} from '../shippingHistoryDates.ts';
test('quote snapshots are signed, expire, and belong to one authenticated UUID',async()=>{
 const q={id:'quote',user_id:'seller',status:'SUCCESS',rates:[{total_amount:100}]};const now=1700000000000;
 const token=await signShippingDraft(q,'test-secret',now);assert.deepEqual(await verifyShippingDraft(token,'test-secret','seller',now),q);
 await assert.rejects(()=>verifyShippingDraft(token,'test-secret','other',now));
 await assert.rejects(()=>verifyShippingDraft(token,'other-secret','seller',now));
 await assert.rejects(()=>verifyShippingDraft(token,'test-secret','seller',now+6*3600000));
 const [payload,sig]=token.split('.');const changed=JSON.parse(Buffer.from(payload,'base64url').toString());changed.quote.rates[0].total_amount=1;
 await assert.rejects(()=>verifyShippingDraft(Buffer.from(JSON.stringify(changed)).toString('base64url')+'.'+sig,'test-secret','seller',now));
});
test('date presets use Mexico timezone and handle year/leap-month boundaries',()=>{
 assert.deepEqual(shippingHistoryDates('currentMonth',new Date('2026-11-17T18:00:00Z')),{dateFrom:'2026-11-01',dateTo:'2026-11-30'});
 assert.deepEqual(shippingHistoryDates('lastMonth',new Date('2026-01-20T18:00:00Z')),{dateFrom:'2025-12-01',dateTo:'2025-12-31'});
 assert.deepEqual(shippingHistoryDates('lastMonth',new Date('2024-03-10T18:00:00Z')),{dateFrom:'2024-02-01',dateTo:'2024-02-29'});
 assert.deepEqual(shippingHistoryDates('currentYear',new Date('2026-01-01T01:00:00Z')),{dateFrom:'2025-01-01',dateTo:'2025-12-31'});
});
