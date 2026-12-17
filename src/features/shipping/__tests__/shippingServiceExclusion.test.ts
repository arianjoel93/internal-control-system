import assert from 'node:assert/strict';
import test from 'node:test';
import { isServicePackingLine, normalizePackingLines, resolveShippingQuantity, sumProductVolumetricWeight, type PackingLine } from '../../../../supabase/functions/_shared/shipping-packing';
import { normalizeLogisticsMetadata, mergeCatalogCandidate } from '../../../../supabase/functions/_shared/shipping-catalog';
import { packingLineIssues } from '../packingLineValidation';

const values = { length_cm: null, width_cm: null, height_cm: null, unit_weight_kg: null };
const service: PackingLine = {lineId:1,productId:1,sku:'SERVICE',productName:'Instalación',quantity:50000,
  uom:'Servicio',lengthCm:null,widthCm:null,heightCm:null,weightKg:null};
const goods: PackingLine = {...service,lineId:2,productId:2,sku:'GOODS',productName:'Producto',quantity:1,
  uom:'Unidades',lengthCm:10,widthCm:10,heightCm:10,weightKg:1};

test('services require no dimensions, generate no physical units and do not consume the unit cap',()=>{
  assert.deepEqual(packingLineIssues(service),[]);
  assert.equal(resolveShippingQuantity(service).physicalQuantity,0);
  const result=normalizePackingLines([service,goods]);
  assert.equal(result.units.length,1);
  assert.equal(result.units[0].productId,2);
  assert.deepEqual(result.missingLines,[]);
  assert.deepEqual(sumProductVolumetricWeight([service,goods]),sumProductVolumetricWeight([goods]));
});

test('service classification survives catalog serialization and overrides the source unit',()=>{
  const metadata=normalizeLogisticsMetadata(JSON.parse(JSON.stringify({commercial_unit:'Servicio'})),values);
  assert.equal(metadata.commercial_unit,'Servicio');
  assert.equal(isServicePackingLine({...goods,logisticsMetadata:metadata}),true);
  assert.equal(normalizePackingLines([{...goods,logisticsMetadata:metadata}]).units.length,0);
});

test('a catalog import without a commercial unit preserves the service classification',()=>{
  const existing={...values,logistics_metadata:{commercial_unit:'Servicio'}};
  const merged=mergeCatalogCandidate(existing,{...values,sku:'SERVICE',product_name:'Instalación',source_row:1,volumetric_weight_kg:null,billable_weight_kg:null});
  assert.equal(merged.logistics_metadata?.commercial_unit,'Servicio');
});

test('changing the saved unit back to goods restores physical packing',()=>{
  const metadata=normalizeLogisticsMetadata({commercial_unit:'Unidades'},values);
  assert.equal(isServicePackingLine({...goods,logisticsMetadata:metadata}),false);
  assert.equal(normalizePackingLines([{...goods,logisticsMetadata:metadata}]).units.length,1);
});
