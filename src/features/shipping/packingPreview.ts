import { generateVersionedPackingPlan, validateVersionedPackingAssignments, DEFAULT_PACKING_ENGINE, type PackingEngine, assignmentsFromPlan, type PackingLine, type PackagingRow, type PackingAssignment, type PackingStrategy } from '../../../supabase/functions/_shared/shipping-packing';

export const packingStrategyLabels: Record<PackingStrategy, string> = {
  BALANCED: 'Equilibrado', MIN_PACKAGES: 'Menos paquetes', COMPACT: 'Compacto', CONSERVATIVE: 'Conservador',
};
export const packingStrategyDescriptions: Record<PackingStrategy, string> = {
  MIN_PACKAGES: 'Prioriza menos paquetes; después, menor peso facturable. Puede reunir cajas propias cerradas dentro de una caja exterior.',
  COMPACT: 'Prioriza menor volumen exterior total, aunque requiera más paquetes.',
  BALANCED: 'Equilibra peso facturable, cantidad de paquetes y volumen. No compara precios de FedEx.',
  CONSERVATIVE: 'Limita la ocupación al 80 % y separa los productos frágiles; después busca menos paquetes.',
};
export const fmtPacking = (value: number) => new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 }).format(value);
export function packingInputKey(lines: PackingLine[], rows: PackagingRow[], strategy: PackingStrategy, engine: PackingEngine = DEFAULT_PACKING_ENGINE): string {
  return JSON.stringify([lines, rows, strategy, engine]);
}
export function buildPackingPreview(lines: PackingLine[], rows: PackagingRow[], strategy: PackingStrategy, assignments?: PackingAssignment[], engine: PackingEngine = DEFAULT_PACKING_ENGINE) {
  try {
    const log = import.meta.env.DEV && new URLSearchParams(window.location.search).has('shippingPackingDebug')
      ? (event: string, details: Record<string, string | number>) => console.debug('[shipping:packing]', { event, ...details }) : undefined;
    const plan = assignments ? validateVersionedPackingAssignments(lines, rows, assignments, strategy, engine) : generateVersionedPackingPlan(lines, rows, strategy, engine, log);
    // Manual changes are normalized from the validated plan so automatic
    // rebalancing is immediately reflected in each box and its progress bar.
    return { plan, assignments: assignmentsFromPlan(plan), error: null };
  } catch (error) {
    return { plan: null, assignments: [], error: error instanceof Error ? error.message : 'No se pudo calcular el embalaje.' };
  }
}

