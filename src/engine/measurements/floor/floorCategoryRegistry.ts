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
  | 'plumbing';

export interface FloorMasterTradeDefinition {
  id: FloorMasterTradeId;
  label: string;
  order: number;
}

export const FLOOR_MASTER_TRADES: readonly FloorMasterTradeDefinition[] = [
  { id: 'framing_lumber', label: 'Framing & Lumber', order: 10 },
  { id: 'exterior_envelope', label: 'Exterior Envelope & Siding', order: 20 },
  { id: 'insulation', label: 'Insulation', order: 30 },
  { id: 'drywall_ceilings', label: 'Drywall & Ceilings', order: 40 },
  { id: 'interior_finishes', label: 'Interior Finishes & Trim', order: 50 },
  { id: 'doors_windows', label: 'Doors & Windows', order: 60 },
  { id: 'electrical_lighting', label: 'Electrical & Lighting', order: 70 },
  { id: 'plumbing', label: 'Plumbing', order: 80 },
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
  | 'paint_coatings'
  | 'interior_trim_baseboard'
  | 'window_schedule'
  | 'door_schedule'
  | 'door_hardware'
  | 'stairs_railings'
  | 'electrical_lighting'
  | 'plumbing_fixtures';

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
    families: ['05_opening_headers'],
    codePrefixes: ['floor.structural.'],
  },
  {
    id: 'stairs_railings',
    label: 'Stairs & Railings',
    masterTradeId: 'framing_lumber',
    section: 'schedules',
    order: 95,
    families: [],
    codePrefixes: ['floor.stair.'],
  },

  // Exterior Envelope & Siding
  {
    id: 'exterior_wall_sheathing',
    label: 'Exterior Wall Sheathing',
    masterTradeId: 'exterior_envelope',
    section: 'exterior_envelope',
    order: 100,
    families: ['06_exterior_sheathing'],
    codePrefixes: ['floor.wall.exterior.sheathing.'],
  },
  {
    id: 'exterior_housewrap',
    label: 'Weather Barrier (WRB)',
    masterTradeId: 'exterior_envelope',
    section: 'exterior_envelope',
    order: 110,
    families: ['07_housewrap'],
    codePrefixes: ['floor.wall.exterior.housewrap.'],
  },
  {
    id: 'exterior_cladding',
    label: 'Exterior Cladding',
    masterTradeId: 'exterior_envelope',
    section: 'exterior_envelope',
    order: 120,
    families: ['08_exterior_cladding'],
    codePrefixes: ['floor.wall.cladding.'],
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
  {
    id: 'electrical_lighting',
    label: 'Electrical & Lighting',
    masterTradeId: 'electrical_lighting',
    section: 'schedules',
    order: 210,
    families: [],
    codePrefixes: ['floor.mep.electrical.'],
  },
  {
    id: 'plumbing_fixtures',
    label: 'Plumbing Fixtures',
    masterTradeId: 'plumbing',
    section: 'schedules',
    order: 220,
    families: [],
    codePrefixes: ['floor.mep.plumbing.'],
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
