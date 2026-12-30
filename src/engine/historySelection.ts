import type { SelectionState } from '../types';
import type { RoofEntity } from './measurements/measurementTypes';
import { roofConstructionScope } from './measurements/roofSelection';
import type { EstimatingWorkspace } from './projectDocument';

const floorCollections = {
  node: 'nodes',
  wall: 'walls',
  aperture: 'apertures',
  stamp: 'stamps',
  room: 'rooms',
  deck: 'decks',
  hardscape: 'hardscapes',
  annotation: 'annotations',
} as const;
const underlayId = 'underlay_main';
const hasId = (id: unknown): id is string => typeof id === 'string' && id.trim().length > 0;
const hasUniqueMatch = (entities: readonly { id: string }[], id: string) =>
  entities.filter(entity => entity.id === id).length === 1;

function countIds(entities: readonly { id: string }[]) {
  const counts = new Map<string, number>();
  for (const { id } of entities) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

function selectedIds(selection: SelectionState): readonly string[] {
  const { id, ids } = selection;
  if (ids === undefined) {
    return selection.type !== 'multiple' && hasId(id) ? [id] : [];
  }
  if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) return [];
  for (const entry of ids) if (!hasId(entry)) return [];
  if (id !== undefined && id !== null && (id !== ids[0] || (ids.length !== 1 && selection.type !== 'foundation'))) return [];
  if (selection.type !== 'roof' && selection.type !== 'foundation' && selection.type !== 'elevation' && selection.type !== 'site' && selection.type !== 'multiple' && id === undefined) return [];
  return ids;
}

/** Retain the current selection without changing its IDs or writing to the restored workspace. */
export function reconcileHistorySelection(
  selection: SelectionState,
  restored: EstimatingWorkspace,
  previous: EstimatingWorkspace,
): SelectionState {
  const none: SelectionState = { type: 'none' };
  if (restored.type !== 'floor' && restored.type !== 'roof' && restored.type !== 'foundation' && restored.type !== 'elevation' && restored.type !== 'site') return none;
  const ids = selectedIds(selection);
  if (!ids.length) return none;

  const { geometry } = restored;
  if (selection.type === 'underlay') {
    return ids[0] === underlayId && geometry.underlay ? selection : none;
  }
  if (restored.type === 'foundation') {
    if (selection.type === 'annotation') {
      return hasUniqueMatch(geometry.annotations ?? [], ids[0]) ? selection : none;
    }
    if (selection.type !== 'foundation') return none;
    const counts = countIds(restored.measurements);
    return ids.every(id => counts.get(id) === 1) ? selection : none;
  }
  if (restored.type === 'site') {
    if (selection.type === 'annotation') {
      return hasUniqueMatch(geometry.annotations ?? [], ids[0]) ? selection : none;
    }
    if (selection.type !== 'site') return none;
    const counts = countIds(restored.measurements);
    return ids.every(id => counts.get(id) === 1) ? selection : none;
  }
  if (restored.type === 'elevation') {
    if (selection.type === 'annotation') {
      return hasUniqueMatch(geometry.annotations ?? [], ids[0]) ? selection : none;
    }
    if (selection.type !== 'elevation') return none;
    const entities = restored.elevationEntities ?? [];
    const counts = countIds(entities);
    if (!ids.every(id => counts.get(id) === 1)) return none;
    if (ids.length === 1 && selection.regionId) {
      const match = entities.find(entity => entity.id === ids[0]);
      if (!match || match.kind !== 'elevationSurface') return none;
      if (!match.regions.some(r => r.id === selection.regionId)) {
        return { type: 'elevation', id: match.id };
      }
    }
    return selection;
  }
  if (restored.type === 'roof') {
    if (selection.type !== 'roof') return none;
    const counts = countIds(restored.measurements);
    if (!ids.every(id => counts.get(id) === 1)) return none;
    if (ids.length > 1) {
      const priorScope = roofConstructionScope(previous.measurements as RoofEntity[], [...ids]);
      if (priorScope?.kind === 'assembly') {
        const scope = roofConstructionScope(restored.measurements as RoofEntity[], [...ids]);
        if (scope?.kind !== 'assembly' || scope.planeIds.length !== priorScope.planeIds.length ||
          !scope.planeIds.every(id => priorScope.planeIds.includes(id))) return none;
      }
    }
    return selection;
  }
  if (selection.type === 'multiple') {
    const entities = Object.values(floorCollections).flatMap<{ id: string }>(key => geometry[key] ?? []);
    const counts = countIds(entities);
    return ids.every(id => id === underlayId
      ? !!geometry.underlay && !counts.has(id)
      : counts.get(id) === 1) ? selection : none;
  }
  if (Object.hasOwn(floorCollections, selection.type)) {
    const key = floorCollections[selection.type as keyof typeof floorCollections];
    if (hasUniqueMatch(geometry[key] ?? [], ids[0])) return selection;
  }
  return none;
}
