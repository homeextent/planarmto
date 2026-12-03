import type { Aperture, ApertureType, CadNode, CadWall, FloorplanState, RoomPolygon } from '../../../types';
import {
  classifyWalls,
  distance,
  getNetInteriorPolygon,
  getWallGeometry,
  getWallThickness,
  type Point2D,
} from '../../cadMath';
import type { FloorExteriorShell } from '../floorShell';
import {
  getWallExteriorEnvelopeSpec,
  resolveExteriorEnvelope,
} from './exteriorEnvelope';
import { resolveCategoryId } from './floorCategoryRegistry';
import type { FloorQuantityContribution } from './floorMeasurementTypes';

const INSULATION_SPEC_LABELS: Record<string, string> = {
  mineral_wool_batt_r22: 'R-22 Cavity Batt (Mineral Wool)',
  fiberglass_batt_r20: 'R-20 Fiberglass Batt',
  closed_cell_foam_wall_r22: 'Closed-Cell Spray Foam (R-22)',
  open_cell_foam: 'Open-Cell Spray Foam',
  sound_batt: 'Acoustic Sound Batt',
};

const FLOOR_LEVEL_BASEBOARD_OPENINGS: ReadonlySet<ApertureType> = new Set([
  'door_passage',
  'door_exterior',
  'door_pocket',
  'door_bifold_single',
  'door_bifold_double',
  'door_sliding_patio',
  'door_garage',
  'cased_opening',
]);

/**
 * Explicit floor-level aperture filter for Family 16 net baseboard deductions.
 * Deducts all doors and cased openings; never deducts windows above floor level.
 */
export function isFloorLevelBaseboardOpening(ap: Pick<Aperture, 'type'>): boolean {
  return FLOOR_LEVEL_BASEBOARD_OPENINGS.has(ap.type);
}

export interface RoomInteriorWallFace {
  roomId: string;
  roomName: string;
  roomWallDrywallType?: RoomPolygon['wallDrywallType'];
  wallId: string;
  edgeLength: number;
  wallHeight: number;
  openingArea: number;
  netFaceArea: number;
}

/**
 * Shared single-source net interior wall face geometry helper.
 * Consumed by BOTH Family 12 (interior_wall_drywall) and Family 14 (floor.finish.paint.walls.sf)
 * so drywall SF and interior wall paint SF can never drift apart.
 */
export function computeRoomNetInteriorWallFaces(state: FloorplanState): {
  facesByWallId: Map<string, RoomInteriorWallFace[]>;
  facesByRoomId: Map<string, RoomInteriorWallFace[]>;
  netPolygonByRoomId: Map<string, Point2D[]>;
} {
  const wallMap = new Map<string, CadWall>();
  state.walls.forEach((w) => wallMap.set(w.id, w));

  const openingAreaByWall = new Map<string, number>();
  for (const ap of state.apertures) {
    openingAreaByWall.set(ap.wallId, (openingAreaByWall.get(ap.wallId) ?? 0) + ap.width * ap.height);
  }

  const facesByWallId = new Map<string, RoomInteriorWallFace[]>();
  const facesByRoomId = new Map<string, RoomInteriorWallFace[]>();
  const netPolygonByRoomId = new Map<string, Point2D[]>();

  for (const room of state.rooms) {
    if (!room.points || room.points.length < 3 || !room.wallIds || room.wallIds.length !== room.points.length) {
      continue;
    }
    const thicknesses = room.wallIds.map((wid) => {
      const w = wallMap.get(wid);
      return w ? getWallThickness(w) : state.settings.defaultWallThickness || 0.375;
    });
    const netPoly = getNetInteriorPolygon(room.points, thicknesses);
    netPolygonByRoomId.set(room.id, netPoly);
    if (netPoly.length !== room.wallIds.length) continue;

    const roomFaces: RoomInteriorWallFace[] = [];
    for (let i = 0; i < room.wallIds.length; i++) {
      const wallId = room.wallIds[i];
      const wall = wallMap.get(wallId);
      if (!wall || wall.wallType === 'foundation_wall') continue;

      const edgeLength = distance(netPoly[i], netPoly[(i + 1) % netPoly.length]);
      const wallHeight = wall.height > 0 ? wall.height : state.settings.defaultWallHeight;
      const openingArea = openingAreaByWall.get(wallId) ?? 0;
      const netFaceArea = Math.max(0, edgeLength * wallHeight - openingArea);

      const face: RoomInteriorWallFace = {
        roomId: room.id,
        roomName: room.name,
        roomWallDrywallType: room.wallDrywallType,
        wallId,
        edgeLength,
        wallHeight,
        openingArea,
        netFaceArea,
      };
      roomFaces.push(face);
      const wallList = facesByWallId.get(wallId) ?? [];
      wallList.push(face);
      facesByWallId.set(wallId, wallList);
    }
    facesByRoomId.set(room.id, roomFaces);
  }

  return { facesByWallId, facesByRoomId, netPolygonByRoomId };
}

function resolveFaceDrywallSpec(
  wall: CadWall,
  roomWallDrywallType?: RoomPolygon['wallDrywallType']
): { code: string; assemblyId: string; specification: string } {
  if (wall.wallType === 'garage_separation') {
    return {
      code: 'floor.wall.drywall.58_type_x.sf',
      assemblyId: 'drywall:58_type_x',
      specification: '5/8" Type X Fire-Rated',
    };
  }
  if (roomWallDrywallType === 'drywall_greenboard_12') {
    return {
      code: 'floor.wall.drywall.greenboard_12.sf',
      assemblyId: 'drywall:greenboard_12',
      specification: '1/2" Moisture-Resistant Greenboard',
    };
  }
  if (roomWallDrywallType === 'drywall_58') {
    return {
      code: 'floor.wall.drywall.58_type_x.sf',
      assemblyId: 'drywall:58_type_x',
      specification: '5/8" Type X Fire-Rated',
    };
  }
  return {
    code: 'floor.wall.drywall.12.sf',
    assemblyId: 'drywall:12',
    specification: '1/2" Standard Gypsum Board',
  };
}

function wallFramingSize(wall: CadWall): '2x6' | '2x4' {
  if (
    wall.wallType === 'exterior_2x6' ||
    wall.wallType === 'plumbing_2x6' ||
    wall.wallType === 'bearing_2x6' ||
    wall.wallType === 'garage_separation'
  ) {
    return '2x6';
  }
  return wall.thickness >= 5.5 / 12 ? '2x6' : '2x4';
}

function defaultSprayFoamDepthInches(insulationType: string): number {
  if (insulationType.includes('r31')) return 5.5;
  return 3.5;
}

/**
 * Resolves commercial precut or stock stud length from nominal wall height using
 * standard 4.5" plate deduction (1 bottom plate 1.5" + double top plate 3.0").
 */
export function resolveStudLengthSpec(wallHeightFt: number, override?: string): string {
  const trimmed = override?.trim();
  if (trimmed) return trimmed;
  const cutInches = wallHeightFt * 12 - 4.5;
  if (cutInches <= 92.625) return '92-5/8" Precut';
  if (cutInches <= 104.625) return '104-5/8" Precut';
  if (cutInches <= 116.625) return '116-5/8" Precut';
  if (cutInches <= 144) return `12' Stock (cut to ${Number(cutInches.toFixed(2))}")`;
  const stockFt = Math.max(14, Math.ceil(cutInches / 24) * 2);
  return `${stockFt}' Stock (cut to ${Number(cutInches.toFixed(2))}")`;
}

/**
 * Computes T-junction endpoint setbacks for interior partition walls.
 * At each endpoint where a non-collinear host wall (e.g. exterior wall or perpendicular partition)
 * meets this interior partition, returns hostWallThickness / 2 so both visual rendering (CadCanvas)
 * and framing quantification (wallMeasurements) stay 100% flush with the host interior face.
 * Exterior walls always return { startSetback: 0, endSetback: 0 }.
 */
export function computePartitionEndpointSetbacks(
  wall: CadWall,
  allWalls: CadWall[],
  nodeMap: Map<string, CadNode>,
  isExterior: boolean
): { startSetback: number; endSetback: number } {
  if (isExterior) return { startSetback: 0, endSetback: 0 };
  const geom = getWallGeometry(wall, nodeMap);
  if (!geom || geom.length <= 1e-9) return { startSetback: 0, endSetback: 0 };

  const setbackAt = (nodeId: string): number => {
    let maxHalfT = 0;
    for (const other of allWalls) {
      if (other.id === wall.id || other.wallType === 'foundation_wall') continue;
      if (other.startNodeId !== nodeId && other.endNodeId !== nodeId) continue;
      const og = getWallGeometry(other, nodeMap);
      if (!og || og.length <= 1e-9) continue;
      const dot = Math.abs(geom.dir.x * og.dir.x + geom.dir.y * og.dir.y);
      if (dot < 0.99) {
        maxHalfT = Math.max(maxHalfT, getWallThickness(other) / 2);
      }
    }
    return maxHalfT;
  };

  return {
    startSetback: setbackAt(wall.startNodeId),
    endSetback: setbackAt(wall.endNodeId),
  };
}

/**
 * Authoritative full-precision Floor wall measurement engine (FMTO-R1 Families 03, 04, 06, 07, 08, 09, 10, 12).
 */
export function measureFloorWalls(
  workspaceId: string,
  state: FloorplanState,
  shells: FloorExteriorShell[] = []
): FloorQuantityContribution[] {
  const rows: FloorQuantityContribution[] = [];
  const nodeMap = new Map<string, CadNode>();
  state.nodes.forEach((n) => nodeMap.set(n.id, n));

  const shellByWallId = new Map<string, string>();
  const shellByNodeId = new Map<string, string>();
  const exteriorFaceLengthByWall = new Map<string, number>();

  for (const s of shells) {
    for (const wid of s.componentWallIds) {
      shellByWallId.set(wid, s.id);
    }
    for (const nid of s.componentNodeIds) {
      shellByNodeId.set(nid, s.id);
    }
    if (s.status === 'closed' && s.wallExteriorFaceLengths) {
      for (const [wid, len] of Object.entries(s.wallExteriorFaceLengths)) {
        exteriorFaceLengthByWall.set(wid, (exteriorFaceLengthByWall.get(wid) ?? 0) + len);
      }
    }
  }

  // Shared single-source net interior room faces (1:1 parity with Family 14 wall paint)
  const { facesByWallId } = computeRoomNetInteriorWallFaces(state);

  const wallClassification = classifyWalls(state.walls, state.rooms);
  const aperturesByWall = new Map<string, Aperture[]>();
  state.apertures.forEach((ap) => {
    const list = aperturesByWall.get(ap.wallId) ?? [];
    list.push(ap);
    aperturesByWall.set(ap.wallId, list);
  });

  type WallFramingContext = {
    wall: CadWall;
    isExterior: boolean;
    framingSize: '2x6' | '2x4';
    framingFamily: '03_exterior_wall_framing' | '04_interior_wall_framing';
    studSpacingIn: number;
    studLengthSpec: string;
    studBaseSpec: string;
    dir: { x: number; y: number };
    shellId?: string;
  };
  const nodeIncidence = new Map<string, WallFramingContext[]>();

  for (const wall of state.walls) {
    if (wall.wallType === 'foundation_wall') continue;

    const geom = getWallGeometry(wall, nodeMap);
    if (!geom || geom.length <= 1e-9) continue;

    const wallLength = geom.length;
    const wallHeight = wall.height > 0 ? wall.height : state.settings.defaultWallHeight;
    const shellId = shellByWallId.get(wall.id);

    const wallApertures = aperturesByWall.get(wall.id) ?? [];
    const openingArea = wallApertures.reduce((sum, ap) => sum + ap.width * ap.height, 0);

    const classification = wallClassification.get(wall.id)?.classification ?? 'partition';
    const isExterior =
      wall.wallType === 'exterior_2x6' ||
      Boolean(wall.isExteriorManualOverride) ||
      classification === 'exterior';

    const exteriorFaceLength = exteriorFaceLengthByWall.get(wall.id) ?? wallLength;
    const netExteriorFaceArea = Math.max(0, exteriorFaceLength * wallHeight - openingArea);
    const { startSetback, endSetback } = computePartitionEndpointSetbacks(
      wall,
      state.walls,
      nodeMap,
      isExterior
    );
    const totalSetback = startSetback + endSetback;
    const framingLength = Math.max(0, wallLength - totalSetback);
    const netCavityArea = Math.max(0, framingLength * wallHeight - openingArea);

    const framingSize = wallFramingSize(wall);
    const studSpacingIn = wall.customStudSpacing ?? state.settings.studSpacingInches ?? 16;
    const studSpacingFt = studSpacingIn / 12;
    const framingFamily: '03_exterior_wall_framing' | '04_interior_wall_framing' =
      isExterior ? '03_exterior_wall_framing' : '04_interior_wall_framing';
    const studLengthSpec = resolveStudLengthSpec(wallHeight, wall.studLengthOverride);
    const studBaseSpec = `${framingSize} SPF · ${studLengthSpec} @ ${studSpacingIn}" O.C.`;
    const source = { reference: `wall:${wall.id}`, note: wall.wallType };

    const wallCtx: WallFramingContext = {
      wall,
      isExterior,
      framingSize,
      framingFamily,
      studSpacingIn,
      studLengthSpec,
      studBaseSpec,
      dir: geom.dir,
      shellId,
    };
    const startList = nodeIncidence.get(wall.startNodeId) ?? [];
    startList.push(wallCtx);
    nodeIncidence.set(wall.startNodeId, startList);
    const endList = nodeIncidence.get(wall.endNodeId) ?? [];
    endList.push(wallCtx);
    nodeIncidence.set(wall.endNodeId, endList);

    // 1. Physical Wall Plates (3 × clear framing length)
    const platesCode = 'floor.wall.plates.lf';
    rows.push({
      workspaceId,
      elementId: wall.id,
      entityType: 'wall',
      shellId,
      physicalId: `wall:${wall.id}`,
      assemblyId: `plates:${framingSize}`,
      code: platesCode,
      categoryId: resolveCategoryId(framingFamily, platesCode),
      unit: 'LF',
      basis:
        totalSetback > 1e-6
          ? `3 × clear framing length (${framingLength.toFixed(4)}' after ${totalSetback.toFixed(4)}' T-junction setback)`
          : '3 × physical wall centerline length (bottom + double top plate)',
      source,
      status: 'measured',
      quantity: framingLength * 3,
      family: framingFamily,
      label: `${isExterior ? 'Exterior' : 'Interior'} Wall Plates (${framingSize})`,
      specification: `${framingSize} SPF (Bottom + Double Top)`,
    });

    // 2. Wall Field Studs & Opening Trimmers/Kings
    const fieldSpaces = Math.ceil(framingLength / studSpacingFt);
    const fieldStuds = Math.max(0, fieldSpaces - 1);
    const openingKingJackStuds = wallApertures.length * 2;
    const wallStudCount = fieldStuds + openingKingJackStuds;

    if (wallStudCount > 0) {
      const studsCode = 'floor.wall.studs.count';
      rows.push({
        workspaceId,
        elementId: wall.id,
        entityType: 'wall',
        shellId,
        physicalId: `wall:${wall.id}`,
        assemblyId: `studs:${framingSize}:${studLengthSpec}:${studSpacingIn}`,
        code: studsCode,
        categoryId: resolveCategoryId(framingFamily, studsCode),
        unit: 'EA',
        basis: `wall field (${fieldStuds}) + openings (${openingKingJackStuds})`,
        source,
        status: 'measured',
        quantity: wallStudCount,
        family: framingFamily,
        label: `${isExterior ? 'Exterior' : 'Interior'} Wall Studs (${framingSize})`,
        specification: studBaseSpec,
        studBreakdown: {
          field: fieldStuds,
          endCorner: 0,
          opening: openingKingJackStuds,
        },
      });
    }

    // 3. Exterior Envelope Layers (Families 06, 07, 08) — Exterior Face Length
    if (isExterior) {
      const resolvedEnv = resolveExteriorEnvelope(getWallExteriorEnvelopeSpec(wall));
      const envelopeBasis = `exterior face length (${exteriorFaceLength.toFixed(4)}') × height minus openings`;

      const sheathingCode = 'floor.wall.exterior.sheathing.sf';
      if (resolvedEnv.sheathing.status === 'measured') {
        rows.push({
          workspaceId,
          elementId: wall.id,
          entityType: 'wall',
          shellId,
          physicalId: `wall:${wall.id}:sheathing`,
          assemblyId: `sheathing:${resolvedEnv.sheathing.key}`,
          code: sheathingCode,
          categoryId: resolveCategoryId('06_exterior_sheathing', sheathingCode),
          unit: 'SF',
          basis: envelopeBasis,
          source,
          status: 'measured',
          quantity: netExteriorFaceArea,
          family: '06_exterior_sheathing',
          label: 'Exterior Wall Sheathing',
          specification: resolvedEnv.sheathing.specification,
        });
      } else if (resolvedEnv.sheathing.status === 'unresolved') {
        rows.push({
          workspaceId,
          elementId: wall.id,
          entityType: 'wall',
          shellId,
          physicalId: `wall:${wall.id}:sheathing`,
          assemblyId: 'sheathing:unresolved',
          code: sheathingCode,
          categoryId: resolveCategoryId('06_exterior_sheathing', sheathingCode),
          unit: 'SF',
          basis: envelopeBasis,
          source,
          status: 'unquantified',
          reason: resolvedEnv.sheathing.reason,
          family: '06_exterior_sheathing',
          label: 'Exterior Wall Sheathing',
          specification: 'Unspecified Exterior Sheathing',
        });
      }

      const wrbCode = 'floor.wall.exterior.housewrap.sf';
      if (resolvedEnv.wrb.status === 'measured') {
        rows.push({
          workspaceId,
          elementId: wall.id,
          entityType: 'wall',
          shellId,
          physicalId: `wall:${wall.id}:wrb`,
          assemblyId: 'housewrap:wrb',
          code: wrbCode,
          categoryId: resolveCategoryId('07_housewrap', wrbCode),
          unit: 'SF',
          basis: envelopeBasis,
          source,
          status: 'measured',
          quantity: netExteriorFaceArea,
          family: '07_housewrap',
          label: 'Exterior Housewrap (WRB)',
          specification: resolvedEnv.wrb.specification,
        });
      } else if (resolvedEnv.wrb.status === 'unresolved') {
        rows.push({
          workspaceId,
          elementId: wall.id,
          entityType: 'wall',
          shellId,
          physicalId: `wall:${wall.id}:wrb`,
          assemblyId: 'housewrap:unresolved',
          code: wrbCode,
          categoryId: resolveCategoryId('07_housewrap', wrbCode),
          unit: 'SF',
          basis: envelopeBasis,
          source,
          status: 'unquantified',
          reason: resolvedEnv.wrb.reason,
          family: '07_housewrap',
          label: 'Exterior Housewrap (WRB)',
          specification: 'Unspecified Weather-Resistive Barrier',
        });
      }

      if (resolvedEnv.cladding.status === 'measured') {
        const claddingCode = `floor.wall.cladding.${resolvedEnv.cladding.key}.sf`;
        rows.push({
          workspaceId,
          elementId: wall.id,
          entityType: 'wall',
          shellId,
          physicalId: `wall:${wall.id}:cladding`,
          assemblyId: `cladding:${resolvedEnv.cladding.key}`,
          code: claddingCode,
          categoryId: resolveCategoryId('08_exterior_cladding', claddingCode),
          unit: 'SF',
          basis: envelopeBasis,
          source,
          status: 'measured',
          quantity: netExteriorFaceArea,
          family: '08_exterior_cladding',
          label: 'Exterior Cladding',
          specification: resolvedEnv.cladding.specification,
        });
      } else if (resolvedEnv.cladding.status === 'unresolved') {
        const claddingCode = 'floor.wall.cladding.unresolved.sf';
        rows.push({
          workspaceId,
          elementId: wall.id,
          entityType: 'wall',
          shellId,
          physicalId: `wall:${wall.id}:cladding`,
          assemblyId: 'cladding:unresolved',
          code: claddingCode,
          categoryId: resolveCategoryId('08_exterior_cladding', claddingCode),
          unit: 'SF',
          basis: envelopeBasis,
          source,
          status: 'unquantified',
          reason: resolvedEnv.cladding.reason,
          family: '08_exterior_cladding',
          label: 'Exterior Cladding',
          specification: 'Unspecified Exterior Cladding',
        });
      }
    }

    // 4. Wall Cavity Thermal Insulation & Acoustic Sound Batt (Families 09, 10) — Centerline Length
    const effectiveInsulation =
      wall.insulationType ?? (isExterior ? 'mineral_wool_batt_r22' : 'none');

    if (effectiveInsulation !== 'none' && effectiveInsulation !== 'uninsulated') {
      const isAcoustic = effectiveInsulation === 'sound_batt';
      const insSpec = INSULATION_SPEC_LABELS[effectiveInsulation] ?? effectiveInsulation;
      const insFamily = isAcoustic ? '10_acoustic_insulation' : '09_cavity_insulation';
      const insCode = isAcoustic
        ? 'floor.wall.insulation.acoustic.sf'
        : `floor.wall.insulation.${effectiveInsulation}.sf`;
      rows.push({
        workspaceId,
        elementId: wall.id,
        entityType: 'wall',
        shellId,
        physicalId: `wall:${wall.id}`,
        assemblyId: `insulation:${effectiveInsulation}`,
        code: insCode,
        categoryId: resolveCategoryId(insFamily, insCode),
        unit: 'SF',
        basis: `centerline cavity length (${wallLength.toFixed(4)}') × height minus openings`,
        source,
        status: 'measured',
        quantity: netCavityArea,
        family: insFamily,
        label: isAcoustic ? 'Acoustic Sound Batt Insulation' : 'Wall Cavity Thermal Insulation',
        specification: insSpec,
      });

      if (effectiveInsulation.includes('foam') || effectiveInsulation.includes('cell')) {
        const depthIn = wall.insulationDepthInches ?? defaultSprayFoamDepthInches(effectiveInsulation);
        const bfCode = `floor.wall.insulation.${effectiveInsulation}.bf`;
        rows.push({
          workspaceId,
          elementId: wall.id,
          entityType: 'wall',
          shellId,
          physicalId: `wall:${wall.id}`,
          assemblyId: `insulation_bf:${effectiveInsulation}`,
          code: bfCode,
          categoryId: resolveCategoryId('09_cavity_insulation', bfCode),
          unit: 'BF',
          basis: `informational: net cavity SF × ${depthIn.toFixed(2)}" depth`,
          source,
          status: 'measured',
          quantity: netCavityArea * depthIn,
          family: '09_cavity_insulation',
          label: 'Spray Foam Board Feet (Informational)',
          specification: `${insSpec} @ ${depthIn.toFixed(2)}"`,
          informational: true,
        });
      }
    }

    if (wall.soundInsulated && effectiveInsulation !== 'sound_batt') {
      const acousticCode = 'floor.wall.insulation.acoustic.sf';
      rows.push({
        workspaceId,
        elementId: wall.id,
        entityType: 'wall',
        shellId,
        physicalId: `wall:${wall.id}`,
        assemblyId: 'insulation:acoustic_checkbox',
        code: acousticCode,
        categoryId: resolveCategoryId('10_acoustic_insulation', acousticCode),
        unit: 'SF',
        basis: `centerline cavity length (${wallLength.toFixed(4)}') × height minus openings`,
        source,
        status: 'measured',
        quantity: netCavityArea,
        family: '10_acoustic_insulation',
        label: 'Acoustic Sound Batt Insulation',
        specification: 'Acoustic Sound Batt',
      });
    }

    // 5. Interior Wall Drywall (Family 12) — Sole Emitter, Per-Room Face Precedence & roomId Provenance
    const roomFaces = facesByWallId.get(wall.id);
    if (roomFaces && roomFaces.length > 0) {
      for (const face of roomFaces) {
        const spec = resolveFaceDrywallSpec(wall, face.roomWallDrywallType);
        rows.push({
          workspaceId,
          elementId: wall.id,
          entityType: 'wall',
          shellId,
          roomId: face.roomId,
          physicalId: `wall:${wall.id}:room:${face.roomId}`,
          assemblyId: spec.assemblyId,
          code: spec.code,
          categoryId: resolveCategoryId('12_interior_wall_drywall', spec.code),
          unit: 'SF',
          basis: `${face.roomName} net interior face (${face.edgeLength.toFixed(4)}') × height minus openings`,
          source: { reference: `wall:${wall.id}`, note: `${wall.wallType} · ${face.roomName}` },
          status: 'measured',
          quantity: face.netFaceArea,
          family: '12_interior_wall_drywall',
          label: 'Interior Wall Drywall',
          specification: spec.specification,
        });
      }
    } else {
      // Unclosed / freestanding wall fallback
      const drywallFaces = isExterior ? 1 : 2;
      const spec = resolveFaceDrywallSpec(wall, undefined);
      const netFallbackArea = Math.max(0, wallLength * wallHeight * drywallFaces - openingArea * drywallFaces);
      rows.push({
        workspaceId,
        elementId: wall.id,
        entityType: 'wall',
        shellId,
        physicalId: `wall:${wall.id}`,
        assemblyId: spec.assemblyId,
        code: spec.code,
        categoryId: resolveCategoryId('12_interior_wall_drywall', spec.code),
        unit: 'SF',
        basis: `${drywallFaces} face${drywallFaces > 1 ? 's' : ''} × wall centerline length × height minus openings`,
        source,
        status: 'measured',
        quantity: netFallbackArea,
        family: '12_interior_wall_drywall',
        label: 'Interior Wall Drywall',
        specification: spec.specification,
      });
    }
  }

  // Node-level corner, free-end, T-junction, and cross-intersection stud allocations
  for (const [nodeId, incident] of nodeIncidence.entries()) {
    if (incident.length === 0) continue;
    const primary = incident.find((c) => c.isExterior) ?? incident[0];
    const degree = incident.length;
    const incidentWallIds = incident.map((c) => c.wall.id);
    const nodeShellId = shellByNodeId.get(nodeId) ?? primary.shellId;

    let nodeStuds = 1;
    let nodeBasis = 'degree-1 free wall end stud';
    if (degree === 2) {
      const dot = Math.abs(incident[0].dir.x * incident[1].dir.x + incident[0].dir.y * incident[1].dir.y);
      if (dot > 0.99) {
        nodeStuds = 1;
        nodeBasis = 'degree-2 inline splice stud';
      } else {
        nodeStuds = 3;
        nodeBasis = 'degree-2 shared 3-stud California corner assembly';
      }
    } else if (degree === 3) {
      nodeStuds = 2;
      nodeBasis = 'degree-3 T-junction backing assembly';
    } else if (degree >= 4) {
      nodeStuds = 3;
      nodeBasis = 'degree-4+ cross-intersection backing assembly';
    }

    const studsCode = 'floor.wall.studs.count';
    rows.push({
      workspaceId,
      elementId: nodeId,
      entityType: 'node',
      shellId: nodeShellId,
      incidentWallIds,
      physicalId: `node:${nodeId}`,
      assemblyId: `studs:${primary.framingSize}:${primary.studLengthSpec}:${primary.studSpacingIn}`,
      code: studsCode,
      categoryId: resolveCategoryId(primary.framingFamily, studsCode),
      unit: 'EA',
      basis: nodeBasis,
      source: { reference: `node:${nodeId}`, note: `degree-${degree}` },
      status: 'measured',
      quantity: nodeStuds,
      family: primary.framingFamily,
      label: `${primary.isExterior ? 'Exterior' : 'Interior'} Wall Studs (${primary.framingSize})`,
      specification: primary.studBaseSpec,
      studBreakdown: {
        field: 0,
        endCorner: nodeStuds,
        opening: 0,
      },
    });
  }

  return rows;
}
