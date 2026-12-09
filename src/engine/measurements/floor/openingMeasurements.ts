import type {
  Aperture,
  ApertureType,
  CadNode,
  CadWall,
  FloorOpeningHeaderSpec,
  FloorplanState,
  RoomPolygon,
} from '../../../types';
import { classifyWalls, getWallGeometry } from '../../cadMath';
import type { FloorExteriorShell } from '../floorShell';
import { resolveCategoryId } from './floorCategoryRegistry';
import type { FloorQuantityContribution } from './floorMeasurementTypes';

export const HEADER_BEARING_ALLOWANCE_FT = 0.25; // 2 × 1.5" jack-stud bearing

export const HEADER_SPEC_DEFS: Record<
  FloorOpeningHeaderSpec,
  { plyCount: number; code: string; specification: string; uiLabel: string }
> = {
  '2ply_2x6': {
    plyCount: 2,
    code: 'floor.structural.header.2x6.lf',
    specification: '2x6 SPF Header Lumber (2-Ply)',
    uiLabel: '2-Ply 2x6 SPF',
  },
  '2ply_2x8': {
    plyCount: 2,
    code: 'floor.structural.header.2x8.lf',
    specification: '2x8 SPF Header Lumber (2-Ply)',
    uiLabel: '2-Ply 2x8 SPF (Default)',
  },
  '2ply_2x10': {
    plyCount: 2,
    code: 'floor.structural.header.2x10.lf',
    specification: '2x10 SPF Header Lumber (2-Ply)',
    uiLabel: '2-Ply 2x10 SPF',
  },
  '2ply_2x12': {
    plyCount: 2,
    code: 'floor.structural.header.2x12.lf',
    specification: '2x12 SPF Header Lumber (2-Ply)',
    uiLabel: '2-Ply 2x12 SPF',
  },
  '2ply_lvl': {
    plyCount: 2,
    code: 'floor.structural.header.lvl.lf',
    specification: '1-3/4" LVL Header Stock (2-Ply)',
    uiLabel: '2-Ply 1-3/4" LVL',
  },
  '3ply_lvl': {
    plyCount: 3,
    code: 'floor.structural.header.lvl.lf',
    specification: '1-3/4" LVL Header Stock (3-Ply)',
    uiLabel: '3-Ply 1-3/4" LVL',
  },
  span_only: {
    plyCount: 1,
    code: 'floor.structural.header.span_only.lf',
    specification: 'Structural Header Span (Ply/Depth Unspecified)',
    uiLabel: 'Span Only (Unspecified)',
  },
};

export const DOOR_TYPE_LABELS: Record<Exclude<ApertureType, `window_${string}`>, string> = {
  door_passage: 'Passage Door',
  door_exterior: 'Exterior Door',
  door_pocket: 'Pocket Door',
  door_bifold_single: 'Bifold Single',
  door_bifold_double: 'Bifold Double',
  door_sliding_patio: 'Patio Slider',
  door_garage: 'Garage Bay',
  cased_opening: 'Cased Opening',
};

const DOOR_HARDWARE_LABELS: Partial<Record<ApertureType, string>> = {
  door_passage: 'Interior Passage Hardware',
  door_exterior: 'Exterior Entry Lockset',
  door_pocket: 'Pocket Door Hardware',
  door_bifold_single: 'Bifold Track/Hardware',
  door_bifold_double: 'Bifold Track/Hardware',
  door_sliding_patio: 'Patio Slider Lock/Roller Set',
  door_garage: 'Garage Overhead Track/Hardware',
};

export const EXTERIOR_TRIM_LABELS: Record<NonNullable<Aperture['exteriorTrim']>, string> = {
  fin: 'Standard Nailing Fin',
  brickmold: 'Exterior Brickmold',
  capping: 'Aluminum Capping',
  brickmold_subsill: 'Brickmold + Subsill',
};

export const WINDOW_INTERIOR_TRIM_LABELS: Record<
  NonNullable<Aperture['windowInteriorTrim']>,
  string
> = {
  picture_frame: '4-Side Picture Frame',
  stool_apron: 'Stool & Apron (3-Side Casing + Stool/Apron)',
  none: 'None / Drywall Return (Excluded)',
};

export function isWindowAperture(ap: Pick<Aperture, 'type'>): boolean {
  return ap.type.startsWith('window_');
}

export function resolveOpeningHostContext(
  wall: CadWall | undefined,
  wallClassification: Map<string, { classification: string }>
): { isExterior: boolean; requiresStructuralHeader: boolean } {
  if (!wall) {
    return { isExterior: false, requiresStructuralHeader: false };
  }
  const classification = wallClassification.get(wall.id)?.classification ?? 'partition';
  const isExterior =
    wall.wallType === 'exterior_2x6' ||
    Boolean(wall.isExteriorManualOverride) ||
    classification === 'exterior';
  const requiresStructuralHeader =
    isExterior || wall.wallType === 'bearing_2x6' || wall.wallType === 'garage_separation';
  return { isExterior, requiresStructuralHeader };
}

export const WINDOW_STYLE_LABELS: Record<NonNullable<Aperture['windowStyle']>, string> = {
  slider: 'Slider',
  fixed: 'Fixed',
  casement: 'Casement',
  single_hung: 'Single-Hung',
  double_hung: 'Double-Hung',
  awning: 'Awning',
};

export function formatWindowStyleLabel(style?: Aperture['windowStyle']): string {
  if (!style) return 'Slider';
  return WINDOW_STYLE_LABELS[style] ?? 'Slider';
}

function windowStyleLabel(ap: Aperture): string {
  if (ap.windowStyle) return formatWindowStyleLabel(ap.windowStyle);
  if (ap.type === 'window_picture') return 'Picture';
  if (ap.type === 'window_slider') return 'Slider';
  return 'Standard';
}

export function formatOpeningSizeInches(ap: Pick<Aperture, 'width' | 'height'>): string {
  const wIn = Math.round(ap.width * 12);
  const hIn = Math.round(ap.height * 12);
  return `${wIn}" × ${hIn}"`;
}

export function formatOpeningTypeLabel(ap: Aperture): string {
  if (isWindowAperture(ap)) {
    return `${windowStyleLabel(ap)} Window`;
  }
  return DOOR_TYPE_LABELS[ap.type as Exclude<ApertureType, `window_${string}`>] ?? ap.type;
}

/**
 * Deterministic North American door handing derived 1:1 from CadCanvas swing arc geometry
 * (swingSide + hingeSide + wall exterior normal in Y-down screen coordinates).
 * - Exterior doors: 'LH Inswing' | 'RH Inswing' | 'LH Outswing' | 'RH Outswing'
 * - Interior passage doors: 'LH' | 'RH'
 */
export function resolveDoorHanding(
  ap: Aperture,
  hostWall: CadWall | undefined,
  nodeById: Map<string, CadNode>,
  rooms: RoomPolygon[],
  isExterior: boolean
): string | null {
  if (ap.type !== 'door_passage' && ap.type !== 'door_exterior') return null;
  if (!hostWall) return null;
  const geom = getWallGeometry(hostWall, nodeById);
  if (!geom || geom.length <= 1e-9) return null;

  const { dir, normal } = geom;
  const swingNormal = ap.swingSide === 'inward' ? -1 : 1;
  const swingVec = { x: normal.x * swingNormal, y: normal.y * swingNormal };
  const hingeFromCenter = ap.hingeSide === 'right' ? dir : { x: -dir.x, y: -dir.y };

  if (ap.type === 'door_exterior' && isExterior) {
    // Determine outward normal (pointing away from adjacent room centroid)
    const wallMid = {
      x: (geom.start.x + geom.end.x) / 2,
      y: (geom.start.y + geom.end.y) / 2,
    };
    const adjRoom = rooms.find((r) => (r.wallIds || []).includes(hostWall.id));
    let outwardUnit = normal;
    if (adjRoom) {
      const toRoomX = adjRoom.centroid.x - wallMid.x;
      const toRoomY = adjRoom.centroid.y - wallMid.y;
      if (toRoomX * normal.x + toRoomY * normal.y > 0) {
        outwardUnit = { x: -normal.x, y: -normal.y };
      }
    }
    // Viewer stands outside looking inward (lookDir = -outwardUnit)
    const lookDir = { x: -outwardUnit.x, y: -outwardUnit.y };
    const rightOfViewer = { x: -lookDir.y, y: lookDir.x };
    const hand =
      hingeFromCenter.x * rightOfViewer.x + hingeFromCenter.y * rightOfViewer.y > 0
        ? 'RH'
        : 'LH';
    const isOutswing = swingVec.x * outwardUnit.x + swingVec.y * outwardUnit.y > 0;
    return `${hand} ${isOutswing ? 'Outswing' : 'Inswing'}`;
  }

  // Interior passage door (or door_exterior on interior wall): stand on push side (lookDir = swingVec)
  const rightOfViewer = { x: -swingVec.y, y: swingVec.x };
  return hingeFromCenter.x * rightOfViewer.x + hingeFromCenter.y * rightOfViewer.y > 0
    ? 'RH'
    : 'LH';
}

/**
 * Authoritative C.1E Openings, Schedules & Trim Engine
 * (FMTO-R1 Families 05 Headers, 16 Interior Casing, 17 Windows, 18 Doors/Hardware, 19 Exterior Trim).
 * Strictly net physical EA, LF, and SF — zero legacy 6.0 SF billing floors, waste factors, or pricing.
 */
export function measureFloorOpenings(
  workspaceId: string,
  state: FloorplanState,
  shells: FloorExteriorShell[] = []
): FloorQuantityContribution[] {
  if (!state.apertures || state.apertures.length === 0) return [];

  const rows: FloorQuantityContribution[] = [];
  const wallById = new Map<string, CadWall>();
  state.walls.forEach((w) => wallById.set(w.id, w));
  const nodeById = new Map<string, CadNode>();
  state.nodes.forEach((n) => nodeById.set(n.id, n));

  const shellByWallId = new Map<string, string>();
  for (const s of shells) {
    for (const wid of s.componentWallIds) {
      shellByWallId.set(wid, s.id);
    }
  }

  const wallClassification = classifyWalls(state.walls, state.rooms);

  for (const ap of state.apertures) {
    if (!(ap.width > 0) || !(ap.height > 0)) continue;
    const hostWall = wallById.get(ap.wallId);
    if (!hostWall || hostWall.wallType === 'foundation_wall') continue;

    const { isExterior, requiresStructuralHeader } = resolveOpeningHostContext(
      hostWall,
      wallClassification
    );
    const shellId = shellByWallId.get(hostWall.id);
    const sizeStr = formatOpeningSizeInches(ap);
    const isWindow = isWindowAperture(ap);
    const source = { reference: `aperture:${ap.id}`, note: ap.type };

    // 1. Family 17 (Windows) OR Family 18 (Doors & Cased Openings + Hardware)
    if (isWindow) {
      const styleLabel = windowStyleLabel(ap);
      const spec = `${sizeStr} ${styleLabel} Window`;

      const winCountCode = 'floor.opening.window.count';
      rows.push({
        workspaceId,
        elementId: ap.id,
        entityType: 'opening',
        wallId: ap.wallId,
        shellId,
        physicalId: `aperture:${ap.id}:window_count`,
        assemblyId: `window:${sizeStr}:${styleLabel}`,
        code: winCountCode,
        categoryId: resolveCategoryId('17_windows', winCountCode),
        unit: 'EA',
        basis: `window schedule unit count (${sizeStr} ${styleLabel})`,
        source,
        status: 'measured',
        quantity: 1,
        family: '17_windows',
        label: 'Windows',
        specification: spec,
      });

      const winAreaCode = 'floor.opening.window.area.sf';
      const netAreaSf = ap.width * ap.height;
      rows.push({
        workspaceId,
        elementId: ap.id,
        entityType: 'opening',
        wallId: ap.wallId,
        shellId,
        physicalId: `aperture:${ap.id}:window_area`,
        assemblyId: `window:${sizeStr}:${styleLabel}:area`,
        code: winAreaCode,
        categoryId: resolveCategoryId('17_windows', winAreaCode),
        unit: 'SF',
        basis: `exact physical rough-opening area (${ap.width.toFixed(4)}' × ${ap.height.toFixed(4)}'; no minimum billing floor)`,
        source,
        status: 'measured',
        quantity: netAreaSf,
        family: '17_windows',
        label: 'Window Rough-Opening Area',
        specification: spec,
      });
    } else {
      const doorTypeLabel =
        DOOR_TYPE_LABELS[ap.type as Exclude<ApertureType, `window_${string}`>] ?? ap.type;
      const handing = resolveDoorHanding(ap, hostWall, nodeById, state.rooms, isExterior);
      const doorSpec = handing
        ? `${doorTypeLabel} · ${sizeStr} · ${handing}`
        : `${doorTypeLabel} · ${sizeStr}`;

      const doorCountCode = 'floor.opening.door.count';
      rows.push({
        workspaceId,
        elementId: ap.id,
        entityType: 'opening',
        wallId: ap.wallId,
        shellId,
        physicalId: `aperture:${ap.id}:door_count`,
        assemblyId: `door:${ap.type}:${sizeStr}:${handing ?? 'none'}`,
        code: doorCountCode,
        categoryId: resolveCategoryId('18_doors_cased_openings', doorCountCode),
        unit: 'EA',
        basis: handing
          ? `door/opening schedule unit count (${doorTypeLabel}, ${sizeStr}, ${handing})`
          : `door/opening schedule unit count (${doorTypeLabel}, ${sizeStr})`,
        source,
        status: 'measured',
        quantity: 1,
        family: '18_doors_cased_openings',
        label: ap.type === 'cased_opening' ? 'Cased Openings' : 'Doors',
        specification: doorSpec,
      });

      const hardwareSpec = DOOR_HARDWARE_LABELS[ap.type];
      if (hardwareSpec) {
        const hwCode = 'floor.opening.hardware.count';
        rows.push({
          workspaceId,
          elementId: ap.id,
          entityType: 'opening',
          wallId: ap.wallId,
          shellId,
          physicalId: `aperture:${ap.id}:hardware`,
          assemblyId: `hardware:${ap.type}`,
          code: hwCode,
          categoryId: resolveCategoryId('18_doors_cased_openings', hwCode),
          unit: 'EA',
          basis: `1 functional hardware set per ${doorTypeLabel}`,
          source,
          status: 'measured',
          quantity: 1,
          family: '18_doors_cased_openings',
          label: 'Door Hardware Sets',
          specification: hardwareSpec,
        });
      }
    }

    // 2. Family 16: Interior Casing Trim
    if (isWindow) {
      const windowTrimMode = ap.windowInteriorTrim ?? 'picture_frame';
      if (windowTrimMode === 'picture_frame') {
        const winCasingCode = 'floor.trim.casing.window.lf';
        const winCasingLf = 2 * (ap.width + ap.height);
        rows.push({
          workspaceId,
          elementId: ap.id,
          entityType: 'opening',
          wallId: ap.wallId,
          shellId,
          physicalId: `aperture:${ap.id}:interior_casing`,
          assemblyId: 'trim:casing:window',
          code: winCasingCode,
          categoryId: resolveCategoryId('16_interior_trim_baseboard', winCasingCode),
          unit: 'LF',
          basis: `4-side picture-frame perimeter: 2 × (${ap.width.toFixed(4)}' + ${ap.height.toFixed(4)}')`,
          source,
          status: 'measured',
          quantity: winCasingLf,
          family: '16_interior_trim_baseboard',
          label: 'Interior Window Casing',
          specification: 'Interior Window Casing',
        });
      } else if (windowTrimMode === 'stool_apron') {
        const winCasingCode = 'floor.trim.casing.window.lf';
        const winCasingLf = ap.width + 2 * ap.height;
        rows.push({
          workspaceId,
          elementId: ap.id,
          entityType: 'opening',
          wallId: ap.wallId,
          shellId,
          physicalId: `aperture:${ap.id}:interior_casing`,
          assemblyId: 'trim:casing:window',
          code: winCasingCode,
          categoryId: resolveCategoryId('16_interior_trim_baseboard', winCasingCode),
          unit: 'LF',
          basis: `3-side casing (head + 2 jambs): ${ap.width.toFixed(4)}' + 2 × ${ap.height.toFixed(4)}'`,
          source,
          status: 'measured',
          quantity: winCasingLf,
          family: '16_interior_trim_baseboard',
          label: 'Interior Window Casing',
          specification: 'Interior Window Casing',
        });

        const winStoolCode = 'floor.trim.stool.window.lf';
        rows.push({
          workspaceId,
          elementId: ap.id,
          entityType: 'opening',
          wallId: ap.wallId,
          shellId,
          physicalId: `aperture:${ap.id}:window_stool`,
          assemblyId: 'trim:stool:window',
          code: winStoolCode,
          categoryId: resolveCategoryId('16_interior_trim_baseboard', winStoolCode),
          unit: 'LF',
          basis: `nominal net opening width: ${ap.width.toFixed(4)}'`,
          source,
          status: 'measured',
          quantity: ap.width,
          family: '16_interior_trim_baseboard',
          label: 'Interior Window Stool',
          specification: 'Interior Window Stool',
        });

        const winApronCode = 'floor.trim.apron.window.lf';
        rows.push({
          workspaceId,
          elementId: ap.id,
          entityType: 'opening',
          wallId: ap.wallId,
          shellId,
          physicalId: `aperture:${ap.id}:window_apron`,
          assemblyId: 'trim:apron:window',
          code: winApronCode,
          categoryId: resolveCategoryId('16_interior_trim_baseboard', winApronCode),
          unit: 'LF',
          basis: `nominal net opening width: ${ap.width.toFixed(4)}'`,
          source,
          status: 'measured',
          quantity: ap.width,
          family: '16_interior_trim_baseboard',
          label: 'Interior Window Apron',
          specification: 'Interior Window Apron',
        });
      }
      // windowTrimMode === 'none': omit all interior window casing, stool, and apron quantities (no drywall return inferred)
    } else {
      const defaultSides = ap.type === 'door_garage' ? 0 : isExterior ? 1 : 2;
      const sides = ap.casingSides ?? defaultSides;
      if (sides > 0) {
        const doorCasingCode = 'floor.trim.casing.door.lf';
        const doorCasingLf = sides * (2 * ap.height + ap.width);
        rows.push({
          workspaceId,
          elementId: ap.id,
          entityType: 'opening',
          wallId: ap.wallId,
          shellId,
          physicalId: `aperture:${ap.id}:interior_casing`,
          assemblyId: 'trim:casing:door',
          code: doorCasingCode,
          categoryId: resolveCategoryId('16_interior_trim_baseboard', doorCasingCode),
          unit: 'LF',
          basis: `${sides} cased side(s) × (2 × ${ap.height.toFixed(4)}' + ${ap.width.toFixed(4)}') on ${isExterior ? 'exterior' : 'interior'} wall`,
          source,
          status: 'measured',
          quantity: doorCasingLf,
          family: '16_interior_trim_baseboard',
          label: 'Interior Door & Opening Casing',
          specification: 'Interior Door/Opening Casing Trim',
        });
      }
    }

    // 3. Family 19: Exterior Opening Trim (Strictly Exterior-Hosted Openings Only)
    if (isExterior) {
      const trimKey = ap.exteriorTrim ?? 'fin';
      const trimSpec = EXTERIOR_TRIM_LABELS[trimKey] ?? EXTERIOR_TRIM_LABELS.fin;
      const extTrimCode = `floor.opening.exterior_trim.${trimKey}.lf`;
      const extTrimLf = isWindow ? 2 * (ap.width + ap.height) : 2 * ap.height + ap.width;
      rows.push({
        workspaceId,
        elementId: ap.id,
        entityType: 'opening',
        wallId: ap.wallId,
        shellId,
        physicalId: `aperture:${ap.id}:exterior_trim`,
        assemblyId: `exterior_trim:${trimKey}`,
        code: extTrimCode,
        categoryId: resolveCategoryId('19_exterior_opening_trim', extTrimCode),
        unit: 'LF',
        basis: isWindow
          ? `exterior perimeter 2 × (${ap.width.toFixed(4)}' + ${ap.height.toFixed(4)}')`
          : `exterior head + 2 jambs (2 × ${ap.height.toFixed(4)}' + ${ap.width.toFixed(4)}')`,
        source,
        status: 'measured',
        quantity: extTrimLf,
        family: '19_exterior_opening_trim',
        label: 'Exterior Opening Trim',
        specification: trimSpec,
      });
    }

    // 4. Family 05: Structural Opening Headers (Exterior, Load-Bearing & Garage Separation Walls Only)
    if (requiresStructuralHeader) {
      const headerSpecKey: FloorOpeningHeaderSpec = ap.headerSpec ?? '2ply_2x8';
      const headerDef = HEADER_SPEC_DEFS[headerSpecKey] ?? HEADER_SPEC_DEFS['2ply_2x8'];
      const spanLf = ap.width + HEADER_BEARING_ALLOWANCE_FT;
      const headerLf = headerDef.plyCount * spanLf;
      rows.push({
        workspaceId,
        elementId: ap.id,
        entityType: 'opening',
        wallId: ap.wallId,
        shellId,
        physicalId: `aperture:${ap.id}:header`,
        assemblyId: `header:${headerSpecKey}`,
        code: headerDef.code,
        categoryId: resolveCategoryId('05_opening_headers', headerDef.code),
        unit: 'LF',
        basis:
          headerSpecKey === 'span_only'
            ? `1 span × (${ap.width.toFixed(4)}' rough opening + 0.25' jack-stud bearing; ply/depth unspecified in C.1E)`
            : `${headerDef.plyCount} plies × (${ap.width.toFixed(4)}' rough opening + 0.25' jack-stud bearing)`,
        source,
        status: 'measured',
        quantity: headerLf,
        family: '05_opening_headers',
        label: 'Opening Headers',
        specification: headerDef.specification,
      });
    }
  }

  return rows;
}
