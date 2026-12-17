import { isServicePackingLine, normalizePackingLines, resolveShippingQuantity, type PackingLine } from '../../../supabase/functions/_shared/shipping-packing';

// Validate the original conversion, then inspect one physical unit. Product
// fields must remain editable even when the complete shipment exceeds the cap.
export function packingLineIssues(line: PackingLine): string[] {
  try {
    if (isServicePackingLine(line)) return [];
    const conversion = resolveShippingQuantity(line);
    if (conversion.error) return [conversion.error];
    return normalizePackingLines([{ ...line, quantity: conversion.commercialUnitsPerPhysicalUnit }])
      .missingLines.map(item => item.reason);
  } catch (error) {
    return [error instanceof Error ? error.message : 'Revisa los datos físicos del producto.'];
  }
}
