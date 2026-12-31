import type {
  CadNode,
  CadStamp,
  CadWall,
  FloorBeamSpec,
  FloorColumnSpec,
  FloorplanState,
  ShowerBenchType,
  ShowerCurbType,
  ShowerDrainType,
  ShowerGlassType,
  ShowerPanType,
  ShowerWallCount,
  ShowerWaterproofingType,
  StampType,
} from '../../../types';
import { isPointInPolygon, projectPointOntoSegment } from '../../cadMath';
import type { FloorExteriorShell } from '../floorShell';
import { resolveCategoryId } from './floorCategoryRegistry';
import type { FloorQuantityContribution } from './floorMeasurementTypes';

export const BEAM_SPEC_DEFS: Record<
  FloorBeamSpec,
  { plyCount: number; code: string; specification: string; uiLabel: string }
> = {
  unspecified: {
    plyCount: 1,
    code: 'floor.structural.beam.unspecified.lf',
    specification: 'Structural Beam Run (Spec Unspecified)',
    uiLabel: 'Span Only (Unspecified)',
  },
  '3ply_2x10': {
    plyCount: 3,
    code: 'floor.structural.beam.2x10.lf',
    specification: '2x10 SPF Structural Beam (3-Ply)',
    uiLabel: '3-Ply 2x10 SPF',
  },
  '3ply_2x12': {
    plyCount: 3,
    code: 'floor.structural.beam.2x12.lf',
    specification: '2x12 SPF Structural Beam (3-Ply)',
    uiLabel: '3-Ply 2x12 SPF',
  },
  '2ply_lvl': {
    plyCount: 2,
    code: 'floor.structural.beam.lvl.lf',
    specification: '1-3/4" LVL Structural Beam (2-Ply)',
    uiLabel: '2-Ply 1-3/4" LVL',
  },
  '3ply_lvl': {
    plyCount: 3,
    code: 'floor.structural.beam.lvl.lf',
    specification: '1-3/4" LVL Structural Beam (3-Ply)',
    uiLabel: '3-Ply 1-3/4" LVL',
  },
  steel_w8: {
    plyCount: 1,
    code: 'floor.structural.beam.steel_w8.lf',
    specification: 'W8 Steel I-Beam',
    uiLabel: 'W8 Steel I-Beam',
  },
  glulam: {
    plyCount: 1,
    code: 'floor.structural.beam.glulam.lf',
    specification: 'Glulam Structural Beam',
    uiLabel: 'Glulam Beam',
  },
};

export const COLUMN_SPEC_DEFS: Record<
  FloorColumnSpec,
  { code: string; specification: string; uiLabel: string }
> = {
  telepost_steel: {
    code: 'floor.structural.column.telepost_steel.count',
    specification: 'Telepost / Adjustable Steel Column',
    uiLabel: 'Telepost / Steel Column (Default)',
  },
  wood_4x4: {
    code: 'floor.structural.column.wood_4x4.count',
    specification: '4x4 Wood Support Post',
    uiLabel: '4x4 Wood Post',
  },
  wood_6x6: {
    code: 'floor.structural.column.wood_6x6.count',
    specification: '6x6 Wood Support Post',
    uiLabel: '6x6 Wood Post',
  },
};

export const WATER_HEATER_LABELS: Record<NonNullable<CadStamp['heaterType']>, string> = {
  tank_40: '40 Gal Tank',
  tank_50: '50 Gal Tank',
  tankless: 'Tankless On-Demand',
  hybrid: 'Hybrid Heat Pump',
};

export const SHOWER_GLASS_LABELS: Record<Exclude<ShowerGlassType, 'none'>, string> = {
  fixed_panel: 'Fixed Panel',
  door_inline: 'Hinged Door + Inline Panel',
  corner_90: '90° Corner Enclosure',
};

export const SHOWER_WATERPROOFING_LABELS: Record<ShowerWaterproofingType, string> = {
  kerdi_sheet: 'Schluter-KERDI Sheet Membrane',
  liquid_applied: 'Liquid-Applied Waterproofing',
  none: 'None',
};

export const SHOWER_DRAIN_LABELS: Record<ShowerDrainType, string> = {
  kerdi_square: 'Schluter-KERDI-DRAIN (4" Square)',
  kerdi_line: 'Schluter-KERDI-LINE (Linear)',
  none: 'None',
};

export const SHOWER_BENCH_LABELS: Record<ShowerBenchType, string> = {
  none: 'None',
  built_in_kerdi: 'Built-In KERDI-BOARD Bench',
  folding_teak: 'Wall-Mounted Folding Teak Bench',
};

export interface ResolvedCustomShowerParams {
  widthFt: number;
  depthFt: number;
  wallCount: ShowerWallCount;
  tileHeightFt: number;
  tileCeiling: boolean;
  panType: ShowerPanType;
  drainType: ShowerDrainType;
  curbType: ShowerCurbType;
  waterproofing: ShowerWaterproofingType;
  includeTileEdge: boolean;
  glassType: ShowerGlassType;
  glassHeightFt: number;
  nicheCount: number;
  cornerShelfCount: number;
  benchType: ShowerBenchType;
  footprintSf: number;
  wallOnlyTileSf: number;
  ceilingTileSf: number;
  wallTileSf: number;
  waterproofingSf: number;
  tileEdgeLf: number;
}

export function resolveCustomShowerParams(
  st: Pick<
    CadStamp,
    | 'showerWidth'
    | 'showerDepth'
    | 'showerWallCount'
    | 'showerTileHeight'
    | 'showerTileCeiling'
    | 'showerPanType'
    | 'showerDrainType'
    | 'showerCurbType'
    | 'showerWaterproofing'
    | 'showerIncludeTileEdge'
    | 'showerGlassType'
    | 'showerGlassHeight'
    | 'showerNicheCount'
    | 'showerCornerShelfCount'
    | 'showerBenchType'
  >
): ResolvedCustomShowerParams {
  const widthFt = st.showerWidth && st.showerWidth > 0 ? st.showerWidth : 5.0;
  const depthFt = st.showerDepth && st.showerDepth > 0 ? st.showerDepth : 3.0;
  const wallCount: ShowerWallCount = st.showerWallCount === 2 ? 2 : 3;
  const tileHeightFt = st.showerTileHeight && st.showerTileHeight > 0 ? st.showerTileHeight : 8.0;
  const tileCeiling = st.showerTileCeiling === true;
  const panType: ShowerPanType = st.showerPanType === 'prefab_pan' ? 'prefab_pan' : 'custom_tiled';
  const drainType: ShowerDrainType =
    panType === 'prefab_pan' ? 'none' : st.showerDrainType ?? 'kerdi_square';
  const curbType: ShowerCurbType =
    panType === 'prefab_pan' ? 'curbed' : st.showerCurbType ?? 'curbed';
  const waterproofing: ShowerWaterproofingType = st.showerWaterproofing ?? 'kerdi_sheet';
  const includeTileEdge = st.showerIncludeTileEdge !== false;
  const glassType: ShowerGlassType = st.showerGlassType ?? 'door_inline';
  const glassHeightFt = st.showerGlassHeight && st.showerGlassHeight > 0 ? st.showerGlassHeight : 6.5;
  const nicheCount =
    st.showerNicheCount !== undefined && Number.isFinite(st.showerNicheCount) && st.showerNicheCount > 0
      ? Math.floor(st.showerNicheCount)
      : 0;
  const cornerShelfCount =
    st.showerCornerShelfCount !== undefined &&
    Number.isFinite(st.showerCornerShelfCount) &&
    st.showerCornerShelfCount > 0
      ? Math.floor(st.showerCornerShelfCount)
      : 0;
  const benchType: ShowerBenchType = st.showerBenchType ?? 'none';

  const footprintSf = widthFt * depthFt;
  const wallOnlyTileSf = (wallCount === 2 ? widthFt + depthFt : widthFt + 2 * depthFt) * tileHeightFt;
  const ceilingTileSf = tileCeiling ? footprintSf : 0;
  const wallTileSf = wallOnlyTileSf + ceilingTileSf;
  const waterproofingSf =
    waterproofing === 'none' ? 0 : wallTileSf + (panType === 'custom_tiled' ? footprintSf : 0);
  const tileEdgeLf = includeTileEdge ? 2 * tileHeightFt : 0;

  return {
    widthFt,
    depthFt,
    wallCount,
    tileHeightFt,
    tileCeiling,
    panType,
    drainType,
    curbType,
    waterproofing,
    includeTileEdge,
    glassType,
    glassHeightFt,
    nicheCount,
    cornerShelfCount,
    benchType,
    footprintSf,
    wallOnlyTileSf,
    ceilingTileSf,
    wallTileSf,
    waterproofingSf,
    tileEdgeLf,
  };
}

const ELECTRICAL_DEVICE_DEFS: Partial<
  Record<StampType, { code: string; label: string; specification: string }>
> = {
  switch_std: {
    code: 'floor.mep.electrical.switch_std.count',
    label: 'Standard Switches',
    specification: 'Standard Single-Pole Switch ($)',
  },
  switch_dimmer: {
    code: 'floor.mep.electrical.switch_dimmer.count',
    label: 'Dimmer Switches',
    specification: 'Dimmer Switch ($D)',
  },
  switch_3way: {
    code: 'floor.mep.electrical.switch_3way.count',
    label: '3-Way Switches',
    specification: '3-Way Switch ($3W)',
  },
  outlet_std: {
    code: 'floor.mep.electrical.outlet_std.count',
    label: '120V Standard Outlets',
    specification: '120V Standard Duplex Outlet',
  },
  outlet_gfci: {
    code: 'floor.mep.electrical.outlet_gfci.count',
    label: 'GFCI Wet Outlets',
    specification: 'GFCI Wet-Location Outlet',
  },
  outlet_240v: {
    code: 'floor.mep.electrical.outlet_240v.count',
    label: '240V Heavy Outlets',
    specification: '240V Heavy Appliance Outlet',
  },
  outlet_ev: {
    code: 'floor.mep.electrical.outlet_ev.count',
    label: 'EV Fast Chargers',
    specification: 'EV Fast Charger Receptacle / Circuit',
  },
  light_fixture: {
    code: 'floor.mep.electrical.light_fixture.count',
    label: 'Wall Sconces / Fixtures',
    specification: 'Wall Sconce / Light Fixture',
  },
  light_coach: {
    code: 'floor.mep.electrical.light_coach.count',
    label: 'Exterior Coach Lights',
    specification: 'Exterior Coach Light',
  },
  light_soffit: {
    code: 'floor.mep.electrical.light_soffit.count',
    label: 'Soffit / Eaves Lights',
    specification: 'Soffit / Eaves Recessed Light',
  },
  light_potlight: {
    code: 'floor.mep.electrical.light_potlight.count',
    label: 'Potlights / Can Lights',
    specification: 'Potlight / Recessed Can Light',
  },
  fan_ceiling: {
    code: 'floor.mep.electrical.fan_ceiling.count',
    label: 'Ceiling Fans',
    specification: 'Ceiling Fan',
  },
  fan_exhaust: {
    code: 'floor.mep.electrical.fan_exhaust.count',
    label: 'Spot Exhaust Fans',
    specification: 'Spot Exhaust Fan',
  },
  fan_rangehood: {
    code: 'floor.mep.electrical.fan_rangehood.count',
    label: 'Range Hood Vents',
    specification: 'Range Hood Vent',
  },
  alarm_smoke_co: {
    code: 'floor.mep.electrical.alarm_smoke_co.count',
    label: 'Smoke / CO Alarms',
    specification: 'Smoke / Carbon Monoxide Alarm',
  },
};

const PLUMBING_FIXTURE_DEFS: Partial<
  Record<StampType, { code: string; label: string; specification: string }>
> = {
  plumbing_toilet: {
    code: 'floor.mep.plumbing.toilet.count',
    label: 'Water Closets (Toilets)',
    specification: 'Water Closet (Toilet)',
  },
  plumbing_sink: {
    code: 'floor.mep.plumbing.sink.count',
    label: 'Lavatory / Kitchen Sinks',
    specification: 'Lavatory / Kitchen Sink',
  },
  plumbing_shower: {
    code: 'floor.mep.plumbing.shower.count',
    label: 'Walk-In Showers',
    specification: 'Shower Valve & Trim',
  },
  plumbing_tub: {
    code: 'floor.mep.plumbing.tub.count',
    label: 'Soaker Bathtubs',
    specification: 'Soaker Bathtub',
  },
  plumbing_hose_bib: {
    code: 'floor.mep.plumbing.hose_bib.count',
    label: 'Exterior Hose Bibs',
    specification: 'Exterior Frost-Free Hose Bib',
  },
  plumbing_fixture: {
    code: 'floor.mep.plumbing.fixture.count',
    label: 'Plumbing Fixtures',
    specification: 'General Plumbing Fixture',
  },
};

export const HVAC_DEVICE_DEFS: Partial<
  Record<StampType, { code: string; label: string; specification: string }>
> = {
  hvac_furnace: {
    code: 'floor.mep.hvac.furnace.count',
    label: 'Furnaces',
    specification: 'Forced-Air Furnace',
  },
  hvac_ac_condenser: {
    code: 'floor.mep.hvac.ac_condenser.count',
    label: 'Air Conditioners (Outdoor)',
    specification: 'Air Conditioner Condenser (Outdoor)',
  },
  hvac_heat_pump_outdoor: {
    code: 'floor.mep.hvac.heat_pump_outdoor.count',
    label: 'Heat Pumps (Outdoor)',
    specification: 'Heat Pump Condenser (Outdoor)',
  },
  hvac_heat_pump_head: {
    code: 'floor.mep.hvac.heat_pump_head.count',
    label: 'Heat Pump Indoor Heads',
    specification: 'Ductless Heat Pump Indoor Head',
  },
  hvac_air_handler: {
    code: 'floor.mep.hvac.air_handler.count',
    label: 'Air Handlers',
    specification: 'Air Handler Unit (AHU)',
  },
  hvac_hrv_erv: {
    code: 'floor.mep.hvac.hrv_erv.count',
    label: 'HRV / ERV Units',
    specification: 'HRV / ERV Ventilation Unit',
  },
  hvac_baseboard_heater: {
    code: 'floor.mep.hvac.baseboard_heater.count',
    label: 'Electric Baseboard Heaters',
    specification: 'Electric Baseboard Heater',
  },
  hvac_thermostat: {
    code: 'floor.mep.hvac.thermostat.count',
    label: 'Thermostats / Zone Controls',
    specification: 'Thermostat / Zone Control',
  },
  hvac_gas_fireplace: {
    code: 'floor.mep.hvac.gas_fireplace.count',
    label: 'Gas Fireplaces',
    specification: 'Gas Fireplace Unit',
  },
  hvac_dryer_vent: {
    code: 'floor.mep.hvac.dryer_vent.count',
    label: 'Dryer Vents',
    specification: 'Dryer Exhaust Vent Termination',
  },
};

export function formatHeightFeetInches(feet: number): string {
  const wholeFt = Math.floor(feet + 1e-6);
  const remIn = Math.round((feet - wholeFt) * 12);
  if (remIn === 12) return `${wholeFt + 1}'-0"`;
  return `${wholeFt}'-${remIn}"`;
}

export function formatStampTypeLabel(stamp: Pick<CadStamp, 'type'>): string {
  if (stamp.type === 'column_post') return 'Support Column (Post)';
  if (stamp.type === 'beam_segment') return 'Structural Beam';
  if (stamp.type === 'stair_run') return 'Stair Run Flight';
  if (stamp.type === 'electrical_panel') return 'Electrical Panel';
  if (stamp.type === 'plumbing_water_heater') return 'Water Heater / Boiler';
  if (stamp.type === 'plumbing_shower') return 'Walk-In Shower';
  const elec = ELECTRICAL_DEVICE_DEFS[stamp.type];
  if (elec) return elec.specification;
  const plumb = PLUMBING_FIXTURE_DEFS[stamp.type];
  if (plumb) return plumb.specification;
  const hvac = HVAC_DEVICE_DEFS[stamp.type];
  if (hvac) return hvac.specification;
  return stamp.type.replace(/_/g, ' ');
}

function minDistanceToWalls(
  pt: { x: number; y: number },
  wallIds: string[],
  wallById: Map<string, CadWall>,
  nodeById: Map<string, CadNode>
): number {
  let best = Infinity;
  for (const wid of wallIds) {
    const wall = wallById.get(wid);
    if (!wall) continue;
    const n1 = nodeById.get(wall.startNodeId);
    const n2 = nodeById.get(wall.endNodeId);
    if (!n1 || !n2) continue;
    const d = projectPointOntoSegment(pt, n1, n2).distance;
    if (d < best) best = d;
  }
  return best;
}

/**
 * Resolves owning roomId and shellId for a placed Floor stamp via point-in-polygon
 * with wall-mounted proximity fallbacks (<= 0.75' room wall, <= 1.0' exterior shell wall).
 */
export function resolveStampLocation(
  stamp: Pick<CadStamp, 'x' | 'y'>,
  state: FloorplanState,
  shells: FloorExteriorShell[],
  wallById?: Map<string, CadWall>,
  nodeById?: Map<string, CadNode>
): { roomId?: string; shellId?: string } {
  const pt = { x: stamp.x, y: stamp.y };
  const wMap = wallById ?? new Map(state.walls.map((w) => [w.id, w]));
  const nMap = nodeById ?? new Map(state.nodes.map((n) => [n.id, n]));

  let roomId: string | undefined;
  for (const room of state.rooms) {
    if (room.points.length >= 3 && isPointInPolygon(pt, room.points)) {
      roomId = room.id;
      break;
    }
  }

  // Fallback for interior wall-mounted stamps (e.g. switch/outlet snapped directly on wall centerline)
  if (!roomId && state.rooms.length > 0) {
    let bestRoomId: string | undefined;
    let bestDist = 0.75;
    for (const room of state.rooms) {
      const d = minDistanceToWalls(pt, room.wallIds || [], wMap, nMap);
      if (d <= bestDist) {
        bestDist = d;
        bestRoomId = room.id;
      }
    }
    roomId = bestRoomId;
  }

  let shellId: string | undefined;
  if (roomId) {
    const owner = shells.find((s) => s.roomIds.includes(roomId!));
    if (owner) shellId = owner.id;
  }

  if (!shellId) {
    for (const s of shells) {
      if (s.status !== 'closed') continue;
      const poly = s.exteriorFacePolygon;
      if (poly && poly.length >= 3 && isPointInPolygon(pt, poly)) {
        shellId = s.id;
        break;
      }
    }
  }

  // Fallback for exterior wall-mounted stamps (coach light, soffit light, exterior GFCI, hose bib)
  if (!shellId) {
    let bestShellId: string | undefined;
    let bestDist = 1.0;
    for (const s of shells) {
      if (s.status !== 'closed') continue;
      const d = minDistanceToWalls(pt, s.componentWallIds, wMap, nMap);
      if (d <= bestDist) {
        bestDist = d;
        bestShellId = s.id;
      }
    }
    shellId = bestShellId;
  }

  return { roomId, shellId };
}

/**
 * Authoritative C.1E MEP & Structural Stamp Schedule Engine
 * (FMTO-R1 Family 05 Beams/Columns, Family 20 Stairs, Family 21 Electrical/Lighting, Family 22 Plumbing).
 * Strictly net physical EA and LF — zero wire/pipe run assumptions, waste factors, or pricing.
 */
export function measureFloorFixtures(
  workspaceId: string,
  state: FloorplanState,
  shells: FloorExteriorShell[] = []
): FloorQuantityContribution[] {
  if (!state.stamps || state.stamps.length === 0) return [];

  const rows: FloorQuantityContribution[] = [];
  const wallById = new Map<string, CadWall>();
  state.walls.forEach((w) => wallById.set(w.id, w));
  const nodeById = new Map<string, CadNode>();
  state.nodes.forEach((n) => nodeById.set(n.id, n));

  for (const st of state.stamps) {
    const { roomId, shellId } = resolveStampLocation(st, state, shells, wallById, nodeById);
    const source = { reference: `stamp:${st.id}`, note: st.type };

    // 1. Carpentry & Structural — Support Column (Post) with height in spec (unit-safe EA)
    if (st.type === 'column_post') {
      const colKey: FloorColumnSpec = st.columnSpec ?? 'telepost_steel';
      const colDef = COLUMN_SPEC_DEFS[colKey] ?? COLUMN_SPEC_DEFS.telepost_steel;
      const heightFt = st.columnHeight && st.columnHeight > 0 ? st.columnHeight : 9.0;
      const heightStr = formatHeightFeetInches(heightFt);
      const colSpecWithHeight = `${colDef.specification} · ${heightStr} H`;
      rows.push({
        workspaceId,
        elementId: st.id,
        entityType: 'fixture',
        roomId,
        shellId,
        physicalId: `stamp:${st.id}:column`,
        assemblyId: `column:${colKey}:${heightStr}`,
        code: colDef.code,
        categoryId: resolveCategoryId('05_structural_beams_columns', colDef.code),
        unit: 'EA',
        basis: `support column schedule count (${colSpecWithHeight})`,
        source,
        status: 'measured',
        quantity: 1,
        family: '05_structural_beams_columns',
        label: 'Support Columns',
        specification: colSpecWithHeight,
      });
      continue;
    }

    // 2. Carpentry & Structural — Structural Beam (Ply-multiplied LF)
    if (st.type === 'beam_segment') {
      const spanLf = st.length && st.length > 0 ? st.length : 12.0;
      const beamKey: FloorBeamSpec = st.beamSpec ?? 'unspecified';
      const beamDef = BEAM_SPEC_DEFS[beamKey] ?? BEAM_SPEC_DEFS.unspecified;
      const totalLf = beamDef.plyCount * spanLf;
      rows.push({
        workspaceId,
        elementId: st.id,
        entityType: 'fixture',
        roomId,
        shellId,
        physicalId: `stamp:${st.id}:beam`,
        assemblyId: `beam:${beamKey}`,
        code: beamDef.code,
        categoryId: resolveCategoryId('05_structural_beams_columns', beamDef.code),
        unit: 'LF',
        basis:
          beamDef.plyCount > 1
            ? `${beamDef.plyCount} plies × ${spanLf.toFixed(2)}' traced beam span`
            : `1 × ${spanLf.toFixed(2)}' traced beam span (${beamDef.specification})`,
        source,
        status: 'measured',
        quantity: totalLf,
        family: '05_structural_beams_columns',
        label: 'Structural Beams',
        specification: beamDef.specification,
      });
      continue;
    }

    // 3. Carpentry & Structural — Stair Run Flight (Family 20)
    if (st.type === 'stair_run') {
      const risers = st.stairRisers && st.stairRisers > 0 ? Math.round(st.stairRisers) : 14;
      const widthIn = st.stairWidth && st.stairWidth > 0 ? Math.round(st.stairWidth * 12) : 36;
      const treadRunIn =
        st.stairTreadRunInches && st.stairTreadRunInches > 0 ? st.stairTreadRunInches : 10;
      const totalRunFt = Math.max(1, risers - 1) * (treadRunIn / 12);
      const stairCode = 'floor.stair.flight.count';
      rows.push({
        workspaceId,
        elementId: st.id,
        entityType: 'fixture',
        roomId,
        shellId,
        physicalId: `stamp:${st.id}:stair`,
        assemblyId: `stair:${risers}:${widthIn}:${treadRunIn}`,
        code: stairCode,
        categoryId: resolveCategoryId('20_stairs_railings', stairCode),
        unit: 'EA',
        basis: `stair flight schedule count (${risers} risers · ${widthIn}" W · ${treadRunIn}" tread run = ${totalRunFt.toFixed(2)}' total run)`,
        source,
        status: 'measured',
        quantity: 1,
        family: '20_stairs_railings',
        label: 'Stair Run Flights',
        specification: `Stair Flight (${risers} Risers · ${widthIn}" W)`,
      });
      continue;
    }

    // 4. Electrical — Electrical Panel (Family 21)
    if (st.type === 'electrical_panel') {
      const amp = st.panelAmperage ?? '200A';
      const panelKind = st.panelType === 'subpanel' ? 'Subpanel' : 'Main Panel';
      const panelCode = 'floor.mep.electrical.panel.count';
      rows.push({
        workspaceId,
        elementId: st.id,
        entityType: 'fixture',
        roomId,
        shellId,
        physicalId: `stamp:${st.id}:panel`,
        assemblyId: `panel:${amp}:${panelKind}`,
        code: panelCode,
        categoryId: resolveCategoryId('21_electrical_lighting', panelCode),
        unit: 'EA',
        basis: `electrical distribution panel count (${amp} ${panelKind})`,
        source,
        status: 'measured',
        quantity: 1,
        family: '21_electrical_lighting',
        label: 'Electrical Panels',
        specification: `${amp} ${panelKind}`,
      });
      continue;
    }

    // 5. Electrical & Lighting Devices (Family 21)
    const elecDef = ELECTRICAL_DEVICE_DEFS[st.type];
    if (elecDef) {
      rows.push({
        workspaceId,
        elementId: st.id,
        entityType: 'fixture',
        roomId,
        shellId,
        physicalId: `stamp:${st.id}:${st.type}`,
        assemblyId: `electrical:${st.type}`,
        code: elecDef.code,
        categoryId: resolveCategoryId('21_electrical_lighting', elecDef.code),
        unit: 'EA',
        basis: `electrical/lighting device count (${elecDef.specification})`,
        source,
        status: 'measured',
        quantity: 1,
        family: '21_electrical_lighting',
        label: elecDef.label,
        specification: elecDef.specification,
      });
      continue;
    }

    // 6. Plumbing — Water Heater / Boiler (Family 22)
    if (st.type === 'plumbing_water_heater') {
      const heaterKey = st.heaterType ?? 'tank_50';
      const heaterLabel = WATER_HEATER_LABELS[heaterKey] ?? '50 Gal Tank';
      const whCode = 'floor.mep.plumbing.water_heater.count';
      rows.push({
        workspaceId,
        elementId: st.id,
        entityType: 'fixture',
        roomId,
        shellId,
        physicalId: `stamp:${st.id}:water_heater`,
        assemblyId: `water_heater:${heaterKey}`,
        code: whCode,
        categoryId: resolveCategoryId('22_plumbing_fixtures', whCode),
        unit: 'EA',
        basis: `water heater / boiler unit count (${heaterLabel})`,
        source,
        status: 'measured',
        quantity: 1,
        family: '22_plumbing_fixtures',
        label: 'Water Heaters / Boilers',
        specification: `Water Heater / Boiler (${heaterLabel})`,
      });
      continue;
    }

    // 7. Plumbing Fixtures (Family 22) + Parametric Custom Shower Wet-Room Package (Family 15b)
    const plumbDef = PLUMBING_FIXTURE_DEFS[st.type];
    if (plumbDef) {
      rows.push({
        workspaceId,
        elementId: st.id,
        entityType: 'fixture',
        roomId,
        shellId,
        physicalId: `stamp:${st.id}:${st.type}`,
        assemblyId: `plumbing:${st.type}`,
        code: plumbDef.code,
        categoryId: resolveCategoryId('22_plumbing_fixtures', plumbDef.code),
        unit: 'EA',
        basis: `plumbing fixture unit count (${plumbDef.specification})`,
        source,
        status: 'measured',
        quantity: 1,
        family: '22_plumbing_fixtures',
        label: plumbDef.label,
        specification: plumbDef.specification,
      });

      if (st.type === 'plumbing_shower' && st.showerMode === 'custom_tiled') {
        const sp = resolveCustomShowerParams(st);
        const dimLabel = `${Math.round(sp.widthFt * 12)}"×${Math.round(sp.depthFt * 12)}"`;
        const barrierFreeNote =
          sp.panType === 'custom_tiled' && sp.curbType === 'barrier_free'
            ? ' · Barrier-Free (Recessed Subfloor)'
            : '';

        // Wall (+ optional tiled ceiling) tile area
        const wallTileCode = 'floor.wetroom.shower.wall_tile.sf';
        rows.push({
          workspaceId,
          elementId: st.id,
          entityType: 'fixture',
          roomId,
          shellId,
          physicalId: `stamp:${st.id}:shower_wall_tile`,
          assemblyId: `shower_wall_tile:${sp.wallCount}w${sp.tileCeiling ? ':ceil' : ''}`,
          code: wallTileCode,
          categoryId: resolveCategoryId('15b_wet_room_tile', wallTileCode),
          unit: 'SF',
          basis: `${sp.wallCount}-wall custom shower (${dimLabel} × ${formatHeightFeetInches(sp.tileHeightFt)} H${sp.tileCeiling ? ` + tiled ceiling ${sp.ceilingTileSf.toFixed(2)} SF` : ''})`,
          source,
          status: 'measured',
          quantity: sp.wallTileSf,
          family: '15b_wet_room_tile',
          label: 'Custom Shower Wall Tile',
          specification: 'Custom Shower Wall Tile',
        });

        // Shower Pan / Base, Drain & Curb
        if (sp.panType === 'custom_tiled') {
          const floorTileCode = 'floor.wetroom.shower.floor_tile.sf';
          rows.push({
            workspaceId,
            elementId: st.id,
            entityType: 'fixture',
            roomId,
            shellId,
            physicalId: `stamp:${st.id}:shower_floor_tile`,
            assemblyId: `shower_floor_tile:${sp.curbType}`,
            code: floorTileCode,
            categoryId: resolveCategoryId('15b_wet_room_tile', floorTileCode),
            unit: 'SF',
            basis: `custom tiled shower pan footprint (${dimLabel}${barrierFreeNote})`,
            source,
            status: 'measured',
            quantity: sp.footprintSf,
            family: '15b_wet_room_tile',
            label: 'Custom Shower Floor Tile (Mosaic)',
            specification: 'Custom Shower Floor Tile (Mosaic)',
          });

          if (sp.drainType === 'kerdi_square' || sp.drainType === 'kerdi_line') {
            const isLine = sp.drainType === 'kerdi_line';
            const drainCode = isLine
              ? 'floor.wetroom.shower.drain.kerdi_line.count'
              : 'floor.wetroom.shower.drain.kerdi_square.count';
            const drainSpec = isLine
              ? 'Schluter-KERDI-LINE Linear Drain Channel'
              : 'Schluter-KERDI-DRAIN 4" Square Grate Kit';
            rows.push({
              workspaceId,
              elementId: st.id,
              entityType: 'fixture',
              roomId,
              shellId,
              physicalId: `stamp:${st.id}:shower_drain`,
              assemblyId: `shower_drain:${sp.drainType}`,
              code: drainCode,
              categoryId: resolveCategoryId('15b_wet_room_tile', drainCode),
              unit: 'EA',
              basis: `custom tiled shower drain assembly (${drainSpec}${barrierFreeNote})`,
              source,
              status: 'measured',
              quantity: 1,
              family: '15b_wet_room_tile',
              label: isLine ? 'Linear Shower Drain' : 'Shower Drain Kit',
              specification: drainSpec,
            });
          }

          if (sp.curbType === 'curbed') {
            const curbCode = 'floor.wetroom.shower.curb.count';
            rows.push({
              workspaceId,
              elementId: st.id,
              entityType: 'fixture',
              roomId,
              shellId,
              physicalId: `stamp:${st.id}:shower_curb`,
              assemblyId: 'shower_curb:kerdi_board_sc',
              code: curbCode,
              categoryId: resolveCategoryId('15b_wet_room_tile', curbCode),
              unit: 'EA',
              basis: `curbed custom shower threshold (${dimLabel})`,
              source,
              status: 'measured',
              quantity: 1,
              family: '15b_wet_room_tile',
              label: 'Shower Curb',
              specification: 'Schluter-KERDI-BOARD-SC Shower Curb',
            });
          }
        } else {
          const panCode = 'floor.mep.plumbing.shower_pan.count';
          rows.push({
            workspaceId,
            elementId: st.id,
            entityType: 'fixture',
            roomId,
            shellId,
            physicalId: `stamp:${st.id}:shower_pan`,
            assemblyId: 'plumbing:shower_pan',
            code: panCode,
            categoryId: resolveCategoryId('22_plumbing_fixtures', panCode),
            unit: 'EA',
            basis: `prefab shower base / pan (${dimLabel})`,
            source,
            status: 'measured',
            quantity: 1,
            family: '22_plumbing_fixtures',
            label: 'Prefab Shower Base / Pan',
            specification: 'Prefab Shower Base / Pan',
          });
        }

        // Waterproofing Membrane (Walls + optional ceiling + custom tiled pan)
        if (sp.waterproofing !== 'none' && sp.waterproofingSf > 1e-9) {
          const isKerdi = sp.waterproofing === 'kerdi_sheet';
          const wpCode = isKerdi
            ? 'floor.wetroom.waterproofing.kerdi.sf'
            : 'floor.wetroom.waterproofing.liquid.sf';
          const wpSpec = isKerdi
            ? 'Schluter-KERDI Waterproofing Membrane'
            : 'Liquid-Applied Shower Waterproofing';
          rows.push({
            workspaceId,
            elementId: st.id,
            entityType: 'fixture',
            roomId,
            shellId,
            physicalId: `stamp:${st.id}:shower_waterproofing`,
            assemblyId: `shower_waterproofing:${sp.waterproofing}`,
            code: wpCode,
            categoryId: resolveCategoryId('15b_wet_room_tile', wpCode),
            unit: 'SF',
            basis: `shower walls${sp.tileCeiling ? ' + ceiling' : ''}${sp.panType === 'custom_tiled' ? ' + tiled pan' : ''} (${sp.waterproofingSf.toFixed(2)} SF${barrierFreeNote})`,
            source,
            status: 'measured',
            quantity: sp.waterproofingSf,
            family: '15b_wet_room_tile',
            label: 'Shower Waterproofing Membrane',
            specification: wpSpec,
          });
        }

        // Metal Tile Edge Trim (2 × showerTileHeight)
        if (sp.includeTileEdge && sp.tileEdgeLf > 1e-9) {
          const edgeCode = 'floor.wetroom.shower.tile_edge.lf';
          rows.push({
            workspaceId,
            elementId: st.id,
            entityType: 'fixture',
            roomId,
            shellId,
            physicalId: `stamp:${st.id}:shower_tile_edge`,
            assemblyId: 'shower_tile_edge:schluter',
            code: edgeCode,
            categoryId: resolveCategoryId('15b_wet_room_tile', edgeCode),
            unit: 'LF',
            basis: `2 vertical exposed tile terminations × ${formatHeightFeetInches(sp.tileHeightFt)} H`,
            source,
            status: 'measured',
            quantity: sp.tileEdgeLf,
            family: '15b_wet_room_tile',
            label: 'Metal Tile Edge Trim',
            specification: 'Schluter Metal Tile Edge Trim',
          });
        }

        // Frameless 10mm Shower Glass
        if (sp.glassType !== 'none') {
          const glassHeightIn = Math.round(sp.glassHeightFt * 12);
          const styleLabel = SHOWER_GLASS_LABELS[sp.glassType];
          const glassCode = `floor.wetroom.shower.glass.${sp.glassType}.count`;
          const glassSpec = `10mm Frameless Shower Glass — ${styleLabel} (10mm Clear Tempered, Hinges & Standard D-Handle, ${glassHeightIn}" H)`;
          rows.push({
            workspaceId,
            elementId: st.id,
            entityType: 'fixture',
            roomId,
            shellId,
            physicalId: `stamp:${st.id}:shower_glass`,
            assemblyId: `shower_glass:${sp.glassType}:${glassHeightIn}`,
            code: glassCode,
            categoryId: resolveCategoryId('15b_wet_room_tile', glassCode),
            unit: 'EA',
            basis: `frameless shower enclosure (${styleLabel}, ${glassHeightIn}" H, ${dimLabel} opening)`,
            source,
            status: 'measured',
            quantity: 1,
            family: '15b_wet_room_tile',
            label: 'Frameless 10mm Shower Glass',
            specification: glassSpec,
          });
        }

        // Recessed Shower Niches
        if (sp.nicheCount > 0) {
          const nicheCode = 'floor.wetroom.shower.niche.count';
          rows.push({
            workspaceId,
            elementId: st.id,
            entityType: 'fixture',
            roomId,
            shellId,
            physicalId: `stamp:${st.id}:shower_niche`,
            assemblyId: 'shower_niche:kerdi_board_sn',
            code: nicheCode,
            categoryId: resolveCategoryId('15b_wet_room_tile', nicheCode),
            unit: 'EA',
            basis: `prefabricated waterproof shower niche count (${sp.nicheCount} EA)`,
            source,
            status: 'measured',
            quantity: sp.nicheCount,
            family: '15b_wet_room_tile',
            label: 'Recessed Shower Niches',
            specification: 'Schluter-KERDI-BOARD-SN Recessed Shower Niche',
          });
        }

        // Corner Shower Shelves
        if (sp.cornerShelfCount > 0) {
          const shelfCode = 'floor.wetroom.shower.corner_shelf.count';
          rows.push({
            workspaceId,
            elementId: st.id,
            entityType: 'fixture',
            roomId,
            shellId,
            physicalId: `stamp:${st.id}:shower_corner_shelf`,
            assemblyId: 'shower_corner_shelf:schluter_shelf_e',
            code: shelfCode,
            categoryId: resolveCategoryId('15b_wet_room_tile', shelfCode),
            unit: 'EA',
            basis: `corner shower shelf count (${sp.cornerShelfCount} EA)`,
            source,
            status: 'measured',
            quantity: sp.cornerShelfCount,
            family: '15b_wet_room_tile',
            label: 'Corner Shower Shelves',
            specification: 'Schluter-SHELF-E Corner Shower Shelf',
          });
        }

        // Shower Bench
        if (sp.benchType === 'built_in_kerdi' || sp.benchType === 'folding_teak') {
          const isKerdiBench = sp.benchType === 'built_in_kerdi';
          const benchCode = isKerdiBench
            ? 'floor.wetroom.shower.bench.kerdi.count'
            : 'floor.wetroom.shower.bench.folding_teak.count';
          const benchSpec = isKerdiBench
            ? 'Built-In Shower Bench (Schluter-KERDI-BOARD-SB)'
            : 'Wall-Mounted Folding Teak Shower Bench (Stainless Hardware)';
          rows.push({
            workspaceId,
            elementId: st.id,
            entityType: 'fixture',
            roomId,
            shellId,
            physicalId: `stamp:${st.id}:shower_bench`,
            assemblyId: `shower_bench:${sp.benchType}`,
            code: benchCode,
            categoryId: resolveCategoryId('15b_wet_room_tile', benchCode),
            unit: 'EA',
            basis: `custom shower bench (${benchSpec})`,
            source,
            status: 'measured',
            quantity: 1,
            family: '15b_wet_room_tile',
            label: isKerdiBench ? 'Built-In Shower Bench' : 'Folding Teak Shower Bench',
            specification: benchSpec,
          });
        }
      }
      continue;
    }

    // 8. HVAC & Mechanical Equipment (Family 23)
    const hvacDef = HVAC_DEVICE_DEFS[st.type];
    if (hvacDef) {
      rows.push({
        workspaceId,
        elementId: st.id,
        entityType: 'fixture',
        roomId,
        shellId,
        physicalId: `stamp:${st.id}:${st.type}`,
        assemblyId: `hvac:${st.type}`,
        code: hvacDef.code,
        categoryId: resolveCategoryId('23_hvac_mechanical', hvacDef.code),
        unit: 'EA',
        basis: `HVAC/mechanical unit count (${hvacDef.specification})`,
        source,
        status: 'measured',
        quantity: 1,
        family: '23_hvac_mechanical',
        label: hvacDef.label,
        specification: hvacDef.specification,
      });
    }
  }

  return rows;
}
