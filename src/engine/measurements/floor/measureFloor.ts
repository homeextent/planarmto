import type { FloorplanState } from '../../../types';
import { detectFloorExteriorShell, detectFloorExteriorShells } from '../floorShell';
import type {
  FloorMaterialFamily,
  FloorMeasurementResult,
  FloorQuantityContribution,
  FloorQuantityGroup,
} from './floorMeasurementTypes';
import { measureFloorWalls } from './wallMeasurements';
import { measureFloorPlatform } from './platformMeasurements';

const FAMILY_ORDER: Record<FloorMaterialFamily, number> = {
  '01_floor_subfloor': 1,
  '02_floor_framing': 2,
  '03_exterior_wall_framing': 3,
  '04_interior_wall_framing': 4,
  '06_exterior_sheathing': 6,
  '07_housewrap': 7,
  '08_exterior_cladding': 8,
  '09_cavity_insulation': 9,
  '10_acoustic_insulation': 10,
  '11_floor_cavity_insulation': 11,
  '12_interior_wall_drywall': 12,
};

function codeRankWithinFamily(code: string): number {
  if (code === 'floor.platform.subfloor.sf') return 0;
  if (code === 'floor.platform.joists.count') return 0;
  if (code === 'floor.platform.joists.lf') return 1;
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
 * Authoritative C.1E Floor Measurement Ledger Orchestrator.
 * Preserves full floating-point precision in canonical feet and remains strictly
 * independent of legacy financial rates, waste factors, and src/engine/estimator.ts.
 */
export function measureFloor(workspaceId: string, state: FloorplanState): FloorMeasurementResult {
  const shells = detectFloorExteriorShells(state.nodes, state.walls, state.rooms);
  const shell = shells.find((s) => s.status === 'closed') ?? shells[0] ?? detectFloorExteriorShell(state.nodes, state.walls, state.rooms);
  const platformResult = measureFloorPlatform(workspaceId, state, shells);
  const wallRows = measureFloorWalls(workspaceId, state);
  const rows: FloorQuantityContribution[] = [...platformResult.rows, ...wallRows];
  const { measuredGroups, informationalGroups, unquantifiedRows } = groupContributions(rows);

  return {
    workspaceId,
    rows,
    measuredGroups,
    informationalGroups,
    unquantifiedRows,
    excludedItems: platformResult.excludedItems,
    shell,
    shells,
  };
}
