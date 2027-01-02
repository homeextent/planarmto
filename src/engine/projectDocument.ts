import type { FoundationAssemblyRecord, FoundationPreset } from './measurements/foundationAssemblyModel';
import type { ElevationAssemblyRecord, ElevationEntity } from './measurements/elevationModel';
import { validateElevationAssemblies, validateElevationEntities } from './measurements/elevationModel';
import type { ExteriorEnvelopeAuthorityPolicy } from './models/exteriorEnvelopeAuthority';
import { validateExteriorEnvelopeAuthority } from './models/exteriorEnvelopeAuthority';
import type { ProjectTakeoffReportingConfig } from './models/takeoffReporting';
import { validateTakeoffReporting } from './models/takeoffReporting';
import { PROJECT_CHARACTER_BUDGET, UNDERLAY_CHARACTER_BUDGET } from './projectBudget';
import type { FloorplanState, ProjectSettings } from '../types';
import { validateFoundationTopology } from './measurements/foundationTopology';
import { validateCommittedRoofTopology } from './measurements/roofMeasurements';
import { validateSiteTopology } from './measurements/site/siteMeasurements';
import type { RoofEntity, FoundationEntity, SiteEntity } from './measurements/measurementTypes';
import { validateSpecialistEntities } from './measurements/measurementTypes';
import type { SpecialistEntity, ScopeAssignment } from './measurements/measurementTypes';
export type { ScopeAssignment } from './measurements/measurementTypes';

/** Canonical persisted model; the existing CAD engine remains a level adapter. */
export type WorkspaceType = 'floor' | 'roof' | 'foundation' | 'site' | 'elevation';
export type WorkspaceGeometry = Omit<FloorplanState, 'activeProjectId' | 'activeProjectName' | 'settings'>;
export type ScopeKind = 'roof' | 'foundation' | 'site';
export interface EstimatingWorkspace {
  id: string;
  name: string;
  type: WorkspaceType;
  geometry: WorkspaceGeometry;
  measurements: SpecialistEntity[];
  foundationAssemblies?: FoundationAssemblyRecord[];
  elevationAssemblies?: ElevationAssemblyRecord[];
  elevationEntities?: ElevationEntity[];
}
export interface ProjectDocument {
  schemaVersion: 3;
  activeProjectId: string | null;
  activeProjectName: string;
  settings: ProjectSettings;
  activeWorkspaceId: string;
  workspaces: EstimatingWorkspace[];
  foundationPresets?: FoundationPreset[];
  scope: { mode: 'explicit'; assignments: Record<ScopeKind, ScopeAssignment> };
  exteriorEnvelopeAuthority?: ExteriorEnvelopeAuthorityPolicy;
  takeoffReporting?: ProjectTakeoffReportingConfig;
}

const geometryKeys = ['nodes', 'walls', 'apertures', 'stamps', 'rooms', 'decks', 'hardscapes'] as const;
const workspaceTypes = ['floor', 'roof', 'foundation', 'site', 'elevation'] as const;
const scopeKinds = ['roof', 'foundation', 'site'] as const;
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const nonempty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error('Invalid project: ' + message);
}
function clone<T>(value: T): T { return structuredClone(value); }

function validateSettings(value: unknown): asserts value is ProjectSettings {
  requireValue(record(value), 'settings missing');
  const enums = {
    unitSystem: ['imperial', 'metric'], theme: ['dark', 'light', 'blueprint'],
    calculationMode: ['interior_finish', 'exterior_framing'],
    wallJustification: ['interior_face', 'centerline', 'exterior_face'],
  };
  for (const [key, values] of Object.entries(enums))
    requireValue(values.includes(value[key] as string), 'invalid setting ' + key);
  for (const key of ['defaultWallHeight','defaultCeilingHeight','defaultWallThickness','slabThicknessInches',
    'roofPitchScale','roofOverhangInches','gridSnapSize','angleSnapIncrement','wasteFactorPercentage',
    'overheadPercentage','profitPercentage','projectContingencyPercentage','projectManagementPercentage'])
    requireValue(finite(value[key]), 'invalid setting ' + key);
  requireValue(value.studSpacingInches === 16 || value.studSpacingInches === 24, 'invalid stud spacing');
  for (const key of ['orthoMode','showDimensions','showRoomLabels','showMepIcons'])
    requireValue(typeof value[key] === 'boolean', 'invalid setting ' + key);
  for (const key of ['costRates','companyBranding','categoryInclusions','itemInclusions'])
    requireValue(value[key] === undefined || record(value[key]), 'invalid setting ' + key);
}
function validateIdentity(value: Record<string, unknown>) {
  requireValue(value.activeProjectId === null || nonempty(value.activeProjectId), 'invalid project ID');
  requireValue(nonempty(value.activeProjectName), 'invalid project name');
  validateSettings(value.settings);
}
/** Structural boundary validation, not a CAD geometry repair or engineering validator. */
function validateGeometry(value: unknown): asserts value is WorkspaceGeometry {
  requireValue(record(value), 'geometry missing');
  for (const key of [...geometryKeys, 'annotations'] as const) {
    const list = value[key];
    if (key === 'annotations' && list === undefined) continue;
    requireValue(Array.isArray(list), 'missing geometry array ' + key);
    const ids = new Set<string>();
    for (const item of list) {
      requireValue(record(item) && nonempty(item.id), 'invalid entity in ' + key);
      requireValue(!ids.has(item.id), 'duplicate entity ID in ' + key);
      ids.add(item.id);
    }
  }
  const nodes = value.nodes as FloorplanState['nodes'];
  for (const n of nodes) requireValue(finite(n.x) && finite(n.y), 'invalid node coordinates');
  const nodeIds = new Set(nodes.map(n => n.id));
  const walls = value.walls as FloorplanState['walls'];
  for (const w of walls) requireValue(nodeIds.has(w.startNodeId) && nodeIds.has(w.endNodeId)
    && finite(w.height) && finite(w.thickness), 'invalid wall references or dimensions');
  const wallIds = new Set(walls.map(w => w.id));
  const validWindowInteriorTrims = ['picture_frame', 'stool_apron', 'none'];
  for (const a of value.apertures as FloorplanState['apertures']) {
    requireValue(wallIds.has(a.wallId) && finite(a.offset) && finite(a.width) && finite(a.height), 'invalid aperture');
    if (a.windowInteriorTrim !== undefined) {
      requireValue(validWindowInteriorTrims.includes(a.windowInteriorTrim as string), 'invalid window interior trim');
    }
  }
  const validTileUnderlayments = ['none', 'ditra_uncoupling', 'ditra_heat'];
  for (const r of value.rooms as FloorplanState['rooms']) {
    requireValue(Array.isArray(r.nodeIds) && r.nodeIds.every(id => nodeIds.has(id))
      && Array.isArray(r.wallIds) && r.wallIds.every(id => wallIds.has(id))
      && Array.isArray(r.points) && r.points.every(p => record(p) && finite(p.x) && finite(p.y))
      && finite(r.area) && finite(r.perimeter), 'invalid room geometry');
    if (r.tileUnderlaymentMode !== undefined) {
      requireValue(validTileUnderlayments.includes(r.tileUnderlaymentMode as string), 'invalid room tile underlayment mode');
    }
    if (r.heatedFloorCoveragePct !== undefined) {
      requireValue(
        finite(r.heatedFloorCoveragePct) && r.heatedFloorCoveragePct >= 1 && r.heatedFloorCoveragePct <= 100,
        'invalid heated floor coverage percentage'
      );
    }
    if (r.heatedFloorDedicated240v !== undefined) {
      requireValue(typeof r.heatedFloorDedicated240v === 'boolean', 'invalid heated floor 240V flag');
    }
  }
  const validShowerModes = ['prefab', 'custom_tiled'];
  const validShowerPanTypes = ['custom_tiled', 'prefab_pan'];
  const validShowerDrainTypes = ['kerdi_square', 'kerdi_line', 'none'];
  const validShowerCurbTypes = ['curbed', 'barrier_free'];
  const validShowerWaterproofing = ['kerdi_sheet', 'liquid_applied', 'none'];
  const validShowerGlassTypes = ['none', 'fixed_panel', 'door_inline', 'corner_90'];
  const validShowerBenchTypes = ['none', 'built_in_kerdi', 'folding_teak'];
  for (const st of value.stamps as FloorplanState['stamps']) {
    if (st.showerMode !== undefined) {
      requireValue(validShowerModes.includes(st.showerMode as string), 'invalid shower mode');
    }
    if (st.showerWidth !== undefined) {
      requireValue(finite(st.showerWidth) && st.showerWidth > 0, 'invalid shower width');
    }
    if (st.showerDepth !== undefined) {
      requireValue(finite(st.showerDepth) && st.showerDepth > 0, 'invalid shower depth');
    }
    if (st.showerWallCount !== undefined) {
      requireValue(st.showerWallCount === 2 || st.showerWallCount === 3, 'invalid shower wall count');
    }
    if (st.showerTileHeight !== undefined) {
      requireValue(finite(st.showerTileHeight) && st.showerTileHeight > 0, 'invalid shower tile height');
    }
    if (st.showerTileCeiling !== undefined) {
      requireValue(typeof st.showerTileCeiling === 'boolean', 'invalid shower tile ceiling flag');
    }
    if (st.showerPanType !== undefined) {
      requireValue(validShowerPanTypes.includes(st.showerPanType as string), 'invalid shower pan type');
    }
    if (st.showerDrainType !== undefined) {
      requireValue(validShowerDrainTypes.includes(st.showerDrainType as string), 'invalid shower drain type');
    }
    if (st.showerCurbType !== undefined) {
      requireValue(validShowerCurbTypes.includes(st.showerCurbType as string), 'invalid shower curb type');
    }
    if (st.showerWaterproofing !== undefined) {
      requireValue(validShowerWaterproofing.includes(st.showerWaterproofing as string), 'invalid shower waterproofing type');
    }
    if (st.showerIncludeTileEdge !== undefined) {
      requireValue(typeof st.showerIncludeTileEdge === 'boolean', 'invalid shower tile edge flag');
    }
    if (st.showerGlassType !== undefined) {
      requireValue(validShowerGlassTypes.includes(st.showerGlassType as string), 'invalid shower glass type');
    }
    if (st.showerGlassHeight !== undefined) {
      requireValue(finite(st.showerGlassHeight) && st.showerGlassHeight > 0, 'invalid shower glass height');
    }
    if (st.showerNicheCount !== undefined) {
      requireValue(
        finite(st.showerNicheCount) && Number.isInteger(st.showerNicheCount) && st.showerNicheCount >= 0,
        'invalid shower niche count'
      );
    }
    if (st.showerCornerShelfCount !== undefined) {
      requireValue(
        finite(st.showerCornerShelfCount) && Number.isInteger(st.showerCornerShelfCount) && st.showerCornerShelfCount >= 0,
        'invalid shower corner shelf count'
      );
    }
    if (st.showerBenchType !== undefined) {
      requireValue(validShowerBenchTypes.includes(st.showerBenchType as string), 'invalid shower bench type');
    }
  }
  if (value.underlay !== undefined) {
    const u = value.underlay;
    requireValue(record(u) && (nonempty(u.src) || nonempty(u.url))
      && finite(u.worldX) && finite(u.worldY) && finite(u.feetPerPixel) && u.feetPerPixel > 0
      && finite(u.opacity) && u.opacity >= 0 && u.opacity <= 1
      && typeof u.isVisible === 'boolean' && typeof u.isLocked === 'boolean', 'invalid blueprint');
    if (u.pdfSource !== undefined) {
      const p = u.pdfSource;
      requireValue(record(p) && nonempty(p.filename) && finite(p.page) && Number.isInteger(p.page) && p.page > 0
        && finite(p.width) && p.width > 0 && finite(p.height) && p.height > 0, 'invalid PDF source');
      if (p.sourceDocumentId !== undefined) requireValue(nonempty(p.sourceDocumentId), 'invalid PDF source document ID');
      if (p.pageWidthPoints !== undefined || p.pageHeightPoints !== undefined) {
        requireValue(finite(p.pageWidthPoints) && p.pageWidthPoints > 0 && finite(p.pageHeightPoints) && p.pageHeightPoints > 0, 'invalid PDF page dimensions');
      }
      if (p.rotation !== undefined) {
        requireValue(p.rotation === 0 || p.rotation === 90 || p.rotation === 180 || p.rotation === 270, 'invalid PDF page rotation');
      }
      if (p.userUnit !== undefined) requireValue(finite(p.userUnit) && p.userUnit > 0, 'invalid PDF user unit');
      if (p.renderScale !== undefined) requireValue(finite(p.renderScale) && p.renderScale > 0, 'invalid PDF render scale');
      if (p.downsampleRatio !== undefined) requireValue(finite(p.downsampleRatio) && p.downsampleRatio > 0 && p.downsampleRatio <= 1, 'invalid PDF downsample ratio');
      if (p.pdfTransform !== undefined) {
        requireValue(Array.isArray(p.pdfTransform) && p.pdfTransform.length === 6 && p.pdfTransform.every(finite), 'invalid PDF transform');
      }
    }
    if (u.photoSource !== undefined) {
      requireValue(u.pdfSource === undefined, 'underlay cannot have both PDF and photo source');
      const ps = u.photoSource;
      requireValue(
        record(ps) &&
          nonempty(ps.filename) &&
          finite(ps.originalWidth) &&
          ps.originalWidth > 0 &&
          finite(ps.originalHeight) &&
          ps.originalHeight > 0 &&
          finite(ps.width) &&
          ps.width > 0 &&
          finite(ps.height) &&
          ps.height > 0 &&
          typeof ps.rectified === 'boolean' &&
          nonempty(ps.mime),
        'invalid photo source'
      );
      if (ps.downsampleRatio !== undefined) {
        requireValue(
          finite(ps.downsampleRatio) && ps.downsampleRatio > 0 && ps.downsampleRatio <= 1,
          'invalid photo downsample ratio'
        );
      }
      if (ps.rectification !== undefined) {
        const r = ps.rectification;
        requireValue(
          record(r) &&
            finite(r.referenceWidthFeet) &&
            r.referenceWidthFeet > 0 &&
            finite(r.referenceHeightFeet) &&
            r.referenceHeightFeet > 0 &&
            typeof r.cropped === 'boolean',
          'invalid photo rectification metadata'
        );
        if (r.referencePresetLabel !== undefined) {
          requireValue(nonempty(r.referencePresetLabel), 'invalid photo reference preset label');
        }
      }
    }
    if (u.calibration !== undefined) {
      const c = u.calibration;
      requireValue(record(c), 'invalid underlay calibration');
      const validStatuses = ['uncalibrated', 'preset_unverified', 'verified'];
      const validMethods = [
        'none',
        'preset',
        'custom_scale',
        'photo_rectification',
        'preset_confirmed',
        'two_point',
      ];
      requireValue(validStatuses.includes(c.status as string), 'invalid calibration status');
      requireValue(validMethods.includes(c.method as string), 'invalid calibration method');
      if (c.status === 'uncalibrated') requireValue(c.method === 'none', 'uncalibrated status requires none method');
      if (c.status === 'preset_unverified') {
        if (c.method === 'photo_rectification') {
          requireValue(u.photoSource !== undefined, 'photo_rectification calibration requires photo source');
        } else {
          requireValue(
            (c.method === 'preset' || c.method === 'custom_scale') &&
              finite(c.worldFeetPerPaperInch) &&
              c.worldFeetPerPaperInch > 0,
            'proposed calibration requires scale factor'
          );
        }
      }
      if (c.status === 'verified') {
        requireValue(c.method === 'two_point' || c.method === 'preset_confirmed', 'verified calibration requires two_point or preset_confirmed method');
        if (c.method === 'preset_confirmed') {
          requireValue(finite(c.worldFeetPerPaperInch) && c.worldFeetPerPaperInch > 0, 'confirmed preset requires scale factor');
        }
      }
      if (c.presetId !== undefined) requireValue(nonempty(c.presetId), 'invalid calibration preset ID');
      if (c.scaleLabel !== undefined) requireValue(nonempty(c.scaleLabel), 'invalid calibration scale label');
      if (c.worldFeetPerPaperInch !== undefined) requireValue(finite(c.worldFeetPerPaperInch) && c.worldFeetPerPaperInch > 0, 'invalid calibration scale factor');
      if (c.verifiedAt !== undefined) requireValue(finite(c.verifiedAt) && c.verifiedAt > 0, 'invalid calibration verification timestamp');
      if (c.referenceDistanceFeet !== undefined) requireValue(finite(c.referenceDistanceFeet) && c.referenceDistanceFeet > 0, 'invalid calibration reference distance');
      if (c.measuredDistanceFeet !== undefined) requireValue(finite(c.measuredDistanceFeet) && c.measuredDistanceFeet > 0, 'invalid calibration measured distance');
      if (c.discrepancyRatio !== undefined) requireValue(finite(c.discrepancyRatio) && c.discrepancyRatio >= 0, 'invalid calibration discrepancy ratio');
      if (c.mixedScaleAdvisory !== undefined) requireValue(typeof c.mixedScaleAdvisory === 'boolean', 'invalid mixed scale advisory');
    }
  }
  if (value.floorGables !== undefined) {
    requireValue(Array.isArray(value.floorGables), 'invalid floor gables list');
    const gableIds = new Set<string>();
    const validSheathing = ['osb_7_16', 'osb_1_2', 'plywood_1_2', 'plywood_5_8', 'integrated_wrb_sheathing', 'integrated_wrb_insulated_sheathing', 'none'];
    const validWrb = ['separate_housewrap', 'integrated', 'none'];
    const validCladding = ['vinyl_siding', 'vinyl_board_batten', 'brick_veneer', 'fiber_cement', 'stucco', 'none'];
    for (const g of value.floorGables) {
      requireValue(record(g) && nonempty(g.id), 'invalid floor gable');
      requireValue(!gableIds.has(g.id), 'duplicate floor gable ID');
      gableIds.add(g.id);
      if (g.label !== undefined) requireValue(typeof g.label === 'string', 'invalid floor gable label');
      requireValue(Array.isArray(g.wallIds) && g.wallIds.length > 0, 'floor gable requires wall references');
      const seenWalls = new Set<string>();
      for (const wid of g.wallIds) {
        requireValue(nonempty(wid), 'invalid floor gable wall reference');
        requireValue(!seenWalls.has(wid), 'duplicate floor gable wall reference');
        seenWalls.add(wid);
      }
      requireValue(finite(g.pitchRise) && g.pitchRise > 0, 'invalid floor gable pitch');
      if (g.spanOverrideFt !== undefined) {
        requireValue(finite(g.spanOverrideFt) && g.spanOverrideFt > 0, 'invalid floor gable span override');
      }
      if (g.startOffsetFt !== undefined) {
        requireValue(finite(g.startOffsetFt) && g.startOffsetFt >= 0, 'invalid floor gable start offset');
      }
      if (g.anchorStart !== undefined) {
        requireValue(record(g.anchorStart) && finite(g.anchorStart.x) && finite(g.anchorStart.y), 'invalid floor gable anchor start');
      }
      if (g.anchorDirection !== undefined) {
        requireValue(record(g.anchorDirection) && finite(g.anchorDirection.x) && finite(g.anchorDirection.y), 'invalid floor gable anchor direction');
      }
      if (g.excluded !== undefined) {
        requireValue(typeof g.excluded === 'boolean', 'invalid floor gable excluded flag');
      }
      if (g.openings !== undefined) {
        requireValue(Array.isArray(g.openings), 'invalid floor gable openings');
        const openingIds = new Set<string>();
        for (const op of g.openings) {
          requireValue(record(op) && nonempty(op.id), 'invalid floor gable opening');
          requireValue(!openingIds.has(op.id), 'duplicate floor gable opening ID');
          openingIds.add(op.id);
          if (op.label !== undefined) requireValue(typeof op.label === 'string', 'invalid floor gable opening label');
          const hasCustom = op.customAreaSf !== undefined;
          const hasRect = op.widthFt !== undefined || op.heightFt !== undefined;
          requireValue(hasCustom !== hasRect, 'floor gable opening must specify either rectangular dimensions or custom area');
          if (hasCustom) {
            requireValue(finite(op.customAreaSf) && op.customAreaSf > 0, 'invalid floor gable opening custom area');
          } else {
            requireValue(finite(op.widthFt) && op.widthFt > 0 && finite(op.heightFt) && op.heightFt > 0, 'invalid floor gable opening dimensions');
          }
        }
      }
      if (g.envelopeOverride !== undefined) {
        requireValue(record(g.envelopeOverride), 'invalid floor gable envelope override');
        const ov = g.envelopeOverride;
        if (ov.sheathing !== undefined) requireValue(validSheathing.includes(ov.sheathing as string), 'invalid floor gable sheathing');
        if (ov.wrb !== undefined) requireValue(validWrb.includes(ov.wrb as string), 'invalid floor gable wrb');
        if (ov.cladding !== undefined) requireValue(validCladding.includes(ov.cladding as string), 'invalid floor gable cladding');
        if (ov.sheathingProduct !== undefined) requireValue(typeof ov.sheathingProduct === 'string', 'invalid floor gable sheathing product');
        if (ov.wrbProduct !== undefined) requireValue(typeof ov.wrbProduct === 'string', 'invalid floor gable wrb product');
        if (ov.claddingProduct !== undefined) requireValue(typeof ov.claddingProduct === 'string', 'invalid floor gable cladding product');
      }
    }
  }
  if (value.floorPlatform !== undefined) {
    validateFloorPlatformAdditiveFields(value.floorPlatform);
  }
  if (value.floorPlatformAssemblies !== undefined) {
    requireValue(Array.isArray(value.floorPlatformAssemblies), 'invalid floor platform assemblies');
    for (const asm of value.floorPlatformAssemblies) {
      if (record(asm) && asm.platform !== undefined) {
        validateFloorPlatformAdditiveFields(asm.platform);
      }
    }
  }
}

function validateFloorPlatformAdditiveFields(platform: unknown): void {
  requireValue(record(platform), 'invalid floor platform');
  if (platform.bearingLinesAuto !== undefined) {
    requireValue(typeof platform.bearingLinesAuto === 'boolean', 'invalid floor platform bearingLinesAuto');
  }
  if (platform.intermediateBearingLines !== undefined) {
    requireValue(
      typeof platform.intermediateBearingLines === 'number' &&
        Number.isSafeInteger(platform.intermediateBearingLines) &&
        platform.intermediateBearingLines >= 0 &&
        platform.intermediateBearingLines <= 6,
      'invalid floor platform intermediateBearingLines'
    );
  }
  if (platform.bearingBeamSpec !== undefined) {
    const validBeamSpecs = [
      'none',
      '3ply_2x10_spf',
      '3ply_2x12_spf',
      '2ply_lvl',
      '3ply_lvl',
      'w8_steel',
      'glulam',
    ];
    requireValue(
      typeof platform.bearingBeamSpec === 'string' && validBeamSpecs.includes(platform.bearingBeamSpec),
      'invalid floor platform bearingBeamSpec'
    );
  }
  if (platform.bearingBeamPlacement !== undefined) {
    requireValue(
      platform.bearingBeamPlacement === 'drop' || platform.bearingBeamPlacement === 'flush',
      'invalid floor platform bearingBeamPlacement'
    );
  }
  if (platform.engineeredMemberLengthFt !== undefined) {
    requireValue(
      typeof platform.engineeredMemberLengthFt === 'number' &&
        Number.isFinite(platform.engineeredMemberLengthFt) &&
        platform.engineeredMemberLengthFt > 0 &&
        platform.engineeredMemberLengthFt <= 120,
      'invalid floor platform engineeredMemberLengthFt'
    );
  }
  if (platform.engineeredConfirmedPieceCount !== undefined) {
    requireValue(
      typeof platform.engineeredConfirmedPieceCount === 'number' &&
        Number.isSafeInteger(platform.engineeredConfirmedPieceCount) &&
        platform.engineeredConfirmedPieceCount >= 1 &&
        platform.engineeredConfirmedPieceCount <= 10000,
      'invalid floor platform engineeredConfirmedPieceCount'
    );
  }
}
function validateDocument(value: unknown): asserts value is ProjectDocument {
  requireValue(record(value) && value.schemaVersion === 3, 'unsupported schema version');
  validateIdentity(value);
  requireValue(Array.isArray(value.workspaces) && value.workspaces.length > 0, 'at least one workspace required');
  const ids = new Map<string, WorkspaceType>();
  const presetInput = value.foundationPresets;
  if (presetInput !== undefined) requireValue(Array.isArray(presetInput), 'invalid foundation presets');
  for (const w of value.workspaces) {
    requireValue(record(w) && nonempty(w.id) && nonempty(w.name)
      && workspaceTypes.includes(w.type as WorkspaceType), 'invalid workspace');
    requireValue(!ids.has(w.id), 'duplicate workspace ID');
    ids.set(w.id, w.type as WorkspaceType);
    validateGeometry(w.geometry);
    validateSpecialistEntities(w.type as string, w.measurements);
    if(w.type==='roof')validateCommittedRoofTopology(w.measurements as RoofEntity[]);
    if(w.type==='foundation')validateFoundationTopology(w.measurements as FoundationEntity[]);
    if(w.type==='site')validateSiteTopology(w.measurements as SiteEntity[]);
    if (w.foundationAssemblies !== undefined) {
      requireValue(w.type === 'foundation' && Array.isArray(w.foundationAssemblies), 'only foundation workspaces own assembly records');
    }
    if (w.elevationAssemblies !== undefined) {
      requireValue(w.type === 'elevation', 'only elevation workspaces own elevation assembly records');
      validateElevationAssemblies(w.elevationAssemblies);
    }
    if (w.elevationEntities !== undefined) {
      requireValue(w.type === 'elevation', 'only elevation workspaces own elevation entities');
      validateElevationEntities(w.elevationEntities, (w.elevationAssemblies ?? []) as ElevationAssemblyRecord[]);
    }
    if (w.type === 'elevation') {
      const g = w.geometry as WorkspaceGeometry;
      requireValue(
        geometryKeys.every((k) => g[k].length === 0)
          && g.floorPlatform === undefined
          && g.floorPlatformAssemblies === undefined
          && g.floorGables === undefined,
        'elevation workspace cannot contain floor construction geometry'
      );
    }
    requireValue(!('measurements' in w.geometry), 'specialist entities must be workspace-owned');
    requireValue(!('settings' in w.geometry) && !('activeProjectId' in w.geometry)
      && !('activeProjectName' in w.geometry), 'workspace contains project-owned fields');
  }
  const hasFoundationAssemblies =
    presetInput !== undefined ||
    (value.workspaces as EstimatingWorkspace[]).some((w) => w.foundationAssemblies !== undefined);
  if (hasFoundationAssemblies) {
    requireValue(JSON.stringify(value).length <= PROJECT_CHARACTER_BUDGET, 'assembly project exceeds storage character budget');
    for (const workspace of value.workspaces as EstimatingWorkspace[])
      requireValue((workspace.geometry.underlay?.src?.length ?? 0) <= UNDERLAY_CHARACTER_BUDGET, 'assembly project underlay exceeds storage character budget');
  }
  requireValue(nonempty(value.activeWorkspaceId) && ids.has(value.activeWorkspaceId), 'invalid active workspace');
  const scope = value.scope;
  requireValue(record(scope), 'scope policy missing');
  requireValue(scope.mode === 'explicit' && record(scope.assignments), 'invalid scope policy');
  for (const kind of scopeKinds) {
    const a = scope.assignments[kind];
    requireValue(record(a), 'missing scope assignment ' + kind);
    if (a.status === 'assigned') {
      requireValue(Array.isArray(a.workspaceIds) && a.workspaceIds.length > 0
        && new Set(a.workspaceIds).size === a.workspaceIds.length
        && a.workspaceIds.every(id => typeof id === 'string' && ids.get(id) === kind), 'invalid scope owner ' + kind);
    } else {
      requireValue((a.status === 'unquantified' || (a.status === 'excluded' && nonempty(a.reason)))
        && !('workspaceIds' in a), 'invalid scope status ' + kind);
    }
  }
  if (value.exteriorEnvelopeAuthority !== undefined) {
    validateExteriorEnvelopeAuthority(value.exteriorEnvelopeAuthority);
  }
  if (value.takeoffReporting !== undefined) {
    validateTakeoffReporting(value.takeoffReporting);
  }
}
function geometryOf(state: FloorplanState): WorkspaceGeometry {
  const { activeProjectId, activeProjectName, settings, ...geometry } = state;
  return clone(geometry);
}
/** Only explicit v2 previews migrate, without interpreting generic specialist geometry. */
export function readProjectDocument(value: unknown): ProjectDocument {
  requireValue(record(value), 'expected object');
  if (value.schemaVersion === 2 && record(value.scope) && value.scope.mode === 'explicit') {
    requireValue(Array.isArray(value.workspaces) && record(value.scope.assignments), 'invalid v2 preview');
    const next = clone(value);
    const workspaces = (next.workspaces as unknown[]).map(w => {
      requireValue(record(w), 'invalid workspace');
      validateGeometry(w.geometry);
      const geometry = w.geometry;
      if(w.type !== 'floor') requireValue(geometryKeys.every(k=>geometry[k].length===0), 'v2 specialist drafting requires manual recreation; export original record');
      requireValue(!('measurements' in w), 'unexpected specialist data in v2 preview');
      return {...w, measurements: []};
    });
    const assignments: Record<string, unknown> = {};
    for(const kind of scopeKinds) {
      const a=value.scope.assignments[kind];
      requireValue(record(a),'invalid v2 scope');
      requireValue(a.status==='measured'||!('workspaceIds' in a),'invalid v2 scope owners');
      requireValue(a.status==='unquantified'||a.status==='excluded'||a.status==='measured','invalid v2 scope status');
      assignments[kind]=a.status==='measured'?{status:'assigned',workspaceIds:a.workspaceIds}:a.status==='excluded'?{status:'unquantified'}:{status:'unquantified'};
    }
    const migrated={...next,schemaVersion:3,workspaces,scope:{mode:'explicit',assignments}};
    validateDocument(migrated); return migrated;
  }
  requireValue(value.schemaVersion === 3, 'unsupported schema; historical projects are retired. Export the original record for retention.');
  validateDocument(value);
  return clone(value);
}
/** New projects use explicit scope, with no implied measured quantities. */
export function createProjectDocument(blank: FloorplanState, workspaceId: string): ProjectDocument {
  validateGeometry(blank);
  requireValue(geometryKeys.every(key => blank[key].length === 0)
    && !(blank.annotations?.length) && !blank.underlay, 'new project must be blank');
  const document: ProjectDocument = {
    schemaVersion: 3, activeProjectId: blank.activeProjectId, activeProjectName: blank.activeProjectName,
    settings: clone(blank.settings), activeWorkspaceId: workspaceId,
    workspaces: [{ id: workspaceId, name: 'Level 1', type: 'floor', geometry: geometryOf(blank), measurements: [] }],
    scope: { mode: 'explicit', assignments: {
      roof: { status: 'unquantified' }, foundation: { status: 'unquantified' }, site: { status: 'unquantified' },
    } },
  };
  validateDocument(document);
  return document;
}
/** Detached compatibility view, not a second authoritative state. */
export function workspaceFloorplan(document: ProjectDocument, workspaceId = document.activeWorkspaceId): FloorplanState {
  const w = document.workspaces.find(w => w.id === workspaceId);
  requireValue(w, 'workspace not found');
  return { ...clone(w.geometry), activeProjectId: document.activeProjectId,
    activeProjectName: document.activeProjectName, settings: clone(document.settings) };
}
/** Explicit workspace target prevents accidentally committing an edit to the selected level. */
export function replaceWorkspaceGeometry(document: ProjectDocument, workspaceId: string, state: FloorplanState): ProjectDocument {
  requireValue(document.workspaces.some(w => w.id === workspaceId), 'workspace not found');
  requireValue(state.activeProjectId === document.activeProjectId && state.activeProjectName === document.activeProjectName,
    'workspace edit belongs to a different project');
  const next = { ...document, workspaces: document.workspaces.map(w =>
    w.id === workspaceId ? { ...w, geometry: geometryOf(state) } : w) };
  validateDocument(next);
  return next;
}
export function serializeProjectDocument(document: ProjectDocument): string {
  validateDocument(document);
  return JSON.stringify(document);
}
export function deserializeProjectDocument(json: string): ProjectDocument {
  return readProjectDocument(JSON.parse(json));
}

/** Internal React adapter. CAD callers must treat collections as immutable, just as in the
 * original single-canvas state. Detached public adapter remains available for external callers. */
export function workspaceRenderView(document: ProjectDocument): FloorplanState {
  const w = document.workspaces.find(w => w.id === document.activeWorkspaceId);
  requireValue(w, 'workspace not found');
  return { ...w.geometry, activeProjectId: document.activeProjectId,
    activeProjectName: document.activeProjectName, settings: document.settings };
}

/** Trusted immutable CAD updates: retain references for untouched collections and workspaces.
 * Full structural validation remains mandatory at import, committed edit and storage boundaries. */
export function commitWorkspaceRenderView(document: ProjectDocument, workspaceId: string,
    state: FloorplanState, validate = true): ProjectDocument {
  requireValue(document.activeWorkspaceId === workspaceId, 'inactive workspace edit');
  requireValue(state.activeProjectId === document.activeProjectId && state.activeProjectName === document.activeProjectName,
    'workspace edit belongs to a different project');
  const { activeProjectId, activeProjectName, settings, ...geometry } = state;
  if (validate) { validateGeometry(geometry); validateSettings(settings); }
  return { ...document, settings, workspaces: document.workspaces.map(w =>
    w.id === workspaceId ? { ...w, geometry } : w) };
}
