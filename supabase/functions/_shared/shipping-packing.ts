// Pure packing domain shared by the browser and the shipping Edge Function.
export type PackingStrategy = 'BALANCED' | 'MIN_PACKAGES' | 'COMPACT' | 'CONSERVATIVE';
export type PackingEngine = 'LUNA_1_0' | 'SOL_1_1';
export const DEFAULT_PACKING_ENGINE: PackingEngine = 'LUNA_1_0';
export const PACKING_ENGINE_LABELS: Record<PackingEngine, string> = {
  LUNA_1_0: 'Motor 1.0 Luna', SOL_1_1: 'Motor 1.1 Sol',
};
export function isPackingEngine(value: unknown): value is PackingEngine {
  return value === 'LUNA_1_0' || value === 'SOL_1_1';
}
export const FEDEX_VOLUMETRIC_DIVISOR_CM3_PER_KG = 5000;
export const PACKING_EPSILON = 0.001;
export type PackingOptimizationOptions = {
  preserveOwnPackages?: boolean;
  volumetricDivisor?: number;
  exactUnitLimit?: number;
  maxSearchNodes?: number;
};
export type Dimensions = { length: number; width: number; height: number };
export type Position = { x: number; y: number; z: number };
export type ProductRules = {
  canRotate?: boolean; canStack?: boolean; fragile?: boolean; shipAlone?: boolean;
  canCombine?: boolean; packingGroup?: string | null; protectionMarginCm?: number;
};
export type PackingLine = ProductRules & {
  logisticsMetadata?: import('./shipping-catalog').LogisticsMetadata | null;
  lineId: number; productId: number; sku: string | null; productName: string; quantity: number;
  lengthCm: number | null; widthCm: number | null; heightCm: number | null; weightKg: number | null;
  // quantity always remains in the commercial Odoo unit.
  uom?: string | null; description?: string;
};
export type PhysicalUnit = ProductRules & {
  logisticsMetadata?: import('./shipping-catalog').LogisticsMetadata | null;
  id: string; lineId: number; productId: number; sku: string | null; productName: string;
  unitIndex: number; originalQuantity: number; weightKg: number; dimensions: Dimensions;
  commercialQuantity?: number; commercialUom?: string | null;
  physicalUnit?: 'ROLLO' | 'CAJA' | 'PIEZA'; commercialUnitsPerPhysicalUnit?: number;
  prepacked?: boolean;
  presentationQuantity?: number;
};
export function isServicePackingLine(line: Pick<PackingLine, 'uom' | 'logisticsMetadata'>): boolean {
  return [line.uom, line.logisticsMetadata?.commercial_unit].some(value =>
    /^(servicio|servicios|service|services)$/i.test((value ?? '').trim()));
}
export type PackagingRow = {
  id: string; name: string; internal_code: string; is_active: boolean; sort_order: number;
  length: number | null; width: number | null; height: number | null;
  internal_length?: number | null; internal_width?: number | null; internal_height?: number | null;
  external_length?: number | null; external_width?: number | null; external_height?: number | null;
  dimension_unit: 'CM' | 'IN'; weight_unit: 'KG' | 'LB'; empty_weight: number | null;
  max_weight: number | null; max_fill_percent?: number | null; box_cost?: number | null;
};
export type PackingBox = {
  id: string; name: string; internal: Dimensions; external: Dimensions; tareKg: number;
  maxWeightKg: number; maxUtilization: number; cost: number; priority: number;
};
export type Placement = { unit: PhysicalUnit; position: Position; orientation: Dimensions };
export type PackingPackage = {
  id: string; packagingTypeId: string | null; packagingName: string;
  internalDimensions: Dimensions; externalDimensions: Dimensions; items: Placement[];
  productsWeight: number; packagingWeight: number; totalWeight: number;
  volumetricWeight: number; billableWeight: number;
  maxWeight: number; usedVolume: number; availableVolume: number; utilizationPercentage: number;
  packagingCost: number; explanation: string; warnings: string[]; errors: string[]; status: 'PACKED' | 'INVALID_PACKING';
};
export type UnpackedItem = { unit: PhysicalUnit; reason: string; code: 'OVERSIZE' | 'UNASSIGNED'; evaluatedPackaging?: Array<{ id: string; name: string; reason: string }> };
export type PackingAssignment = { id: string; packagingTypeId: string | null; unitIds: string[]; ownPackageConfirmed?: boolean };
export type PackingRequest = { version: 1; engine?: PackingEngine; strategy: PackingStrategy; lines: PackingLine[]; assignments: PackingAssignment[]; disabledHeightCuts?: string[] };
export type PackingPlan = {
  version: 1; engine?: PackingEngine; strategy: PackingStrategy; packages: PackingPackage[]; unpackedItems: UnpackedItem[];
  warnings: string[]; errors: string[]; missingLines: Array<{ lineId: number; name: string; quantity: number; reason: string }>;
  status: 'PENDING_DATA' | 'PARTIALLY_PACKED' | 'INVALID_PACKING' | 'READY_FOR_QUOTE';
  metrics: { articleCount: number; packageCount: number; netWeight: number; grossWeight: number;
    productVolume: number; packagingVolume: number; averageUtilization: number; missingProducts: number; unpackedCount: number;
    volumetricWeight: number; billableWeight: number; totalUsedVolume: number; totalAvailableVolume: number; wastedVolume: number };
};
export type PackingLog = (event: string, detail: Record<string, string | number>) => void;
const EPS = 1e-7;
export const MAX_PHYSICAL_UNITS = 2000;
const DEFAULT_EXACT_UNIT_LIMIT = 12;
const DEFAULT_MAX_SEARCH_NODES = 12000;
const STRATEGIES: PackingStrategy[] = ['BALANCED', 'MIN_PACKAGES', 'COMPACT', 'CONSERVATIVE'];
type Space = Dimensions & Position;
type OpenBox = { box: PackingBox; placements: Placement[]; spaces: Space[]; used: number; weight: number; explanation?: string };
const volume = (d: Dimensions) => d.length * d.width * d.height;
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const nonNegative = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const round = (v: number) => Math.round(v * 1000) / 1000;
const resolveVolumetricDivisor = (value?: number) => Number.isFinite(value) && Number(value) > 0 ? Number(value) : FEDEX_VOLUMETRIC_DIVISOR_CM3_PER_KG;

export type ShippingQuantity = {
  physicalQuantity: number | null; physicalUnit: 'ROLLO' | 'CAJA' | 'PIEZA';
  commercialUnitsPerPhysicalUnit: number; prepacked: boolean; error: string | null;
};

export function resolveShippingQuantity(line: Pick<PackingLine, 'quantity' | 'sku' | 'productName' | 'description' | 'uom' | 'logisticsMetadata'>): ShippingQuantity {
  const sku = (line.sku ?? '').trim().toUpperCase();
  const text = `${line.productName} ${line.description ?? ''}`.toUpperCase();
  const uom = (line.uom ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '');
  const thousands = /^(MILLAR|MILLARES|MILLARESDEETIQUETAS|MIL|THOUSAND|THOUSANDS)$/.test(uom);
  const pieces = /^(UNIDAD|UNIDADES|UNIT|UNITS|PIEZA|PIEZAS|PZA|PZAS|UD|UDS)$/.test(uom);
  const rolls = /^(ROLLO|ROLLOS|ROLL|ROLLS)$/.test(uom);
  const boxes = /^(CAJA|CAJAS|BOX|BOXES)$/.test(uom);
  const thermalBox = (/^\d{6}PT\d{2}/.test(sku) || /PAPEL\s+TICKET/.test(text)) && /CAJA\s*(?:\/|C\s*\/)\s*\d+\s*(?:ROLLOS?|ROLL|PZAS?|PIEZAS?)\b/.test(text);
  const label = /^\d{6}(?:TD|TT|BM|BB|BD|PL|NY|TV|SG|DG|BT)\d{2}/.test(sku);
  const equipment = /^equipos$/i.test(line.logisticsMetadata?.source_sheet?.trim() ?? '') || /^(?:IMPRESORA|BASCULA|ESCANER|SCANNER|LECTOR)\b/.test(text);
  const result: ShippingQuantity = { physicalQuantity: null, physicalUnit: thermalBox ? 'CAJA' : label || rolls || thousands || (pieces && line.logisticsMetadata?.physical_unit === 'ROLLO') ? 'ROLLO' : 'PIEZA', commercialUnitsPerPhysicalUnit: 1, prepacked: thermalBox || boxes || equipment || line.logisticsMetadata?.original_package === true, error: null };
  if (isServicePackingLine(line)) return { ...result, physicalQuantity: 0 };
  const fail = (error: string) => ({ ...result, error });
  if (!positive(line.quantity)) return fail('La cantidad comercial debe ser mayor a cero.');
  if (thermalBox && !boxes && !pieces) return fail('Confirma la unidad de Odoo: este térmico se despacha por caja cerrada.');
  if (thousands || (label && pieces)) {
    const suffix = sku.match(/(\d+)K(\d*)$/);
    const shortRoll = sku.match(/LG(\d+)$/);
    const fromSku = suffix ? Number(`${suffix[1]}.${suffix[2] || '0'}`) : shortRoll ? Number(shortRoll[1]) / 1000 : null;
    const descriptions = [...text.matchAll(/\bR\s*(\d+(?:[.,]\d+)?)\s*K\b|\bR\s*(\d+[.,]\d+)(?![\d.,])/g)].map(match => Number((match[1] ?? match[2]).replace(',', '.')));
    const capacities = [fromSku, ...descriptions].filter((value): value is number => value !== null && value > 0);
    if (!capacities.length || /CONTINUO|\bMTS\b/.test(text)) return fail('Falta confirmar la capacidad de etiquetas por rollo; no se puede convertir esta unidad automáticamente.');
    if (Math.max(...capacities) - Math.min(...capacities) > 1e-7) return fail('La capacidad por rollo del código y la descripción no coincide. Revisa el producto antes de cotizar.');
    // A label sold as individual units means labels, not automatically rolls.
    if (!thousands) return fail('Confirma la unidad de venta de esta etiqueta: usa millares o rollos explícitos antes de cotizar.');
    result.commercialUnitsPerPhysicalUnit = capacities[0];
  } else if (label && !rolls && !boxes) {
    return fail('Falta confirmar la unidad comercial de la etiqueta (millares o rollos).');
  } else if (uom && !pieces && !rolls && !boxes) {
    return fail(`La unidad ${line.uom} necesita una conversión logística configurada.`);
  }
  if (boxes) result.physicalUnit = 'CAJA';
  const quantity = line.quantity / result.commercialUnitsPerPhysicalUnit;
  const integer = Math.round(quantity);
  if (!Number.isSafeInteger(integer) || integer < 1 || Math.abs(quantity - integer) > 1e-7) {
    return fail(`La cantidad equivale a ${Number(quantity.toFixed(6))} ${result.physicalUnit === 'ROLLO' ? 'rollos' : result.physicalUnit === 'CAJA' ? 'cajas' : 'piezas'}. Solo se despachan unidades completas; usa múltiplos de ${result.commercialUnitsPerPhysicalUnit} ${line.uom || 'unidades'}.`);
  }
  return { ...result, physicalQuantity: integer };
}

export function packagingDisplayName(row: Pick<PackagingRow,'name'|'length'|'width'|'height'|'external_length'|'external_width'|'external_height'|'dimension_unit'>) {
  const dimensions=[row.external_length??row.length,row.external_width??row.width,row.external_height??row.height];
  return dimensions.every(v=>Number(v)>0) ? `${row.name} · ${dimensions.map(Number).join(' × ')} ${row.dimension_unit.toLowerCase()}` : row.name;
}

export function normalizePackaging(row: PackagingRow): PackingBox | null {
  const dimensionFactor = row.dimension_unit === 'IN' ? 2.54 : 1;
  const weightFactor = row.weight_unit === 'LB' ? 0.45359237 : 1;
  const internal = { length: Number(row.internal_length ?? row.length), width: Number(row.internal_width ?? row.width), height: Number(row.internal_height ?? row.height) };
  const external = { length: Number(row.external_length ?? row.length), width: Number(row.external_width ?? row.width), height: Number(row.external_height ?? row.height) };
  const fill = Number(row.max_fill_percent ?? 100);
  if (!Object.values(internal).every(positive) || !Object.values(external).every(positive)
    || row.empty_weight === null || !nonNegative(Number(row.empty_weight)) || !positive(Number(row.max_weight))
    || Number(row.empty_weight) >= Number(row.max_weight) || !positive(fill) || fill > 100
    || external.length < internal.length || external.width < internal.width || external.height < internal.height) return null;
  for (const key of ['length', 'width', 'height'] as const) { internal[key] *= dimensionFactor; external[key] *= dimensionFactor; }
  return { id: row.id, name: packagingDisplayName(row), internal, external, tareKg: Number(row.empty_weight) * weightFactor,
    maxWeightKg: Number(row.max_weight) * weightFactor, maxUtilization: fill, cost: Math.max(0, Number(row.box_cost) || 0), priority: row.sort_order || 0 };
}

export function sumProductVolumetricWeight(lines: PackingLine[]) {
  let total = 0, missingLines = 0;
  for (const line of lines) {
    if (isServicePackingLine(line)) continue;
    const quantity = resolveShippingQuantity(line);
    const presentation = quantity.physicalUnit === 'CAJA' && line.logisticsMetadata?.physical_unit === 'ROLLO'
      ? line.logisticsMetadata.standard_presentation : null;
    const dimensions = presentation ? [presentation.length_cm,presentation.width_cm,presentation.height_cm]
      : [line.lengthCm,line.widthCm,line.heightCm];
    if (quantity.error || !quantity.physicalQuantity || dimensions.some(d=>!positive(d)) ||
      (quantity.physicalUnit==='CAJA' && line.logisticsMetadata?.physical_unit==='ROLLO' && !presentation)) { missingLines++;continue; }
    // Match the catalog's centimetre rounding. No outer-carton or protection volume.
    total += dimensions.reduce<number>((v,d)=>v*Math.ceil(d!),1) / FEDEX_VOLUMETRIC_DIVISOR_CM3_PER_KG * quantity.physicalQuantity;
  }
  return { weightKg: missingLines || !lines.length ? null : round(total), missingLines };
}

export function normalizePackingLines(lines: PackingLine[], log?: PackingLog) {
  lines = lines.filter(line => !isServicePackingLine(line));
  const units: PhysicalUnit[] = [];
  const missingLines: PackingPlan['missingLines'] = [];
  const seen = new Set<number>();
  const conversions = lines.map(resolveShippingQuantity);
  const requestedCount = conversions.reduce((sum, conversion) => sum + (conversion.physicalQuantity ?? 0), 0);
  if (requestedCount > MAX_PHYSICAL_UNITS) throw new Error(`La orden supera ${MAX_PHYSICAL_UNITS} unidades físicas; divide el envío para validar el acomodo.`);
  for (const [lineIndex, line] of lines.entries()) {
    const conversion = conversions[lineIndex];
    const quantity = conversion.physicalQuantity ?? 0;
    if (conversion.error) {
      missingLines.push({ lineId: line.lineId, name: line.productName, quantity: 0, reason: conversion.error });
      continue;
    }
    // A label sold as a whole box uses the presentation's exterior and gross mass,
    // never the per-roll measurements stored in the same catalog record.
    const closedLabel = conversion.physicalUnit === 'CAJA' && line.logisticsMetadata?.physical_unit === 'ROLLO';
    const closedPresentation = closedLabel ? line.logisticsMetadata?.standard_presentation : null;
    if (closedLabel && !closedPresentation) {
      missingLines.push({ lineId: line.lineId, name: line.productName, quantity, reason: 'Faltan medidas y peso bruto de la caja completa de etiquetas.' });
      continue;
    }
    const physical = closedPresentation ? { lengthCm: closedPresentation.length_cm, widthCm: closedPresentation.width_cm,
      heightCm: closedPresentation.height_cm, weightKg: closedPresentation.gross_weight_kg } : line;
    const missing = [!positive(physical.lengthCm) && 'largo', !positive(physical.widthCm) && 'ancho', !positive(physical.heightCm) && 'alto',
      !nonNegative(physical.weightKg) && 'peso físico',
      (line.protectionMarginCm != null && !nonNegative(line.protectionMarginCm)) && 'margen de protección',
      (!Number.isSafeInteger(line.lineId) || !Number.isSafeInteger(line.productId) || seen.has(line.lineId)) && 'referencia de línea única'].filter(Boolean);
    seen.add(line.lineId);
    if (missing.length) { missingLines.push({ lineId: line.lineId, name: line.productName, quantity, reason: `Datos físicos incompletos: ${missing.join(', ')}.` }); continue; }
    const presentation = line.logisticsMetadata?.standard_presentation;
    if (presentation && (!Number.isSafeInteger(presentation.units_per_box) || presentation.units_per_box < 2 ||
      ![presentation.length_cm, presentation.width_cm, presentation.height_cm, presentation.gross_weight_kg].every(positive))) {
      missingLines.push({ lineId: line.lineId, name: line.productName, quantity, reason: 'Presentación estándar incompleta o inválida.' });
      continue;
    }
    // Never interpret the capacity of a roll (2K5, etc.) as rolls per box.
    const fullBoxes = presentation && conversion.physicalUnit === 'ROLLO' && !conversion.prepacked
      ? Math.floor(quantity / presentation.units_per_box) : 0;
    for (let b = 0; b < fullBoxes; b++) {
      units.push({ ...line, id: `${line.lineId}:${line.productId}:box:${b + 1}`, unitIndex: b + 1,
        originalQuantity: quantity, productName: `${line.productName} — caja cerrada de ${presentation!.units_per_box} rollos`,
        dimensions: { length: presentation!.length_cm, width: presentation!.width_cm, height: presentation!.height_cm },
        weightKg: presentation!.gross_weight_kg, prepacked: true, presentationQuantity: presentation!.units_per_box,
        physicalUnit: 'CAJA', commercialQuantity: line.quantity, commercialUom: line.uom,
        commercialUnitsPerPhysicalUnit: conversion.commercialUnitsPerPhysicalUnit * presentation!.units_per_box });
    }
    for (let i = fullBoxes * (presentation?.units_per_box ?? 0) + 1; i <= quantity; i++) {
      units.push({ id: `${line.lineId}:${line.productId}:${i}`, lineId: line.lineId, productId: line.productId, sku: line.sku,
        productName: line.productName, unitIndex: i, originalQuantity: quantity, weightKg: Number(physical.weightKg),
        commercialQuantity: line.quantity, commercialUom: line.uom ?? null, physicalUnit: conversion.physicalUnit,
        commercialUnitsPerPhysicalUnit: conversion.commercialUnitsPerPhysicalUnit, prepacked: conversion.prepacked,
        logisticsMetadata: line.logisticsMetadata,
        dimensions: { length: Number(physical.lengthCm), width: Number(physical.widthCm), height: Number(physical.heightCm) },
        canRotate: line.canRotate !== false, canStack: line.canStack !== false, fragile: line.fragile === true,
        shipAlone: line.shipAlone === true, canCombine: line.canCombine !== false,
        packingGroup: line.packingGroup || null, protectionMarginCm: line.protectionMarginCm ?? 0 });
    }
    log?.('ITEM_NORMALIZED', { lineId: line.lineId, quantity: line.quantity });
  }
  return { units, missingLines };
}

function orientations(unit: PhysicalUnit): Dimensions[] {
  const pad = (unit.protectionMarginCm ?? 0) * 2;
  const l = unit.dimensions.length + pad, w = unit.dimensions.width + pad, h = unit.dimensions.height + pad;
  const candidates = unit.canRotate !== false ? [[l,w,h], [l,h,w], [w,l,h], [w,h,l], [h,l,w], [h,w,l]] : [[l,w,h]];
  return [...new Map(candidates.map(([length,width,height]) => [`${length}:${width}:${height}`, { length,width,height }])).values()];
}
function ordered(units: PhysicalUnit[]) {
  return units.slice().sort((a,b) => Number(b.shipAlone || b.canCombine === false) - Number(a.shipAlone || a.canCombine === false)
    || Math.max(...Object.values(b.dimensions)) - Math.max(...Object.values(a.dimensions))
    || volume(b.dimensions) - volume(a.dimensions) || b.weightKg - a.weightKg || a.id.localeCompare(b.id));
}
function openBox(box: PackingBox): OpenBox {
  return { box, placements: [], spaces: [{ x:0,y:0,z:0,...box.internal }], used:0,weight:0 };
}
function overlaps(a: Space, b: Space) {
  return a.x < b.x+b.length-EPS && a.x+a.length > b.x+EPS && a.y < b.y+b.width-EPS && a.y+a.width > b.y+EPS && a.z < b.z+b.height-EPS && a.z+a.height > b.z+EPS;
}
function contains(a: Space, b: Space) {
  return a.x <= b.x+EPS && a.y <= b.y+EPS && a.z <= b.z+EPS && a.x+a.length+EPS >= b.x+b.length && a.y+a.width+EPS >= b.y+b.width && a.z+a.height+EPS >= b.z+b.height;
}
function supported(pkg: OpenBox, item: PhysicalUnit, position: Position, d: Dimensions) {
  if (position.z <= EPS) return true;
  if (item.canStack === false || item.fragile) return false;
  // Require a full supporting footprint. Never place an item over fragile/non-stackable goods.
  const supports = pkg.placements.filter(p => Math.abs(p.position.z+p.orientation.height-position.z) < EPS
    && p.unit.canStack !== false && !p.unit.fragile);
  const area = supports.reduce((sum,p) => sum + Math.max(0, Math.min(position.x+d.length,p.position.x+p.orientation.length)-Math.max(position.x,p.position.x))
    * Math.max(0,Math.min(position.y+d.width,p.position.y+p.orientation.width)-Math.max(position.y,p.position.y)),0);
  return area+EPS >= d.length*d.width;
}
function findPlacementCandidates(pkg: OpenBox, unit: PhysicalUnit, strategy: PackingStrategy): Placement[] {
  if (strategy === 'CONSERVATIVE' && pkg.placements.length && (unit.fragile || pkg.placements.some(p=>p.unit.fragile))) return [];
  if (pkg.placements.length && (unit.shipAlone || unit.canCombine === false || pkg.placements.some(p => p.unit.shipAlone || p.unit.canCombine === false))) return [];
  if (unit.packingGroup && pkg.placements.some(p => p.unit.packingGroup && p.unit.packingGroup !== unit.packingGroup)) return [];
  if (pkg.weight+unit.weightKg+pkg.box.tareKg > pkg.box.maxWeightKg+EPS) return [];
  const fill = Math.min(pkg.box.maxUtilization, strategy === 'CONSERVATIVE' ? 80 : 100,
    unit.fragile || pkg.placements.some(p => p.unit.fragile) ? 80 : 100);
  const candidates: Array<Placement & { score: number }> = [];
  for (const d of orientations(unit)) {
    if (pkg.used+volume(d) > volume(pkg.box.internal)*fill/100+EPS) continue;
    for (const s of pkg.spaces) {
      if (d.length>s.length+EPS || d.width>s.width+EPS || d.height>s.height+EPS) continue;
      const pos = { x:s.x,y:s.y,z:s.z };
      if (!supported(pkg,unit,pos,d) || pkg.placements.some(p => overlaps({...p.position,...p.orientation},{...pos,...d}))) continue;
      candidates.push({ unit,position:pos,orientation:d,score: s.z*1e9+(volume(s)-volume(d))+(s.length-d.length+s.width-d.width+s.height-d.height)*0.001 });
    }
  }
  candidates.sort((a,b)=>a.score-b.score || a.position.y-b.position.y || a.position.x-b.position.x);
  return candidates.map(candidate => ({unit:candidate.unit,position:candidate.position,orientation:candidate.orientation}));
}
function findPlacement(pkg: OpenBox, unit: PhysicalUnit, strategy: PackingStrategy): Placement | null {
  return findPlacementCandidates(pkg, unit, strategy)[0] ?? null;
}
function place(pkg: OpenBox, p: Placement) {
  pkg.placements.push(p); pkg.weight += p.unit.weightKg; pkg.used += volume(p.orientation);
  const b = {...p.position,...p.orientation};
  const spaces: Space[] = [];
  for (const s of pkg.spaces) {
    if (!overlaps(s,b)) { spaces.push(s); continue; }
    // Split every intersected empty prism on all six faces, retaining only empty spaces.
    spaces.push({...s,length:b.x-s.x}, {...s,x:b.x+b.length,length:s.x+s.length-b.x-b.length},
      {...s,width:b.y-s.y}, {...s,y:b.y+b.width,width:s.y+s.width-b.y-b.width},
      {...s,height:b.z-s.z}, {...s,z:b.z+b.height,height:s.z+s.height-b.z-b.height});
  }
  const unique = [...new Map(spaces.filter(s=>s.length>EPS&&s.width>EPS&&s.height>EPS)
    .map(s=>[`${s.x}:${s.y}:${s.z}:${s.length}:${s.width}:${s.height}`,s])).values()];
  pkg.spaces = unique.filter((s,i)=>!unique.some((other,j)=>i!==j&&contains(other,s)))
    .sort((a,b)=>a.z-b.z || volume(a)-volume(b) || a.y-b.y || a.x-b.x).slice(0,160);
}
function standalonePrepacked(pkg: OpenBox) {
  const unit = pkg.placements.length === 1 ? pkg.placements[0].unit : undefined;
  return unit?.prepacked ? unit : undefined;
}
function packed(pkg: OpenBox, id: string, own = false, volumetricDivisor = FEDEX_VOLUMETRIC_DIVISOR_CM3_PER_KG): PackingPackage {
  const equipment = !own ? standalonePrepacked(pkg) : undefined;
  if (equipment) {
    const name = equipment.presentationQuantity ? 'Presentación cerrada del proveedor' : equipment.physicalUnit === 'CAJA' ? 'Caja con dimensiones propias' : 'Caja propia del equipo';
    const ownBox = openBox({ id, name, internal: equipment.dimensions, external: equipment.dimensions,
      tareKg: 0, maxWeightKg: Math.max(equipment.weightKg,.001), maxUtilization: 100, cost: 0, priority: 0 });
    place(ownBox,{ unit:equipment,position:{x:0,y:0,z:0},orientation:equipment.dimensions });
    const result=packed(ownBox,id,true,volumetricDivisor);
    result.explanation='Este paquete contiene una sola unidad ya embalada. Se utilizan las dimensiones exteriores y el peso bruto de su caja propia, sin caja ni tara adicionales.';
    return result;
  }
  const utilization = pkg.used/volume(pkg.box.internal)*100;
  const actualWeight = round(pkg.weight+pkg.box.tareKg);
  const volumetricWeight = round(volume(pkg.box.external)/volumetricDivisor);
  const billableWeight = round(Math.max(actualWeight, volumetricWeight));
  const availableVolume = round(volume(pkg.box.internal)*pkg.box.maxUtilization/100);
  const warnings = [];
  if (pkg.placements.some(p => p.unit.presentationQuantity)) warnings.push('La presentación se conserva cerrada. Su peso bruto ya incluye su cartón; solo se suma la tara de una caja exterior, si se utiliza. Validar en almacén.');
  if (utilization >= pkg.box.maxUtilization*0.92) warnings.push('Esta caja está cerca del límite de ocupación configurado.');
  if (pkg.placements.some(p=>p.unit.fragile)) warnings.push('Contenido frágil: ocupación limitada al 80 % y sin carga encima.');
  if (own) warnings.push('Envío individual sin caja de catálogo confirmado por el usuario.');
  return { id,packagingTypeId:own?null:pkg.box.id,packagingName:pkg.box.name,internalDimensions:pkg.box.internal,externalDimensions:pkg.box.external,
    items:pkg.placements,productsWeight:round(pkg.weight),packagingWeight:round(pkg.box.tareKg),totalWeight:actualWeight,
    volumetricWeight,billableWeight,maxWeight:pkg.box.maxWeightKg,usedVolume:round(pkg.used),availableVolume,
    utilizationPercentage:round(utilization),packagingCost:pkg.box.cost,status:'PACKED',warnings,errors:[],
    explanation:own?'Se usarán las dimensiones propias de esta unidad.':pkg.explanation ?? 'Distribución revisada: se validaron orientación, apoyo, peso y ocupación de cada unidad dentro de este embalaje.' };
}
function finish(strategy: PackingStrategy, units: PhysicalUnit[], packages: PackingPackage[], missingLines: PackingPlan['missingLines'], unpackedItems: UnpackedItem[], errors: string[]): PackingPlan {
  const totalUsedVolume = packages.reduce((sum,p)=>sum+p.usedVolume,0);
  const totalAvailableVolume = packages.reduce((sum,p)=>sum+p.availableVolume,0);
  const packagingVolume = packages.reduce((sum,p)=>sum+volume(p.externalDimensions),0);
  const volumetricWeight = packages.reduce((sum,p)=>sum+p.volumetricWeight,0);
  const billableWeight = packages.reduce((sum,p)=>sum+p.billableWeight,0);
  const wastedVolume = Math.max(0,totalAvailableVolume-totalUsedVolume);
  const warnings = [...new Set(packages.flatMap(p=>p.warnings))];
  return { version:1,strategy,packages,missingLines,unpackedItems,errors,warnings,
    status:errors.length?'INVALID_PACKING':missingLines.length?'PENDING_DATA':unpackedItems.length?'PARTIALLY_PACKED':packages.length?'READY_FOR_QUOTE':'INVALID_PACKING',
    metrics:{articleCount:units.reduce((sum,u)=>sum+(u.presentationQuantity ?? 1),0)+missingLines.reduce((sum,line)=>sum+line.quantity,0),packageCount:packages.length,netWeight:round(units.reduce((s,u)=>s+u.weightKg,0)),
      grossWeight:round(packages.reduce((s,p)=>s+p.totalWeight,0)), productVolume:round(units.reduce((s,u)=>s+volume(u.dimensions),0)),packagingVolume:round(packagingVolume),
      averageUtilization:totalAvailableVolume?round(totalUsedVolume/totalAvailableVolume*100):0,missingProducts:missingLines.length,unpackedCount:unpackedItems.length,
      volumetricWeight:round(volumetricWeight),billableWeight:round(billableWeight),totalUsedVolume:round(totalUsedVolume),totalAvailableVolume:round(totalAvailableVolume),wastedVolume:round(wastedVolume)} };
}

function generateHeuristicPlan(units: PhysicalUnit[], boxes: PackingBox[], missingLines: PackingPlan['missingLines'], strategy: PackingStrategy, log: PackingLog | undefined, volumetricDivisor: number, sortUnits = ordered, solTrial = false): PackingPlan {
  const opened:OpenBox[]=[]; const unpacked:UnpackedItem[]=[]; const sorted=sortUnits(units);
  const assigned = new Set<string>();
  for(let index=0;index<sorted.length;index++) {
    const unit=sorted[index];
    if (assigned.has(unit.id)) continue;
    const existing=opened.map(pkg=>({pkg,placement:findPlacement(pkg,unit,strategy)})).filter(x=>x.placement)
      .sort((a,b)=>(volume(a.pkg.box.internal)-a.pkg.used)-(volume(b.pkg.box.internal)-b.pkg.used));
    if(existing[0]?.placement) {place(existing[0].pkg,existing[0].placement);assigned.add(unit.id);log?.('ITEM_PACKED',{unitId:unit.id,boxId:existing[0].pkg.box.id});continue;}
    const options=boxes.flatMap(box=>{
      const pkg=openBox(box); const p=findPlacement(pkg,unit,strategy);
      if(!p){log?.('ITEM_REJECTED_FROM_PACKAGE',{unitId:unit.id,boxId:box.id});return [];}
      place(pkg,p);
      // Evaluate the entire remaining order, then commit this filled carton.
      // A 64-unit horizon mispriced high-capacity cartons on large roll orders.
      for(const next of sorted.slice(index+1)){
        if(assigned.has(next.id))continue;
        const q=findPlacement(pkg,next,strategy);if(q)place(pkg,q);
      }
      const count=pkg.placements.length; const waste=1-pkg.used/volume(box.internal);
      const capacityWaste=(box.maxWeightKg-pkg.weight-box.tareKg)/box.maxWeightKg;
      // FedEx bills the greater of actual and dimensional weight. Keep this
      // signal after the package-count estimate so the default strategy does
      // not open extra boxes just to shave a small amount of volume.
      const billableWeight=Math.max(pkg.weight+box.tareKg,volume(box.external)/volumetricDivisor);
      const remainingCount=sorted.length-assigned.size;
      const estimatedPackages=Math.ceil(remainingCount/Math.max(count,1));
      const score=strategy==='MIN_PACKAGES'?0:strategy==='COMPACT'?(solTrial ? volume(box.external)/count : volume(box.external))+box.cost*10:
        volume(box.external)/count+(waste+capacityWaste)*100+box.cost*10+5000/count;
      return [{box,pkg,score,count,billableWeight,estimatedPackages,packageVolume:volume(box.external),boxCost:Math.max(0,box.cost)}];
    }).sort((a,b)=>{
      if(strategy==='MIN_PACKAGES') return a.estimatedPackages-b.estimatedPackages
        || (Math.abs(a.billableWeight-b.billableWeight)>PACKING_EPSILON ? a.billableWeight-b.billableWeight : 0)
        || a.packageVolume-b.packageVolume || a.boxCost-b.boxCost || b.count-a.count
        || a.box.priority-b.box.priority || a.box.id.localeCompare(b.box.id);
      return a.score-b.score||a.billableWeight-b.billableWeight||a.boxCost-b.boxCost||a.box.priority-b.box.priority||a.box.id.localeCompare(b.box.id);
    });
    if(!options.length){unpacked.push(describeUnpackableUnit(unit,boxes));continue;}
    const pkg=options[0].pkg;
    pkg.explanation = strategy === 'COMPACT'
      ? `Se eligió ${pkg.box.name} por su menor volumen externo entre los embalajes compatibles, considerando el costo de la caja.`
      : `Se compararon ${options.length} embalajes compatibles. ${pkg.box.name} obtuvo la mejor puntuación de ${strategy === 'MIN_PACKAGES' ? 'consolidación, peso facturable y costo de embalaje' : 'equilibrio entre volumen por unidad, ocupación, capacidad de peso y costo'}. La revisión de los siguientes artículos estimó espacio para ${options[0].count} unidades. No incluye una comparación de tarifas FedEx.`;
    for(const placement of pkg.placements)assigned.add(placement.unit.id);
    opened.push(pkg);
    log?.('PACKAGE_OPENED',{boxId:pkg.box.id});
  }
  // Once filled, right-size the carton without splitting its contents. Cutting
  // is evaluated later, only after consolidation and physical validation.
  const packages=opened.map((original,i)=>{
    let p=original;
    for(const box of boxes){
      if(volume(box.external)>=volume(p.box.external)-EPS)continue;
      const probe=openBox(box);
      for(const item of sortUnits(original.placements.map(item=>item.unit))){
        const placement=findPlacement(probe,item,strategy);if(!placement)break;place(probe,placement);
      }
      if(probe.placements.length===original.placements.length){probe.explanation='Caja ajustada al contenido después de llenar y consolidar el paquete.';p=probe;}
    }
    log?.('PACKAGE_COMPLETED',{boxId:p.box.id,units:p.placements.length});return packed(p,`box-${i+1}`,false,volumetricDivisor);
  });
  const result=finish(strategy,units,packages,missingLines,unpacked,[]);
  log?.('PACKING_COMPLETED',{packages:packages.length,unpacked:unpacked.length});return result;
}

function cloneOpenBox(pkg: OpenBox): OpenBox {
  return {
    box: pkg.box,
    placements: pkg.placements.slice(),
    spaces: pkg.spaces.map((space) => ({ ...space })),
    used: pkg.used,
    weight: pkg.weight,
    explanation: pkg.explanation,
  };
}

function openBoxStateKey(pkg: OpenBox) {
  const placements = pkg.placements
    .map((placement) => `${placement.unit.id}@${placement.position.x},${placement.position.y},${placement.position.z}:${placement.orientation.length},${placement.orientation.width},${placement.orientation.height}`)
    .sort()
    .join(';');
  return `${pkg.box.id}|${round(pkg.used)}|${round(pkg.weight)}|${placements}`;
}

function packingPlanStableKey(plan: PackingPlan) {
  return plan.packages
    .map((pkg) => `${pkg.packagingTypeId ?? 'OWN'}:${pkg.items.map((item) => item.unit.id).sort().join(',')}`)
    .sort()
    .join('|');
}

export function comparePackingPlans(left: PackingPlan, right: PackingPlan) {
  const pair = (key: 'packageCount'|'billableWeight'|'volumetricWeight'|'wastedVolume'): [number,number] => [left.metrics[key],right.metrics[key]];
  const comparisons: Array<[number, number]> = [
    [left.errors.length,right.errors.length], [left.missingLines.length,right.missingLines.length],
    [left.unpackedItems.length,right.unpackedItems.length],
    ...(left.strategy === 'MIN_PACKAGES' || left.strategy === 'CONSERVATIVE' ? [pair('packageCount'),pair('billableWeight'),pair('volumetricWeight')]
      : left.strategy === 'COMPACT' ? [pair('volumetricWeight'),pair('packageCount'),pair('billableWeight')]
        : [[left.metrics.billableWeight+2*left.metrics.packageCount+.1*left.metrics.volumetricWeight,
          right.metrics.billableWeight+2*right.metrics.packageCount+.1*right.metrics.volumetricWeight] as [number,number],pair('packageCount'),pair('volumetricWeight')]),
    pair('wastedVolume'),
  ];
  for (const [leftValue, rightValue] of comparisons) {
    if (Math.abs(leftValue - rightValue) > PACKING_EPSILON) return leftValue < rightValue ? -1 : 1;
  }
  return packingPlanStableKey(left).localeCompare(packingPlanStableKey(right));
}

function describeUnpackableUnit(unit: PhysicalUnit, boxes: PackingBox[]): UnpackedItem {
  return {
    unit,
    code: 'OVERSIZE',
    reason: boxes.length
      ? `El producto no cabe en ninguno de los embalajes configurados. Dimensiones: ${unit.dimensions.length} × ${unit.dimensions.width} × ${unit.dimensions.height} cm; peso: ${unit.weightKg} kg.`
      : 'No existen embalajes activos con datos completos.',
    evaluatedPackaging: boxes.map((box) => ({
      id: box.id,
      name: box.name,
      reason: `Se evaluó contra ${box.internal.length} × ${box.internal.width} × ${box.internal.height} cm internos, ${box.maxWeightKg} kg máximos y ${box.maxUtilization}% de uso.`,
    })),
  };
}

function generateExactPlan(units: PhysicalUnit[], boxes: PackingBox[], missingLines: PackingPlan['missingLines'], strategy: PackingStrategy, volumetricDivisor: number, maxSearchNodes: number, log?: PackingLog) {
  const sorted = ordered(units);
  let best: PackingPlan | null = null;
  let nodes = 0;
  let truncated = false;
  const memo = new Set<string>();

  const search = (index: number, packages: OpenBox[]) => {
    if (++nodes > maxSearchNodes) {
      truncated = true;
      return;
    }
    const currentVolumetricWeight = packages.reduce((sum, pkg) => sum + volume(standalonePrepacked(pkg)?.dimensions ?? pkg.box.external) / volumetricDivisor, 0);
    if (best && strategy === 'MIN_PACKAGES' && packages.length > best.metrics.packageCount) return;
    if (best && strategy === 'COMPACT' && (currentVolumetricWeight > best.metrics.volumetricWeight + PACKING_EPSILON
      || Math.abs(currentVolumetricWeight - best.metrics.volumetricWeight) <= PACKING_EPSILON
        && packages.length > best.metrics.packageCount)) return;

    const stateKey = `${index}|${packages.map(openBoxStateKey).sort().join('||')}`;
    if (memo.has(stateKey)) return;
    memo.add(stateKey);

    if (index >= sorted.length) {
      const packedPackages = packages.map((pkg, packageIndex) => packed(pkg, `box-${packageIndex + 1}`, false, volumetricDivisor));
      const candidate = finish(strategy, sorted, packedPackages, missingLines, [], []);
      if (!best || comparePackingPlans(candidate, best) < 0) best = candidate;
      return;
    }

    const unit = sorted[index];
    const nextStates: OpenBox[][] = [];
    const equivalentStates = new Set<string>();

    for (let packageIndex = 0; packageIndex < packages.length; packageIndex += 1) {
      const current = packages[packageIndex];
      for (const placement of findPlacementCandidates(current, unit, strategy)) {
        const nextPackage = cloneOpenBox(current);
        place(nextPackage, placement);
        const nextPackages = packages.slice();
        nextPackages[packageIndex] = nextPackage;
        const key = nextPackages.map(openBoxStateKey).sort().join('||');
        if (!equivalentStates.has(key)) {
          equivalentStates.add(key);
          nextStates.push(nextPackages);
        }
      }
    }

    for (const box of boxes) {
      const nextPackage = openBox(box);
      for (const placement of findPlacementCandidates(nextPackage, unit, strategy)) {
        const placedPackage = cloneOpenBox(nextPackage);
        place(placedPackage, placement);
        const nextPackages = [...packages, placedPackage];
        const key = nextPackages.map(openBoxStateKey).sort().join('||');
        if (!equivalentStates.has(key)) {
          equivalentStates.add(key);
          nextStates.push(nextPackages);
        }
      }
    }

    nextStates.sort((left, right) => {
      const leftWeight = left.reduce((sum, pkg) => sum + volume(pkg.box.external) / volumetricDivisor, 0);
      const rightWeight = right.reduce((sum, pkg) => sum + volume(pkg.box.external) / volumetricDivisor, 0);
      return (strategy === 'MIN_PACKAGES' ? left.length - right.length || leftWeight - rightWeight : leftWeight - rightWeight || left.length - right.length)
        || left.map(openBoxStateKey).join('|').localeCompare(right.map(openBoxStateKey).join('|'));
    });
    for (const next of nextStates) search(index + 1, next);
  };

  search(0, []);
  log?.('PACKING_SEARCH_COMPLETED', { nodes, maxSearchNodes, truncated: truncated ? 1 : 0, exact: 1 });
  const result: PackingPlan | null = best;
  if (result && truncated) (result as PackingPlan).warnings.push(`Se alcanzó el límite de búsqueda de ${maxSearchNodes.toLocaleString('es-MX')} estados; se conserva la mejor solución encontrada.`);
  return result;
}

export function generatePackingPlan(lines: PackingLine[], rows: PackagingRow[], strategy: PackingStrategy = 'MIN_PACKAGES', log?: PackingLog, options: PackingOptimizationOptions = {}): PackingPlan {
  if (!STRATEGIES.includes(strategy)) throw new Error('Estrategia de embalaje no válida.');
  log?.('PACKING_STARTED', { lines: lines.length, strategy });
  const normalized = normalizePackingLines(lines, log);
  const { missingLines } = normalized;
  const units = normalized.units.filter(unit => !unit.prepacked);
  const closedPackages = normalized.units.filter(unit => unit.prepacked).map(unit => {
    const box: PackingBox = { id: `closed-${unit.id}`, name: unit.presentationQuantity ? 'Presentación cerrada del proveedor' : 'Caja con dimensiones propias', internal: unit.dimensions,
      external: unit.dimensions, tareKg: 0, maxWeightKg: Math.max(unit.weightKg, 0.001), maxUtilization: 100, cost: 0, priority: 0 };
    const pkg = openBox(box);
    place(pkg, { unit, position: { x: 0, y: 0, z: 0 }, orientation: unit.dimensions });
    return packed(pkg, box.id, true, resolveVolumetricDivisor(options.volumetricDivisor));
  });
  const boxes = rows.filter((row) => row.is_active).map(normalizePackaging).filter((box): box is PackingBox => !!box)
    .sort((left, right) => volume(left.external) - volume(right.external) || left.priority - right.priority || left.id.localeCompare(right.id));
  const volumetricDivisor = resolveVolumetricDivisor(options.volumetricDivisor);
  const heuristic = generateHeuristicPlan(units, boxes, missingLines, strategy, log, volumetricDivisor);
  let best = heuristic;

  if ((strategy === 'MIN_PACKAGES' || strategy === 'COMPACT') && units.length <= (options.exactUnitLimit ?? DEFAULT_EXACT_UNIT_LIMIT) && boxes.length) {
    const exact = generateExactPlan(units, boxes, missingLines, strategy, volumetricDivisor, options.maxSearchNodes ?? DEFAULT_MAX_SEARCH_NODES, log);
    if (exact && comparePackingPlans(exact, best) < 0) best = exact;
  }
  log?.('PACKING_COMPLETED', { packages: best.packages.length, unpacked: best.unpackedItems.length });
  let result = closedPackages.length ? finish(strategy, normalized.units, [...closedPackages, ...best.packages], missingLines, best.unpackedItems, best.errors) : best;
  // Own packaging is an available standalone option, not an isolation constraint.
  // Evaluate every unit as a rigid block inside catalog cartons as well.
  const all = normalized.units;
  if (closedPackages.length && boxes.length && !options.preserveOwnPackages) {
    const combined = generateHeuristicPlan(all, boxes, missingLines, strategy, log, volumetricDivisor);
    const fallback = combined.unpackedItems.filter(item=>item.unit.prepacked);
    const fallbackIds = new Set(fallback.map(item=>item.unit.id));
    const candidate = finish(strategy, all, [...combined.packages,...closedPackages.filter(p=>p.items.some(i=>fallbackIds.has(i.unit.id)))],
      missingLines,combined.unpackedItems.filter(item=>!fallbackIds.has(item.unit.id)),combined.errors);
    if(comparePackingPlans(candidate,result)<0)result=candidate;
    if ((strategy==='MIN_PACKAGES'||strategy==='COMPACT') && all.length <= (options.exactUnitLimit ?? DEFAULT_EXACT_UNIT_LIMIT)) {
      const exact=generateExactPlan(all,boxes,missingLines,strategy,volumetricDivisor,options.maxSearchNodes??DEFAULT_MAX_SEARCH_NODES,log);
      if(exact&&comparePackingPlans(exact,result)<0)result=exact;
    }
  }
  // Explicit one-carton trials also cover orders beyond the bounded exact search.
  for(const box of options.preserveOwnPackages && closedPackages.length ? [] : boxes){
    const probe=openBox(box);
    for(const unit of ordered(all)){const placement=findPlacement(probe,unit,strategy);if(!placement)break;place(probe,placement);}
    if(probe.placements.length===all.length&&all.length){
      const candidate=finish(strategy,all,[packed(probe,`single-${box.id}`)],missingLines,[],[]);
      if(comparePackingPlans(candidate,result)<0)result=candidate;
    }
  }
  return result;
}

// Sol uses the same physical constraints as Luna, but compares completed shipment
// plans instead of committing to one ordering. It is bounded, deterministic and
// deliberately does not claim global optimality or a live FedEx price.
function solOrder(mode: 'volume'|'weight'|'footprint') {
  const measure = (unit: PhysicalUnit) => mode === 'weight' ? unit.weightKg :
    mode === 'footprint' ? Math.max(unit.dimensions.length*unit.dimensions.width,
      unit.dimensions.length*unit.dimensions.height, unit.dimensions.width*unit.dimensions.height) :
      volume(unit.dimensions);
  return (units: PhysicalUnit[]) => ordered(units).sort((a,b) =>
    Number(b.shipAlone || b.canCombine===false)-Number(a.shipAlone || a.canCombine===false) ||
    measure(b)-measure(a) || volume(b.dimensions)-volume(a.dimensions) ||
    b.weightKg-a.weightKg || a.id.localeCompare(b.id));
}
function solOwnPackage(unit: PhysicalUnit, id: string) {
  const dimensions = unit.prepacked ? unit.dimensions : orientations({...unit,canRotate:false})[0];
  const own = openBox({id, name: unit.presentationQuantity ? 'Presentación cerrada del proveedor' : unit.prepacked ? 'Caja con dimensiones propias' : 'Paquete individual confirmado',
    internal:dimensions, external:dimensions, tareKg:0,
    maxWeightKg:Math.max(unit.weightKg,.001),maxUtilization:100,cost:0,priority:0});
  place(own,{unit,position:{x:0,y:0,z:0},orientation:dimensions});
  return packed(own,id,true);
}

// Rebuild group placements using their transmitted order; no automatic
// redistribution is allowed to change the selected candidate on the server.
// For an explicit manual edit, the existing validator can complete/rebalance
// a draft, then the normalized assignments are checked again.
function validateSolGroups(lines: PackingLine[], rows: PackagingRow[], assignments: PackingAssignment[], strategy: PackingStrategy): PackingPlan {
  if (!STRATEGIES.includes(strategy)) throw new Error('Estrategia de embalaje no válida.');
  const {units,missingLines}=normalizePackingLines(lines);
  const byId=new Map(units.map(unit=>[unit.id,unit]));
  const boxes=new Map(rows.filter(r=>r.is_active).map(normalizePackaging)
    .filter((b):b is PackingBox=>!!b).map(b=>[b.id,b]));
  const seen=new Set<string>(), ids=new Set<string>();
  const packages:PackingPackage[]=[], errors:string[]=[];
  if(!Array.isArray(assignments)||assignments.length>MAX_PHYSICAL_UNITS) throw new Error('Distribución de paquetes no válida.');
  for(const a of assignments){
    if(!a||typeof a.id!=='string'||ids.has(a.id)||!Array.isArray(a.unitIds)||!a.unitIds.length||a.unitIds.length>MAX_PHYSICAL_UNITS){
      errors.push('Paquete vacío, duplicado o no válido.');continue;
    }
    ids.add(a.id);
    const requested:PhysicalUnit[]=[];
    for(const id of a.unitIds){
      const unit=byId.get(id);
      if(!unit||seen.has(id)){errors.push('Unidad desconocida o duplicada en la distribución.');continue;}
      seen.add(id);requested.push(unit);
    }
    if(!requested.length)continue;
    if(!a.packagingTypeId){
      if(!a.ownPackageConfirmed||requested.length!==1){errors.push('Confirma las dimensiones propias de un solo artículo.');continue;}
      packages.push(solOwnPackage(requested[0],a.id));continue;
    }
    const box=boxes.get(a.packagingTypeId);
    if(!box){errors.push('El embalaje seleccionado no está activo o no tiene datos completos.');continue;}
    if(requested.length===1 && requested[0].prepacked){
      packages.push(solOwnPackage(requested[0],a.id));continue;
    }
    const probe=openBox(box);
    for(const unit of requested){
      const p=findPlacement(probe,unit,strategy);
      if(!p){errors.push('El producto '+unit.productName+' no cabe con el peso, protección y apoyo requeridos.');break;}
      place(probe,p);
    }
    if(probe.placements.length===requested.length) packages.push(packed(probe,a.id));
  }
  const placed=new Set(packages.flatMap(p=>p.items.map(i=>i.unit.id)));
  const unpacked:UnpackedItem[]=units.filter(u=>!placed.has(u.id)).map(unit=>({unit,code:'UNASSIGNED',reason:'Unidad pendiente de asignar a un paquete.'}));
  return {...finish(strategy,units,packages,missingLines,unpacked,errors),engine:'SOL_1_1'};
}
export function validateVersionedPackingAssignments(lines: PackingLine[], rows: PackagingRow[], assignments: PackingAssignment[], strategy: PackingStrategy, engine: PackingEngine = DEFAULT_PACKING_ENGINE): PackingPlan {
  if(engine==='LUNA_1_0')return validatePackingAssignments(lines,rows,assignments,strategy);
  if(engine!=='SOL_1_1')throw new Error('Motor de embalaje no válido.');
  const strict=validateSolGroups(lines,rows,assignments,strategy);
  if(strict.status==='READY_FOR_QUOTE')return strict;
  // Manual edits can still use the existing controlled completion behavior.
  const completed=validatePackingAssignments(lines,rows,assignments,strategy);
  if(completed.status==='READY_FOR_QUOTE'){
    const normalized=validateSolGroups(lines,rows,assignmentsFromPlan(completed),strategy);
    if(normalized.status==='READY_FOR_QUOTE')return normalized;
  }
  return strict;
}
function solScore(plan: PackingPlan, strategy: PackingStrategy) {
  const effective=applyHeightCuts(plan);
  const m=effective.metrics;
  // Keep the strategy meanings; round dimensions to the real shipment units.
  const billable=effective.packages.reduce((sum,p)=>sum+Math.max(p.totalWeight,
    Math.ceil(p.externalDimensions.length)*Math.ceil(p.externalDimensions.width)*Math.ceil(p.externalDimensions.height)/5000),0);
  const boxCost=effective.packages.reduce((sum,p)=>sum+p.packagingCost,0);
  const core=strategy==='MIN_PACKAGES'||strategy==='CONSERVATIVE' ? [m.packageCount,billable,m.packagingVolume] :
    strategy==='COMPACT' ? [m.packagingVolume,m.packageCount,billable] :
    [billable+2*m.packageCount+.1*m.volumetricWeight,m.packageCount,billable,m.packagingVolume];
  return [plan.status==='READY_FOR_QUOTE'?0:1,plan.errors.length,plan.missingLines.length,plan.unpackedItems.length,...core,boxCost,m.wastedVolume];
}
function solCompare(a:PackingPlan,b:PackingPlan,strategy:PackingStrategy){
  const x=solScore(a,strategy),y=solScore(b,strategy);
  for(let i=0;i<x.length;i++)if(Math.abs(x[i]-y[i])>PACKING_EPSILON)return x[i]-y[i];
  return packingPlanStableKey(a).localeCompare(packingPlanStableKey(b));
}
export function generateSolPackingPlan(lines: PackingLine[], rows: PackagingRow[], strategy: PackingStrategy = 'BALANCED', log?: PackingLog): PackingPlan {
  const luna=generatePackingPlan(lines,rows,strategy,log);
  const {units,missingLines}=normalizePackingLines(lines);
  // Avoid re-running normalization or expensive alternatives for missing data/empty orders.
  if(!units.length||missingLines.length)return {...luna,engine:'SOL_1_1'};
  const boxes=rows.filter(r=>r.is_active).map(normalizePackaging).filter((b):b is PackingBox=>!!b)
    .sort((a,b)=>volume(a.external)-volume(b.external)||a.priority-b.priority||a.id.localeCompare(b.id));
  let best={...luna,engine:'SOL_1_1' as const};
  const evaluated=new Set<string>();
  // Always canonicalize complete candidates before scoring and before sending to FedEx.
  function consider(plan:PackingPlan){
    if(plan.status!=='READY_FOR_QUOTE')return;
    const assigned=assignmentsFromPlan(plan);
    const key=JSON.stringify(assigned.map(a=>[a.packagingTypeId,a.unitIds]));
    if(evaluated.has(key))return;evaluated.add(key);
    const canonical=validateSolGroups(lines,rows,assigned,strategy);
    if(canonical.status==='READY_FOR_QUOTE' && (best.status!=='READY_FOR_QUOTE'||solCompare(canonical,best,strategy)<0))best={...canonical,engine:'SOL_1_1'};
  }
  // The legacy candidate is checked as well: it may use a different placement order.
  const base=validateVersionedPackingAssignments(lines,rows,assignmentsFromPlan(luna),strategy,'SOL_1_1');
  if(base.status==='READY_FOR_QUOTE')best={...base,engine:'SOL_1_1'};
  else if(luna.status==='READY_FOR_QUOTE')best={...base,engine:'SOL_1_1'};
  const prepacked=units.filter(u=>u.prepacked);
  const variants:PhysicalUnit[][]=[[],prepacked];
  if(prepacked.length>1){
    // Keep larger original cartons separate while optionally consolidating small
    // equipment, and try each distinct eligible family for smaller shipments.
    const largest=prepacked.slice().sort((a,b)=>volume(b.dimensions)-volume(a.dimensions)||a.id.localeCompare(b.id));
    variants.push(largest.slice(0,Math.ceil(largest.length/2)));
    if(units.length<=100){
      const groups=new Map<string,PhysicalUnit[]>();
      for(const u of prepacked){const key=u.sku??String(u.productId);groups.set(key,[...(groups.get(key)??[]),u]);}
      for(const group of groups.values()){if(variants.length>=7)break;variants.push(group);}
    }
  }
  const seenVariants=new Set<string>();
  const trialStrategies:PackingStrategy[]=strategy==='CONSERVATIVE'?['CONSERVATIVE']:[strategy,...STRATEGIES.filter(s=>s!==strategy&&s!=='CONSERVATIVE')];
  const orders=units.length<=120?[ordered,solOrder('weight'),solOrder('volume'),solOrder('footprint')]:[ordered];
  // Candidate count is bounded independently of elapsed time; large orders use
  // fewer trials so the UI cannot explode into exhaustive search.
  const maxTrials=units.length<=60?48:units.length<=120?24:units.length<=400?8:3;
  let trials=0;
  outer: for(const independent of variants){
    const key=independent.map(u=>u.id).sort().join('|');if(seenVariants.has(key))continue;seenVariants.add(key);
    const kept=new Set(independent.map(u=>u.id));
    const remaining=units.filter(u=>!kept.has(u.id));
    const own=independent.map(u=>solOwnPackage(u,'own-'+u.id));
    // Probe the whole residual in any single compatible carton, not just the
    // first box selected by the greedy packer.
    if(remaining.length && remaining.length<=120)for(const box of boxes){
      for(const sort of orders.slice(0,2)){
        const probe=openBox(box);
        for(const u of sort(remaining)){const p=findPlacement(probe,u,strategy);if(!p)break;place(probe,p);}
        if(probe.placements.length===remaining.length)consider(finish(strategy,units,[...own,packed(probe,'sol-single-'+box.id)],[],[],[]));
      }
    }
    if(!remaining.length){consider(finish(strategy,units,own,[],[],[]));continue;}
    for(const sort of orders)for(const trial of trialStrategies){
      if(trials++>=maxTrials)break outer;
      const candidate=generateHeuristicPlan(remaining,boxes,[],trial,undefined,5000,sort,true);
      // Prepacked products that couldn't fit an outer box are still shippable
      // in their own carton; loose units may never be silently dropped.
      const unassigned=candidate.unpackedItems.filter(i=>!i.unit.prepacked);
      const fallback=candidate.unpackedItems.filter(i=>i.unit.prepacked).map(i=>solOwnPackage(i.unit,'own-'+i.unit.id));
      consider(finish(strategy,units,[...own,...candidate.packages,...fallback],[],unassigned,candidate.errors));
    }
  }
  log?.('SOL_SEARCH_COMPLETED',{trials:Math.min(trials,maxTrials),candidates:evaluated.size,packages:best.metrics.packageCount});
  return best;
}
export function generateVersionedPackingPlan(lines:PackingLine[],rows:PackagingRow[],strategy:PackingStrategy,engine:PackingEngine=DEFAULT_PACKING_ENGINE,log?:PackingLog):PackingPlan {
  if(engine==='SOL_1_1')return generateSolPackingPlan(lines,rows,strategy,log);
  if(engine==='LUNA_1_0')return generatePackingPlan(lines,rows,strategy,log);
  throw new Error('Motor de embalaje no válido.');
}

export function assignmentsFromPlan(plan: PackingPlan): PackingAssignment[] {
  return plan.packages.map(p=>({id:p.id,packagingTypeId:p.packagingTypeId,unitIds:p.items.map(i=>i.unit.id),ownPackageConfirmed:p.packagingTypeId===null}));
}

// A closed presentation is a rigid block: its gross mass already includes its carton.
export function buildPresentationAlternatives(lines: PackingLine[], rows: PackagingRow[], strategy: PackingStrategy = 'MIN_PACKAGES') {
  const { units, missingLines } = normalizePackingLines(lines);
  if (!units.some(unit => unit.presentationQuantity)) return null;
  const separate = generatePackingPlan(lines, rows, strategy, undefined, { preserveOwnPackages: true });
  const candidates: PackingPlan[] = [];
  if (!missingLines.length && !units.some(unit => unit.prepacked && !unit.presentationQuantity)) {
    for (const row of rows.filter(row => row.is_active)) {
      const box = normalizePackaging(row);
      if (!box) continue;
      const pkg = openBox(box);
      for (const unit of ordered(units)) {
        const placement = findPlacement(pkg, unit, strategy);
        if (!placement) break;
        place(pkg, placement);
      }
      if (pkg.placements.length === units.length) {
        candidates.push(finish(strategy, units, [packed(pkg, `outer-${box.id}`)], [], [], []));
      }
    }
  }
  candidates.sort(comparePackingPlans);
  return { separate, outer: candidates[0] ?? null };
}

export function validatePackingAssignments(lines: PackingLine[], rows: PackagingRow[], assignments: PackingAssignment[], strategy: PackingStrategy, options: PackingOptimizationOptions = {}): PackingPlan {
  if(!STRATEGIES.includes(strategy))throw new Error('Estrategia de embalaje no válida.');
  if(!Array.isArray(assignments)||assignments.length>MAX_PHYSICAL_UNITS)throw new Error('Distribución de paquetes no válida.');
  const {units,missingLines}=normalizePackingLines(lines); const byId=new Map(units.map(u=>[u.id,u]));
  const seen=new Set<string>();const referenced=new Set<string>();const packageIds=new Set<string>();const errors:string[]=[];
  type PackingContext = { id:string; box:PackingBox; pkg:OpenBox; preferredUnitIds:Set<string>; errors:string[]; own:boolean };
  const contexts:PackingContext[]=[];
  const originalContext=new Map<string,PackingContext>();
  const unresolvedReasons=new Map<string,string>();

  for(const a of assignments){
    if(!a || typeof a.id!=='string'||!Array.isArray(a.unitIds)||a.unitIds.length>MAX_PHYSICAL_UNITS)throw new Error('Paquete no válido.');
    if(packageIds.has(a.id))errors.push('Hay identificadores de paquete duplicados.');packageIds.add(a.id);
    const requested= a.unitIds.map(id=>byId.get(id)).filter((u):u is PhysicalUnit=>!!u);
    if (requested.some(unit => unit.prepacked) && !a.packagingTypeId && (requested.length !== 1 || !a.ownPackageConfirmed)) {
      errors.push('Los productos en empaque original deben mantenerse cerrados en paquetes individuales.');
      continue;
    }
    for(const id of a.unitIds){
      if(!byId.has(id))errors.push(`Unidad desconocida: ${id}.`);
      else if(referenced.has(id))errors.push(`Unidad duplicada: ${id}.`);
      else referenced.add(id);
    }
    let box: PackingBox|null=null;
    if(a.packagingTypeId){const row=rows.find(r=>r.id===a.packagingTypeId&&r.is_active);box=row?normalizePackaging(row):null;}
    else if(a.ownPackageConfirmed&&requested.length===1){const u=requested[0];const d=orientations({...u,canRotate:false})[0];box={id:a.id,name:'Paquete individual confirmado',internal:d,external:d,tareKg:0,maxWeightKg:Math.max(u.weightKg,0.001),maxUtilization:100,cost:0,priority:0};}
    if(!box){errors.push(`${a.id}: selecciona un embalaje activo o confirma un paquete individual con sus dimensiones.`);continue;}
    if(!requested.length){errors.push(`${a.id}: la caja está vacía; agrega un artículo o elimínala.`);continue;}
    const context:PackingContext={id:a.id,box,pkg:openBox(box),preferredUnitIds:new Set(requested.map(u=>u.id)),errors:[],own:!a.packagingTypeId};
    contexts.push(context);
    for(const u of requested)if(!originalContext.has(u.id))originalContext.set(u.id,context);
  }

  // A selected box is filled as much as possible before the remaining units
  // are assigned to the next compatible box. This also makes manual changes
  // behave like a controlled re-optimization instead of a hard assignment.
  for(const context of contexts){
    const preferred=ordered(units.filter(u=>context.preferredUnitIds.has(u.id)&&!seen.has(u.id)));
    if (context.own && preferred.length === 1) {
      const unit = preferred[0];
      place(context.pkg, { unit, position: { x: 0, y: 0, z: 0 }, orientation: context.box.internal });
      seen.add(unit.id);
      continue;
    }
    const remaining=ordered(units.filter(u=>!u.prepacked&&!context.preferredUnitIds.has(u.id)&&!seen.has(u.id)));
    for(const u of [...preferred,...remaining]){
      if(seen.has(u.id))continue;
      const placement=findPlacement(context.pkg,u,strategy);
      if(placement){place(context.pkg,placement);seen.add(u.id);}
    }
  }

  // If the selected boxes are full, add the smallest compatible packaging
  // for the remaining units instead of reusing an oversized box.
  const availableBoxes=rows.filter(row=>row.is_active).map(normalizePackaging)
    .filter((box):box is PackingBox=>!!box)
    .sort((a,b)=>volume(a.internal)-volume(b.internal)||a.priority-b.priority||a.id.localeCompare(b.id));
  let autoBoxIndex=0;
  // An explicitly empty manual distribution means that no package was selected.
  // Preserve that state; auto-completion is only for a distribution that already
  // contains at least one selected package and needs a compatible remainder box.
  // If the selected box accepts nothing, keep the validation error visible
  // instead of silently replacing the user's choice.
  const shouldAutoComplete=assignments.length>0&&seen.size>0;
  while(shouldAutoComplete&&units.some(u=>!seen.has(u.id))){
    const nextUnit=ordered(units.filter(u=>!u.prepacked&&!seen.has(u.id)))[0];
    if(!nextUnit)break;
    const candidate=availableBoxes.map(box=>{
      const probe=openBox(box);return {box,placement:findPlacement(probe,nextUnit,strategy)};
    }).find(option=>!!option.placement);
    if(!candidate?.placement)break;
    const context:PackingContext={id:`auto-${autoBoxIndex++}-${candidate.box.id}`,box:candidate.box,pkg:openBox(candidate.box),preferredUnitIds:new Set([nextUnit.id]),errors:[],own:false};
    contexts.push(context);
    place(context.pkg,candidate.placement);seen.add(nextUnit.id);
    for(const unit of ordered(units.filter(u=>!u.prepacked&&!seen.has(u.id)))){
      const placement=findPlacement(context.pkg,unit,strategy);
      if(placement){place(context.pkg,placement);seen.add(unit.id);}
    }
  }

  for(const unit of units.filter(u=>!seen.has(u.id))){
    const source=originalContext.get(unit.id);
    if(source){
      const alternatives=rows
      .filter(row=>row.is_active && row.id!==source.box.id)
      .map(row=>{const box=normalizePackaging(row);if(!box)return null;const probe=openBox(box);return findPlacement(probe,unit,strategy)?box.name:null;})
      .filter((name):name is string=>!!name);
      const recommendation=alternatives.length?` Prueba con: ${alternatives.slice(0,3).join(', ')}.`:' Selecciona un embalaje mayor o divide la distribución.';
      const message=`El producto ${unit.productName} no cabe en este embalaje con la distribución actual.${recommendation}`;
      source.errors.push(message);
      errors.push(message);
      unresolvedReasons.set(unit.id,`No cabe en el embalaje seleccionado. ${recommendation.trim()}`);
    }
  }

  const packages=contexts.filter(context=>context.pkg.placements.length).map(context=>{
    const result=packed(context.pkg,context.id,context.own,resolveVolumetricDivisor(options.volumetricDivisor));
    if(context.errors.length){result.status='INVALID_PACKING';result.errors=context.errors;}
    return result;
  });
  const unpacked=units.filter(u=>!seen.has(u.id)).map(unit=>({unit,code:'UNASSIGNED' as const,reason:unresolvedReasons.get(unit.id)??'Unidad pendiente de asignar a un paquete.'}));
  return finish(strategy,units,packages,missingLines,unpacked,errors);
}

// Advisory only. Eligibility of the cardboard and final closure must be confirmed by warehouse.
export function suggestHeightReduction(pkg: PackingPackage, headroomCm = 2) {
  if (!pkg.packagingTypeId || pkg.status !== 'PACKED' || !pkg.items.length || !Number.isFinite(headroomCm) || headroomCm < 0) return null;
  const top = Math.max(...pkg.items.map(item=>item.position.z+item.orientation.height));
  const internalHeight = Math.ceil(top+headroomCm);
  const thickness = pkg.externalDimensions.height-pkg.internalDimensions.height;
  const externalHeight = Math.ceil(internalHeight+Math.max(0,thickness));
  const removableCm = pkg.externalDimensions.height-externalHeight;
  if (!Number.isFinite(top) || top < 0 || internalHeight>=pkg.internalDimensions.height || removableCm<3) return null;
  return { internalHeight, externalHeight, removableCm,
    volumetricSavingKg: Math.round(Math.ceil(pkg.externalDimensions.length)*Math.ceil(pkg.externalDimensions.width)*
      (Math.ceil(pkg.externalDimensions.height)-externalHeight)/5000*1000)/1000 };
}

export function applyHeightCuts(plan: PackingPlan, disabled: string[] = []): PackingPlan {
  const packages = plan.packages.map(pkg => {
    const cut = disabled.includes(pkg.id) ? null : suggestHeightReduction(pkg);
    if (!cut) return pkg;
    const externalDimensions = {...pkg.externalDimensions, height:cut.externalHeight};
    const internalDimensions = {...pkg.internalDimensions, height:cut.internalHeight};
    const volumetricWeight=round(volume(externalDimensions)/5000);
    const availableVolume=volume(internalDimensions);
    return {...pkg,externalDimensions,internalDimensions,volumetricWeight,
      billableWeight:round(Math.max(pkg.totalWeight,volumetricWeight)),availableVolume,
      utilizationPercentage:round(pkg.usedVolume/availableVolume*100),
      explanation:pkg.explanation+' Recorte superior aplicado: '+cut.removableCm+' cm.',
      warnings:[...pkg.warnings,'Recorte previsto: validar cierre y medidas finales en almacén.']};
  });
  const sum=(f:(p:PackingPackage)=>number)=>round(packages.reduce((n,p)=>n+f(p),0));
  const available=sum(p=>p.availableVolume);
  return {...plan,packages,warnings:[...new Set(packages.flatMap(p=>p.warnings))],metrics:{...plan.metrics,
    volumetricWeight:sum(p=>p.volumetricWeight),billableWeight:sum(p=>p.billableWeight),
    packagingVolume:sum(p=>volume(p.externalDimensions)),totalAvailableVolume:available,
    averageUtilization:available?round(plan.metrics.totalUsedVolume/available*100):0,
    wastedVolume:round(Math.max(0,available-plan.metrics.totalUsedVolume))}};
}

// FedEx receives one entry per physical package, with gross mass and external dimensions.
export function preparePackingQuote(request: PackingRequest, rows: PackagingRow[], extraProtectionVolumeCm3=0) {
  const engine=request.engine ?? DEFAULT_PACKING_ENGINE;
  if(!isPackingEngine(engine))throw new Error('Motor de embalaje no válido.');
  const originalPlan = validateVersionedPackingAssignments(request.lines, rows, request.assignments, request.strategy, engine);
  const plan = applyHeightCuts(originalPlan, request.disabledHeightCuts);
  const packages = mapPackingToShipment(plan, extraProtectionVolumeCm3);
  return {
    plan,
    packages,
    snapshot: { ...plan, engine, originalPackages: originalPlan.packages, disabledHeightCuts: request.disabledHeightCuts ?? [], lines: request.lines, assignments: assignmentsFromPlan(plan) },
  };
}

export function mapPackingToShipment(plan: PackingPlan, extraProtectionVolumeCm3=0) {
  if(plan.status!=='READY_FOR_QUOTE')throw new Error('Completa y valida la distribución antes de cotizar.');
  if(!nonNegative(extraProtectionVolumeCm3))throw new Error('Volumen de protección no válido.');
  const receivesProtection = (p: PackingPackage) => plan.engine !== 'SOL_1_1' ||
    !(p.packagingTypeId === null && p.items.length === 1 && p.items[0].unit.prepacked);
  const protectionCount=plan.packages.filter(receivesProtection).length;
  return plan.packages.map(p=>{
    const {length,width,height}=p.externalDimensions;
    // Keep the existing final protection allowance, represented as extra external space.
    const addedHeight=protectionCount && receivesProtection(p) ? extraProtectionVolumeCm3/protectionCount/(length*width) : 0;
    return {id:p.id,packageTypeId:p.packagingTypeId,name:p.packagingName,quantity:1,contentWeight:p.totalWeight,
      length:Math.ceil(length),width:Math.ceil(width),height:Math.ceil(height+addedHeight),dimensionUnit:'CM' as const,weightUnit:'KG' as const};
  });
}

export function fedexPackageLineItems(packages: Array<{contentWeight:number;length:number;width:number;height:number}>,log?:PackingLog) {
  if(!packages.length||packages.some(p=>!positive(p.contentWeight)||![p.length,p.width,p.height].every(positive)))throw new Error('El envío contiene peso o dimensiones no válidos.');
  log?.('FEDEX_PACKAGES_CREATED',{count:packages.length});
  return packages.map((p,i)=>({sequenceNumber:i+1,groupPackageCount:1,weight:{units:'KG',value:Math.ceil(p.contentWeight*1000)/1000},
    dimensions:{length:Math.ceil(p.length),width:Math.ceil(p.width),height:Math.ceil(p.height),units:'CM'}}));
}
