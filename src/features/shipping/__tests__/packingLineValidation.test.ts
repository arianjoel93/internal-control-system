import assert from 'node:assert/strict';
import test from 'node:test';
import { packingLineIssues } from '../packingLineValidation';
import { MAX_PHYSICAL_UNITS, normalizePackingLines, type PackingLine } from '../../../../supabase/functions/_shared/shipping-packing';

const line: PackingLine = {
  lineId: 1, productId: 1, productName: 'Producto de prueba', sku: 'TEST', uom: 'Unidades',
  quantity: MAX_PHYSICAL_UNITS + 1, lengthCm: 10, widthCm: 10, heightCm: 10, weightKg: 1,
};

test('an oversized order keeps product fields readable without bypassing the packing cap', () => {
  assert.deepEqual(packingLineIssues(line), []);
  assert.throws(() => normalizePackingLines([line]), /2000 unidades/);
  assert.equal(line.quantity, MAX_PHYSICAL_UNITS + 1);
});

test('physical validation still reports missing dimensions in oversized orders', () => {
  assert.match(packingLineIssues({ ...line, lengthCm: null }).join(' '), /largo/);
});

test('product validation preserves invalid quantity and unit conversion errors', () => {
  assert.match(packingLineIssues({ ...line, quantity: 1.5 }).join(' '), /unidades completas/);
  assert.match(packingLineIssues({ ...line, uom: 'Litros' }).join(' '), /conversión/);
});

test('corrected product data becomes valid without changing the original order', () => {
  const corrected = { ...line, quantity: 2 };
  assert.deepEqual(packingLineIssues(corrected), []);
  assert.equal(normalizePackingLines([corrected]).units.length, 2);
  assert.equal(line.quantity, MAX_PHYSICAL_UNITS + 1);
});
