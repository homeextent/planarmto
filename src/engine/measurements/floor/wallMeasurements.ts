import type { Aperture, CadNode, CadWall, FloorplanState } from '../../../types';
import { classifyWalls, getWallGeometry } from '../../cadMath';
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
 * - All internal geometry and quantities remain in canonical decimal feet with full floating-point precision.
 * - Zero premature rounding, zero pricing/waste coupling, and zero foundation_wall leakage (Foundation R5.12 boundary).
 * - Physical plates (3 × wall length) are authoritative measured rows; stud counts and spray foam BF are explicitly
 *   tagged informational/rule-based per UWS-MEA-07.
 */
export function measureFloorWalls(
  workspaceId: string,
  state: FloorplanState
): FloorQuantityContribution[] {
  const rows: FloorQuantityContribution[] = [];
  const nodeMap = new Map<string, CadNode>();
  state.nodes.forEach((n) => nodeMap.set(n.id, n));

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
  };
  const nodeIncidence = new Map<string, WallFramingContext[]>();

  for (const wall of state.walls) {
    // Cross-workspace boundary: Foundation R5.12 owns foundation walls.
    if (wall.wallType === 'foundation_wall') continue;

    const geom = getWallGeometry(wall, nodeMap);
    if (!geom || geom.length <= 1e-9) continue;

    const wallLength = geom.length;
    const wallHeight = wall.height > 0 ? wall.height : state.settings.defaultWallHeight;
    const grossFaceArea = wallLength * wallHeight;

    const wallApertures = aperturesByWall.get(wall.id) ?? [];
    const openingArea = wallApertures.reduce((sum, ap) => sum + ap.width * ap.height, 0);
    const netFaceArea = Math.max(0, grossFaceArea - openingArea);

    const classification = wallClassification.get(wall.id)?.classification ?? 'partition';
    const isExterior =
      wall.wallType === 'exterior_2x6' ||
      Boolean(wall.isExteriorManualOverride) ||
      classification === 'exterior';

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
    };
    const startList = nodeIncidence.get(wall.startNodeId) ?? [];
    startList.push(wallCtx);
    nodeIncidence.set(wall.startNodeId, startList);
    const endList = nodeIncidence.get(wall.endNodeId) ?? [];
    endList.push(wallCtx);
    nodeIncidence.set(wall.endNodeId, endList);

    // 1. Physical Wall Plates (Bottom + Double Top = 3 × wall length) — Families 03 / 04
    rows.push({
      workspaceId,
      elementId: wall.id,
      physicalId: `wall:${wall.id}`,
      assemblyId: `plates:${framingSize}`,
      code: 'floor.wall.plates.lf',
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
      rows.push({
        workspaceId,
        elementId: wall.id,
        physicalId: `wall:${wall.id}`,
        assemblyId: `studs:${framingSize}:${studLengthSpec}:${studSpacingIn}`,
        code: 'floor.wall.studs.count',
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

    // 3. Exterior Envelope Layers (Families 06, 07, 08)
    if (isExterior) {
      // Family 06: Net Exterior Sheathing (7/16" OSB)
      rows.push({
        workspaceId,
        elementId: wall.id,
        physicalId: `wall:${wall.id}`,
        assemblyId: 'sheathing:osb_7_16',
        code: 'floor.wall.exterior.sheathing.sf',
        unit: 'SF',
        basis: 'net exterior wall face area minus hosted openings',
        source,
        status: 'measured',
        quantity: netFaceArea,
        family: '06_exterior_sheathing',
        label: 'Exterior Wall Sheathing',
        specification: '7/16" OSB',
      });

      // Family 07: Net Housewrap / Weather-Resistive Barrier (binding owner decision: net area deducting openings)
      rows.push({
        workspaceId,
        elementId: wall.id,
        physicalId: `wall:${wall.id}`,
        assemblyId: 'housewrap:wrb',
        code: 'floor.wall.exterior.housewrap.sf',
        unit: 'SF',
        basis: 'net exterior wall face area minus hosted openings',
        source,
        status: 'measured',
        quantity: netFaceArea,
        family: '07_housewrap',
        label: 'Exterior Housewrap (WRB)',
        specification: 'Weather-Resistive Barrier',
      });

      // Family 08: Net Exterior Cladding (grouped by material specification)
      const claddingKey = wall.finishExterior && wall.finishExterior !== 'none' ? wall.finishExterior : 'vinyl_siding';
      const claddingSpec = CLADDING_SPEC_LABELS[claddingKey] ?? claddingKey;
      rows.push({
        workspaceId,
        elementId: wall.id,
        physicalId: `wall:${wall.id}`,
        assemblyId: `cladding:${claddingKey}`,
        code: `floor.wall.cladding.${claddingKey}.sf`,
        unit: 'SF',
        basis: 'net exterior wall face area minus hosted openings',
        source,
        status: 'measured',
        quantity: netFaceArea,
        family: '08_exterior_cladding',
        label: 'Exterior Cladding',
        specification: claddingSpec,
      });
    }

    // 4. Wall Cavity Thermal Insulation & Acoustic Sound Batt (Families 09, 10)
    const effectiveInsulation =
      wall.insulationType ?? (isExterior ? 'mineral_wool_batt_r22' : 'none');

    if (effectiveInsulation !== 'none' && effectiveInsulation !== 'uninsulated') {
      const isAcoustic = effectiveInsulation === 'sound_batt';
      const insSpec = INSULATION_SPEC_LABELS[effectiveInsulation] ?? effectiveInsulation;
      rows.push({
        workspaceId,
        elementId: wall.id,
        physicalId: `wall:${wall.id}`,
        assemblyId: `insulation:${effectiveInsulation}`,
        code: isAcoustic
          ? 'floor.wall.insulation.acoustic.sf'
          : `floor.wall.insulation.${effectiveInsulation}.sf`,
        unit: 'SF',
        basis: 'net wall cavity area minus hosted openings',
        source,
        status: 'measured',
        quantity: netFaceArea,
        family: isAcoustic ? '10_acoustic_insulation' : '09_cavity_insulation',
        label: isAcoustic ? 'Acoustic Sound Batt Insulation' : 'Wall Cavity Thermal Insulation',
        specification: insSpec,
      });

      // Non-additive informational Board Feet for spray foam (UWS-MEA-07)
      if (effectiveInsulation.includes('foam') || effectiveInsulation.includes('cell')) {
        const depthIn = wall.insulationDepthInches ?? defaultSprayFoamDepthInches(effectiveInsulation);
        rows.push({
          workspaceId,
          elementId: wall.id,
          physicalId: `wall:${wall.id}`,
          assemblyId: `insulation_bf:${effectiveInsulation}`,
          code: `floor.wall.insulation.${effectiveInsulation}.bf`,
          unit: 'BF',
          basis: `informational: net cavity SF × ${depthIn.toFixed(2)}" depth`,
          source,
          status: 'measured',
          quantity: netFaceArea * depthIn,
          family: '09_cavity_insulation',
          label: 'Spray Foam Board Feet (Informational)',
          specification: `${insSpec} @ ${depthIn.toFixed(2)}"`,
          informational: true,
        });
      }
    }

    // Separate acoustic checkbox on interior walls (when not already using sound_batt as primary cavity type)
    if (wall.soundInsulated && effectiveInsulation !== 'sound_batt') {
      rows.push({
        workspaceId,
        elementId: wall.id,
        physicalId: `wall:${wall.id}`,
        assemblyId: 'insulation:acoustic_checkbox',
        code: 'floor.wall.insulation.acoustic.sf',
        unit: 'SF',
        basis: 'net wall cavity area minus hosted openings',
        source,
        status: 'measured',
        quantity: netFaceArea,
        family: '10_acoustic_insulation',
        label: 'Acoustic Sound Batt Insulation',
        specification: 'Acoustic Sound Batt',
      });
    }

    // 5. Interior Wall Drywall (Family 12: 1 face for exterior walls, 2 faces for interior partitions)
    const drywallFaces = isExterior ? 1 : 2;
    const isGarageSeparation = wall.wallType === 'garage_separation';
    const drywallCode = isGarageSeparation ? 'floor.wall.drywall.58_type_x.sf' : 'floor.wall.drywall.12.sf';
    const drywallSpec = isGarageSeparation ? '5/8" Type X Fire-Rated' : '1/2" Standard Gypsum Board';

    rows.push({
      workspaceId,
      elementId: wall.id,
      physicalId: `wall:${wall.id}`,
      assemblyId: isGarageSeparation ? 'drywall:58_type_x' : 'drywall:12',
      code: drywallCode,
      unit: 'SF',
      basis: `${drywallFaces} face${drywallFaces > 1 ? 's' : ''} × net wall face area minus hosted openings`,
      source,
      status: 'measured',
      quantity: netFaceArea * drywallFaces,
      family: '12_interior_wall_drywall',
      label: 'Interior Wall Drywall',
      specification: drywallSpec,
    });
  }

  // Node-level corner, free-end, T-junction, and cross-intersection stud allocations (allocated once per node)
  for (const [nodeId, incident] of nodeIncidence.entries()) {
    if (incident.length === 0) continue;
    // Prefer an exterior wall's framing spec at shared exterior/interior junctions
    const primary = incident.find((c) => c.isExterior) ?? incident[0];
    const degree = incident.length;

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

    rows.push({
      workspaceId,
      elementId: nodeId,
      physicalId: `node:${nodeId}`,
      assemblyId: `studs:${primary.framingSize}:${primary.studLengthSpec}:${primary.studSpacingIn}`,
      code: 'floor.wall.studs.count',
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
