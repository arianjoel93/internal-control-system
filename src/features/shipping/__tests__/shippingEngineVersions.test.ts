import assert from 'node:assert/strict';
import test from 'node:test';
import { generatePackingPlan, generateVersionedPackingPlan, assignmentsFromPlan, preparePackingQuote, applyHeightCuts,
  normalizePackingLines, mapPackingToShipment, type PackingLine, type PackagingRow, type PackingStrategy,
  type PackingPlan, type PackingEngine } from '../../../../supabase/functions/_shared/shipping-packing.ts';
import { normalizeLogisticsMetadata } from '../../../../supabase/functions/_shared/shipping-catalog.ts';

const box = (id:string, l:number,w:number,h:number,tare=.3,max=30):PackagingRow => ({
  id, internal_code:id,name:id,is_active:true,sort_order:1,length:l,width:w,height:h,
  empty_weight:tare,max_weight:max,max_fill_percent:100,dimension_unit:'CM',weight_unit:'KG',
});
const rolls: PackingLine = {lineId:1,productId:1,sku:'ROLL',productName:'Rollos',quantity:13,uom:'Rollos',
  lengthCm:4,widthCm:4,heightCm:4,weightKg:.1};
const equipment: PackingLine = {lineId:2,productId:2,sku:'EQUIPO',productName:'Equipo',quantity:1,uom:'Unidades',
  lengthCm:10,widthCm:8,heightCm:6,weightKg:2,logisticsMetadata:normalizeLogisticsMetadata({source_sheet:'Equipos'},
    {length_cm:10,width_cm:8,height_cm:6,unit_weight_kg:2})};
const strategies: PackingStrategy[] = ['BALANCED','MIN_PACKAGES','COMPACT','CONSERVATIVE'];
function checkPhysical(plan:PackingPlan, lines:PackingLine[]) {
  assert.equal(plan.status,'READY_FOR_QUOTE');
  const ids=plan.packages.flatMap(p=>p.items.map(i=>i.unit.id)).sort();
  assert.deepEqual(ids,normalizePackingLines(lines).units.map(u=>u.id).sort());
  for(const p of plan.packages) {
    assert.ok(p.totalWeight<=p.maxWeight+1e-6);
    for(const item of p.items){
      const {position:o,orientation:d}=item;
      assert.ok(o.x>=0 && o.y>=0 && o.z>=0);
      assert.ok(o.x+d.length<=p.internalDimensions.length+1e-6 && o.y+d.width<=p.internalDimensions.width+1e-6 && o.z+d.height<=p.internalDimensions.height+1e-6);
    }
    for(let i=0;i<p.items.length;i++) for(let j=i+1;j<p.items.length;j++){
      const a=p.items[i],b=p.items[j],x=a.position,y=b.position,u=a.orientation,v=b.orientation;
      assert.ok(x.x+u.length<=y.x+1e-6 || y.x+v.length<=x.x+1e-6 || x.y+u.width<=y.y+1e-6 || y.y+v.width<=x.y+1e-6 || x.z+u.height<=y.z+1e-6 || y.z+v.height<=x.z+1e-6);
    }
  }
}
test('Luna conserva exactamente el resultado anterior de las cuatro estrategias',()=>{
  const lines=[rolls,equipment],rows=[box('small',8,8,8),box('large',20,20,20)];
  for(const strategy of strategies)assert.deepEqual(generateVersionedPackingPlan(lines,rows,strategy,'LUNA_1_0'),generatePackingPlan(lines,rows,strategy));
});
test('Sol es determinista y mejora compacto al comparar el volumen del envío completo',()=>{
  const lines=[rolls],rows=[box('small',5,5,5),box('large',8,8,8)];
  const luna=applyHeightCuts(generateVersionedPackingPlan(lines,rows,'COMPACT','LUNA_1_0'));
  const sol=generateVersionedPackingPlan(lines,rows,'COMPACT','SOL_1_1');
  checkPhysical(sol,lines);
  assert.deepEqual(sol,generateVersionedPackingPlan(lines,rows,'COMPACT','SOL_1_1'));
  assert.ok(applyHeightCuts(sol).metrics.packagingVolume<=luna.metrics.packagingVolume);
  assert.ok(sol.metrics.packageCount<luna.metrics.packageCount);
});
test('Sol preserva caja propia y peso original, incluso si hay protección final configurada',()=>{
  const lines=[equipment,{...rolls,quantity:1}],rows=[box('small',8,8,8)];
  for(const strategy of strategies){
    const plan=generateVersionedPackingPlan(lines,rows,strategy,'SOL_1_1');
    checkPhysical(plan,lines);
    const own=plan.packages.find(p=>p.items.some(i=>i.unit.productId===2))!;
    assert.equal(own.packagingTypeId,null);assert.equal(own.totalWeight,2);assert.equal(own.packagingWeight,0);
    const shipment=mapPackingToShipment(plan,5000).find(p=>p.id===own.id)!;
    assert.deepEqual([shipment.length,shipment.width,shipment.height],[10,8,6]);
  }
});
test('Sol conserva cajas de 36 rollos, sobrantes y exclusión de servicios: vista y servidor coinciden',()=>{
  // Dimensiones del producto tomadas del Excel de almacén; las cajas de
  // catálogo del fixture son aproximaciones, no una consulta a producción.
  const values={length_cm:11.5,width_cm:11.5,height_cm:5.3,unit_weight_kg:.4888888889};
  const label:PackingLine={lineId:5,productId:5,sku:'051025TD011P0000C1P2K5',productName:'Etiquetas',
    quantity:49*2.5,uom:'Millares',lengthCm:values.length_cm,widthCm:values.width_cm,heightCm:values.height_cm,
    weightKg:values.unit_weight_kg,logisticsMetadata:normalizeLogisticsMetadata({standard_presentation:{units_per_box:36,length_cm:38,width_cm:38,height_cm:22,gross_weight_kg:18,origin:'DECLARED'}},values)};
  const rewind={...equipment,lengthCm:46,widthCm:31,heightCm:41,weightKg:6.9};
  const reader={...equipment,lineId:3,productId:3,lengthCm:18,widthCm:13,heightCm:2,weightKg:.1};
  const service={...rolls,lineId:4,productId:4,uom:'Servicio',quantity:5000,lengthCm:null};
  const lines=[label,rewind,reader,service],rows=[box('square',30,30,33),box('wide',38,38,22),box('master',77,36,50,.8,50)];
  for(const strategy of strategies) {
    const sol=generateVersionedPackingPlan(lines,rows,strategy,'SOL_1_1');
    checkPhysical(sol,lines);
    assert.equal(sol.metrics.articleCount,51);
    assert.equal(sol.packages.flatMap(p=>p.items).filter(i=>i.unit.presentationQuantity===36).length,1);
    const checked=preparePackingQuote({version:1,strategy,engine:'SOL_1_1',lines,assignments:assignmentsFromPlan(sol)},rows);
    assert.equal(checked.snapshot.engine,'SOL_1_1');
    assert.deepEqual(checked.packages,mapPackingToShipment(applyHeightCuts(sol)));
    assert.equal(checked.plan.metrics.grossWeight,sol.metrics.grossWeight);
    for(const p of sol.packages)if(p.items.length===1&&p.items[0].unit.prepacked)assert.equal(p.packagingTypeId,null);
  }
});
test('Sol respeta fragilidad, aislamiento y límites de cajas',()=>{
  const lines=[{...rolls,quantity:1,fragile:true},{...rolls,lineId:3,productId:3,quantity:1,shipAlone:true}];
  const sol=generateVersionedPackingPlan(lines,[box('small',8,8,8)],'CONSERVATIVE','SOL_1_1');
  checkPhysical(sol,lines);assert.equal(sol.packages.length,2);
});
test('Sol no cotiza inventario físico incompleto ni admite motor desconocido',()=>{
  const incomplete=[{...rolls,lengthCm:null}],rows=[box('small',8,8,8)];
  assert.notEqual(generateVersionedPackingPlan(incomplete,rows,'BALANCED','SOL_1_1').status,'READY_FOR_QUOTE');
  assert.throws(()=>generateVersionedPackingPlan([rolls],rows,'BALANCED','unknown' as PackingEngine),/Motor de embalaje/);
  assert.throws(()=>preparePackingQuote({version:1,strategy:'BALANCED',lines:[rolls],assignments:[],engine:'unknown' as PackingEngine},rows),/Motor de embalaje/);
});
