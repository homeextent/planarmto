import type {Applicability, RoofEntity} from './measurementTypes';
import {soffitDerivationSource, sides} from './roofDerivation';
import type {RoofConstructionScope} from './roofSelection';

export const roofConstructionSystems = ['fascia','gutter','soffit'] as const;
type System = typeof roofConstructionSystems[number];
export type RoofApplicabilityPatch = Partial<Record<System, Applicability>>;
type Edge = Extract<RoofEntity, {kind:'roofEdge'}>;

const standardInterior = (edge: Edge) => edge.edgeType === 'hip' || edge.edgeType === 'ridge' || edge.edgeType === 'valley';

function standardExclusionSystems(scope: RoofConstructionScope, classification: Edge['edgeType'], targets: Edge[], others: Edge[]) {
 const standardAvailable = scope.kind === 'assembly' && classification === 'eave' && targets.length > 0 &&
  others.some(edge => edge.edgeType === 'hip') && targets.every(edge => edge.planeIds.length === 1);
 return standardAvailable ? roofConstructionSystems.filter(system => scope.edges.every(
  edge => (edge.edgeType !== classification && !standardInterior(edge)) ||
   (edge.applicability?.[system] ?? 'unspecified') === 'unspecified'
 )) : [];
}

/** Standard residential drafts apply only to resolved generated hip boundaries. */
export function roofResidentialDraft(entities: RoofEntity[], scope: RoofConstructionScope): RoofApplicabilityPatch {
 if (scope.kind !== 'assembly' || scope.edges.some(edge => edge.edgeType !== 'eave' && !standardInterior(edge))) return {};
 const eaves = scope.edges.filter(edge => edge.edgeType === 'eave');
 const interiors = scope.edges.filter(standardInterior);
 const eligible = standardExclusionSystems(scope,'eave',eaves,interiors);
 if (!eligible.length) return {};
 try {
  const source = soffitDerivationSource(entities,scope.planeIds);
  const boundaryIds = source.version === 1 ? sides.flatMap(side => source.boundary[side].edgeIds) :
   source.segments.map(segment => segment.edgeId);
  const eaveIds = new Set(eaves.map(edge => edge.id));
  if (boundaryIds.length !== eaveIds.size || boundaryIds.some(id => !eaveIds.has(id))) return {};
 } catch { return {}; }
 const hasPhysical = eaves.some(edge => edge.physicalOverhang !== undefined) ||
  entities.some(entity => entity.kind === 'roofSurface' && entity.purpose === 'soffit' &&
   entity.derivation?.planeIds.some(id => scope.planeIds.includes(id)));
 return Object.fromEntries(eligible.filter(system => system !== 'soffit' || !hasPhysical).map(system => [system,'included']));
}

export function roofConstructionAssignments(
 entities: RoofEntity[], scope: RoofConstructionScope, classification: Edge['edgeType'], patch: RoofApplicabilityPatch,
 standard: boolean, explicitExclusions: readonly System[],
) {
 const targets = scope.edges.filter(edge => edge.edgeType === classification);
 const others = scope.edges.filter(edge => edge.edgeType !== classification && edge.edgeType !== 'unclassified');
 const defaults = standardExclusionSystems(scope,classification,targets,others);
 const changes = new Map<string, RoofApplicabilityPatch>();
 const standardExclusions: {edge: Edge; system: System}[] = [];
 const conflicts: {edge: Edge; system: System; previous: Applicability}[] = [];
 for (const edge of scope.edges) {
  if (edge.edgeType === 'unclassified') continue;
  const target = edge.edgeType === classification;
  const proposed = target ? {...patch} : {};
  for (const system of roofConstructionSystems) {
   const previous = edge.applicability?.[system] ?? 'unspecified';
   if (!target && explicitExclusions.includes(system)) proposed[system] = 'excluded';
   else if (standard && standardInterior(edge) && defaults.includes(system) &&
    (patch[system] === 'included' || patch[system] === 'excluded')) {
    proposed[system] = 'excluded';
    standardExclusions.push({edge, system});
   }
   if (previous !== 'unspecified' && proposed[system] !== undefined && proposed[system] !== previous) {
    conflicts.push({edge, system, previous});
   }
  }
  changes.set(edge.id, proposed);
 }
 const proposed = entities.map(entity => {
  if (entity.kind !== 'roofEdge') return entity;
  const change = changes.get(entity.id);
  if (!change || !roofConstructionSystems.some(system => change[system] !== undefined &&
   change[system] !== (entity.applicability?.[system] ?? 'unspecified'))) return entity;
  return {...entity, applicability:{...entity.applicability, ...change}};
 });
 return {proposed, targets, others, defaults, standardExclusions, conflicts};
}

/** Combine only a new physical specification with a complete, independently resolvable source. */
export function canCoordinateRoofSoffit(entities: RoofEntity[], scope: RoofConstructionScope, proposed: RoofEntity[]) {
 if (scope.kind !== 'assembly' || scope.edges.some(edge => edge.physicalOverhang !== undefined) ||
  entities.some(entity => entity.kind === 'roofSurface' && entity.purpose === 'soffit' &&
   entity.derivation?.planeIds.some(id => scope.planeIds.includes(id)))) return false;
 try {
  const source = soffitDerivationSource(proposed, scope.planeIds);
  const edges = new Map(proposed.filter(entity => entity.kind === 'roofEdge').map(edge => [edge.id, edge]));
  const boundary = source.version === 1 ? sides.map(side => source.boundary[side].edgeIds) :
   source.segments.map(segment => [segment.edgeId]);
  const scopedIds = new Set(scope.edges.map(edge => edge.id));
  if (boundary.some(ids => ids.some(id => !scopedIds.has(id)))) return false;
  const finish = boundary.map(ids => new Set(ids.map(id => edges.get(id)?.applicability?.soffit ?? 'unspecified')));
  return finish.every(values => values.size === 1) && finish.some(values => values.has('included'));
 } catch {
  return false;
 }
}
