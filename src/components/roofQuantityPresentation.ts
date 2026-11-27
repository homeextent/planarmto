import type { QuantityContribution, RoofEntity } from '../engine/measurements/measurementTypes';

type QuantitySection = 'Measured construction requirements' | 'Geometry and measurement references' | 'Informational equivalents';

interface QuantityGroup {
  key: string;
  section: QuantitySection;
  code: string;
  unit: QuantityContribution['unit'];
  specification: string;
  quantity: number | null;
  rows: QuantityContribution[];
}

const references = new Set(['roof.projected', 'roof.gross', 'roof.opening.projected', 'roof.deduction']);

export function groupRoofQuantities(rows: readonly QuantityContribution[], entities: readonly RoofEntity[]) {
  const byId = new Map(entities.map(entity => [entity.id, entity]));
  const groups = new Map<string, QuantityGroup>();
  for (const row of rows) {
    const entity = byId.get(row.elementId);
    const surface = entity?.kind === 'roofSurface' ? entity : undefined;
    const insulation = surface?.purpose === 'insulation';
    const material = insulation ? surface.insulationType : undefined;
    const depth = insulation ? surface.depthFt : undefined;
    const section = row.unit === 'BF' ? 'Informational equivalents'
      : references.has(row.code) || row.code.startsWith('roof.edge.') ? 'Geometry and measurement references'
      : 'Measured construction requirements';
    const key = JSON.stringify([row.code, row.unit, row.basis, surface?.purpose, surface?.surfaceBasis, material, depth]);
    const specification = insulation
      ? [material ?? 'Insulation type unspecified', surface.surfaceBasis ?? 'Surface basis unspecified',
        depth === undefined ? 'Thickness unspecified' : formatRoofQuantity(depth * 12, 'in', false)].join(' · ')
      : row.code === 'roof.covering' ? 'Covering product unspecified'
      : section === 'Measured construction requirements'
        ? [surface && (surface.surfaceBasis ?? 'Surface basis unspecified'), 'Material unspecified'].filter(Boolean).join(' · ')
        : '';
    const group = groups.get(key) ?? { key, section, code: row.code, unit: row.unit, specification, quantity: null, rows: [] };
    group.rows.push(row);
    if (row.status === 'measured') group.quantity = (group.quantity ?? 0) + row.quantity;
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function formatRoofQuantity(quantity: number, unit: string, metric: boolean): string {
  // Match the established LF and SF display conversions. BF and SQ retain their existing units.
  const [value, label] = metric && unit === 'LF' ? [quantity * 0.3048, 'm']
    : metric && unit === 'SF' ? [quantity * 0.3048 ** 2, 'm²'] : [quantity, unit];
  return value.toFixed(unit === 'EA' ? 0 : 2) + ' ' + label;
}
