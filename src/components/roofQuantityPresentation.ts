import type { QuantityContribution, RoofEntity } from '../engine/measurements/measurementTypes';
import { roofAssemblyMembers } from '../engine/measurements/roofSelection';

export type RoofQuantityScope =
  | { kind: 'workspace' }
  | { kind: 'entity'; id: string }
  | { kind: 'assembly'; memberId: string }
  | { kind: 'selection'; ids: readonly string[] };

export function roofScopeForSelection(entities: RoofEntity[], ids: readonly string[], allowSingleMemberAssembly = false): RoofQuantityScope {
  const selected = new Set(ids);
  const members = entities.filter(entity => selected.has(entity.id));
  if (!members.length) return {kind:'workspace'};
  const first = members[0];
  if ((members.length > 1 || allowSingleMemberAssembly) &&
      (first.kind === 'roofPlane' || first.kind === 'roofEdge') && first.roofGroupId) {
    const assembly = roofAssemblyMembers(entities, first.id);
    if (assembly.length === members.length && assembly.every(id => selected.has(id))) {
      return {kind:'assembly', memberId:first.id};
    }
  }
  if (members.length === 1) return {kind:'entity', id:first.id};
  return {kind:'selection', ids:members.map(entity => entity.id)};
}

export function resolveRoofQuantityScope(entities: RoofEntity[], rows: readonly QuantityContribution[], scope: RoofQuantityScope) {
  const attributedIds = new Set<string>();
  const shared = new Map<string, RoofEntity[]>();
  const sharedIds = new Set<string>();
  if (scope.kind === 'workspace') {
    for (const entity of entities) attributedIds.add(entity.id);
    return {rows, attributedIds, shared, sharedIds};
  }

  const selected = new Set(scope.kind === 'assembly' ? roofAssemblyMembers(entities, scope.memberId)
    : scope.kind === 'entity' ? [scope.id] : scope.ids);
  const planes = new Set(entities.filter(entity => entity.kind === 'roofPlane' && selected.has(entity.id)).map(entity => entity.id));
  const addShared = (key: string, entity: RoofEntity) => {
    const members = shared.get(key) ?? [];
    members.push(entity);
    shared.set(key, members);
    sharedIds.add(entity.id);
  };
  for (const entity of entities) {
    if (selected.has(entity.id)) attributedIds.add(entity.id);
    if (entity.kind === 'roofOpening' && planes.has(entity.planeId)) attributedIds.add(entity.id);
    if (entity.kind !== 'roofEdge' || selected.has(entity.id)) continue;
    if (entity.planeIds.every(id => planes.has(id))) attributedIds.add(entity.id);
    else if (entity.planeIds.some(id => planes.has(id))) addShared('edge:' + entity.id, entity);
  }
  for (const entity of entities) {
    if (entity.kind !== 'roofSurface' || !entity.derivation || selected.has(entity.id)) continue;
    const {planeIds, edgeIds, groupId} = entity.derivation;
    if (planeIds.every(id => planes.has(id)) && edgeIds.every(id => attributedIds.has(id))) {
      attributedIds.add(entity.id);
    } else if (planeIds.some(id => planes.has(id)) || edgeIds.some(id => attributedIds.has(id))) {
      addShared('surface:' + groupId, entity);
    }
  }
  return {rows:rows.filter(row => attributedIds.has(row.elementId)), attributedIds, shared, sharedIds};
}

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

export function groupRoofQuantities(rows: readonly QuantityContribution[], entities: readonly RoofEntity[], metric = false) {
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
        depth === undefined ? 'Thickness unspecified' : formatRoofQuantity(depth * (metric ? 304.8 : 12), metric ? 'mm' : 'in', false)].join(' · ')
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
