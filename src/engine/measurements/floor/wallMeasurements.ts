import type { Aperture, CadNode, CadWall, FloorplanState } from '../../../types';
import {
  classifyWalls,
  distance,
  getNetInteriorPolygon,
  getWallGeometry,
  getWallThickness,
} from '../../cadMath';
import type { FloorExteriorShell } from '../floorShell';
import { resolveCategoryId } from './floorCategoryRegistry';
import type { FloorQuantityContribution } from './floorMeasurementTypes';

const CLADDING_SPEC_LABELS: Record<string, string> = {
  vinyl_siding: 'Vinyl / Lap Siding',
  brick_veneer: 'Brick / Stone Veneer',
  fiber_cement: 'Fiber Cement Siding',
  stucco: 'Cement Stucco',
};

const INSULATION_SPEC_LABELS: Record<string, string> = {
  mineral_wool_batt_r22: 'R-22 Cavity Batt (Mineral Wool)',
  fiberglass_batt_r20: 'R-20 Fiberglass Batt',
  closed_cell_foam_wall_r22: 'Closed-Cell Spray Foam (R-22)',
  open_cell_foam: 'Open-Cell Spray Foam',
  sound_batt: 'Acoustic Sound Batt',
};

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
  return insulationType.includes('open') ? 3.5 : 3.67;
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
 * Authoritative full-precision Floor wall measurement engine (FMTO-R1 Families 03, 04, 06, 07, 08, 09, 10, 12).
 *
 * Physical Wall-Face Geometry Separation (FLR-04C):
 * - Exterior Envelope (sheathing, WRB, cladding): true mitered exterior face length minus openings.
 * - Wall Cavity (thermal & acoustic insulation): physical centerline length minus openings.
 * - Interior Finishes (drywall): exact net interior face length from getNetInteriorPolygon minus openings.
 * - Plates & Studs: physical centerline framing length with node-level shared corner/junction allocation.
 */
export function measureFloorWalls(
  workspaceId: string,
  state: FloorplanState,
  shells: FloorExteriorShell[] = []
): FloorQuantityContribution[] {
  const rows: FloorQuantityContribution[] = [];
  const nodeMap = new Map<string, CadNode>();
  state.nodes.forEach((n) => nodeMap.set(n.id, n));

  const wallMap = new Map<string, CadWall>();
  state.walls.forEach((w) => wallMap.set(w.id, w));

  // Map each wall and node to its owning connected-component Floor Assembly (shellId)
  // and collect exact mitered exterior face lengths from closed shells.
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

  // Compute exact net interior face lengths per wall from room getNetInteriorPolygon edges (1:1 parity with room finishes).
  const interiorFaceByWall = new Map<string, { totalLength: number; faceCount: number }>();
  for (const room of state.rooms) {
    if (!room.points || room.points.length < 3 || !room.wallIds || room.wallIds.length !== room.points.length) {
      continue;
    }
    const thicknesses = room.wallIds.map((wid) => {
      const w = wallMap.get(wid);
      return w ? getWallThickness(w) : state.settings.defaultWallThickness || 0.375;
    });
    const netPoly = getNetInteriorPolygon(room.points, thicknesses);
    if (netPoly.length !== room.wallIds.length) continue;
    for (let i = 0; i < room.wallIds.length; i++) {
      const wid = room.wallIds[i];
      const p1 = netPoly[i];
      const p2 = netPoly[(i + 1) % netPoly.length];
      const edgeLen = distance(p1, p2);
      const existing = interiorFaceByWall.get(wid) ?? { totalLength: 0, faceCount: 0 };
      existing.totalLength += edgeLen;
      existing.faceCount += 1;
      interiorFaceByWall.set(wid, existing);
    }
  }

  const wallClassification = classifyWalls(state.walls, state.rooms);
  const aperturesByWall = new Map<string, Aperture[]>();
  state.apertures.forEach((ap) => {
    const list = aperturesByWall.get(ap.wallId) ?? [];
    list.push(ap);
    aperturesByWall.set(ap.wallId, list);
  });

  // Build node connectivity graph over non-foundation walls for shared corner/junction framing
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
    // Cross-workspace boundary: Foundation R5.12 owns foundation walls.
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

    // Three distinct physical face areas (FLR-04C)
    const exteriorFaceLength = exteriorFaceLengthByWall.get(wall.id) ?? wallLength;
    const netExteriorFaceArea = Math.max(0, exteriorFaceLength * wallHeight - openingArea);
    const netCavityArea = Math.max(0, wallLength * wallHeight - openingArea);

    const drywallFaces = isExterior ? 1 : 2;
    const interiorEntry = interiorFaceByWall.get(wall.id);
    const hasNetInterior = Boolean(interiorEntry && interiorEntry.faceCount > 0);
    const grossInteriorArea = hasNetInterior
      ? interiorEntry!.totalLength * wallHeight
      : wallLength * wallHeight * drywallFaces;
    const interiorOpeningDeduction = openingArea * (hasNetInterior ? interiorEntry!.faceCount : drywallFaces);
    const netInteriorDrywallArea = Math.max(0, grossInteriorArea - interiorOpeningDeduction);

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

    // 1. Physical Wall Plates (Bottom + Double Top = 3 × wall centerline length) — Families 03 / 04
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
      basis: '3 × physical wall centerline length (bottom + double top plate)',
      source,
      status: 'measured',
      quantity: wallLength * 3,
      family: framingFamily,
      label: `${isExterior ? 'Exterior' : 'Interior'} Wall Plates (${framingSize})`,
      specification: `${framingSize} SPF (Bottom + Double Top)`,
    });

    // 2. Wall Field Studs & Opening Trimmers/Kings (node corners/ends allocated once per node below)
    const fieldSpaces = Math.ceil(wallLength / studSpacingFt);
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
      const sheathingCode = 'floor.wall.exterior.sheathing.sf';
      rows.push({
        workspaceId,
        elementId: wall.id,
        entityType: 'wall',
        shellId,
        physicalId: `wall:${wall.id}`,
        assemblyId: 'sheathing:osb_7_16',
        code: sheathingCode,
        categoryId: resolveCategoryId('06_exterior_sheathing', sheathingCode),
        unit: 'SF',
        basis: `exterior face length (${exteriorFaceLength.toFixed(4)}') × height minus openings`,
        source,
        status: 'measured',
        quantity: netExteriorFaceArea,
        family: '06_exterior_sheathing',
        label: 'Exterior Wall Sheathing',
        specification: '7/16" OSB',
      });

      const wrbCode = 'floor.wall.exterior.housewrap.sf';
      rows.push({
        workspaceId,
        elementId: wall.id,
        entityType: 'wall',
        shellId,
        physicalId: `wall:${wall.id}`,
        assemblyId: 'housewrap:wrb',
        code: wrbCode,
        categoryId: resolveCategoryId('07_housewrap', wrbCode),
        unit: 'SF',
        basis: `exterior face length (${exteriorFaceLength.toFixed(4)}') × height minus openings`,
        source,
        status: 'measured',
        quantity: netExteriorFaceArea,
        family: '07_housewrap',
        label: 'Exterior Housewrap (WRB)',
        specification: 'Weather-Resistive Barrier',
      });

      const claddingKey = wall.finishExterior && wall.finishExterior !== 'none' ? wall.finishExterior : 'vinyl_siding';
      const claddingSpec = CLADDING_SPEC_LABELS[claddingKey] ?? claddingKey;
      const claddingCode = `floor.wall.cladding.${claddingKey}.sf`;
      rows.push({
        workspaceId,
        elementId: wall.id,
        entityType: 'wall',
        shellId,
        physicalId: `wall:${wall.id}`,
        assemblyId: `cladding:${claddingKey}`,
        code: claddingCode,
        categoryId: resolveCategoryId('08_exterior_cladding', claddingCode),
        unit: 'SF',
        basis: `exterior face length (${exteriorFaceLength.toFixed(4)}') × height minus openings`,
        source,
        status: 'measured',
        quantity: netExteriorFaceArea,
        family: '08_exterior_cladding',
        label: 'Exterior Cladding',
        specification: claddingSpec,
      });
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

    // 5. Interior Wall Drywall (Family 12) — Net Interior Face Length
    const isGarageSeparation = wall.wallType === 'garage_separation';
    const drywallCode = isGarageSeparation ? 'floor.wall.drywall.58_type_x.sf' : 'floor.wall.drywall.12.sf';
    const drywallSpec = isGarageSeparation ? '5/8" Type X Fire-Rated' : '1/2" Standard Gypsum Board';

    rows.push({
      workspaceId,
      elementId: wall.id,
      entityType: 'wall',
      shellId,
      physicalId: `wall:${wall.id}`,
      assemblyId: isGarageSeparation ? 'drywall:58_type_x' : 'drywall:12',
      code: drywallCode,
      categoryId: resolveCategoryId('12_interior_wall_drywall', drywallCode),
      unit: 'SF',
      basis: hasNetInterior
        ? `net interior face length (${interiorEntry!.totalLength.toFixed(4)}') × height minus openings`
        : `${drywallFaces} face${drywallFaces > 1 ? 's' : ''} × wall centerline length × height minus openings`,
      source,
      status: 'measured',
      quantity: netInteriorDrywallArea,
      family: '12_interior_wall_drywall',
      label: 'Interior Wall Drywall',
      specification: drywallSpec,
    });
  }

  // Node-level corner, free-end, T-junction, and cross-intersection stud allocations (allocated once per node)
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
