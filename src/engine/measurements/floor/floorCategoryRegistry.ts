import type { QuantityUnit } from '../measurementTypes';
import type { FloorMaterialFamily, FloorQuantityGroup } from './floorMeasurementTypes';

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
  | 'wall_cavity_insulation'
  | 'interior_wall_drywall'
  | 'ceiling_drywall_strapping'
  | 'finish_flooring'
  | 'paint_coatings'
  | 'interior_trim_baseboard'
  | 'windows_doors'
  | 'stairs_railings'
  | 'electrical_lighting'
  | 'plumbing_fixtures';

export interface FloorCategoryDefinition {
  id: FloorCategoryId;
  label: string;
  section: FloorCategorySection;
  order: number;
  families: FloorMaterialFamily[];
  codePrefixes?: string[];
}

/**
 * Single authoritative declarative category registry for C.1E Floor material quantities.
 * Covers active families (FLR-01..FLR-04C) and reserves ordered slots for FLR-05..FLR-07
 * so future stages emit QuantityContributions with zero custom accordion wiring.
 */
export const FLOOR_CATEGORY_REGISTRY: readonly FloorCategoryDefinition[] = [
  // Structural Floor
  {
    id: 'floor_subfloor',
    label: 'Floor Subfloor',
    section: 'structural_floor',
    order: 10,
    families: ['01_floor_subfloor'],
    codePrefixes: ['floor.platform.subfloor.'],
  },
  {
    id: 'floor_joists',
    label: 'Floor Joists',
    section: 'structural_floor',
    order: 20,
    families: ['02_floor_framing'],
    codePrefixes: ['floor.platform.joists.'],
  },
  {
    id: 'floor_rim_board',
    label: 'Rim Board / Band Joist',
    section: 'structural_floor',
    order: 30,
    families: ['02_floor_framing'],
    codePrefixes: ['floor.platform.rim_board.'],
  },
  {
    id: 'floor_cavity_insulation',
    label: 'Floor Cavity Insulation',
    section: 'structural_floor',
    order: 40,
    families: ['11_floor_cavity_insulation'],
    codePrefixes: ['floor.platform.insulation.'],
  },

  // Wall Framing
  {
    id: 'exterior_wall_plates',
    label: 'Exterior Wall Plates',
    section: 'wall_framing',
    order: 50,
    families: ['03_exterior_wall_framing'],
    codePrefixes: ['floor.wall.plates.'],
  },
  {
    id: 'exterior_wall_studs',
    label: 'Exterior Wall Studs',
    section: 'wall_framing',
    order: 60,
    families: ['03_exterior_wall_framing'],
    codePrefixes: ['floor.wall.studs.'],
  },
  {
    id: 'interior_wall_plates',
    label: 'Interior Wall Plates',
    section: 'wall_framing',
    order: 70,
    families: ['04_interior_wall_framing'],
    codePrefixes: ['floor.wall.plates.'],
  },
  {
    id: 'interior_wall_studs',
    label: 'Interior Wall Studs',
    section: 'wall_framing',
    order: 80,
    families: ['04_interior_wall_framing'],
    codePrefixes: ['floor.wall.studs.'],
  },
  {
    id: 'structural_headers_beams',
    label: 'Headers, Beams & Columns',
    section: 'wall_framing',
    order: 90,
    families: [],
    codePrefixes: ['floor.structural.'],
  },

  // Exterior Envelope
  {
    id: 'exterior_wall_sheathing',
    label: 'Exterior Wall Sheathing',
    section: 'exterior_envelope',
    order: 100,
    families: ['06_exterior_sheathing'],
    codePrefixes: ['floor.wall.exterior.sheathing.'],
  },
  {
    id: 'exterior_housewrap',
    label: 'Weather Barrier (WRB)',
    section: 'exterior_envelope',
    order: 110,
    families: ['07_housewrap'],
    codePrefixes: ['floor.wall.exterior.housewrap.'],
  },
  {
    id: 'exterior_cladding',
    label: 'Exterior Cladding',
    section: 'exterior_envelope',
    order: 120,
    families: ['08_exterior_cladding'],
    codePrefixes: ['floor.wall.cladding.'],
  },

  // Insulation
  {
    id: 'wall_cavity_insulation',
    label: 'Wall Cavity Insulation',
    section: 'insulation',
    order: 130,
    families: ['09_cavity_insulation', '10_acoustic_insulation'],
    codePrefixes: ['floor.wall.insulation.'],
  },

  // Interior Finishes
  {
    id: 'interior_wall_drywall',
    label: 'Interior Wall Drywall',
    section: 'interior_finishes',
    order: 140,
    families: ['12_interior_wall_drywall'],
    codePrefixes: ['floor.wall.drywall.'],
  },
  {
    id: 'ceiling_drywall_strapping',
    label: 'Ceiling Drywall & Strapping',
    section: 'interior_finishes',
    order: 150,
    families: ['13_ceiling_drywall'],
    codePrefixes: ['floor.ceiling.'],
  },
  {
    id: 'finish_flooring',
    label: 'Finish Flooring',
    section: 'interior_finishes',
    order: 160,
    families: ['15_finish_flooring'],
    codePrefixes: ['floor.finish.flooring.'],
  },
  {
    id: 'paint_coatings',
    label: 'Paint & Coatings',
    section: 'interior_finishes',
    order: 170,
    families: ['14_paint_coatings'],
    codePrefixes: ['floor.finish.paint.'],
  },
  {
    id: 'interior_trim_baseboard',
    label: 'Interior Trim & Baseboard',
    section: 'interior_finishes',
    order: 180,
    families: ['16_interior_trim_baseboard'],
    codePrefixes: ['floor.trim.'],
  },

  // Schedules (FLR-06 / FLR-07)
  {
    id: 'windows_doors',
    label: 'Windows & Doors',
    section: 'schedules',
    order: 190,
    families: [],
    codePrefixes: ['floor.opening.'],
  },
  {
    id: 'stairs_railings',
    label: 'Stairs & Railings',
    section: 'schedules',
    order: 200,
    families: [],
    codePrefixes: ['floor.stair.'],
  },
  {
    id: 'electrical_lighting',
    label: 'Electrical & Lighting',
    section: 'schedules',
    order: 210,
    families: [],
    codePrefixes: ['floor.mep.electrical.'],
  },
  {
    id: 'plumbing_fixtures',
    label: 'Plumbing Fixtures',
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
 * Never sums incompatible units (EA, LF, SF, BF, CY) together.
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
