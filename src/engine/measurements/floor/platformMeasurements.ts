import {
  DEFAULT_EXTERIOR_ENVELOPE,
  type CadWall,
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
import {
  getWallExteriorEnvelopeSpec,
  isExteriorEnvelopeWall,
  resolveExteriorEnvelope,
  resolvePlatformFramingDepth,
  resolveRimBandHeight,
} from './exteriorEnvelope';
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
  const wallById = new Map<string, CadWall>();
  for (const w of state.walls) {
    wallById.set(w.id, w);
  }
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

    // Families 01, 02 & Rim-Band Envelope: Subfloor Sheathing + Joists + Rim Board + Rim-Band Exterior Envelope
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
        },
        {
          family: '06_exterior_sheathing',
          code: 'floor.platform.rim_envelope.sheathing.sf',
          label: `Rim-Band Exterior Envelope${shellTag}`,
          reason: `Excluded (Slab-on-Grade has no wood-framed floor platform rim band)${shellTag}`,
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

      if (!platform.rimEnvelope?.excluded) {
        const rimEnvCode = 'floor.platform.rim_envelope.sheathing.sf';
        rows.push({
          workspaceId,
          elementId: shell.id,
          entityType: 'shell',
          shellId: shell.id,
          physicalId: `rim_band:${shell.id}:unclosed`,
          assemblyId: `rim_envelope:unclosed:${shell.id}`,
          code: rimEnvCode,
          categoryId: resolveCategoryId('06_exterior_sheathing', rimEnvCode),
          unit: 'SF',
          basis: 'closed exterior shell required for rim-band exterior envelope takeoff',
          source: { reference: `floor:${shell.id}`, note: 'open exterior boundary' },
          status: 'unquantified',
          reason: `Rim-band exterior envelope unquantified${shellTag}: exterior wall boundary is not fully closed`,
          family: '06_exterior_sheathing',
          label: `Rim-Band Exterior Envelope${shellTag}`,
          specification: 'Rim-Band Exterior Envelope',
        });
      }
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
      const framingDepth = resolvePlatformFramingDepth(platform);
      const isEngineered = platform.system === 'i_joist' || platform.system === 'floor_truss';
      const depthAssemblyToken =
        framingDepth.status === 'confirmed'
          ? String(framingDepth.depthInches)
          : 'depth_unspecified';
      const joistMemberLabel = isEngineered
        ? framingDepth.status === 'confirmed'
          ? `${framingDepth.depthLabel} ${systemLabel}`
          : `${systemLabel} (Depth Unspecified)`
        : systemLabel;
      const joistSpec = `${joistMemberLabel} · ${stockLengthFt}' Stock @ ${spacingIn}" O.C.`;

      const joistCountCode = 'floor.platform.joists.count';
      rows.push({
        workspaceId,
        elementId: shell.id,
        entityType: 'shell',
        shellId: shell.id,
        physicalId: `platform:${shell.id}`,
        assemblyId: `platform:joists_count:${platform.system}:${depthAssemblyToken}:${stockLengthFt}:${spacingIn}`,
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
        assemblyId: `platform:joists_lf:${platform.system}:${depthAssemblyToken}:${stockLengthFt}:${spacingIn}`,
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
        const rimBoardSpec =
          framingDepth.status === 'confirmed'
            ? `1-1/8" × ${framingDepth.depthLabel} Rim Board`
            : '1-1/8" Rim Board (Depth Unspecified)';
        rows.push({
          workspaceId,
          elementId: shell.id,
          entityType: 'shell',
          shellId: shell.id,
          physicalId: `platform:${shell.id}`,
          assemblyId: `platform:rim_board:${platform.system}:${depthAssemblyToken}`,
          code: rimCode,
          categoryId: resolveCategoryId('02_floor_framing', rimCode),
          unit: 'LF',
          basis: 'closed exterior shell exterior face perimeter',
          source,
          status: 'measured',
          quantity: shell.exteriorPerimeterLf,
          family: '02_floor_framing',
          label: 'Rim Board / Band Joist',
          specification: rimBoardSpec,
        });
      }

      // Families 06, 07, 08: Automatic Rim-Band Exterior Envelope (Platform-owned, adjoining-wall inherited)
      const rimBandHeight = resolveRimBandHeight(platform);
      if (rimBandHeight.status === 'excluded') {
        excludedItems.push({
          family: '06_exterior_sheathing',
          code: 'floor.platform.rim_envelope.sheathing.sf',
          label: `Rim-Band Exterior Envelope${shellTag}`,
          reason: `${rimBandHeight.reason}${shellTag}`,
          shellId: shell.id,
        });
      } else if (rimBandHeight.status === 'unresolved') {
        const rimEnvCode = 'floor.platform.rim_envelope.sheathing.sf';
        rows.push({
          workspaceId,
          elementId: shell.id,
          entityType: 'shell',
          shellId: shell.id,
          physicalId: `rim_band:${shell.id}:unresolved_depth`,
          assemblyId: `rim_envelope:unresolved_depth:${platform.system}`,
          code: rimEnvCode,
          categoryId: resolveCategoryId('06_exterior_sheathing', rimEnvCode),
          unit: 'SF',
          basis: 'confirmed floor framing depth required for rim-band exterior envelope',
          source,
          status: 'unquantified',
          reason: `${rimBandHeight.reason}${shellTag}`,
          family: '06_exterior_sheathing',
          label: `Rim-Band Exterior Envelope${shellTag}`,
          specification: `${systemLabel} (Depth Unspecified)`,
        });
      } else if (rimBandHeight.status === 'confirmed' && shell.exteriorPerimeterLf > 0) {
        const visitedWallIds = new Set<string>();
        for (const wallId of shell.wallIds) {
          if (visitedWallIds.has(wallId)) continue;
          visitedWallIds.add(wallId);
          const segLen = shell.wallExteriorFaceLengths[wallId] ?? 0;
          if (segLen <= 1e-9) continue;

          const segAreaSf = segLen * rimBandHeight.heightFt;
          const wall = wallById.get(wallId);
          if (wall && !isExteriorEnvelopeWall(wall)) continue;
          const baseEnv = wall ? getWallExteriorEnvelopeSpec(wall) : DEFAULT_EXTERIOR_ENVELOPE;
          const resolvedEnv = resolveExteriorEnvelope(baseEnv, platform.rimEnvelope);
          const rimSource = {
            reference: `floor:${shell.id}:wall:${wallId}`,
            note: `${assemblyName} · rim band (${rimBandHeight.heightLabel} H)`,
          };
          const rimBasis = `exterior face length (${segLen.toFixed(4)}') × rim-band height (${rimBandHeight.heightLabel})`;

          const rimSheathingCode = 'floor.platform.rim_envelope.sheathing.sf';
          if (resolvedEnv.sheathing.status === 'measured') {
            rows.push({
              workspaceId,
              elementId: shell.id,
              entityType: 'shell',
              shellId: shell.id,
              wallId,
              physicalId: `rim_band:${shell.id}:${wallId}:sheathing`,
              assemblyId: `rim_envelope:sheathing:${resolvedEnv.sheathing.key}`,
              code: rimSheathingCode,
              categoryId: resolveCategoryId('06_exterior_sheathing', rimSheathingCode),
              unit: 'SF',
              basis: rimBasis,
              source: rimSource,
              status: 'measured',
              quantity: segAreaSf,
              family: '06_exterior_sheathing',
              label: 'Rim-Band Exterior Sheathing',
              specification: resolvedEnv.sheathing.specification,
            });
          } else if (resolvedEnv.sheathing.status === 'unresolved') {
            rows.push({
              workspaceId,
              elementId: shell.id,
              entityType: 'shell',
              shellId: shell.id,
              wallId,
              physicalId: `rim_band:${shell.id}:${wallId}:sheathing`,
              assemblyId: 'rim_envelope:sheathing:unresolved',
              code: rimSheathingCode,
              categoryId: resolveCategoryId('06_exterior_sheathing', rimSheathingCode),
              unit: 'SF',
              basis: rimBasis,
              source: rimSource,
              status: 'unquantified',
              reason: resolvedEnv.sheathing.reason,
              family: '06_exterior_sheathing',
              label: 'Rim-Band Exterior Sheathing',
              specification: 'Unspecified Exterior Sheathing',
            });
          }

          const rimWrbCode = 'floor.platform.rim_envelope.housewrap.sf';
          if (resolvedEnv.wrb.status === 'measured') {
            rows.push({
              workspaceId,
              elementId: shell.id,
              entityType: 'shell',
              shellId: shell.id,
              wallId,
              physicalId: `rim_band:${shell.id}:${wallId}:wrb`,
              assemblyId: 'rim_envelope:housewrap:wrb',
              code: rimWrbCode,
              categoryId: resolveCategoryId('07_housewrap', rimWrbCode),
              unit: 'SF',
              basis: rimBasis,
              source: rimSource,
              status: 'measured',
              quantity: segAreaSf,
              family: '07_housewrap',
              label: 'Rim-Band Housewrap (WRB)',
              specification: resolvedEnv.wrb.specification,
            });
          } else if (resolvedEnv.wrb.status === 'unresolved') {
            rows.push({
              workspaceId,
              elementId: shell.id,
              entityType: 'shell',
              shellId: shell.id,
              wallId,
              physicalId: `rim_band:${shell.id}:${wallId}:wrb`,
              assemblyId: 'rim_envelope:housewrap:unresolved',
              code: rimWrbCode,
              categoryId: resolveCategoryId('07_housewrap', rimWrbCode),
              unit: 'SF',
              basis: rimBasis,
              source: rimSource,
              status: 'unquantified',
              reason: resolvedEnv.wrb.reason,
              family: '07_housewrap',
              label: 'Rim-Band Housewrap (WRB)',
              specification: 'Unspecified Weather-Resistive Barrier',
            });
          }

          if (resolvedEnv.cladding.status === 'measured') {
            const rimCladdingCode = `floor.platform.rim_envelope.cladding.${resolvedEnv.cladding.key}.sf`;
            rows.push({
              workspaceId,
              elementId: shell.id,
              entityType: 'shell',
              shellId: shell.id,
              wallId,
              physicalId: `rim_band:${shell.id}:${wallId}:cladding`,
              assemblyId: `rim_envelope:cladding:${resolvedEnv.cladding.key}`,
              code: rimCladdingCode,
              categoryId: resolveCategoryId('08_exterior_cladding', rimCladdingCode),
              unit: 'SF',
              basis: rimBasis,
              source: rimSource,
              status: 'measured',
              quantity: segAreaSf,
              family: '08_exterior_cladding',
              label: 'Rim-Band Exterior Cladding',
              specification: resolvedEnv.cladding.specification,
            });
          } else if (resolvedEnv.cladding.status === 'unresolved') {
            const rimCladdingCode = 'floor.platform.rim_envelope.cladding.unresolved.sf';
            rows.push({
              workspaceId,
              elementId: shell.id,
              entityType: 'shell',
              shellId: shell.id,
              wallId,
              physicalId: `rim_band:${shell.id}:${wallId}:cladding`,
              assemblyId: 'rim_envelope:cladding:unresolved',
              code: rimCladdingCode,
              categoryId: resolveCategoryId('08_exterior_cladding', rimCladdingCode),
              unit: 'SF',
              basis: rimBasis,
              source: rimSource,
              status: 'unquantified',
              reason: resolvedEnv.cladding.reason,
              family: '08_exterior_cladding',
              label: 'Rim-Band Exterior Cladding',
              specification: 'Unspecified Exterior Cladding',
            });
          }
        }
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
      const depthIn = room.floorInsulationDepthInches ?? (insType.includes('open') ? 3.5 : 5.5);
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
