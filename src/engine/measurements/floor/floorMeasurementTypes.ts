import type { QuantityContribution, QuantityUnit } from '../measurementTypes';
import type { FloorExteriorShell } from '../floorShell';
import type { FloorCategoryId } from './floorCategoryRegistry';

export type FloorMaterialFamily =
  | '01_floor_subfloor'
  | '02_floor_framing'
  | '03_exterior_wall_framing'
  | '04_interior_wall_framing'
  | '05_opening_headers'
  | '05_structural_beams_columns'
  | '06_exterior_sheathing'
  | '07_housewrap'
  | '08_exterior_cladding'
  | '09_cavity_insulation'
  | '10_acoustic_insulation'
  | '11_floor_cavity_insulation'
  | '12_interior_wall_drywall'
  | '13_ceiling_drywall'
  | '14_paint_coatings'
  | '15_finish_flooring'
  | '15b_wet_room_tile'
  | '16_interior_trim_baseboard'
  | '17_windows'
  | '18_doors_cased_openings'
  | '19_exterior_opening_trim'
  | '20_stairs_railings'
  | '21_electrical_lighting'
  | '22_plumbing_fixtures'
  | '23_hvac_mechanical';

export type FloorEntityType = 'shell' | 'wall' | 'gable' | 'room' | 'node' | 'opening' | 'fixture';

export interface FloorExcludedItem {
  family: FloorMaterialFamily;
  code: string;
  label: string;
  reason: string;
  shellId?: string;
}

export type FloorQuantityContribution = QuantityContribution & {
  family: FloorMaterialFamily;
  categoryId: FloorCategoryId;
  entityType: FloorEntityType;
  /** Owning connected-component Floor Assembly ID (shell.id), when applicable. */
  shellId?: string;
  /** Owning Room ID for room-facing wall finishes (e.g. Family 12 per-room drywall face). */
  roomId?: string;
  /** Host Wall ID for wall-hosted openings (Families 05, 16 casing, 17, 18, 19). */
  wallId?: string;
  /** For node-level corner/junction studs, the incident wall IDs that share this node. */
  incidentWallIds?: string[];
  label: string;
  specification: string;
  /** Optional additive breakdown for grouped stud provenance (field + end/corner + trimmers/kings). */
  studBreakdown?: { field: number; endCorner: number; opening: number };
  /** True for non-additive informational or rule-based equivalents (e.g., spray foam BF) per UWS-MEA-07. */
  informational?: true;
};

export interface FloorQuantityGroup {
  key: string;
  family: FloorMaterialFamily;
  categoryId: FloorCategoryId;
  code: string;
  label: string;
  specification: string;
  unit: QuantityUnit;
  quantity: number;
  informational: boolean;
  sourceElementIds: string[];
  studBreakdown?: { field: number; endCorner: number; opening: number };
}

export type FloorQuantityScope =
  | { kind: 'level' }
  | { kind: 'assembly'; shellId: string }
  | {
      kind: 'selection';
      label: string;
      selectedWallIds: string[];
      selectedRoomIds: string[];
      selectedNodeIds: string[];
      selectedElementIds: string[];
      owningShellIds: string[];
      includeOwningShellPlatform: boolean;
    };

export interface FloorMeasurementResult {
  workspaceId: string;
  rows: FloorQuantityContribution[];
  measuredGroups: FloorQuantityGroup[];
  informationalGroups: FloorQuantityGroup[];
  unquantifiedRows: Extract<FloorQuantityContribution, { status: 'unquantified' }>[];
  excludedItems: FloorExcludedItem[];
  shell: FloorExteriorShell;
  shells: FloorExteriorShell[];
}
