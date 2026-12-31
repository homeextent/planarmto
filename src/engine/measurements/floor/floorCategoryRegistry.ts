import type { QuantityUnit } from '../measurementTypes';
import type { FloorMaterialFamily, FloorQuantityGroup } from './floorMeasurementTypes';

export type FloorMasterTradeId =
  | 'framing_lumber'
  | 'exterior_envelope'
  | 'insulation'
  | 'drywall_ceilings'
  | 'interior_finishes'
  | 'doors_windows'
  | 'electrical_lighting'
  | 'plumbing'
  | 'hvac_mechanical';

export interface FloorMasterTradeAccent {
  borderLeft: string;
  headerBg: string;
  headerHoverBg: string;
  titleText: string;
  badgeBg: string;
  badgeText: string;
  chevronText: string;
}

export interface FloorMasterTradeDefinition {
  id: FloorMasterTradeId;
  label: string;
  order: number;
  accent: FloorMasterTradeAccent;
}

export const FLOOR_MASTER_TRADES: readonly FloorMasterTradeDefinition[] = [
  {
    id: 'framing_lumber',
    label: 'Framing & Lumber',
    order: 10,
    accent: {
      borderLeft: 'border-l-amber-400',
      headerBg: 'bg-amber-950/35',
      headerHoverBg: 'hover:bg-amber-950/55',
      titleText: 'text-amber-200',
      badgeBg: 'bg-amber-500/20',
      badgeText: 'text-amber-300',
      chevronText: 'text-amber-400',
    },
  },
  {
    id: 'exterior_envelope',
    label: 'Exterior Envelope & Siding',
    order: 20,
    accent: {
      borderLeft: 'border-l-sky-400',
      headerBg: 'bg-sky-950/35',
      headerHoverBg: 'hover:bg-sky-950/55',
      titleText: 'text-sky-200',
      badgeBg: 'bg-sky-500/20',
      badgeText: 'text-sky-300',
      chevronText: 'text-sky-400',
    },
  },
  {
    id: 'insulation',
    label: 'Insulation',
    order: 30,
    accent: {
      borderLeft: 'border-l-rose-400',
      headerBg: 'bg-rose-950/35',
      headerHoverBg: 'hover:bg-rose-950/55',
      titleText: 'text-rose-200',
      badgeBg: 'bg-rose-500/20',
      badgeText: 'text-rose-300',
      chevronText: 'text-rose-400',
    },
  },
  {
    id: 'drywall_ceilings',
    label: 'Drywall & Ceilings',
    order: 40,
    accent: {
      borderLeft: 'border-l-indigo-400',
      headerBg: 'bg-indigo-950/35',
      headerHoverBg: 'hover:bg-indigo-950/55',
      titleText: 'text-indigo-200',
      badgeBg: 'bg-indigo-500/20',
      badgeText: 'text-indigo-300',
      chevronText: 'text-indigo-400',
    },
  },
  {
    id: 'interior_finishes',
    label: 'Interior Finishes & Trim',
    order: 50,
    accent: {
      borderLeft: 'border-l-emerald-400',
      headerBg: 'bg-emerald-950/35',
      headerHoverBg: 'hover:bg-emerald-950/55',
      titleText: 'text-emerald-200',
      badgeBg: 'bg-emerald-500/20',
      badgeText: 'text-emerald-300',
      chevronText: 'text-emerald-400',
    },
  },
  {
    id: 'doors_windows',
    label: 'Doors & Windows',
    order: 60,
    accent: {
      borderLeft: 'border-l-cyan-400',
      headerBg: 'bg-cyan-950/35',
      headerHoverBg: 'hover:bg-cyan-950/55',
      titleText: 'text-cyan-200',
      badgeBg: 'bg-cyan-500/20',
      badgeText: 'text-cyan-300',
      chevronText: 'text-cyan-400',
    },
  },
  {
    id: 'electrical_lighting',
    label: 'Electrical & Lighting',
    order: 70,
    accent: {
      borderLeft: 'border-l-yellow-400',
      headerBg: 'bg-yellow-950/35',
      headerHoverBg: 'hover:bg-yellow-950/55',
      titleText: 'text-yellow-200',
      badgeBg: 'bg-yellow-500/20',
      badgeText: 'text-yellow-300',
      chevronText: 'text-yellow-400',
    },
  },
  {
    id: 'plumbing',
    label: 'Plumbing',
    order: 80,
    accent: {
      borderLeft: 'border-l-blue-400',
      headerBg: 'bg-blue-950/35',
      headerHoverBg: 'hover:bg-blue-950/55',
      titleText: 'text-blue-200',
      badgeBg: 'bg-blue-500/20',
      badgeText: 'text-blue-300',
      chevronText: 'text-blue-400',
    },
  },
  {
    id: 'hvac_mechanical',
    label: 'HVAC & Mechanical',
    order: 85,
    accent: {
      borderLeft: 'border-l-orange-400',
      headerBg: 'bg-orange-950/35',
      headerHoverBg: 'hover:bg-orange-950/55',
      titleText: 'text-orange-200',
      badgeBg: 'bg-orange-500/20',
      badgeText: 'text-orange-300',
      chevronText: 'text-orange-400',
    },
  },
] as const;

export type FloorCategorySection =
  | 'structural_floor'
  | 'wall_framing'
  | 'exterior_envelope'
  | 'insulation'
  | 'interior_finishes'
  | 'schedules';

export type FloorCategoryId =
  | 'floor_subfloor'
  | 'floor_joists'
  | 'floor_rim_board'
  | 'floor_cavity_insulation'
  | 'exterior_wall_plates'
  | 'exterior_wall_studs'
  | 'interior_wall_plates'
  | 'interior_wall_studs'
  | 'structural_headers_beams'
  | 'exterior_wall_sheathing'
  | 'exterior_housewrap'
  | 'exterior_cladding'
  | 'exterior_opening_trim'
  | 'wall_cavity_insulation'
  | 'interior_wall_drywall'
  | 'ceiling_drywall_strapping'
  | 'finish_flooring'
  | 'wet_room_tile'
  | 'paint_coatings'
  | 'interior_trim_baseboard'
  | 'window_schedule'
  | 'door_schedule'
  | 'door_hardware'
  | 'stairs_railings'
  | 'electrical_switches'
  | 'electrical_outlets'
  | 'electrical_lighting'
  | 'electrical_panels_safety'
  | 'plumbing_fixtures'
  | 'hvac_mechanical';

export interface FloorCategoryDefinition {
  id: FloorCategoryId;
  label: string;
  masterTradeId: FloorMasterTradeId;
  section: FloorCategorySection;
  order: number;
  families: FloorMaterialFamily[];
  codePrefixes?: string[];
}

/**
 * Single authoritative declarative category registry for C.1E Floor material quantities.
 * Organized into two levels (Master Trade -> Category) so FLR-06 and FLR-07 plug in with zero UI wiring.
 */
export const FLOOR_CATEGORY_REGISTRY: readonly FloorCategoryDefinition[] = [
  // Framing & Lumber
  {
    id: 'floor_subfloor',
    label: 'Floor Subfloor',
    masterTradeId: 'framing_lumber',
    section: 'structural_floor',
    order: 10,
    families: ['01_floor_subfloor'],
    codePrefixes: ['floor.platform.subfloor.'],
  },
  {
    id: 'floor_joists',
    label: 'Floor Joists',
    masterTradeId: 'framing_lumber',
    section: 'structural_floor',
    order: 20,
    families: ['02_floor_framing'],
    codePrefixes: ['floor.platform.joists.'],
  },
  {
    id: 'floor_rim_board',
    label: 'Rim Board / Band Joist',
    masterTradeId: 'framing_lumber',
    section: 'structural_floor',
    order: 30,
    families: ['02_floor_framing'],
    codePrefixes: ['floor.platform.rim_board.'],
  },
  {
    id: 'exterior_wall_plates',
    label: 'Exterior Wall Plates',
    masterTradeId: 'framing_lumber',
    section: 'wall_framing',
    order: 50,
    families: ['03_exterior_wall_framing'],
    codePrefixes: ['floor.wall.plates.'],
  },
  {
    id: 'exterior_wall_studs',
    label: 'Exterior Wall Studs',
    masterTradeId: 'framing_lumber',
    section: 'wall_framing',
    order: 60,
    families: ['03_exterior_wall_framing'],
    codePrefixes: ['floor.wall.studs.'],
  },
  {
    id: 'interior_wall_plates',
    label: 'Interior Wall Plates',
    masterTradeId: 'framing_lumber',
    section: 'wall_framing',
    order: 70,
    families: ['04_interior_wall_framing'],
    codePrefixes: ['floor.wall.plates.'],
  },
  {
    id: 'interior_wall_studs',
    label: 'Interior Wall Studs',
    masterTradeId: 'framing_lumber',
    section: 'wall_framing',
    order: 80,
    families: ['04_interior_wall_framing'],
    codePrefixes: ['floor.wall.studs.'],
  },
  {
    id: 'structural_headers_beams',
    label: 'Headers, Beams & Columns',
    masterTradeId: 'framing_lumber',
    section: 'wall_framing',
    order: 90,
    families: ['05_opening_headers', '05_structural_beams_columns'],
    codePrefixes: ['floor.structural.'],
  },
  {
    id: 'stairs_railings',
    label: 'Stairs & Railings',
    masterTradeId: 'framing_lumber',
    section: 'schedules',
    order: 95,
    families: ['20_stairs_railings'],
    codePrefixes: ['floor.stair.'],
  },

  // Exterior Envelope & Siding
  {
    id: 'exterior_wall_sheathing',
    label: 'Exterior Sheathing',
    masterTradeId: 'exterior_envelope',
    section: 'exterior_envelope',
    order: 100,
    families: ['06_exterior_sheathing'],
    codePrefixes: [
      'floor.wall.exterior.sheathing.',
      'floor.platform.rim_envelope.sheathing.',
      'floor.gable.envelope.sheathing.',
    ],
  },
  {
    id: 'exterior_housewrap',
    label: 'Weather Barrier (WRB)',
    masterTradeId: 'exterior_envelope',
    section: 'exterior_envelope',
    order: 110,
    families: ['07_housewrap'],
    codePrefixes: [
      'floor.wall.exterior.housewrap.',
      'floor.platform.rim_envelope.housewrap.',
      'floor.gable.envelope.housewrap.',
    ],
  },
  {
    id: 'exterior_cladding',
    label: 'Exterior Cladding',
    masterTradeId: 'exterior_envelope',
    section: 'exterior_envelope',
    order: 120,
    families: ['08_exterior_cladding'],
    codePrefixes: [
      'floor.wall.cladding.',
      'floor.platform.rim_envelope.cladding.',
      'floor.gable.envelope.cladding.',
    ],
  },
  {
    id: 'exterior_opening_trim',
    label: 'Exterior Opening Trim',
    masterTradeId: 'exterior_envelope',
    section: 'exterior_envelope',
    order: 122,
    families: ['19_exterior_opening_trim'],
    codePrefixes: ['floor.opening.exterior_trim.'],
  },

  // Insulation
  {
    id: 'floor_cavity_insulation',
    label: 'Floor Cavity Insulation',
    masterTradeId: 'insulation',
    section: 'insulation',
    order: 125,
    families: ['11_floor_cavity_insulation'],
    codePrefixes: ['floor.platform.insulation.'],
  },
  {
    id: 'wall_cavity_insulation',
    label: 'Wall Cavity Insulation',
    masterTradeId: 'insulation',
    section: 'insulation',
    order: 130,
    families: ['09_cavity_insulation', '10_acoustic_insulation'],
    codePrefixes: ['floor.wall.insulation.'],
  },

  // Drywall & Ceilings
  {
    id: 'interior_wall_drywall',
    label: 'Interior Wall Drywall',
    masterTradeId: 'drywall_ceilings',
    section: 'interior_finishes',
    order: 140,
    families: ['12_interior_wall_drywall'],
    codePrefixes: ['floor.wall.drywall.'],
  },
  {
    id: 'ceiling_drywall_strapping',
    label: 'Ceiling Drywall & Strapping',
    masterTradeId: 'drywall_ceilings',
    section: 'interior_finishes',
    order: 150,
    families: ['13_ceiling_drywall'],
    codePrefixes: ['floor.ceiling.'],
  },

  // Interior Finishes & Trim
  {
    id: 'finish_flooring',
    label: 'Finish Flooring',
    masterTradeId: 'interior_finishes',
    section: 'interior_finishes',
    order: 160,
    families: ['15_finish_flooring'],
    codePrefixes: ['floor.finish.flooring.'],
  },
  {
    id: 'wet_room_tile',
    label: 'Wet-Room & Tile Package',
    masterTradeId: 'interior_finishes',
    section: 'interior_finishes',
    order: 165,
    families: ['15b_wet_room_tile'],
    codePrefixes: ['floor.wetroom.'],
  },
  {
    id: 'paint_coatings',
    label: 'Paint & Coatings',
    masterTradeId: 'interior_finishes',
    section: 'interior_finishes',
    order: 170,
    families: ['14_paint_coatings'],
    codePrefixes: ['floor.finish.paint.'],
  },
  {
    id: 'interior_trim_baseboard',
    label: 'Interior Trim & Baseboard',
    masterTradeId: 'interior_finishes',
    section: 'interior_finishes',
    order: 180,
    families: ['16_interior_trim_baseboard'],
    codePrefixes: ['floor.trim.'],
  },

  // Doors & Windows Schedules (FLR-06)
  {
    id: 'window_schedule',
    label: 'Window Schedule',
    masterTradeId: 'doors_windows',
    section: 'schedules',
    order: 190,
    families: ['17_windows'],
    codePrefixes: ['floor.opening.window.'],
  },
  {
    id: 'door_schedule',
    label: 'Door & Cased Opening Schedule',
    masterTradeId: 'doors_windows',
    section: 'schedules',
    order: 195,
    families: ['18_doors_cased_openings'],
    codePrefixes: ['floor.opening.door.'],
  },
  {
    id: 'door_hardware',
    label: 'Door Hardware Sets',
    masterTradeId: 'doors_windows',
    section: 'schedules',
    order: 198,
    families: ['18_doors_cased_openings'],
    codePrefixes: ['floor.opening.hardware.'],
  },
  // Electrical & Lighting Schedules (FLR-07 — 4 unit-safe EA sub-categories)
  {
    id: 'electrical_switches',
    label: 'Switches & Controls',
    masterTradeId: 'electrical_lighting',
    section: 'schedules',
    order: 205,
    families: ['21_electrical_lighting'],
    codePrefixes: ['floor.mep.electrical.switch_', 'floor.mep.electrical.radiant_'],
  },
  {
    id: 'electrical_outlets',
    label: 'Outlets & Power',
    masterTradeId: 'electrical_lighting',
    section: 'schedules',
    order: 208,
    families: ['21_electrical_lighting'],
    codePrefixes: ['floor.mep.electrical.outlet_', 'floor.mep.electrical.heated_floor_'],
  },
  {
    id: 'electrical_lighting',
    label: 'Lighting & Ventilation',
    masterTradeId: 'electrical_lighting',
    section: 'schedules',
    order: 210,
    families: ['21_electrical_lighting'],
    codePrefixes: ['floor.mep.electrical.light_', 'floor.mep.electrical.fan_'],
  },
  {
    id: 'electrical_panels_safety',
    label: 'Panels & Life Safety',
    masterTradeId: 'electrical_lighting',
    section: 'schedules',
    order: 215,
    families: ['21_electrical_lighting'],
    codePrefixes: ['floor.mep.electrical.panel.', 'floor.mep.electrical.alarm_'],
  },
  {
    id: 'plumbing_fixtures',
    label: 'Plumbing Fixtures',
    masterTradeId: 'plumbing',
    section: 'schedules',
    order: 220,
    families: ['22_plumbing_fixtures'],
    codePrefixes: ['floor.mep.plumbing.'],
  },
  {
    id: 'hvac_mechanical',
    label: 'HVAC & Mechanical Equipment',
    masterTradeId: 'hvac_mechanical',
    section: 'schedules',
    order: 230,
    families: ['23_hvac_mechanical'],
    codePrefixes: ['floor.mep.hvac.'],
  },
] as const;

const CATEGORY_MAP = new Map<FloorCategoryId, FloorCategoryDefinition>(
  FLOOR_CATEGORY_REGISTRY.map((def) => [def.id, def])
);

export function getCategoryDefinition(id: FloorCategoryId): FloorCategoryDefinition {
  return CATEGORY_MAP.get(id) ?? FLOOR_CATEGORY_REGISTRY[0];
}

export function resolveCategoryId(family: FloorMaterialFamily, code: string): FloorCategoryId {
  for (const def of FLOOR_CATEGORY_REGISTRY) {
    const familyMatch = def.families.length === 0 || def.families.includes(family);
    const prefixMatch = !def.codePrefixes || def.codePrefixes.some((p) => code.startsWith(p));
    if (familyMatch && prefixMatch) {
      return def.id;
    }
  }
  return 'floor_subfloor';
}

const UNIT_DISPLAY_ORDER: Record<QuantityUnit, number> = {
  EA: 0,
  LF: 1,
  SF: 2,
  BF: 3,
  CY: 4,
  SQ: 5,
};

/**
 * Computes strictly unit-safe subtotals for a category accordion header.
 * Never sums incompatible units (EA, LF, SF, BF, CY, SQ) together.
 */
export function aggregateCategorySubtotals(
  groups: FloorQuantityGroup[]
): Array<{ unit: QuantityUnit; total: number }> {
  const byUnit = new Map<QuantityUnit, number>();
  for (const g of groups) {
    byUnit.set(g.unit, (byUnit.get(g.unit) ?? 0) + g.quantity);
  }
  return Array.from(byUnit.entries())
    .map(([unit, total]) => ({ unit, total }))
    .sort((a, b) => (UNIT_DISPLAY_ORDER[a.unit] ?? 99) - (UNIT_DISPLAY_ORDER[b.unit] ?? 99));
}
