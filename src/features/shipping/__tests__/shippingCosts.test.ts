import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeShippingCost,normalizeShippingCostFilters,shippingQuoteCostMxn} from '../../../../supabase/functions/_shared/shipping-costs.ts';
import {shippingCostDifference,formatShippingCost,shippingCostComparisonClass} from '../shippingCostMath.ts';
test('costos reales aceptan cero y se redondean sin admitir valores inválidos',()=>{
 assert.equal(normalizeShippingCost(0),0);assert.equal(normalizeShippingCost(12.345),12.35);assert.equal(normalizeShippingCost(1.005),1.01);
 for(const value of [-1,NaN,Infinity,'100',null,undefined,1000000000000])assert.throws(()=>normalizeShippingCost(value));
});
test('comparaciones distinguen sobrecosto, reducción y cotización ausente',()=>{
 assert.equal(shippingCostDifference(100,120),20);assert.equal(shippingCostDifference(100,90),-10);assert.equal(shippingCostDifference(100,0),-100);
 assert.equal(shippingCostDifference(null,20),null);assert.equal(shippingCostDifference(100,undefined),null);assert.notEqual(formatShippingCost(0,'MXN'),'—');
});
test('historial valida fechas y separa monedas por filtro',()=>{
 const filters=normalizeShippingCostFilters({currency:'usd',dateFrom:'2026-11-01',dateTo:'2026-11-13',page:2});assert.equal(filters.currency,'USD');assert.equal(filters.page,2);
 for(const bad of [{currency:'MX'},{dateFrom:'2026-02-30'},{dateFrom:'2026-11-14',dateTo:'2026-11-13'},{dateTo:'invalid'}])assert.throws(()=>normalizeShippingCostFilters(bad));
});

test('USD se convierte a MXN sin duplicar material de embalaje',()=>{assert.equal(shippingQuoteCostMxn({total_amount:10,currency:'USD',raw_summary:{fedexTotalAmount:10,finalPackagingMaterialCostPendingMxn:5}},20),205);assert.equal(shippingQuoteCostMxn({total_amount:205,currency:'MXN'},20),205);assert.throws(()=>shippingQuoteCostMxn({total_amount:10,currency:'USD'},0));});

test('colores comparan impacto económico para la empresa',()=>{assert.equal(shippingCostComparisonClass(shippingCostDifference(120,100)),'shipping-cost-under');assert.equal(shippingCostComparisonClass(shippingCostDifference(100,120)),'shipping-cost-over');for(const value of [0,null,undefined,NaN])assert.equal(shippingCostComparisonClass(value),'shipping-cost-neutral');});
