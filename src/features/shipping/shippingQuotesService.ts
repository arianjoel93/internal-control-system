import { supabase } from '../../lib/supabase';
import type {
  ShippingAddressSnapshot,
  ShippingCarrierConfig,
  ShippingPackageType,
  ShippingProductDimension,
  ShippingQuoteDetail,
  ShippingQuoteRow,
} from '../../lib/types';
import type { ShippingPackageDraft } from './shippingQuoteMath';
import { DEFAULT_PACKING_ENGINE, isPackingEngine, type ProductRules, type PackingRequest, type PackingEngine } from '../../../supabase/functions/_shared/shipping-packing';
import type { CatalogImportRow, LogisticsMetadata } from '../../../supabase/functions/_shared/shipping-catalog';

export type ShippingPhysicalRules = {
  can_rotate?: boolean; stackable?: boolean; fragile?: boolean; requires_individual_package?: boolean;
  can_combine?: boolean; packaging_group?: string | null; protection_margin_cm?: number; notes?: string | null;
};
export type ShippingPhysicalProduct = ShippingProductDimension & ShippingPhysicalRules;

export type ShippingAccess = {
  canPrepare?: boolean;
  canViewHistory?: boolean;
  canAccess: boolean;
  isAdmin: boolean;
  viewAll: boolean;
};

export type ShippingPreparation = {
  id:string;quote_id:string;order_name:string|null;seller_email:string|null;
  status:'PENDING'|'PREPARING'|'CONFIRMED'|'DISPATCHED';responsible_email:string|null;seller_name?:string|null;responsible_name?:string|null;responsible_id?:string|null;
  destination:ShippingAddressSnapshot;proposal:{quoteNumber:string;plan:import('../../../supabase/functions/_shared/shipping-packing').PackingPlan;rate:{service_name:string;total_amount:number;currency:string}};
  actual_packages:import('../../../supabase/functions/_shared/shipping-logistics').ActualPackage[];
  notes:string;updated_at:string;created_at:string;actual_quote_id?:string|null;
  quoted_shipping_cost?:number|null;cost_conversion?:{rate:number;date:string;source:string}|null;actual_shipping_cost?:number|null;cost_currency?:string;
  actual_cost_confirmed_at?:string|null;
};
export const submitShippingPreparation=(quoteId:string,rateId:string,submissionToken?:string|null)=>invokeShippingFunction<{preparation:ShippingPreparation}>('submitPreparation',{quoteId,rateId,submissionToken});
export const listShippingPreparations=(status:string,page=1,search='')=>invokeShippingFunction<{preparations:ShippingPreparation[];total?:number}>('listPreparations',{status,page,search});
export const getShippingPreparation=(id:string)=>invokeShippingFunction<{preparation:ShippingPreparation}>('getPreparation',{id});
export const saveShippingPreparationCost=(id:string,updatedAt:string,actualCost:number)=>invokeShippingFunction<{preparation:ShippingPreparation}>('savePreparationCost',{id,updatedAt,actualCost});
export type ShippingCostSnapshot=Pick<ShippingPreparation,'id'|'status'|'updated_at'|'quoted_shipping_cost'|'actual_shipping_cost'|'cost_currency'|'actual_cost_confirmed_at'>&{proposal?:ShippingPreparation['proposal']};
export type ShippingCostHistoryRow=ShippingCostSnapshot&{order_name:string|null;seller_email:string|null;responsible_email:string|null;service_name:string|null;quote_number:string|null;created_at:string;dispatched_at:string|null};
export type ShippingCostHistoryFilters={currency:string;dateFrom:string|null;dateTo:string|null;search:string;page:number;pageSize:number};
export type ShippingCostHistory={rows:ShippingCostHistoryRow[];total:number;summary:{shippedCount:number;comparableCount:number;pendingCount:number;quotedTotal:number;actualTotal:number;difference:number;accuracyPct:number|null;absoluteErrorTotal:number;meanAbsoluteError:number|null};monthly:Array<{month:string;quoted:number;actual:number;count:number}>;daily:Array<{day:string;quoted:number;actual:number;count:number}>;currencies:string[]};
export const getShippingCostHistory=(filters:ShippingCostHistoryFilters)=>invokeShippingFunction<ShippingCostHistory>('preparationCostHistory',filters);
export const getShippingPreparationCount=()=>invokeShippingFunction<{count:number}>('preparationPendingCount');
export const saveShippingPreparation=(payload:{id:string;updatedAt:string;status:string;actualPackages:ShippingPreparation['actual_packages'];notes:string;actualCost?:number})=>invokeShippingFunction<{preparation:ShippingPreparation}>('savePreparation',payload);
export const quoteShippingPreparation=(id:string,updatedAt:string)=>invokeShippingFunction<{preparation:ShippingPreparation;quote:ShippingQuoteDetail}>('quotePreparation',{id,updatedAt});
export const getShippingPreparationQuote=(id:string)=>invokeShippingFunction<{quote:ShippingQuoteDetail|null}>('getPreparationQuote',{id});
export const getShippingPreparationEvents=(id:string)=>invokeShippingFunction<{events:Array<{id:string;action:string;actor_email:string;created_at:string}>}>('preparationEvents',{id});
export const getShippingPreparationPhotos=(id:string)=>invokeShippingFunction<{photos:Array<{id:string;file_name:string;url:string;created_at:string}>}>('preparationEvidence',{id});
export async function uploadShippingPreparationPhoto(id:string,file:File){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)throw new Error('Usa imágenes JPG, PNG o WebP de hasta 5 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer());let binary='';
 for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
 return invokeShippingFunction('uploadPreparationPhoto',{id,mimeType:file.type,fileName:file.name,base64:btoa(binary)});
}

export type ShippingBootstrap = {
  access: ShippingAccess;
  config: (ShippingCarrierConfig & { packing_engine?: PackingEngine; packing_engine_local_preview?: boolean }) | null;
  packageTypes: ShippingPackageType[];
};

export type ShippingCarrierConfigDraft = {
  environment: 'SANDBOX' | 'PRODUCTION';
  is_active: boolean;
  account_number: string;
  client_id: string;
  client_secret: string;
  origin_country_code: string;
  origin_postal_code: string;
  origin_state_code: string;
  origin_city: string;
  origin_street?: string;
  preferred_currency: string;
  pickup_type: string;
  return_transit_times: boolean;
  rate_request_types: string[];
  rate_display_option: string;
  weight_input_mode: 'NET_CONTENT' | 'GROSS_PACKAGE';
  final_volume_padding_enabled: boolean;
  final_padding_length_cm: number | null;
  final_padding_width_cm: number | null;
  final_padding_height_cm: number | null;
  final_packaging_cost_enabled: boolean;
  final_packaging_material_cost: number | null;
};

export type ShippingPackageTypeDraft = {
  id?: string;
  name: string;
  internal_code: string;
  description: string | null;
  length: number | null;
  width: number | null;
  height: number | null;
  internal_length: number | null;
  internal_width: number | null;
  internal_height: number | null;
  external_length: number | null;
  external_width: number | null;
  external_height: number | null;
  max_fill_percent: number | null;
  box_cost: number | null;
  dimension_unit: 'CM' | 'IN';
  empty_weight: number | null;
  weight_unit: 'KG' | 'LB';
  max_weight: number | null;
  is_active: boolean;
  sort_order: number;
  fedex_packaging_type: string;
};

export type CreateShippingQuotePayload = {
  destination: ShippingAddressSnapshot;
  requestedShipDate: string | null;
  packages: ShippingPackageDraft[];
  packingRequest: PackingRequest;
  odooOrderName?: string | null;
  odooOrderId?: number | null;
  selectedPackingPlan?: Record<string, unknown> | null;
};

export type ShippingOrderLine = ProductRules & {
  logisticsMetadata?: LogisticsMetadata | null;
  lineId: number;
  productId: number;
  sku: string | null;
  productName: string;
  description: string;
  quantity: number;
  uom: string | null;
  priceUnit: number;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  weightKg: number | null;
  volumeWeightKg: number | null;
  productType: string | null;
  productCategory: string | null;
  saleOk: boolean;
  isEligibleForShipping: boolean;
  exclusionReason: string | null;
  logisticsSource: string | null;
  physicalProductId?: string | null;
  canRotate: boolean;
  canStack: boolean;
  shipAlone: boolean;
  fragile: boolean;
  packingGroup: string | null;
  missingFields: string[];
};

export type ShippingOrderLookupResult = {
  fetchedAt: string;
  order: {
    id: number;
    name: string;
    dateOrder: string | null;
    state: string;
    amountTotal: number;
    currencyCode: string | null;
    salesperson: string | null;
    company: string | null;
  };
  destination: ShippingAddressSnapshot & {
    name: string | null;
    company: string | null;
    email: string | null;
    phone: string | null;
  };
  lines: ShippingOrderLine[];
  warnings: string[];
};

export type ShippingQuoteListResult = {
  rows: ShippingQuoteRow[];
  total: number;
};

export type ShippingProductDimensionImportRow = CatalogImportRow;

export type ShippingProductDimensionsImportPreview = {
  rows: ShippingProductDimensionImportRow[];
  conflicts: Array<{
    sku: string;
    existing: ShippingProductDimension;
    incoming: ShippingProductDimensionImportRow;
    changed: boolean;
  }>;
  invalidRows: Array<{ row: number; sheet?: string; sku?: string; reason: string }>;
  newCount: number;
  updateCount: number;
  unchangedCount: number;
};

export type ShippingProductDimensionsListResult = {
  rows: ShippingProductDimension[];
  total: number;
};

export type FedexHistoricalComparable = {
  id: string;
  amount: number;
  currency: string;
  environment: 'PRODUCTION' | 'SANDBOX';
  serviceCode: string | null;
  serviceName: string | null;
  packageCount: number;
  physicalWeight: number;
  volumetricWeight: number;
  billableWeight: number;
  volumeCm3: number;
  fedexZone: string | null;
  createdAt: string;
  similarityScore: number;
  recencyWeight: number;
  weightedAmount: number;
  source: 'shipping_quotes' | 'odoo_delivery';
  orderName: string | null;
  isOutlier?: boolean;
};

export type FedexEstimatorCatalog = {
  services: Array<{ serviceCode: string; serviceName: string }>;
  weightBands: Array<{ id: string; label: string; minKg: number; maxKg: number | null }>;
  hasRateCard: boolean;
};

export type FedexEstimatorStats = {
  total: number;
  compared: number;
  averageErrorPercent: number | null;
  medianErrorPercent: number | null;
  within5Percent: number | null;
  within10Percent: number | null;
  within20Percent: number | null;
};

export type FedexLiveRate = {
  amount: number;
  currency: string;
  serviceCode: string;
  serviceName: string;
  transitDays: number | null;
  deliveryLabel: string | null;
};

export type FedexHistoricalEstimate = {
  estimateId: string | null;
  originPostalCode: string;
  destinationPostalCode: string;
  originGroup: string | null;
  destinationGroup: string | null;
  fedexZone: string | null;
  packageCount: number;
  physicalWeight: number;
  volumetricWeight: number;
  billableWeight: number;
  environmentSource: 'PRODUCTION' | 'SANDBOX' | 'NONE';
  currency: string | null;
  warning: string | null;
  estimatedAmount: number | null;
  estimatedLow: number | null;
  estimatedHigh: number | null;
  medianAmount: number | null;
  averageAmount: number | null;
  minimumAmount: number | null;
  maximumAmount: number | null;
  p25Amount: number | null;
  p75Amount: number | null;
  confidence: 'MUY_ALTA' | 'ALTA' | 'MEDIA' | 'BAJA' | 'INSUFICIENTE';
  confidenceScore: number;
  comparables: FedexHistoricalComparable[];
  outlierQuoteIds: string[];
  method: 'FEDEX_API' | 'HISTORICAL_MEDIAN' | 'TARIFF' | 'NONE';
  methodLabel: string;
  periodDays: number | null;
  weightBand: string | null;
  liveRate: FedexLiveRate | null;
  differenceAmount: number | null;
  differencePercent: number | null;
  apiError: { status: number | null; code: string | null; message: string | null; transactionId: string | null } | null;
};

export type FedexZoneResolution = {
  originPostalCode: string | null;
  destinationPostalCode: string;
  originGroup: string | null;
  destinationGroup: string | null;
  zone: string | null;
  available: boolean;
  message: string;
};

// A development-only preview lets administrators validate the new engine before
// deploying the database migration or Edge Function to their shared environment.
const LOCAL_PACKING_ENGINE_KEY = 'tectronic.shipping.packingEngine.preview';
export async function getShippingBootstrap() {
  const bootstrap = await invokeShippingFunction<ShippingBootstrap>('bootstrap');
  if (import.meta.env.DEV && bootstrap.access.isAdmin && bootstrap.config && !isPackingEngine(bootstrap.config.packing_engine)) {
    let engine = DEFAULT_PACKING_ENGINE;
    try {
      const saved = window.localStorage.getItem(LOCAL_PACKING_ENGINE_KEY);
      if (isPackingEngine(saved)) engine = saved;
    } catch { /* storage may be disabled; preserve Luna */ }
    return {...bootstrap, config: {...bootstrap.config, packing_engine: engine, packing_engine_local_preview: true}};
  }
  return bootstrap;
}

export async function getFedexZone(destinationPostalCode: string) {
  return invokeShippingFunction<FedexZoneResolution>('getFedexZone', { destinationPostalCode });
}

export async function getFedexEstimatorCatalog() {
  return invokeShippingFunction<FedexEstimatorCatalog>('getEstimatorCatalog');
}

export async function getFedexEstimatorStats() {
  return invokeShippingFunction<FedexEstimatorStats>('getEstimatorStats');
}

export async function estimateHistoricalFedexRate(payload: {
  originPostalCode?: string | null;
  destinationPostalCode: string;
  weightKg?: number | null;
  packageCount?: number | null;
  currency?: string | null;
  serviceCode?: string | null;
  serviceName?: string | null;
  odooOrderId?: number | null;
  odooOrderName?: string | null;
  packages?: Array<{ lengthCm?: number | null; widthCm?: number | null; heightCm?: number | null; physicalWeightKg?: number | null }>;
}) {
  return invokeShippingFunction<FedexHistoricalEstimate>('estimateHistoricalRate', payload);
}

export async function getHistoricalEstimateDetail(id: string) {
  return invokeShippingFunction<Record<string, unknown>>('getHistoricalEstimateDetail', { id });
}

export async function saveShippingCarrierConfig(payload: ShippingCarrierConfigDraft) {
  return invokeShippingFunction<{ config: ShippingCarrierConfig }>('saveConfig', payload);
}

export async function testShippingCarrierConnection() {
  return invokeShippingFunction<{ message: string }>('testConnection');
}

export async function saveShippingPackingEngine(engine: PackingEngine, config?: ShippingBootstrap['config']) {
  if (import.meta.env.DEV && config?.packing_engine_local_preview) {
    window.localStorage.setItem(LOCAL_PACKING_ENGINE_KEY, engine);
    return {config: {...config, packing_engine: engine}};
  }
  return invokeShippingFunction<{ config: NonNullable<ShippingBootstrap['config']> }>('savePackingEngine', { engine });
}

export async function saveShippingPackageType(payload: ShippingPackageTypeDraft) {
  return invokeShippingFunction<{ packageType: ShippingPackageType }>('savePackageType', payload);
}

export async function deleteShippingPackageType(id: string) {
  return invokeShippingFunction<{ deleted: boolean }>('deletePackageType', { id });
}

export async function listShippingProductDimensions(page = 1, search = '') {
  return invokeShippingFunction<ShippingProductDimensionsListResult>('listProductDimensions', { page, search });
}

export async function previewShippingProductDimensionsImport(payload: {
  fileName: string;
  fileBase64: string;
}) {
  return invokeShippingFunction<ShippingProductDimensionsImportPreview>('previewProductDimensionsImport', payload);
}

export async function importShippingProductDimensions(payload: {
  fileName: string;
  rows: ShippingProductDimensionImportRow[];
  replaceExisting: boolean;
}) {
  return invokeShippingFunction<{ inserted: number; updated: number; unchanged: number; total: number }>(
    'importProductDimensions',
    payload,
  );
}

export async function saveShippingProductDimension(payload: ShippingPhysicalRules & {
  id?: string;
  sku: string;
  product_name: string | null;
  width_cm: number | null;
  length_cm: number | null;
  height_cm: number | null;
  unit_weight_kg: number | null;
  logistics_metadata?: LogisticsMetadata | null;
}) {
  return invokeShippingFunction<{ product: ShippingPhysicalProduct }>('saveProductDimension', payload);
}

export async function deleteShippingProductDimension(id: string) {
  return invokeShippingFunction<{ deleted: boolean }>('deleteProductDimension', { id });
}

export async function createShippingQuote(payload: CreateShippingQuotePayload) {
  return invokeShippingFunction<{ quote: ShippingQuoteDetail }>('createQuote', payload);
}

export async function lookupOdooShippingOrder(orderNumber: string) {
  return invokeShippingFunction<ShippingOrderLookupResult>('lookupOdooOrder', { orderNumber });
}

export async function listShippingQuotes(payload: {
  page: number;
  pageSize: number;
  scope: 'mine' | 'all';
  search: string;
  status: 'all' | 'SUCCESS' | 'ERROR';
  dateFrom: string | null;
  dateTo: string | null;
}) {
  return invokeShippingFunction<ShippingQuoteListResult>('listQuotes', payload);
}

export async function getShippingQuote(id: string) {
  return invokeShippingFunction<{ quote: ShippingQuoteDetail }>('getQuote', { id });
}

async function invokeShippingFunction<T>(action: string, payload?: Record<string, unknown>) {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) throw sessionError;

  const { data, error } = await supabase.functions.invoke('shipping-quote', {
    body: {
      action,
      ...(payload ?? {}),
    },
    headers: session?.access_token
      ? { Authorization: `Bearer ${session.access_token}` }
      : undefined,
  });

  if (error) {
    const detail = await readFunctionErrorDetail(error);
    throw new Error(detail || error.message || 'No se pudo completar la solicitud del cotizador de envíos.');
  }

  const response = data as { data?: T; error?: string } | T | null;
  if (response && typeof response === 'object' && 'error' in response && response.error) {
    throw new Error(response.error);
  }
  if (response && typeof response === 'object' && 'data' in response) {
    return response.data as T;
  }
  return response as T;
}

async function readFunctionErrorDetail(error: unknown) {
  const context = typeof error === 'object' && error && 'context' in error ? (error as { context?: unknown }).context : null;
  if (!(context instanceof Response)) return null;

  const payload = await context
    .clone()
    .json()
    .catch(() => null);
  if (payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string') {
    return payload.error;
  }
  return null;
}

