import type { FloorplanState } from '../../../types';
import {
  detectFloorExteriorShell,
  detectFloorExteriorShells,
  resolveShellAssemblyName,
} from '../floorShell';
import type {
  FloorMaterialFamily,
  FloorMeasurementResult,
  FloorQuantityContribution,
  FloorQuantityGroup,
  FloorQuantityScope,
} from './floorMeasurementTypes';
import { measureFloorWalls } from './wallMeasurements';
import { measureFloorPlatform, type FloorPlatformMeasurementOptions } from './platformMeasurements';
import { measureFloorGables } from './gableMeasurements';
import { measureFloorRoomFinishes } from './roomFinishMeasurements';
import { measureFloorOpenings } from './openingMeasurements';
import { measureFloorFixtures } from './fixtureMeasurements';

const FAMILY_ORDER: Record<FloorMaterialFamily, number> = {
  '01_floor_subfloor': 1,
  '02_floor_framing': 2,
  '03_exterior_wall_framing': 3,
  '04_interior_wall_framing': 4,
  '05_opening_headers': 5,
  '05_structural_beams_columns': 5.5,
  '06_exterior_sheathing': 6,
  '07_housewrap': 7,
  '08_exterior_cladding': 8,
  '09_cavity_insulation': 9,
  '10_acoustic_insulation': 10,
  '11_floor_cavity_insulation': 11,
  '12_interior_wall_drywall': 12,
  '13_ceiling_drywall': 13,
  '14_paint_coatings': 14,
  '15_finish_flooring': 15,
  '15b_wet_room_tile': 15.5,
  '16_interior_trim_baseboard': 16,
  '17_windows': 17,
  '18_doors_cased_openings': 18,
  '19_exterior_opening_trim': 19,
  '20_stairs_railings': 20,
  '21_electrical_lighting': 21,
  '22_plumbing_fixtures': 22,
  '23_hvac_mechanical': 23,
};

function codeRankWithinFamily(code: string): number {
  if (code === 'floor.platform.subfloor.sf') return 0;
  if (code === 'floor.platform.joists.count') return 0;
  if (code === 'floor.platform.joists.i_joist.lf' || code === 'floor.platform.joists.floor_truss.lf') return 0;
  if (code === 'floor.platform.joists.lf') return 1;
  if (code.startsWith('floor.platform.joists.engineered.')) return 1;
  if (code === 'floor.platform.rim_board.lf') return 2;
  if (code === 'floor.wall.plates.lf') return 0;
  if (code === 'floor.wall.studs.count') return 1;
  return 3;
}

function sortGroups(groups: FloorQuantityGroup[]): FloorQuantityGroup[] {
  return [...groups].sort((a, b) => {
    const familyDiff = (FAMILY_ORDER[a.family] ?? 99) - (FAMILY_ORDER[b.family] ?? 99);
    if (familyDiff !== 0) return familyDiff;
    const codeRankDiff = codeRankWithinFamily(a.code) - codeRankWithinFamily(b.code);
    if (codeRankDiff !== 0) return codeRankDiff;
    const codeDiff = a.code.localeCompare(b.code);
    if (codeDiff !== 0) return codeDiff;
    return a.specification.localeCompare(b.specification, undefined, { numeric: true });
  });
}

function groupContributions(rows: FloorQuantityContribution[]): {
  measuredGroups: FloorQuantityGroup[];
  informationalGroups: FloorQuantityGroup[];
  unquantifiedRows: Extract<FloorQuantityContribution, { status: 'unquantified' }>[];
} {
  const measuredMap = new Map<string, FloorQuantityGroup>();
  const infoMap = new Map<string, FloorQuantityGroup>();
  const unquantifiedRows: Extract<FloorQuantityContribution, { status: 'unquantified' }>[] = [];

  for (const row of rows) {
    if (row.status === 'unquantified') {
      unquantifiedRows.push(row);
      continue;
    }

    const isInfo = Boolean(row.informational);
    const target = isInfo ? infoMap : measuredMap;
    // Strict rollup invariant: key strictly on product & sizing rule (never per-wall breakdown text)
    const key = `${row.family}::${row.code}::${row.specification}::${row.unit}::${isInfo}`;
    const existing = target.get(key);
    if (existing) {
      // Sum raw full-precision quantities before any presentation rounding (UWS-MEA-06)
      existing.quantity += row.quantity;
      if (row.studBreakdown && existing.studBreakdown) {
        existing.studBreakdown.field += row.studBreakdown.field;
        existing.studBreakdown.endCorner += row.studBreakdown.endCorner;
        existing.studBreakdown.opening += row.studBreakdown.opening;
      }
      if (!existing.sourceElementIds.includes(row.elementId)) {
        existing.sourceElementIds.push(row.elementId);
      }
    } else {
      target.set(key, {
        key,
        family: row.family,
        categoryId: row.categoryId,
        code: row.code,
        label: row.label,
        specification: row.specification,
        unit: row.unit,
        quantity: row.quantity,
        informational: isInfo,
        sourceElementIds: [row.elementId],
        ...(row.studBreakdown ? { studBreakdown: { ...row.studBreakdown } } : {}),
      });
    }
  }

  return {
    measuredGroups: sortGroups(Array.from(measuredMap.values())),
    informationalGroups: sortGroups(Array.from(infoMap.values())),
    unquantifiedRows,
  };
}

/**
 * Pure scope filter for Entire Level, specific Floor Assembly, or live canvas Selection.
 * Automatically attributes node-level corner/junction studs when their incident walls are selected
 * (e.g. marquee-selecting a closed box yields full 40 EA studs including all 4 corners).
 */
export function filterFloorMeasurementResult(
  result: FloorMeasurementResult,
  scope: FloorQuantityScope
): FloorMeasurementResult {
  if (scope.kind === 'level') return result;

  if (scope.kind === 'assembly') {
    const filteredRows = result.rows.filter((r) => r.shellId === scope.shellId);
    const filteredExcluded = result.excludedItems.filter((item) => item.shellId === scope.shellId);
    const { measuredGroups, informationalGroups, unquantifiedRows } = groupContributions(filteredRows);
    const targetShell = result.shells.find((s) => s.id === scope.shellId) ?? result.shell;
    return {
      ...result,
      rows: filteredRows,
      measuredGroups,
      informationalGroups,
      unquantifiedRows,
      excludedItems: filteredExcluded,
      shell: targetShell,
    };
  }

  const elementSet = new Set(scope.selectedElementIds);
  const wallSet = new Set(scope.selectedWallIds);
  const roomSet = new Set(scope.selectedRoomIds);
  const nodeSet = new Set(scope.selectedNodeIds);
  const owningShellSet = new Set(scope.owningShellIds);

  const filteredRows = result.rows.filter((row) => {
    if (row.entityType === 'shell') {
      return scope.includeOwningShellPlatform && Boolean(row.shellId && owningShellSet.has(row.shellId));
    }
    if (row.entityType === 'node') {
      if (nodeSet.has(row.elementId) || elementSet.has(row.elementId)) return true;
      // Include node corner/junction studs when all of its incident walls are in the selected wall set
      if (row.incidentWallIds && row.incidentWallIds.length > 0 && wallSet.size > 0) {
        return row.incidentWallIds.every((wid) => wallSet.has(wid));
      }
      return false;
    }
    if (elementSet.has(row.elementId)) return true;
    // Wall-hosted openings: selecting a wall or assembly includes its hosted openings
    if (row.entityType === 'opening' && row.wallId && wallSet.has(row.wallId)) {
      return true;
    }
    // Gable exterior envelope: selecting any supporting exterior wall includes its gable assembly
    if (
      row.entityType === 'gable' &&
      row.incidentWallIds &&
      row.incidentWallIds.some((wid) => wallSet.has(wid))
    ) {
      return true;
    }
    // Room-scoped fixtures: selecting a room surfaces all MEP & structural stamps inside it
    if (row.entityType === 'fixture' && row.roomId && roomSet.has(row.roomId)) {
      return true;
    }
    // Room-scoped Family 12 wall drywall provenance: selecting a room surfaces its own interior drywall faces
    if (row.family === '12_interior_wall_drywall' && row.roomId && roomSet.has(row.roomId)) {
      return true;
    }
    return false;
  });

  const filteredExcluded = scope.includeOwningShellPlatform
    ? result.excludedItems.filter((item) => !item.shellId || owningShellSet.has(item.shellId))
    : [];

  const { measuredGroups, informationalGroups, unquantifiedRows } = groupContributions(filteredRows);
  return {
    ...result,
    rows: filteredRows,
    measuredGroups,
    informationalGroups,
    unquantifiedRows,
    excludedItems: filteredExcluded,
  };
}

/**
 * Authoritative C.1E Floor Measurement Ledger Orchestrator.
 * Preserves full floating-point precision in canonical feet and remains strictly
 * independent of legacy financial rates, waste factors, and src/engine/estimator.ts.
 */
export function measureFloor(
  workspaceId: string,
  state: FloorplanState,
  options?: FloorPlatformMeasurementOptions
): FloorMeasurementResult {
  const rawShells = detectFloorExteriorShells(state.nodes, state.walls, state.rooms);
  const shells = rawShells.map((s) => ({
    ...s,
    label: resolveShellAssemblyName(s, state),
  }));
  const shell =
    shells.find((s) => s.status === 'closed') ??
    shells[0] ??
    detectFloorExteriorShell(state.nodes, state.walls, state.rooms);
  const platformResult = measureFloorPlatform(workspaceId, state, shells, options);
  const gableResult = measureFloorGables(workspaceId, state, shells);
  const wallRows = measureFloorWalls(workspaceId, state, shells);
  const roomFinishRows = measureFloorRoomFinishes(workspaceId, state, shells);
  const openingRows = measureFloorOpenings(workspaceId, state, shells);
  const fixtureRows = measureFloorFixtures(workspaceId, state, shells);
  const rows: FloorQuantityContribution[] = [
    ...platformResult.rows,
    ...gableResult.rows,
    ...wallRows,
    ...roomFinishRows,
    ...openingRows,
    ...fixtureRows,
  ];
  const { measuredGroups, informationalGroups, unquantifiedRows } = groupContributions(rows);

  return {
    workspaceId,
    rows,
    measuredGroups,
    informationalGroups,
    unquantifiedRows,
    excludedItems: [...platformResult.excludedItems, ...gableResult.excludedItems],
    shell,
    shells,
  };
}
