import {
  type FloorPlatformSystem,
  type FloorSubfloorMaterial,
  type FloorplanState,
} from '../../../types';
import {
  calculateSignedPolygonArea,
  getNetInteriorPolygon,
  getWallThickness,
} from '../../cadMath';
import {
  resolveShellAssemblyName,
  resolveShellPlatformSpec,
  type FloorExteriorShell,
} from '../floorShell';
import { resolveCategoryId } from './floorCategoryRegistry';
import type {
  FloorExcludedItem,
  FloorQuantityContribution,
} from './floorMeasurementTypes';

const FLOOR_INSULATION_LABELS: Record<string, string> = {
  closed_cell_foam_floor_r31: 'Closed-Cell Spray Foam Floor (R-31)',
  fiberglass_floor_batt_r30: 'Fiberglass Floor Batt (R-30)',
  mineral_wool_batt_r22: 'Mineral Wool Floor Batt (R-22)',
  open_cell_foam: 'Open-Cell Spray Foam Floor',
};

const SUBFLOOR_SPEC_LABELS: Record<FloorSubfloorMaterial, string> = {
  osb_34_tg: '3/4" T&G OSB',
  osb_58_tg: '5/8" T&G OSB',
  plywood_34_tg: '3/4" T&G Plywood',
  plywood_58_tg: '5/8" T&G Plywood',
};

const FRAMING_SYSTEM_LABELS: Record<Exclude<FloorPlatformSystem, 'slab_on_grade'>, string> = {
  '2x10_spf': '2x10 SPF',
  '2x12_spf': '2x12 SPF',
  i_joist: 'Engineered I-Joist',
  floor_truss: 'Floor Truss',
};

function snapStockLengthFt(spanFt: number): number {
  return Math.max(8, Math.ceil((spanFt - 1e-9) / 2) * 2);
}

/**
 * Authoritative Floor Platform measurement engine (FMTO-R1 Families 01, 02, 11).
 */
export function measureFloorPlatform(
  workspaceId: string,
  state: FloorplanState,
  shells: FloorExteriorShell[]
): {
  rows: FloorQuantityContribution[];
  excludedItems: FloorExcludedItem[];
} {
  const rows: FloorQuantityContribution[] = [];
  const excludedItems: FloorExcludedItem[] = [];
  const multiShell = shells.length > 1;
  const shellByRoomId = new Map<string, string>();
  for (const s of shells) {
    for (const rid of s.roomIds) {
      shellByRoomId.set(rid, s.id);
    }
  }

  for (const shell of shells) {
    const platform = resolveShellPlatformSpec(shell, state);
    const assemblyName = resolveShellAssemblyName(shell, state);
    const spacingIn = platform.joistSpacingInches ?? 16;
    const subfloorKey: FloorSubfloorMaterial = platform.subfloor ?? 'osb_34_tg';
    const subfloorSpec = SUBFLOOR_SPEC_LABELS[subfloorKey] ?? SUBFLOOR_SPEC_LABELS.osb_34_tg;
    const shellTag = multiShell ? ` (${assemblyName})` : '';

    // Families 01 & 02: Subfloor Sheathing + Joists (EA & LF) + Rim Board
    if (platform.system === 'slab_on_grade') {
      const reason = `Excluded (Foundation R5.12 owns structural slab-on-grade)${shellTag}`;
      excludedItems.push(
        {
          family: '01_floor_subfloor',
          code: 'floor.platform.subfloor.sf',
          label: `Floor Subfloor${shellTag}`,
          reason,
          shellId: shell.id,
        },
        {
          family: '02_floor_framing',
          code: 'floor.platform.joists.count',
          label: `Floor Joists & Rim Board${shellTag}`,
          reason,
          shellId: shell.id,
        }
      );
      continue;
    }

    if (shell.status === 'open') {
      const subCode = 'floor.platform.subfloor.sf';
      rows.push({
        workspaceId,
        elementId: shell.id,
        entityType: 'shell',
        shellId: shell.id,
        physicalId: `platform:${shell.id}`,
        assemblyId: `platform:unclosed:${shell.id}`,
        code: subCode,
        categoryId: resolveCategoryId('01_floor_subfloor', subCode),
        unit: 'SF',
        basis: 'closed exterior shell required for floor platform takeoff',
        source: { reference: `floor:${shell.id}`, note: 'open exterior boundary' },
        status: 'unquantified',
        reason: `Floor platform unquantified${shellTag}: exterior wall boundary is not fully closed`,
        family: '01_floor_subfloor',
        label: `Floor Platform${shellTag}`,
        specification: subfloorSpec,
      });
      continue;
    }

    if (shell.status === 'closed' && shell.grossFootprintAreaSf > 0 && shell.exteriorFacePolygon.length >= 3) {
      const source = {
        reference: `floor:${shell.id}`,
        note: `${assemblyName} · ${shell.wallIds.length} exterior shell walls`,
      };

      const xs = shell.exteriorFacePolygon.map((p) => p.x);
      const ys = shell.exteriorFacePolygon.map((p) => p.y);
      const bboxW = Math.max(...xs) - Math.min(...xs);
      const bboxH = Math.max(...ys) - Math.min(...ys);
      const shortSpan = Math.min(bboxW, bboxH);
      const longRun = Math.max(bboxW, bboxH);

      // Family 01: Subfloor Sheathing
      const subCode = 'floor.platform.subfloor.sf';
      rows.push({
        workspaceId,
        elementId: shell.id,
        entityType: 'shell',
        shellId: shell.id,
        physicalId: `platform:${shell.id}`,
        assemblyId: `platform:subfloor:${subfloorKey}`,
        code: subCode,
        categoryId: resolveCategoryId('01_floor_subfloor', subCode),
        unit: 'SF',
        basis: 'closed exterior shell gross footprint area (exterior face polygon)',
        source,
        status: 'measured',
        quantity: shell.grossFootprintAreaSf,
        family: '01_floor_subfloor',
        label: 'Floor Subfloor',
        specification: subfloorSpec,
      });

      // Family 02: Bounded Joist Piece Count (EA) & Total Linear Footage (LF)
      const spacingFt = spacingIn / 12;
      const joistCount = Math.ceil(longRun / spacingFt - 1e-9) + 1;
      const stockLengthFt = snapStockLengthFt(shortSpan);
      const totalJoistLf = joistCount * shortSpan;
      const systemLabel = FRAMING_SYSTEM_LABELS[platform.system];
      const joistSpec = `${systemLabel} · ${stockLengthFt}' Stock @ ${spacingIn}" O.C.`;

      const joistCountCode = 'floor.platform.joists.count';
      rows.push({
        workspaceId,
        elementId: shell.id,
        entityType: 'shell',
        shellId: shell.id,
        physicalId: `platform:${shell.id}`,
        assemblyId: `platform:joists_count:${platform.system}:${stockLengthFt}:${spacingIn}`,
        code: joistCountCode,
        categoryId: resolveCategoryId('02_floor_framing', joistCountCode),
        unit: 'EA',
        basis: `short-span convention: ceil(${longRun.toFixed(2)}' / ${spacingIn}") + 1; span ${shortSpan.toFixed(2)}' -> ${stockLengthFt}' stock`,
        source,
        status: 'measured',
        quantity: joistCount,
        family: '02_floor_framing',
        label: 'Floor Joists',
        specification: joistSpec,
      });

      const joistLfCode = 'floor.platform.joists.lf';
      rows.push({
        workspaceId,
        elementId: shell.id,
        entityType: 'shell',
        shellId: shell.id,
        physicalId: `platform:${shell.id}`,
        assemblyId: `platform:joists_lf:${platform.system}:${stockLengthFt}:${spacingIn}`,
        code: joistLfCode,
        categoryId: resolveCategoryId('02_floor_framing', joistLfCode),
        unit: 'LF',
        basis: `${joistCount} joists × ${shortSpan.toFixed(2)}' short span`,
        source,
        status: 'measured',
        quantity: totalJoistLf,
        family: '02_floor_framing',
        label: 'Floor Joists (Total LF)',
        specification: joistSpec,
      });

      // Family 02: Rim Board / Band Joist
      if (platform.rimBoard !== false && shell.exteriorPerimeterLf > 0) {
        const rimCode = 'floor.platform.rim_board.lf';
        rows.push({
          workspaceId,
          elementId: shell.id,
          entityType: 'shell',
          shellId: shell.id,
          physicalId: `platform:${shell.id}`,
          assemblyId: `platform:rim_board:${platform.system}`,
          code: rimCode,
          categoryId: resolveCategoryId('02_floor_framing', rimCode),
          unit: 'LF',
          basis: 'closed exterior shell exterior face perimeter',
          source,
          status: 'measured',
          quantity: shell.exteriorPerimeterLf,
          family: '02_floor_framing',
          label: 'Rim Board / Band Joist',
          specification: '1-1/8" Rim Board (Matched to Joist Depth)',
        });
      }
    }
  }

  // Family 11: Elevated / Cantilever Floor Cavity Insulation (room-scoped)
  for (const room of state.rooms) {
    const insType = room.floorInsulationType;
    if (!insType || insType === 'none' || insType === 'uninsulated') continue;

    const wallThicknesses = (room.wallIds || []).map((wid) => {
      const w = state.walls.find((wall) => wall.id === wid);
      return w ? getWallThickness(w) : state.settings.defaultWallThickness || 0.375;
    });
    const netPolygon = getNetInteriorPolygon(room.points, wallThicknesses);
    const netArea = Math.abs(calculateSignedPolygonArea(netPolygon));
    if (netArea <= 1e-9) continue;

    const insLabel = FLOOR_INSULATION_LABELS[insType] ?? insType;
    const source = { reference: `room:${room.id}`, note: room.name };
    const roomShellId = shellByRoomId.get(room.id);
    const insSfCode = `floor.platform.insulation.${insType}.sf`;

    rows.push({
      workspaceId,
      elementId: room.id,
      entityType: 'room',
      shellId: roomShellId,
      physicalId: `room:${room.id}`,
      assemblyId: `floor_insulation:${insType}`,
      code: insSfCode,
      categoryId: resolveCategoryId('11_floor_cavity_insulation', insSfCode),
      unit: 'SF',
      basis: 'net interior room polygon area',
      source,
      status: 'measured',
      quantity: netArea,
      family: '11_floor_cavity_insulation',
      label: 'Floor Cavity Insulation',
      specification: insLabel,
    });

    if (insType.includes('foam') || insType.includes('cell')) {
      const depthIn = room.floorInsulationDepthInches ?? (insType.includes('open') ? 3.5 : 5.17);
      const insBfCode = `floor.platform.insulation.${insType}.bf`;
      rows.push({
        workspaceId,
        elementId: room.id,
        entityType: 'room',
        shellId: roomShellId,
        physicalId: `room:${room.id}`,
        assemblyId: `floor_insulation_bf:${insType}`,
        code: insBfCode,
        categoryId: resolveCategoryId('11_floor_cavity_insulation', insBfCode),
        unit: 'BF',
        basis: `informational: net room SF × ${depthIn.toFixed(2)}" depth`,
        source,
        status: 'measured',
        quantity: netArea * depthIn,
        family: '11_floor_cavity_insulation',
        label: 'Floor Spray Foam Board Feet (Informational)',
        specification: `${insLabel} @ ${depthIn.toFixed(2)}"`,
        informational: true,
      });
    }
  }

  return { rows, excludedItems };
}
