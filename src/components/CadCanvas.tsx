import {foundationPierStyle, foundationStroke} from './foundationComponentStyle';
import {
  DraftingModifierController,
  DraftingSnapEngine,
  DraftSessionController,
  getHudOverrideLabel,
  resolveDraftDimension,
  resolveRigidDragDelta,
  type DraftSessionAction,
  type DraftingSnapResult,
  type ResolvedDraftModifiers,
} from './cad';
import {
  createFoundationGeometryProvider,
  isFoundationDrawingTool,
  isFoundationPointTool,
  resolveFoundationPrimitive,
} from './foundation/foundationCanvasAdapter';
import { isCmuWallMaterial } from '../engine/measurements/foundationMaterialCatalogue';
import { resolveCustomShowerParams } from '../engine/measurements/floor/fixtureMeasurements';
import {
  createRoofGeometryProvider,
  isRoofDrawingTool,
  resolveRoofPrimitive,
} from './roof/roofCanvasAdapter';
import {
  createSiteGeometryProvider,
  isSiteDeckEdgeTool,
  isSiteDrawingTool,
  isSiteLinearTool,
  isSitePointTool,
  resolveSitePrimitive,
} from './site/siteCanvasAdapter';
import {
  hitTestSiteDeckEdge,
  hitTestSiteEntity,
  hitTestSiteHandle,
  renderSiteWorkspace,
  siteWindowSelection,
  type SiteHandleDragPreview,
  type SiteHandleTarget,
  type SiteMovePreview,
} from './site/siteCanvasRenderer';
import {
  expandSiteMovingIds,
  isSiteAreaTool,
  moveSiteLineVertex,
  moveSiteRegionVertex,
  nextDeckEdgePurpose,
  setSiteDeckEdgePurpose,
  translateSiteEntities,
  type SiteDeckEdgeClickMode,
  type SiteLinearTool,
  type SiteRegionTool,
} from '../engine/measurements/site/siteController';
import type { SiteCountPurpose } from '../engine/measurements/site/siteMeasurements';
import {
  commitPolygonRoofAssembly,
  commitRectangularRoofAssembly,
  commitRoofOpening,
  commitRoofPlane,
  commitRoofSurface,
  DEFAULT_ROOF_DRAFT_OPTIONS,
  type RoofDraftOptions,
} from './roof/roofDirectController';
import {
  offsetWallSegmentByReference,
  resolveFoundationMovingIds,
  translateFoundationEntities,
  type FoundationDraftOptions,
  type FoundationSpecialistTool,
} from '../engine/measurements/foundation/foundationGraphController';
import {roofWindowSelection} from '../engine/measurements/roofSelection';
import { v4 as uuidv4 } from 'uuid';
import {foundationWindowSelection} from '../engine/measurements/foundationSelection';
import {foundationArea,foundationPoints,foundationFootprint,foundationDetailOutlines,computeFoundationWallMiterPolygons} from '../engine/measurements/foundationDrafting';
import {
  getSiteLinePoints,
  type RoofEntity,
  type FoundationEntity,
  type SiteEntity,
  type SpecialistEntity,
} from '../engine/measurements/measurementTypes';
import { validateRoofTopology } from '../engine/measurements/roofMeasurements';
import { parseDimension, exactEndpoint, exactRectangleCorner, rectanglePoints, orthoPoint } from '../engine/precisionDrafting';
import { hitTestAnnotations, layoutAnnotationPill } from '../engine/annotationGeometry';
import {
  applyUnderlayCalibration,
  confirmPresetUnderlayCalibration,
  buildCalibrationProposal,
  clickTapeMeasure,
  COMMITTED_GEOMETRY_CALIBRATION_WARNING,
  computeTapeMeasureMetrics,
  createIdleTapeMeasure,
  createUnderlayCalibrationContext,
  escapeTapeMeasure,
  evaluateCalibrationProposal,
  formatTapeDistance,
  isCalibrationProposalCurrent,
  moveTapeMeasure,
  type CalibrationReviewProposal,
  type TapeMeasureEndpoint,
  type TapeMeasureState,
} from '../engine/tapeMeasure';
import {
  evaluatePresetVerificationDiscrepancy,
  getUnderlayCalibrationDisplay,
} from '../engine/pdfScaleCalibration';
import {
  roofPoints,
  boundaryAt,
  moveRoofVertex,
  segmentDistance,
  isRoofVertexEditable,
  resolveRoofMovingIds,
  translateRoofEntities,
} from '../engine/measurements/roofEditing';
import { flipRoofAssemblyEnd, inspectRoofEndFlip } from '../engine/measurements/roofEndFlip';
import { ENDPOINT_CAPTURE_PX, ENDPOINT_RELEASE_PX, ObjectSnapTracking, type TrackingAxis, type TrackingReference } from '../engine/objectSnapTracking';
import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import {
  FloorplanState,
  ActiveTool,
  SelectionState,
  CadNode,
  CadWall,
  DEFAULT_EXTERIOR_ENVELOPE,
  Aperture,
  CadStamp,
  StampType,
  CadAnnotation,
  RoomPolygon,
  DeckArea,
  HardscapeArea,
  WallPreset,
  FloorLayerVisibility,
} from '../types';
import {
  Point2D,
  distance,
  snapPointToGrid,
  snapAngle,
  projectPointOntoSegment,
  getWallGeometry,
  getApertureGeometry,
  detectRoomFaces,
  calculatePolygonCentroid,
  isPointInPolygon,
  convertInputToCenterlineNodes,
  offsetWallSegmentByJustification,
  offsetOpenWallChainByJustification,
  convertPolygonToCenterlineNodes,
  getNetInteriorPolygon,
  calculateSignedPolygonArea,
  getWallThickness,
  calculateMultiCornerSnap,
  mergeCoincidentNodes,
  deduplicateWalls,
  partitionCrossingWalls,
  computeDeckLedger,
  classifyWalls,
  getCollinearExteriorWallRun,
} from '../engine/cadMath';
import {
  detectFloorExteriorShells,
  resolveShellPlatformSpec,
} from '../engine/measurements/floorShell';
import {
  FLOOR_PLATFORM_BEARING_BEAM_DEFS,
  computeFloorPlatformFraming,
} from '../engine/measurements/floor/platformMeasurements';
import {
  clipAxisLineToPolygon,
  type DimensionalJoistMaxStockFt,
} from '../engine/measurements/joistSpanRules';
import { isExteriorEnvelopeWall } from '../engine/measurements/floor/exteriorEnvelope';
import { computePartitionVisualEndpointOffsets } from './floor/floorWallVisuals';
import {
  computeFloorGableCanvasOverlays,
  reconcileFloorGablesAfterWallSplit,
  reconcileFloorGablesAfterWallTopology,
} from '../engine/measurements/floor/gableMeasurements';
import { getRoomCategory } from '../engine/roomCategories';
import { DEFAULT_WINDOW_WIDTH, DEFAULT_WINDOW_HEIGHT } from '../constants/stamps';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Grid,
  Magnet,
  Compass,
  RotateCw,
  Trash2,
  Pin,
  PinOff,
  Type,
  FileText,
} from 'lucide-react';

import { useProject } from '../context/ProjectContext';
import type { ElevationAssemblyRecord, ElevationEntity } from '../engine/measurements/elevationModel';
import {
  ELEVATION_EPS_COORD_FT,
  selectElevationEntitiesInMarquee,
  translateElevationEntities,
} from '../engine/measurements/elevationModel';
import type { ElevationDraftOptions } from './ElevationToolbar';
import {
  buildElevationRectPolygon,
  collectElevationTrackingReferences,
  commitElevationDivideLine,
  commitElevationLinear,
  commitElevationOpening,
  commitElevationSurface,
  getSelectedElevationIds,
  hitTestElevationEntities,
  isElevationDrawingTool,
  renderElevationWorkspaceOverlay,
  resolveElevationDragDelta,
  resolveElevationPlacementPoint,
  toggleElevationSelectionId,
  type ElevationMovePreview,
  type ElevationSnapResult,
} from './elevationCanvasHelpers';

interface CadCanvasProps {
  workspaceId?: string;
  isElevationWorkspace?: boolean;
  elevationAssemblies?: ElevationAssemblyRecord[];
  elevationEntities?: ElevationEntity[];
  elevationDraftOptions?: ElevationDraftOptions;
  hoveredElevationId?: string | null;
  locateBoundsRequest?: { minX: number; minY: number; maxX: number; maxY: number; token: number } | null;
  onElevationChange?: (
    nextAssemblies: ElevationAssemblyRecord[],
    nextEntities: ElevationEntity[],
    nextSelection?: SelectionState
  ) => void;
  workspaceHistoryRevision?: number;
  tapeReferenceRequest?: number;
  historyRevision: number;
  foundationEntities?: FoundationEntity[];
  foundationAreaMode?: 'rectangle' | 'polygon';
  foundationDraftOptions?: FoundationDraftOptions;
  onFoundationChange?: (entities: FoundationEntity[]) => boolean;
  onFoundationCommitWalls?: (
    segments: Array<{ start: Point2D; end: Point2D }>,
    sourceReference?: string
  ) => boolean;
  onFoundationCommitPerimeter?: (vertices: Point2D[], sourceReference: string) => boolean;
  onFoundationCommitSlab?: (polygon: readonly Point2D[], sourceReference?: string) => boolean;
  onFoundationCommitPad?: (polygon: readonly Point2D[]) => boolean;
  onFoundationCommitPier?: (point: Point2D) => boolean;
  onFoundationCommitSpecialist?: (
    tool: FoundationSpecialistTool,
    geometry: { start?: Point2D; end?: Point2D; polygon?: readonly Point2D[] }
  ) => boolean;
  siteEntities?: SiteEntity[];
  siteAreaMode?: 'rectangle' | 'polygon';
  siteCountPurpose?: SiteCountPurpose;
  siteDeckEdgeClickMode?: SiteDeckEdgeClickMode;
  identifiedSiteEdges?: readonly string[];
  onSiteChange?: (entities: SiteEntity[]) => boolean;
  onSiteCommitRegion?: (
    tool: SiteRegionTool,
    polygon: readonly Point2D[],
    sourceReference?: string
  ) => boolean;
  onSiteCommitLinear?: (
    tool: SiteLinearTool,
    points: readonly Point2D[],
    sourceReference?: string
  ) => boolean;
  onSiteCommitCount?: (point: Point2D, sourceReference?: string) => boolean;
  roofEntities?: RoofEntity[];
  identifiedRoofEdges?: readonly string[];
  identifiedRoofSegment?: { start: Point2D; end: Point2D; label?: string } | null;
  roofPlaneMode?: 'rectangle'|'polygon';
  roofDraftOptions?: RoofDraftOptions;
  onGeneratedRoof?: (entities:RoofEntity[])=>void;
  commitDraftPlacement?: (token:string,next:FloorplanState|SpecialistEntity[],replace?:boolean)=>boolean;
  onRoofChange?: (entities: RoofEntity[]) => boolean;
  state: FloorplanState;
  onChange: (newState: FloorplanState, pushHistory?: boolean, historicalSnapshot?: FloorplanState) => void;
  activeTool: ActiveTool;
  onToolChange: (tool: ActiveTool) => void;
  selection: SelectionState;
  onSelect: (selection: SelectionState) => void;
  onDeleteSelected: () => void;
  activeWallPreset: WallPreset;
  floorLayerVisibility?: FloorLayerVisibility;
  onFloorLayerVisibilityChange?: (layer: FloorLayerVisibility) => void;
  highlightedGableId?: string | null;
  maxDimensionalJoistStockFt?: DimensionalJoistMaxStockFt;
  onContextMenu?: (e: React.MouseEvent, worldPos: Point2D) => void;
}

const isElectricalLightingStamp = (type: StampType): boolean =>
  type.startsWith('switch_') ||
  type === 'electrical_panel' ||
  type.startsWith('outlet_') ||
  type.startsWith('light_') ||
  type.startsWith('fan_') ||
  type === 'alarm_smoke_co';

const isPlumbingStamp = (type: StampType): boolean =>
  type.startsWith('plumbing_');

const isHvacMechanicalStamp = (type: StampType): boolean =>
  type.startsWith('hvac_');

const isStampVisibleInLayer = (type: StampType, layer: FloorLayerVisibility): boolean => {
  if (layer === 'all') return true;
  if (layer === 'framing_finishes') {
    return !isElectricalLightingStamp(type) && !isPlumbingStamp(type) && !isHvacMechanicalStamp(type);
  }
  if (layer === 'electrical_lighting') return isElectricalLightingStamp(type);
  if (layer === 'plumbing') return isPlumbingStamp(type);
  if (layer === 'hvac_mechanical') return isHvacMechanicalStamp(type);
  return true;
};

// Map Wall Preset to Southern Ontario / Canadian Residential default drafting properties
const getWallPropertiesFromPreset = (preset: WallPreset) => {
  switch (preset) {
    case 'interior_2x4':
      return {
        thickness: 4.5 / 12,
        wallType: 'interior_2x4' as const,
        finishExterior: 'none' as const,
        customStudSpacing: 16 as const,
        insulationType: 'none',
      };
    case 'exterior_2x6':
      return {
        thickness: 6.5 / 12,
        wallType: 'exterior_2x6' as const,
        finishExterior: DEFAULT_EXTERIOR_ENVELOPE.cladding,
        exteriorEnvelope: { ...DEFAULT_EXTERIOR_ENVELOPE },
        customStudSpacing: 16 as const,
        insulationType: 'mineral_wool_batt_r22',
      };
    default:
      return {
        thickness: 4.5 / 12,
        wallType: 'interior_2x4' as const,
        finishExterior: 'none' as const,
        customStudSpacing: 16 as const,
        insulationType: 'none',
      };
  }
};

// Helper to split a wall at a given point (for T-junctions and perimeter subdivision)
function splitWallAtPoint(
  targetWallId: string,
  splitPoint: Point2D,
  currentNodes: CadNode[],
  currentWalls: CadWall[],
  currentApertures: Aperture[]
): {
  nodes: CadNode[];
  walls: CadWall[];
  apertures: Aperture[];
  splitNodeId: string;
  splitWallIds?: [string, string];
} {
  const wall = currentWalls.find((w) => w.id === targetWallId);
  const n1 = wall ? currentNodes.find((n) => n.id === wall.startNodeId) : null;
  const n2 = wall ? currentNodes.find((n) => n.id === wall.endNodeId) : null;

  if (!wall || !n1 || !n2) {
    const fallbackNode: CadNode = {
      id: `n_${uuidv4()}`,
      x: splitPoint.x,
      y: splitPoint.y,
    };
    return {
      nodes: [...currentNodes, fallbackNode],
      walls: currentWalls,
      apertures: currentApertures,
      splitNodeId: fallbackNode.id,
    };
  }

  const splitNode: CadNode = {
    id: `n_${uuidv4()}`,
    x: Math.round(splitPoint.x * 100) / 100,
    y: Math.round(splitPoint.y * 100) / 100,
  };

  const w1: CadWall = {
    ...wall,
    id: `w_${uuidv4()}`,
    startNodeId: wall.startNodeId,
    endNodeId: splitNode.id,
  };

  const w2: CadWall = {
    ...wall,
    id: `w_${uuidv4()}`,
    startNodeId: splitNode.id,
    endNodeId: wall.endNodeId,
  };

  const splitDist = distance(n1, splitNode);

  const updatedApertures = currentApertures.map((ap) => {
    if (ap.wallId !== wall.id) return ap;
    if (ap.offset < splitDist) {
      return { ...ap, wallId: w1.id };
    } else {
      return { ...ap, wallId: w2.id, offset: Math.max(0.5, ap.offset - splitDist) };
    }
  });

  const updatedWalls = currentWalls.filter((w) => w.id !== wall.id).concat([w1, w2]);
  const updatedNodes = [...currentNodes, splitNode];

  return {
    nodes: updatedNodes,
    walls: updatedWalls,
    apertures: updatedApertures,
    splitNodeId: splitNode.id,
    splitWallIds: [w1.id, w2.id],
  };
}

// Define constants for sticky OSNAP hysteresis
const SNAP_CAPTURE_RADIUS_PX = 15;
const SNAP_BREAKOUT_RADIUS_PX = 30;

export const CadCanvas: React.FC<CadCanvasProps> = ({
  workspaceId = 'default',
  isElevationWorkspace = false,
  elevationAssemblies = [],
  elevationEntities = [],
  elevationDraftOptions,
  hoveredElevationId = null,
  locateBoundsRequest = null,
  onElevationChange,
  workspaceHistoryRevision = 0,
  tapeReferenceRequest = 0,
  historyRevision,
  state,
  onChange,
  activeTool,
  onToolChange,
  selection,
  onSelect,
  onDeleteSelected,
  activeWallPreset,
  floorLayerVisibility = 'all' as FloorLayerVisibility,
  onFloorLayerVisibilityChange,
  highlightedGableId = null,
  maxDimensionalJoistStockFt,
  onContextMenu,
  foundationEntities,
  foundationAreaMode = 'rectangle',
  foundationDraftOptions,
  onFoundationChange,
  onFoundationCommitWalls,
  onFoundationCommitPerimeter,
  onFoundationCommitSlab,
  onFoundationCommitPad,
  onFoundationCommitPier,
  onFoundationCommitSpecialist,
  siteEntities,
  siteAreaMode = 'rectangle' as const,
  siteCountPurpose = 'catchBasin' as const,
  siteDeckEdgeClickMode = 'cycle' as const,
  identifiedSiteEdges,
  onSiteChange,
  onSiteCommitRegion,
  onSiteCommitLinear,
  onSiteCommitCount,
  roofEntities,identifiedRoofEdges,identifiedRoofSegment,roofPlaneMode,roofDraftOptions,onGeneratedRoof,
  onRoofChange,
  commitDraftPlacement,
}) => {
  const placementHandler=useRef(commitDraftPlacement);placementHandler.current=commitDraftPlacement;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const visibleFoundation = useMemo(
    () => foundationEntities?.filter((e) => !e.foundation?.attachedToWallId),
    [foundationEntities]
  );
  const foundationWallMiterMap = useMemo(
    () => computeFoundationWallMiterPolygons(visibleFoundation ?? []),
    [visibleFoundation]
  );
  const [foundationMode, setFoundationMode] = useState<'rectangle' | 'polygon'>(foundationAreaMode);
  useEffect(() => {
    setFoundationMode(foundationAreaMode);
  }, [foundationAreaMode]);
  const [foundationModifiers] = useState(() => new DraftingModifierController());
  const [foundationSnapEngine] = useState(() => new DraftingSnapEngine());
  const [foundationSession] = useState(() => new DraftSessionController());
  const [foundationVertices, setFoundationVertices] = useState<Point2D[]>([]);
  const [foundationCursor, setFoundationCursor] = useState<Point2D | null>(null);
  const [foundationSnapResult, setFoundationSnapResult] = useState<DraftingSnapResult | null>(null);
  const [foundationResolvedMods, setFoundationResolvedMods] = useState<ResolvedDraftModifiers | null>(null);
  const [siteModifiers] = useState(() => new DraftingModifierController());
  const [siteSnapEngine] = useState(() => new DraftingSnapEngine());
  const [siteSession] = useState(() => new DraftSessionController());
  const [siteVertices, setSiteVertices] = useState<Point2D[]>([]);
  const [siteCursor, setSiteCursor] = useState<Point2D | null>(null);
  const [siteSnapResult, setSiteSnapResult] = useState<DraftingSnapResult | null>(null);
  const [siteResolvedMods, setSiteResolvedMods] = useState<ResolvedDraftModifiers | null>(null);
  const [roofModifiers] = useState(() => new DraftingModifierController());
  const [roofSnapEngine] = useState(() => new DraftingSnapEngine());
  const [roofSession] = useState(() => new DraftSessionController());
  const [roofVertices, setRoofVertices] = useState<Point2D[]>([]);
  const [roofCursor, setRoofCursor] = useState<Point2D | null>(null);
  const [roofSnapResult, setRoofSnapResult] = useState<DraftingSnapResult | null>(null);
  const [roofResolvedMods, setRoofResolvedMods] = useState<ResolvedDraftModifiers | null>(null);
  const [roofDraftError, setRoofDraftError] = useState('');
  const [roofFlipHover, setRoofFlipHover] = useState<{
    edgeIds: string[];
    direction: 'hip_to_gable' | 'gable_to_hip';
    anchor: Point2D;
  } | null>(null);
  useEffect(() => {
    if (activeTool !== 'roof_flip_end') {
      setRoofFlipHover(null);
    }
  }, [activeTool, roofEntities]);
  const activeRoofOptions = roofDraftOptions ?? DEFAULT_ROOF_DRAFT_OPTIONS;
  const [elevationDraftPoints, setElevationDraftPoints] = useState<Point2D[]>([]);
  const [elevationCursor, setElevationCursor] = useState<Point2D | null>(null);
  const [elevationSnap, setElevationSnap] = useState<ElevationSnapResult | null>(null);
  const [elevationError, setElevationError] = useState<string | null>(null);
  const [elevationCloseHovered, setElevationCloseHovered] = useState(false);
  const [elevationTracking] = useState(() => new ObjectSnapTracking<TrackingReference>());
  const elevationLockedVertexRef = useRef<TrackingReference | null>(null);
  const elevationDwellTimerRef = useRef<number | null>(null);
  const elevationPointerWorldRef = useRef<{ world: Point2D; shiftKey: boolean; scale: number } | null>(null);
  const elevationMarqueeRef = useRef<{ start: Point2D; screen: Point2D; hit: SelectionState | null } | null>(null);
  const [elevationMarquee, setElevationMarquee] = useState<{ start: Point2D; end: Point2D } | null>(null);
  const elevationMoveRef = useRef<{
    startWorld: Point2D;
    startScreen: Point2D;
    dragIds: string[];
    hit: SelectionState;
    shiftKey: boolean;
    active: boolean;
    lastWorld: Point2D;
    lastShiftKey: boolean;
    lastScale: number;
  } | null>(null);
  const [elevationMovePreview, setElevationMovePreview] = useState<ElevationMovePreview | null>(null);
  const [canvasHoveredElevationId, setCanvasHoveredElevationId] = useState<string | null>(null);

  const clearElevationMove = useCallback((clearErr = false) => {
    elevationMoveRef.current = null;
    setElevationMovePreview(null);
    if (clearErr) setElevationError(null);
  }, []);

  const updateElevationMovePreview = useCallback(
    (rawWorld: Point2D, shiftKey: boolean, scale: number) => {
      const drag = elevationMoveRef.current;
      if (!drag || !drag.active) return;
      const delta = resolveElevationDragDelta(
        rawWorld.x - drag.startWorld.x,
        rawWorld.y - drag.startWorld.y,
        elevationEntities,
        drag.dragIds,
        scale,
        {
          ortho: shiftKey || state.settings.orthoMode,
          snapOverridden: elevationTracking.overridden,
          gridSnap: !!state.settings.gridSnap,
          gridSnapSize: state.settings.gridSnapSize,
        }
      );
      const res = translateElevationEntities(elevationEntities, drag.dragIds, delta.dx, delta.dy);
      setElevationMovePreview({
        entities: res.ok === false ? res.previewEntities : res.entities,
        movedIds: res.movedIds,
        dx: delta.dx,
        dy: delta.dy,
        valid: res.ok,
        snapType: delta.snapType,
        snapPoint: delta.snapPoint,
        cursor: rawWorld,
      });
      setElevationError(res.ok === false ? res.reason : null);
    },
    [
      elevationEntities,
      elevationTracking,
      state.settings.orthoMode,
      state.settings.gridSnap,
      state.settings.gridSnapSize,
    ]
  );

  const clearElevationDwell = useCallback(() => {
    if (elevationDwellTimerRef.current !== null) {
      window.clearTimeout(elevationDwellTimerRef.current);
      elevationDwellTimerRef.current = null;
    }
  }, []);

  const refreshElevationSnap = useCallback(
    (rawWorld: Point2D, shiftKey: boolean, scale: number, allowDwellSchedule: boolean) => {
      const refs = collectElevationTrackingReferences(elevationEntities, elevationDraftPoints);
      const delay = elevationTracking.hover(rawWorld, scale, refs, performance.now());
      if (allowDwellSchedule) {
        clearElevationDwell();
        if (delay !== null) {
          elevationDwellTimerRef.current = window.setTimeout(() => {
            elevationDwellTimerRef.current = null;
            if (!elevationPointerWorldRef.current) return;
            const latest = elevationPointerWorldRef.current;
            const latestRefs = collectElevationTrackingReferences(
              elevationEntities,
              elevationDraftPoints
            );
            elevationTracking.hover(latest.world, latest.scale, latestRefs, performance.now());
            const updatedSnap = resolveElevationPlacementPoint(
              latest.world,
              elevationEntities,
              elevationDraftPoints,
              latest.scale,
              elevationTracking,
              elevationLockedVertexRef,
              {
                tool: activeTool,
                gridSnap: !!state.settings.gridSnap,
                gridSnapSize: state.settings.gridSnapSize,
                ortho: latest.shiftKey || state.settings.orthoMode,
                angleSnapIncrement: state.settings.angleSnapIncrement,
              }
            );
            setElevationCursor(updatedSnap.point);
            setElevationSnap(updatedSnap);
          }, Math.ceil(delay));
        }
      }
      const nextSnap = resolveElevationPlacementPoint(
        rawWorld,
        elevationEntities,
        elevationDraftPoints,
        scale,
        elevationTracking,
        elevationLockedVertexRef,
        {
          tool: activeTool,
          gridSnap: !!state.settings.gridSnap,
          gridSnapSize: state.settings.gridSnapSize,
          ortho: shiftKey || state.settings.orthoMode,
          angleSnapIncrement: state.settings.angleSnapIncrement,
        }
      );
      setElevationCursor(nextSnap.point);
      setElevationSnap(nextSnap);
      return nextSnap;
    },
    [
      elevationEntities,
      elevationDraftPoints,
      elevationTracking,
      clearElevationDwell,
      activeTool,
      state.settings.gridSnap,
      state.settings.gridSnapSize,
      state.settings.orthoMode,
      state.settings.angleSnapIncrement,
    ]
  );

  useEffect(() => {
    clearElevationDwell();
    elevationTracking.reset();
    elevationLockedVertexRef.current = null;
    elevationPointerWorldRef.current = null;
    elevationMarqueeRef.current = null;
    setElevationMarquee(null);
    clearElevationMove(false);
    setCanvasHoveredElevationId(null);
    setElevationDraftPoints([]);
    setElevationCursor(null);
    setElevationSnap(null);
    setElevationError(null);
    setElevationCloseHovered(false);
  }, [activeTool, workspaceId, historyRevision, clearElevationDwell, clearElevationMove, elevationTracking]);

  useEffect(() => {
    if (!isElevationWorkspace) return;
    const applyOverride = (active: boolean) => {
      if (!elevationTracking.setOverride(active)) return;
      clearElevationDwell();
      if (active) elevationLockedVertexRef.current = null;
      if (elevationMoveRef.current?.active) {
        const drag = elevationMoveRef.current;
        updateElevationMovePreview(drag.lastWorld, drag.lastShiftKey, drag.lastScale);
      } else if (elevationPointerWorldRef.current && isElevationDrawingTool(activeTool)) {
        refreshElevationSnap(
          elevationPointerWorldRef.current.world,
          elevationPointerWorldRef.current.shiftKey,
          elevationPointerWorldRef.current.scale,
          !active
        );
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 's' || e.key === 'S') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
        applyOverride(true);
      }
    };
    const release = () => applyOverride(false);
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 's' || e.key === 'S') release();
    };
    const onVis = () => {
      if (document.hidden) release();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearElevationDwell();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isElevationWorkspace, activeTool, elevationTracking, clearElevationDwell, refreshElevationSnap, updateElevationMovePreview]);

  const finishElevationMultiPointDraft = useCallback(
    (points: Point2D[]) => {
      if (!isElevationWorkspace || !onElevationChange || !elevationDraftOptions) return;
      if (activeTool === 'elevation_surface_polygon') {
        if (points.length < 3) {
          setElevationError('Polygon surface requires at least 3 corners.');
          return;
        }
        const res = commitElevationSurface(points, elevationAssemblies, elevationEntities, elevationDraftOptions);
        if (res.ok === false) {
          setElevationError(res.reason);
          return;
        }
        setElevationError(null);
        setElevationDraftPoints([]);
        setElevationCursor(null);
        onElevationChange(res.assemblies, res.entities, res.selection);
      } else if (activeTool === 'elevation_opening_polygon') {
        if (points.length < 3) {
          setElevationError('Polygon opening requires at least 3 corners.');
          return;
        }
        const res = commitElevationOpening(points, elevationAssemblies, elevationEntities, elevationDraftOptions);
        if (res.ok === false) {
          setElevationError(res.reason);
          return;
        }
        setElevationError(null);
        setElevationDraftPoints([]);
        setElevationCursor(null);
        onElevationChange(res.assemblies, res.entities, res.selection);
      } else if (activeTool === 'elevation_linear') {
        if (points.length < 2) {
          setElevationError('Linear feature requires at least 2 points.');
          return;
        }
        const res = commitElevationLinear(points, elevationAssemblies, elevationEntities, elevationDraftOptions);
        if (res.ok === false) {
          setElevationError(res.reason);
          return;
        }
        setElevationError(null);
        setElevationDraftPoints([]);
        setElevationCursor(null);
        onElevationChange(res.assemblies, res.entities, res.selection);
      }
    },
    [isElevationWorkspace, onElevationChange, elevationDraftOptions, activeTool, elevationAssemblies, elevationEntities]
  );
  const foundationPrimitiveSpec = useMemo(
    () => (foundationEntities ? resolveFoundationPrimitive(activeTool, foundationMode) : null),
    [foundationEntities, activeTool, foundationMode]
  );
  useEffect(() => {
    foundationSnapEngine.reset();
    foundationModifiers.resetTransient();
    if (foundationPrimitiveSpec) {
      foundationSession.start(foundationPrimitiveSpec.primitive, {
        chained: foundationPrimitiveSpec.chained,
      });
    } else {
      foundationSession.reset();
    }
    setFoundationVertices([]);
    setFoundationCursor(null);
    setFoundationSnapResult(null);
    setFoundationResolvedMods(null);
  }, [foundationPrimitiveSpec, foundationSnapEngine, foundationModifiers, foundationSession]);
  const hasSiteWorkspace = Boolean(siteEntities);
  const sitePrimitiveSpec = useMemo(
    () => (hasSiteWorkspace ? resolveSitePrimitive(activeTool, siteAreaMode) : null),
    [hasSiteWorkspace, activeTool, siteAreaMode]
  );
  useEffect(() => {
    siteSnapEngine.reset();
    siteModifiers.resetTransient();
    if (sitePrimitiveSpec) {
      siteSession.start(sitePrimitiveSpec.primitive, {
        chained: sitePrimitiveSpec.chained,
      });
    } else {
      siteSession.reset();
    }
    setSiteVertices([]);
    setSiteCursor(null);
    setSiteSnapResult(null);
    setSiteResolvedMods(null);
  }, [sitePrimitiveSpec, siteSnapEngine, siteModifiers, siteSession]);
  const [dimensionA,setDimensionText]=useState('');
  const setDimensionA=(value:React.SetStateAction<string>)=>{setDimensionText(value);};
  const [recent,setRecent]=useState<{token:string;start:Point2D;toward:Point2D;rectangle:boolean;correct:(end:Point2D)=>void}|null>(null);
  const recentRef=useRef<typeof recent>(null);
  const setCorrection=(next:typeof recent)=>{recentRef.current=next;setRecent(next);};
  const dimensionCommand=useRef<(value:string)=>void>(()=>{});
  const draftDirection=useRef<Point2D|null>(null);
  const [dimensionError,setDimensionError]=useState('');
  useEffect(()=>{
    recentRef.current=null;
    setRecent(null);
  },[historyRevision]);
  const [tapeMeasure, setTapeMeasure] = useState<TapeMeasureState>(() => createIdleTapeMeasure());
  const [tapeUnderlayRefMode, setTapeUnderlayRefMode] = useState(false);
  const [calibrationReview, setCalibrationReview] = useState<{
    proposal: CalibrationReviewProposal;
    input: string;
    error: string;
  } | null>(null);
  const [underlayImageSize, setUnderlayImageSize] = useState<{ width: number; height: number } | null>(null);
  const [roofVertex, setRoofVertex] = useState<number | null>(null);
  const roofEffectiveAreaMode: 'rectangle' | 'polygon' =
    activeTool === 'roof_plane' ? (roofPlaneMode ?? 'rectangle') : activeRoofOptions.areaMode;
  const roofPrimitiveSpec = useMemo(
    () =>
      roofEntities
        ? resolveRoofPrimitive(activeTool, roofEffectiveAreaMode, activeRoofOptions.assemblyMode)
        : null,
    [roofEntities, activeTool, roofEffectiveAreaMode, activeRoofOptions.assemblyMode]
  );
  useEffect(() => {
    roofSnapEngine.reset();
    roofModifiers.resetTransient();
    if (roofPrimitiveSpec) {
      roofSession.start(roofPrimitiveSpec.primitive, {
        chained: roofPrimitiveSpec.chained,
      });
    } else {
      roofSession.reset();
    }
    setRoofVertices([]);
    setRoofCursor(null);
    setRoofSnapResult(null);
    setRoofResolvedMods(null);
    setRoofVertex(null);
    setRoofDraftError('');
    setDimensionA('');
    draftDirection.current = null;
    setDimensionError('');
  }, [roofPrimitiveSpec, roofSnapEngine, roofModifiers, roofSession]);
  // Sticky lock for OSNAP with hysteresis
  const lockedSnapNodeRef = useRef<{ id: string; x: number; y: number } | null>(null);

  // Viewport transformation: scale (pixels per foot) and offset (in pixels)
  const [transform, setTransform] = useState<{ scale: number; x: number; y: number }>({
    scale: 24, // 24px = 1ft by default
    x: 180,
    y: 140,
  });

  // Sticky Continuous Placement Mode (keeps tool active after drop for sequential stamping/placing)
  const [isStickyMode, setIsStickyMode] = useState<boolean>(true);

  // Interaction tracking state
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState<Point2D>({ x: 0, y: 0 });
  const [hasMovedDuringDrag, setHasMovedDuringDrag] = useState(false);
  const [pendingSelectionOnMouseUp, setPendingSelectionOnMouseUp] = useState<SelectionState | null>(null);

  // Drafting wall sequence
  const [activeWallStartNodeId, setActiveWallStartNodeId] = useState<string | null>(null);
  const [pendingWallStart,setPendingWallStart]=useState<CadNode|null>(null);
  const pendingStartWall=useRef<string|undefined>(undefined);
  const pendingStartState=useRef<FloorplanState|null>(null);
  const [wallFlipSide, setWallFlipSide] = useState<1 | -1>(1);
  const wallPenChainRef = useRef<{ points: Point2D[]; baseState: FloorplanState; firstNodeId?: string; flip: 1 | -1 } | null>(null);
  const [floorPolygonDraft, setFloorPolygonDraft] = useState<Point2D[]>([]);
  const [closePerimeterHovered, setClosePerimeterHovered] = useState(false);
  useEffect(()=>{
    if(activeTool!=='wall_pen'){setPendingWallStart(null);setActiveWallStartNodeId(null);pendingStartWall.current=undefined;pendingStartState.current=null;wallPenChainRef.current=null;}
    if(activeTool!=='floor_polygon'){setFloorPolygonDraft([]);setClosePerimeterHovered(false);}
    if(activeTool!=='select'&&activeTool!=='wall_pen'&&activeTool!=='floor_polygon')setCorrection(null);
  },[activeTool]);
  const [draftMousePos, setDraftMousePos] = useState<Point2D | null>(null);
  const [snapCandidate, setSnapCandidate] = useState<{
    point: Point2D;
    type: 'node' | 'grid' | 'wall' | 'tracking' | 'free' | 'none';
    nodeId?: string;
    wallId?: string;
    axis?: TrackingAxis;
    reference?: TrackingReference;
  } | null>(null);
  const floorPlacementActive = !roofEntities && !foundationEntities && (
    activeTool === 'wall_pen' || activeTool === 'wall_rect' || activeTool === 'room_box' || activeTool === 'floor_polygon' || (activeTool === 'ruler_measure' && !tapeUnderlayRefMode)
  );
  const [floorTracking] = useState(() => new ObjectSnapTracking<TrackingReference>());
  const [floorAcquired, setFloorAcquired] = useState<TrackingReference | null>(null);
  const [floorOverride, setFloorOverride] = useState(false);
  const floorPointer = useRef<Point2D | null>(null);
  const floorDwellTimer = useRef<number | undefined>(undefined);

  // Dragging selected elements
  const [isDraggingElement, setIsDraggingElement] = useState(false);
  const dragInitialStateRef = useRef<FloorplanState | null>(null);
  const draggedApertureIdRef = useRef<string | null>(null);
  const [dragStartPoint, setDragStartPoint] = useState<Point2D>({ x: 0, y: 0 });
  const [activeDragAnchorNodeId, setActiveDragAnchorNodeId] = useState<string | null>(null);
  const [roomSnapFeedback, setRoomSnapFeedback] = useState<{
    movingNode: Point2D;
    targetNode: Point2D;
    type: 'node' | 'wall';
  } | null>(null);

  // Rectangle room drafting
  const [roomBoxStart, setRoomBoxStart] = useState<Point2D | null>(null);

  // Marquee selection state
  const [marqueeStart, setMarqueeStart] = useState<Point2D | null>(null);
  const [marqueeEnd, setMarqueeEnd] = useState<Point2D | null>(null);
  const foundationDrag=useRef<{start:Point2D;screen:Point2D;hitId?:string;shift:boolean}|null>(null);
  const [foundationMarquee,setFoundationMarquee]=useState<{start:Point2D;end:Point2D}|null>(null);
  const foundationMoveRef = useRef<{
    startWorld: Point2D;
    startScreen: Point2D;
    dragIds: string[];
    hitId: string;
    canonicalHitId: string;
    shiftKey: boolean;
    active: boolean;
    lastWorld: Point2D;
    lastShiftKey: boolean;
    lastScale: number;
  } | null>(null);
  const [foundationMovePreview, setFoundationMovePreview] = useState<{
    entities: readonly FoundationEntity[];
    movedIds: ReadonlySet<string>;
    dx: number;
    dy: number;
    valid: boolean;
    snapType: 'vertex' | 'edge' | 'grid' | 'free';
    snapPoint: Point2D | null;
    cursor: Point2D;
  } | null>(null);
  const [canvasHoveredFoundationId, setCanvasHoveredFoundationId] = useState<string | null>(null);
  const [foundationFeedback, setFoundationFeedback] = useState<{
    tone: 'info' | 'error';
    message: string;
  } | null>(null);
  const clearFoundationMove = useCallback((clearMsg = false) => {
    foundationMoveRef.current = null;
    setFoundationMovePreview(null);
    if (clearMsg) setFoundationFeedback(null);
  }, []);
  const clearFoundationDrag=()=>{foundationDrag.current=null;setFoundationMarquee(null);clearFoundationMove(false);};
  useEffect(()=>{clearFoundationDrag();setCanvasHoveredFoundationId(null);},[activeTool,foundationEntities]);
  useEffect(()=>{setFoundationFeedback(null);},[activeTool]);
  const selectFoundationIds=(ids:string[])=>onSelect(ids.length===0?{type:'none'}:ids.length===1?{type:'foundation',id:ids[0]}:{type:'foundation',ids});
  const foundationSelectionIds=():string[]=>selection.type==='foundation'?(selection.ids??(selection.id?[selection.id]:[])):[];

  const roofDrag=useRef<{start:Point2D;screen:Point2D;hitId?:string;shift:boolean}|null>(null);
  const [roofMarquee,setRoofMarquee]=useState<{start:Point2D;end:Point2D}|null>(null);
  const roofMoveRef = useRef<{
    startWorld: Point2D;
    startScreen: Point2D;
    dragIds: string[];
    hitId: string;
    shiftKey: boolean;
    active: boolean;
    lastWorld: Point2D;
    lastShiftKey: boolean;
    lastScale: number;
  } | null>(null);
  const [roofMovePreview, setRoofMovePreview] = useState<{
    entities: readonly RoofEntity[];
    movedIds: ReadonlySet<string>;
    dx: number;
    dy: number;
    valid: boolean;
    snapType: 'vertex' | 'edge' | 'grid' | 'free';
    snapPoint: Point2D | null;
    cursor: Point2D;
  } | null>(null);
  const [canvasHoveredRoofId, setCanvasHoveredRoofId] = useState<string | null>(null);
  const clearRoofMove = useCallback((clearErr = false) => {
    roofMoveRef.current = null;
    setRoofMovePreview(null);
    if (clearErr) setRoofDraftError('');
  }, []);
  const clearRoofDrag=()=>{roofDrag.current=null;setRoofMarquee(null);clearRoofMove(false);};
  useEffect(()=>{clearRoofDrag();setCanvasHoveredRoofId(null);},[activeTool,roofEntities]);
  const selectRoofIds=(ids:string[])=>onSelect(ids.length===0?{type:'none'}:ids.length===1?{type:'roof',id:ids[0]}:{type:'roof',ids});
  const roofSelectionIds=():string[]=>selection.type==='roof'?(selection.ids??(selection.id?[selection.id]:[])):[];

  // SITE-C1D-A: Layer 2 Rigid Drag + Direct Vertex/Endpoint Handle Drag + Marquee
  const siteDrag = useRef<{ start: Point2D; screen: Point2D; hitId?: string; shift: boolean } | null>(null);
  const [siteMarquee, setSiteMarquee] = useState<{ start: Point2D; end: Point2D } | null>(null);
  const siteMoveRef = useRef<{
    startWorld: Point2D;
    startScreen: Point2D;
    dragIds: string[];
    hitId: string;
    shiftKey: boolean;
    active: boolean;
    lastWorld: Point2D;
    lastShiftKey: boolean;
    lastScale: number;
  } | null>(null);
  const [siteMovePreview, setSiteMovePreview] = useState<SiteMovePreview | null>(null);
  const siteHandleDragRef = useRef<{
    target: SiteHandleTarget;
    startScreen: Point2D;
    active: boolean;
    lastWorld: Point2D;
    lastShiftKey: boolean;
    lastScale: number;
  } | null>(null);
  const [siteHandlePreview, setSiteHandlePreview] = useState<SiteHandleDragPreview | null>(null);
  const [canvasHoveredSiteId, setCanvasHoveredSiteId] = useState<string | null>(null);
  const [canvasHoveredSiteHandle, setCanvasHoveredSiteHandle] = useState<SiteHandleTarget | null>(null);
  const [canvasHoveredSiteDeckEdgeId, setCanvasHoveredSiteDeckEdgeId] = useState<string | null>(null);
  const [siteFeedback, setSiteFeedback] = useState<{
    tone: 'info' | 'error';
    message: string;
  } | null>(null);
  const clearSiteMove = useCallback((clearMsg = false) => {
    siteMoveRef.current = null;
    setSiteMovePreview(null);
    if (clearMsg) setSiteFeedback(null);
  }, []);
  const clearSiteHandleDrag = useCallback((clearMsg = false) => {
    siteHandleDragRef.current = null;
    setSiteHandlePreview(null);
    if (clearMsg) setSiteFeedback(null);
  }, []);
  const clearSiteDrag = useCallback(() => {
    siteDrag.current = null;
    setSiteMarquee(null);
    clearSiteMove(false);
    clearSiteHandleDrag(false);
  }, [clearSiteMove, clearSiteHandleDrag]);
  useEffect(() => {
    clearSiteDrag();
    setCanvasHoveredSiteId(null);
    setCanvasHoveredSiteHandle(null);
    setCanvasHoveredSiteDeckEdgeId(null);
  }, [activeTool, siteEntities, clearSiteDrag]);
  useEffect(() => {
    setSiteFeedback(null);
  }, [activeTool]);
  const selectSiteIds = (ids: string[]) =>
    onSelect(
      ids.length === 0
        ? { type: 'none' }
        : ids.length === 1
          ? { type: 'site', id: ids[0] }
          : { type: 'site', ids }
    );
  const siteSelectionIds = (): string[] =>
    selection.type === 'site' ? (selection.ids ?? (selection.id ? [selection.id] : [])) : [];

  const hitTestFoundationEntity = useCallback(
    (world: Point2D, list: readonly FoundationEntity[], tolerance: number): FoundationEntity | undefined => {
      const reversed = [...list].reverse();
      // 1. Highest priority: Foundation Helical Piers so markers over slabs/walls stay cleanly selectable
      const pierTol = Math.max(tolerance * 1.2, tolerance);
      const hitPier = reversed.find(
        (q) =>
          q.kind === 'foundationPier' &&
          Math.hypot(world.x - q.point.x, world.y - q.point.y) <= pierTol
      );
      if (hitPier) return hitPier;

      const matches = (q: FoundationEntity) => {
        if (q.kind === 'foundationPier') return false;
        const footprint =
          q.kind === 'foundationWall'
            ? foundationWallMiterMap.get(q.id) ?? foundationFootprint(q)
            : foundationFootprint(q);
        return (
          Boolean(footprint && isPointInPolygon(world, footprint)) ||
          ('start' in q && segmentDistance(world, q.start, q.end).distance <= tolerance)
        );
      };
      // 2. Prefer parent entities (walls, slabs, pads, standalone regions/trenches) over attached children
      return (
        reversed.find((q) => !q.foundation?.attachedToWallId && matches(q)) ??
        reversed.find((q) => Boolean(q.foundation?.attachedToWallId) && matches(q))
      );
    },
    [foundationWallMiterMap]
  );

  const hitTestRoofEntity = useCallback(
    (world: Point2D, list: readonly RoofEntity[], tolerance: number): RoofEntity | undefined => {
      const reversed = [...list].reverse();
      return (
        reversed.find(
          (q) =>
            q.kind === 'roofEdge' &&
            segmentDistance(world, q.start, q.end).distance <= tolerance
        ) ||
        reversed.find((q) => q.kind === 'roofOpening' && isPointInPolygon(world, q.polygon)) ||
        reversed.find(
          (q) =>
            q.kind === 'roofSurface' &&
            !q.derivation &&
            isPointInPolygon(world, q.polygon)
        ) ||
        reversed.find((q) => q.kind === 'roofPlane' && isPointInPolygon(world, q.polygon)) ||
        reversed.find(
          (q) =>
            q.kind === 'roofSurface' &&
            Boolean(q.derivation) &&
            isPointInPolygon(world, q.polygon)
        )
      );
    },
    []
  );

  const computeFoundationDragDelta = useCallback(
    (
      rawDx: number,
      rawDy: number,
      dragIds: readonly string[],
      shiftKey: boolean,
      scalePxPerFt: number
    ) => {
      const list = foundationEntities ?? [];
      const { movedIds } = resolveFoundationMovingIds(list, dragIds);
      const draggedVerts: Point2D[] = [];
      const stationaryVerts: Point2D[] = [];
      const stationaryEdges: [Point2D, Point2D][] = [];
      for (const e of list) {
        if (e.foundation?.attachedToWallId) continue;
        const targetVerts = movedIds.has(e.id) ? draggedVerts : stationaryVerts;
        if ('polygon' in e) {
          for (let i = 0; i < e.polygon.length; i++) {
            const p = e.polygon[i];
            targetVerts.push(p);
            if (!movedIds.has(e.id)) {
              stationaryEdges.push([p, e.polygon[(i + 1) % e.polygon.length]]);
            }
          }
        } else if ('point' in e) {
          targetVerts.push(e.point);
        } else {
          targetVerts.push(e.start, e.end);
          if (!movedIds.has(e.id)) {
            stationaryEdges.push([e.start, e.end]);
          }
          const miter = foundationWallMiterMap.get(e.id);
          if (miter) {
            for (const mp of miter) targetVerts.push(mp);
          }
        }
      }
      return resolveRigidDragDelta(
        rawDx,
        rawDy,
        draggedVerts,
        stationaryVerts,
        stationaryEdges,
        scalePxPerFt,
        {
          ortho: shiftKey || state.settings.orthoMode,
          snapOverridden: foundationModifiers.isHoldSActive,
          gridSnap: !!state.settings.gridSnap,
          gridSnapSize: state.settings.gridSnapSize,
        }
      );
    },
    [
      foundationEntities,
      foundationWallMiterMap,
      foundationModifiers,
      state.settings.orthoMode,
      state.settings.gridSnap,
      state.settings.gridSnapSize,
    ]
  );

  const updateFoundationMovePreview = useCallback(
    (rawWorld: Point2D, shiftKey: boolean, scalePxPerFt: number) => {
      const drag = foundationMoveRef.current;
      if (!drag || !drag.active || !foundationEntities) return;
      const delta = computeFoundationDragDelta(
        rawWorld.x - drag.startWorld.x,
        rawWorld.y - drag.startWorld.y,
        drag.dragIds,
        shiftKey,
        scalePxPerFt
      );
      const res = translateFoundationEntities(foundationEntities, drag.dragIds, delta.dx, delta.dy);
      setFoundationMovePreview({
        entities: res.ok === false ? res.previewEntities : res.entities,
        movedIds: res.movedIds,
        dx: delta.dx,
        dy: delta.dy,
        valid: res.ok,
        snapType: delta.snapType,
        snapPoint: delta.snapPoint,
        cursor: rawWorld,
      });
      setFoundationFeedback(res.ok === false ? { tone: 'error', message: res.reason } : null);
    },
    [foundationEntities, computeFoundationDragDelta]
  );

  const computeRoofDragDelta = useCallback(
    (
      rawDx: number,
      rawDy: number,
      dragIds: readonly string[],
      shiftKey: boolean,
      scalePxPerFt: number
    ) => {
      const list = roofEntities ?? [];
      const { movedIds } = resolveRoofMovingIds(list, dragIds);
      const draggedVerts: Point2D[] = [];
      const stationaryVerts: Point2D[] = [];
      const stationaryEdges: [Point2D, Point2D][] = [];
      for (const e of list) {
        const targetVerts = movedIds.has(e.id) ? draggedVerts : stationaryVerts;
        if ('polygon' in e) {
          for (let i = 0; i < e.polygon.length; i++) {
            const p = e.polygon[i];
            targetVerts.push(p);
            if (!movedIds.has(e.id)) {
              stationaryEdges.push([p, e.polygon[(i + 1) % e.polygon.length]]);
            }
          }
        } else {
          targetVerts.push(e.start, e.end);
          if (!movedIds.has(e.id)) {
            stationaryEdges.push([e.start, e.end]);
          }
        }
      }
      return resolveRigidDragDelta(
        rawDx,
        rawDy,
        draggedVerts,
        stationaryVerts,
        stationaryEdges,
        scalePxPerFt,
        {
          ortho: shiftKey || state.settings.orthoMode,
          snapOverridden: roofModifiers.isHoldSActive,
          gridSnap: !!state.settings.gridSnap,
          gridSnapSize: state.settings.gridSnapSize,
        }
      );
    },
    [
      roofEntities,
      roofModifiers,
      state.settings.orthoMode,
      state.settings.gridSnap,
      state.settings.gridSnapSize,
    ]
  );

  const updateRoofMovePreview = useCallback(
    (rawWorld: Point2D, shiftKey: boolean, scalePxPerFt: number) => {
      const drag = roofMoveRef.current;
      if (!drag || !drag.active || !roofEntities) return;
      const delta = computeRoofDragDelta(
        rawWorld.x - drag.startWorld.x,
        rawWorld.y - drag.startWorld.y,
        drag.dragIds,
        shiftKey,
        scalePxPerFt
      );
      const res = translateRoofEntities(roofEntities, drag.dragIds, delta.dx, delta.dy);
      setRoofMovePreview({
        entities: res.ok === false ? res.previewEntities : res.entities,
        movedIds: res.movedIds,
        dx: delta.dx,
        dy: delta.dy,
        valid: res.ok,
        snapType: delta.snapType,
        snapPoint: delta.snapPoint,
        cursor: rawWorld,
      });
      setRoofDraftError(res.ok === false ? res.reason : '');
    },
    [roofEntities, computeRoofDragDelta]
  );

  const computeSiteDragDelta = useCallback(
    (
      rawDx: number,
      rawDy: number,
      dragIds: readonly string[],
      shiftKey: boolean,
      scalePxPerFt: number
    ) => {
      const list = siteEntities ?? [];
      const movedSet = expandSiteMovingIds(list, dragIds);
      const draggedVerts: Point2D[] = [];
      const stationaryVerts: Point2D[] = [];
      const stationaryEdges: [Point2D, Point2D][] = [];
      for (const e of list) {
        const isMoving = movedSet.has(e.id);
        const targetVerts = isMoving ? draggedVerts : stationaryVerts;
        if (e.kind === 'siteRegion') {
          for (let i = 0; i < e.polygon.length; i++) {
            const p = e.polygon[i];
            targetVerts.push(p);
            if (!isMoving) {
              stationaryEdges.push([p, e.polygon[(i + 1) % e.polygon.length]]);
            }
          }
        } else if (e.kind === 'siteLine') {
          const pts = getSiteLinePoints(e);
          for (let i = 0; i < pts.length; i++) {
            targetVerts.push(pts[i]);
            if (!isMoving && i < pts.length - 1) {
              stationaryEdges.push([pts[i], pts[i + 1]]);
            }
          }
        } else if (e.kind === 'siteCount') {
          targetVerts.push(e.point);
        }
      }
      return resolveRigidDragDelta(
        rawDx,
        rawDy,
        draggedVerts,
        stationaryVerts,
        stationaryEdges,
        scalePxPerFt,
        {
          ortho: shiftKey || state.settings.orthoMode,
          snapOverridden: siteModifiers.isHoldSActive,
          gridSnap: !!state.settings.gridSnap,
          gridSnapSize: state.settings.gridSnapSize,
        }
      );
    },
    [
      siteEntities,
      siteModifiers,
      state.settings.orthoMode,
      state.settings.gridSnap,
      state.settings.gridSnapSize,
    ]
  );

  const updateSiteMovePreview = useCallback(
    (rawWorld: Point2D, shiftKey: boolean, scalePxPerFt: number) => {
      const drag = siteMoveRef.current;
      if (!drag || !drag.active || !siteEntities) return;
      const delta = computeSiteDragDelta(
        rawWorld.x - drag.startWorld.x,
        rawWorld.y - drag.startWorld.y,
        drag.dragIds,
        shiftKey,
        scalePxPerFt
      );
      const res = translateSiteEntities(siteEntities, drag.dragIds, delta.dx, delta.dy);
      setSiteMovePreview({
        entities: res.ok === false ? res.previewEntities : res.entities,
        movedIds: res.movedIds,
        dx: delta.dx,
        dy: delta.dy,
        valid: res.ok,
        snapType: delta.snapType,
        snapPoint: delta.snapPoint,
        cursor: rawWorld,
      });
      setSiteFeedback(res.ok === false ? { tone: 'error', message: res.reason } : null);
    },
    [siteEntities, computeSiteDragDelta]
  );

  const resolveSiteHandleSnap = useCallback(
    (rawWorld: Point2D, target: SiteHandleTarget, shiftKey: boolean, scalePxPerFt: number) => {
      const list = siteEntities ?? [];
      if (shiftKey !== siteModifiers.isShiftHeld) {
        siteModifiers.setShiftHeld(shiftKey);
      }
      const mods = siteModifiers.resolve(
        {
          orthoToggle: state.settings.orthoMode,
          gridSnap: !!state.settings.gridSnap,
          gridSnapSize: state.settings.gridSnapSize,
          angleSnapIncrement: state.settings.angleSnapIncrement,
        },
        { requiresOrtho: false, isRectangleDiagonal: false }
      );
      const entity = list.find((e) => e.id === target.entityId);
      const anchorPoints: Point2D[] = [];
      if (entity?.kind === 'siteLine' && target.kind === 'line_vertex') {
        const pts = getSiteLinePoints(entity);
        const neighborIdx = target.index > 0 ? target.index - 1 : 1;
        if (pts[neighborIdx]) {
          anchorPoints.push(pts[neighborIdx]);
        }
      } else if (entity?.kind === 'siteRegion' && target.kind === 'vertex') {
        const prevIdx = (target.index - 1 + entity.polygon.length) % entity.polygon.length;
        anchorPoints.push(entity.polygon[prevIdx]);
      }
      const provider = createSiteGeometryProvider(
        list,
        anchorPoints,
        { entityId: target.entityId, vertexIndex: target.index }
      );
      setSiteResolvedMods(mods);
      return siteSnapEngine.resolve(rawWorld, provider, {
        scalePxPerFt,
        modifiers: mods,
        canClosePolygon: false,
        nowMs: Date.now(),
      });
    },
    [
      siteEntities,
      siteModifiers,
      siteSnapEngine,
      state.settings.orthoMode,
      state.settings.gridSnap,
      state.settings.gridSnapSize,
      state.settings.angleSnapIncrement,
    ]
  );

  const updateSiteHandlePreview = useCallback(
    (rawWorld: Point2D, shiftKey: boolean, scalePxPerFt: number) => {
      const drag = siteHandleDragRef.current;
      if (!drag || !drag.active || !siteEntities) return;
      const snap = resolveSiteHandleSnap(rawWorld, drag.target, shiftKey, scalePxPerFt);
      const res =
        drag.target.kind === 'vertex'
          ? moveSiteRegionVertex(siteEntities, drag.target.entityId, drag.target.index, snap.point)
          : moveSiteLineVertex(siteEntities, drag.target.entityId, drag.target.index, snap.point);
      setSiteHandlePreview({
        entityId: drag.target.entityId,
        target: drag.target,
        entities: res.ok === false ? res.previewEntities : res.entities,
        valid: res.ok,
        snap,
        cursor: rawWorld,
      });
      setSiteFeedback(res.ok === false ? { tone: 'error', message: res.reason } : null);
    },
    [siteEntities, resolveSiteHandleSnap]
  );


  // Underlay & universal overlay interaction state (UWS-SEL-01)
  const [isHoveringUnderlay, setIsHoveringUnderlay] = useState(false);
  const [isHoveringAnnotation, setIsHoveringAnnotation] = useState(false);
  const [isDraggingOverlay, setIsDraggingOverlay] = useState(false);
  const overlayDragRef = useRef<{
    kind: 'annotation' | 'underlay';
    annotationId?: string;
    startWorld: Point2D;
    startScreen: Point2D;
    initialState: FloorplanState;
    hasMoved: boolean;
  } | null>(null);

  const measureAnnotationTextWidth = useCallback((text: string, fontSize: number): number => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return text.length * fontSize * 0.6;
    ctx.save();
    ctx.font = `600 ${fontSize}px system-ui, sans-serif`;
    const width = ctx.measureText(text).width;
    ctx.restore();
    return width;
  }, []);

  const isPointInUnlockedUnderlay = useCallback((pt: Point2D): boolean => {
    if (!state.underlay || !state.underlay.isVisible || state.underlay.isLocked || !underlayImageRef.current) {
      return false;
    }
    const uw = underlayImageRef.current.naturalWidth * state.underlay.feetPerPixel;
    const uh = underlayImageRef.current.naturalHeight * state.underlay.feetPerPixel;
    return (
      pt.x >= state.underlay.worldX &&
      pt.x <= state.underlay.worldX + uw &&
      pt.y >= state.underlay.worldY &&
      pt.y <= state.underlay.worldY + uh
    );
  }, [state.underlay]);

  const cancelOverlayDrag = useCallback((restoreInitial: boolean) => {
    const drag = overlayDragRef.current;
    overlayDragRef.current = null;
    setIsDraggingOverlay(false);
    if (drag && restoreInitial && drag.hasMoved) {
      onChange(drag.initialState, false);
    }
  }, [onChange]);

  // Track last project and underlay to detect "Load" or "Import" events
  const lastProjectId = useRef<string | undefined>(undefined);
  const lastUnderlayId = useRef<string | undefined>(state.underlay?.id);
  const lastUnderlayCenterTrigger = useRef<number | undefined>(state.underlay?.lastCenteredAt);

  // Underlay image cache ref
  const underlayImageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const imageSrc = state.underlay?.src || state.underlay?.url;
    if (!imageSrc) {
      underlayImageRef.current = null;
      setUnderlayImageSize(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = imageSrc;
    img.onload = () => {
      underlayImageRef.current = img;
      setUnderlayImageSize({ width: img.naturalWidth, height: img.naturalHeight });
      // Force canvas re-render frame
      requestAnimationFrame(renderCanvas);
    };
  }, [state.underlay?.src, state.underlay?.url]);

  const hasCommittedWorkspaceGeometry = useMemo(() => {
    if (foundationEntities) return foundationEntities.length > 0;
    if (roofEntities) return roofEntities.length > 0;
    return state.nodes.length > 0 || state.walls.length > 0 || state.rooms.length > 0 || state.stamps.length > 0 || state.decks.length > 0 || state.hardscapes.length > 0;
  }, [foundationEntities, roofEntities, state.nodes.length, state.walls.length, state.rooms.length, state.stamps.length, state.decks.length, state.hardscapes.length]);

  const liveCalibrationContext = useMemo(() => {
    const width = underlayImageSize?.width ?? underlayImageRef.current?.naturalWidth ?? 0;
    const height = underlayImageSize?.height ?? underlayImageRef.current?.naturalHeight ?? 0;
    return createUnderlayCalibrationContext(workspaceId, state.underlay, width, height, hasCommittedWorkspaceGeometry);
  }, [workspaceId, state.underlay, underlayImageSize, hasCommittedWorkspaceGeometry]);

  const openUnderlayCalibrationReview = useCallback(
    (start: { point: Point2D; snapKind: string }, end: { point: Point2D; snapKind: string }) => {
      if (!state.underlay) return;
      const unsnapped = start.snapKind === 'free' && end.snapKind === 'free';
      const proposalSource =
        state.underlay.calibration?.status === 'preset_unverified'
          ? 'preset_verification'
          : 'manual_measurement';
      const built = buildCalibrationProposal(
        liveCalibrationContext,
        start.point,
        end.point,
        unsnapped,
        proposalSource
      );
      if (built.ok === false) {
        setCalibrationReview({
          proposal: {
            source: proposalSource,
            context: liveCalibrationContext ?? {
              workspaceId,
              underlaySrc: state.underlay.src || state.underlay.url || '',
              worldX: state.underlay.worldX ?? 0,
              worldY: state.underlay.worldY ?? 0,
              feetPerPixel: state.underlay.feetPerPixel ?? 0,
              naturalWidth: 0,
              naturalHeight: 0,
              hasCommittedGeometry: hasCommittedWorkspaceGeometry,
            },
            start: start.point,
            end: end.point,
            measuredWorldFt: computeTapeMeasureMetrics(start.point, end.point).distanceFt,
            nativePixelDistance: 0,
            unsnappedReference: unsnapped,
          },
          input: '',
          error: 'error' in built ? built.error : 'Unable to calibrate segment.',
        });
        return;
      }
      setCalibrationReview({ proposal: built.proposal, input: '', error: '' });
    },
    [state.underlay, liveCalibrationContext, workspaceId, hasCommittedWorkspaceGeometry]
  );

  // Clear transient Tape Measure and calibration state on tool change, workspace/project switch, or history restoration
  useEffect(() => {
    setTapeMeasure(createIdleTapeMeasure());
    setCalibrationReview(null);
    if (activeTool !== 'ruler_measure') {
      setTapeUnderlayRefMode(false);
    }
  }, [activeTool, workspaceId, state.activeProjectId, workspaceHistoryRevision]);

  // Disable underlay reference mode if underlay is removed
  useEffect(() => {
    if (!state.underlay) {
      setTapeUnderlayRefMode(false);
    }
  }, [state.underlay]);

  // Honor explicit calibration-reference requests (e.g. Inspector "Re-Calibrate Scale")
  const lastTapeReferenceRequest = useRef(tapeReferenceRequest);
  useEffect(() => {
    if (tapeReferenceRequest > lastTapeReferenceRequest.current) {
      lastTapeReferenceRequest.current = tapeReferenceRequest;
      setTapeUnderlayRefMode(!!state.underlay);
      setTapeMeasure(createIdleTapeMeasure());
      setCalibrationReview(null);
    }
  }, [tapeReferenceRequest, state.underlay]);

  // Screen to World coordinates (world is in feet)
  const screenToWorld = useCallback(
    (screenX: number, screenY: number): Point2D => {
      return {
        x: (screenX - transform.x) / transform.scale,
        y: (screenY - transform.y) / transform.scale,
      };
    },
    [transform]
  );

  // World to Screen coordinates
  const worldToScreen = useCallback(
    (worldX: number, worldY: number): Point2D => {
      return {
        x: worldX * transform.scale + transform.x,
        y: worldY * transform.scale + transform.y,
      };
    },
    [transform]
  );

  // Format length according to unit system
  const formatLength = useCallback(
    (feet: number): string => {
      if (state.settings.unitSystem === 'metric') {
        const meters = feet * 0.3048;
        return `${meters.toFixed(2)} m`;
      }
      const totalInches = feet * 12;
      const ft = Math.floor(totalInches / 12);
      const inches = Math.round(totalInches % 12);
      
      // Handle rounding overflow (e.g. 11.6 inches -> 12 inches -> 1'-0")
      if (inches === 12) {
        return `${ft + 1}'-0"`;
      }
      return `${ft}'-${inches}"`;
    },
    [state.settings.unitSystem]
  );

  // Find nearest snap point (node snap has highest priority, then grid snap)
  const getSmartSnapPoint = useCallback(
    (rawWorld: Point2D, excludeNodeId?: string | null, travel?: { axis: TrackingAxis; start: Point2D }) => {
      // Step 3: Calibration Mode Override
      if (activeTool === 'calibrate_scale') {
        return {
          point: { x: rawWorld.x, y: rawWorld.y },
          type: 'grid' as const,
        };
      }

      if (floorPlacementActive && floorTracking.overridden) {
        lockedSnapNodeRef.current = null;
        return {
          point: { x: rawWorld.x, y: rawWorld.y },
          type: 'free' as const,
        };
      }

      const isSnapEnabled = state.settings.gridSnap;
      const isDrawingTool = activeTool === 'wall_pen' || activeTool === 'wall_rect' || activeTool === 'room_box' || activeTool === 'floor_polygon' || activeTool.startsWith('aperture_') || activeTool.startsWith('stamp_') || activeTool === 'alarm_smoke_co' || activeTool === 'ruler_measure';
      
      // Step 1: Check Node / Endpoint Snap (OSNAP) with Sticky Hysteresis
      // Case A: Currently Locked to a Node
      if (lockedSnapNodeRef.current && isDrawingTool) {
        const locked = lockedSnapNodeRef.current;
        if (excludeNodeId && locked.id === excludeNodeId) {
          lockedSnapNodeRef.current = null;
        } else {
          const distPx = distance(rawWorld, locked) * transform.scale;
          if (distPx <= SNAP_BREAKOUT_RADIUS_PX) {
            if (floorPlacementActive) floorTracking.releaseGuide();
            return {
              point: { x: locked.x, y: locked.y },
              type: 'node' as const,
              nodeId: locked.id,
            };
          } else {
            // Break breakout lock
            lockedSnapNodeRef.current = null;
          }
        }
      }

      // Tolerance: SNAP_CAPTURE_RADIUS_PX converted to feet based on current zoom scale
      const snapRadius = SNAP_CAPTURE_RADIUS_PX / transform.scale;
      
      let nearestNode: CadNode | null = null;
      let minNodeDist = snapRadius;

      state.nodes.forEach((n: CadNode) => {
        if (excludeNodeId && n.id === excludeNodeId) return;
        const d = distance(rawWorld, n);
        if (d < minNodeDist) {
          minNodeDist = d;
          nearestNode = n;
        }
      });

      if (nearestNode) {
        const n = nearestNode as CadNode;
        // Case B: Not Currently Locked -> Capture
        if (isDrawingTool) {
          lockedSnapNodeRef.current = { id: n.id, x: n.x, y: n.y };
        }
        if (floorPlacementActive) floorTracking.releaseGuide();
        return {
          point: { x: n.x, y: n.y },
          type: 'node' as const,
          nodeId: n.id,
        };
      }

      // Check wall centerline snap (OSNAP variant)
      const nodeMap = new Map<string, CadNode>();
      state.nodes.forEach((n: CadNode) => nodeMap.set(n.id, n));

      let nearestWallProj: { point: Point2D; wallId: string } | null = null;
      let minWallDist = snapRadius * 0.75; 

      state.walls.forEach((w: CadWall) => {
        const n1 = nodeMap.get(w.startNodeId);
        const n2 = nodeMap.get(w.endNodeId);
        if (!n1 || !n2) return;
        const proj = projectPointOntoSegment(rawWorld, n1, n2);
        if (proj.distance < minWallDist && proj.t > 0.05 && proj.t < 0.95) {
          minWallDist = proj.distance;
          nearestWallProj = { point: proj.point, wallId: w.id };
        }
      });

      if (nearestWallProj) {
        const p = nearestWallProj as { point: Point2D; wallId: string };
        if (floorPlacementActive) floorTracking.releaseGuide();
        return {
          point: p.point,
          type: 'wall' as const,
          wallId: p.wallId,
        };
      }

      // Step 1c: Universal Object Snap Tracking (OST-B)
      if (floorPlacementActive) {
        const guide = floorTracking.project(rawWorld, transform.scale, travel);
        if (guide) {
          return {
            point: guide.point,
            type: 'tracking' as const,
            axis: guide.axis,
            reference: guide.reference,
          };
        }
      }

      // Step 2: Check Grid Snap
      if (isSnapEnabled) {
        const gridSnapped = snapPointToGrid(rawWorld, state.settings.gridSnapSize);
        return {
          point: gridSnapped,
          type: 'grid' as const,
        };
      }

      // Fallback: No grid snap, and no OSNAP found
      return {
        point: { x: rawWorld.x, y: rawWorld.y },
        type: 'grid' as const,
      };
    },
    [state.nodes, state.walls, state.settings.gridSnapSize, state.settings.gridSnap, activeTool, transform.scale, floorPlacementActive, floorTracking]
  );

  // Unified drafting point computation: harmonizes angle constraints and OSNAP for mousemove & mousedown
  const computeDraftPoint = useCallback(
    (rawWorld: Point2D, startNodeId: string | null, explicitStartPoint?: Point2D | null) => {
      const startNode = explicitStartPoint
        ? explicitStartPoint
        : startNodeId
        ? state.nodes.find((n) => n.id === startNodeId) || (pendingWallStart?.id===startNodeId?pendingWallStart:null)
        : null;
      let angleConstrained = rawWorld;
      let travel: { axis: TrackingAxis; start: Point2D } | undefined;
      if (startNode) {
        angleConstrained = snapAngle(startNode, rawWorld, state.settings.angleSnapIncrement, state.settings.orthoMode);
        if (state.settings.orthoMode) {
          if (Math.abs(angleConstrained.x - startNode.x) >= Math.abs(angleConstrained.y - startNode.y)) {
            angleConstrained.y = startNode.y;
            travel = { axis: 'x', start: { x: startNode.x, y: startNode.y } };
          } else {
            angleConstrained.x = startNode.x;
            travel = { axis: 'y', start: { x: startNode.x, y: startNode.y } };
          }
        }
      }

      if (floorPlacementActive && floorTracking.overridden) {
        lockedSnapNodeRef.current = null;
        return {
          point: angleConstrained,
          type: 'free' as const,
        };
      }

      const snapResult = getSmartSnapPoint(angleConstrained, startNodeId, travel);
      if (snapResult.type === 'node' || snapResult.type === 'tracking') {
        return snapResult;
      }

      if (startNode && state.settings.orthoMode) {
        if (snapResult.type === 'wall') {
          return snapResult;
        }
        const snapInc = state.settings.gridSnapSize || 0.5;
        const isSnapEnabled = state.settings.gridSnap;
        let orthoPoint = { ...angleConstrained };
        if (isSnapEnabled) {
          if (Math.abs(orthoPoint.y - startNode.y) < 0.001) {
            orthoPoint.x = Math.round(orthoPoint.x / snapInc) * snapInc;
            orthoPoint.y = startNode.y;
          } else {
            orthoPoint.x = startNode.x;
            orthoPoint.y = Math.round(orthoPoint.y / snapInc) * snapInc;
          }
        }
        return {
          point: orthoPoint,
          type: isSnapEnabled ? ('grid' as const) : ('none' as const),
        };
      }

      return snapResult;
    },
    [state.nodes, pendingWallStart, state.settings.angleSnapIncrement, state.settings.orthoMode, state.settings.gridSnapSize, state.settings.gridSnap, getSmartSnapPoint, floorPlacementActive, floorTracking]
  );

  const floorReferences = useMemo<TrackingReference[]>(() => {
    if (roofEntities || foundationEntities) return [];
    const refs: TrackingReference[] = state.nodes.map((n) => ({
      id: 'node:' + n.id,
      point: { x: n.x, y: n.y },
    }));
    if (pendingWallStart) {
      refs.push({ id: 'pending:' + pendingWallStart.id, point: { x: pendingWallStart.x, y: pendingWallStart.y } });
    }
    if (roomBoxStart) {
      refs.push({ id: 'roomStart', point: { x: roomBoxStart.x, y: roomBoxStart.y } });
    }
    floorPolygonDraft.forEach((p, idx) => {
      refs.push({ id: 'floorPoly:' + idx, point: { x: p.x, y: p.y } });
    });
    if (wallPenChainRef.current) {
      wallPenChainRef.current.points.forEach((p, idx) => {
        refs.push({ id: 'wallChain:' + idx, point: { x: p.x, y: p.y } });
      });
    }
    return refs;
  }, [roofEntities, foundationEntities, state.nodes, pendingWallStart, roomBoxStart, floorPolygonDraft]);

  const cancelFloorDwell = () => window.clearTimeout(floorDwellTimer.current);
  const resetFloorTracking = (direction: 'clear' | 'preserve' = 'clear') => {
    cancelFloorDwell();
    const screen = floorPointer.current;
    const wasOverridden = floorTracking.overridden;
    floorTracking.reset();
    lockedSnapNodeRef.current = null;
    if (direction === 'clear') floorPointer.current = null;
    setFloorAcquired(null);
    setFloorOverride(false);
    if (direction === 'preserve' && screen && wasOverridden && floorPlacementActive) {
      const rawWorld = screenToWorld(screen.x, screen.y);
      const nextSnap = activeTool === 'wall_pen' && activeWallStartNodeId
        ? computeDraftPoint(rawWorld, activeWallStartNodeId)
        : getSmartSnapPoint(rawWorld, activeWallStartNodeId);
      setSnapCandidate(nextSnap);
      setDraftMousePos(nextSnap.point);
    }
  };
  const refreshFloorPlacement = (screen: Point2D, hover: boolean) => {
    const rawWorld = screenToWorld(screen.x, screen.y);
    if (floorPlacementActive) {
      if (hover) {
        cancelFloorDwell();
        const delay = floorTracking.hover(rawWorld, transform.scale, floorReferences, performance.now());
        if (delay !== null) {
          floorDwellTimer.current = window.setTimeout(() => {
            if (floorPointer.current) floorPlacementEvents.current.refreshFloorPlacement(floorPointer.current, true);
          }, Math.ceil(delay));
        }
      }
      setFloorAcquired(floorTracking.acquired);
    }
    const nextSnap = activeTool === 'wall_pen' && activeWallStartNodeId
      ? computeDraftPoint(rawWorld, activeWallStartNodeId)
      : getSmartSnapPoint(rawWorld, activeWallStartNodeId);
    setSnapCandidate(nextSnap);
    setDraftMousePos(nextSnap.point);
  };
  const floorPlacementEvents = useRef({ refreshFloorPlacement, resetFloorTracking, dimensionA });
  floorPlacementEvents.current = { refreshFloorPlacement, resetFloorTracking, dimensionA };

  useEffect(() => {
    resetFloorTracking('clear');
    return cancelFloorDwell;
  }, [floorPlacementActive, activeTool, state.activeProjectId, state.underlay?.id, state.underlay?.feetPerPixel]);

  useEffect(() => {
    if (!floorPlacementActive) return;
    floorTracking.retainEligible(floorReferences);
    setFloorAcquired(floorTracking.acquired);
    if (floorPointer.current) refreshFloorPlacement(floorPointer.current, false);
  }, [floorPlacementActive, floorReferences, transform, state.settings.gridSnap, state.settings.gridSnapSize, state.settings.orthoMode]);

  useEffect(() => {
    if (!floorPlacementActive) return;
    const blocked = (target: EventTarget | null) => target instanceof HTMLElement &&
      (target.isContentEditable || !!target.closest('input, textarea, select, [role="textbox"], [role="dialog"]'));
    const setOverride = (active: boolean) => {
      if (!floorTracking.setOverride(active)) return;
      cancelFloorDwell();
      lockedSnapNodeRef.current = null;
      setFloorOverride(active);
      setFloorAcquired(floorTracking.acquired);
      if (floorPointer.current) floorPlacementEvents.current.refreshFloorPlacement(floorPointer.current, false);
    };
    let keyCode: string | null = null;
    const restore = () => { keyCode = null; setOverride(false); };
    const down = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) { restore(); return; }
      if (event.defaultPrevented || event.repeat || event.isComposing || event.key.toLowerCase() !== 's' ||
        floorPlacementEvents.current.dimensionA || blocked(event.target) ||
        document.querySelector('[aria-modal="true"]')) return;
      keyCode = event.code;
      setOverride(true);
    };
    const up = (event: KeyboardEvent) => {
      if (keyCode !== null && (keyCode ? event.code === keyCode : event.key.toLowerCase() === 's')) restore();
    };
    const focus = (event: FocusEvent) => { if (blocked(event.target)) restore(); };
    const blur = () => {
      keyCode = null;
      floorPlacementEvents.current.resetFloorTracking('preserve');
    };
    const visibility = () => { if (document.hidden) blur(); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    window.addEventListener('focusin', focus);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      window.removeEventListener('focusin', focus);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [floorPlacementActive, floorTracking]);

  // Zoom controls
  const handleZoom = useCallback((factor: number, centerX?: number, centerY?: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const cx = centerX ?? canvas.width / 2;
    const cy = centerY ?? canvas.height / 2;

    setTransform((prev) => {
      const newScale = Math.max(6, Math.min(120, prev.scale * factor));
      const newX = cx - (cx - prev.x) * (newScale / prev.scale);
      const newY = cy - (cy - prev.y) * (newScale / prev.scale);
      return { scale: newScale, x: newX, y: newY };
    });
  }, []);

  const handleZoomFit = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const entity of roofEntities || []) for (const p of roofPoints(entity)) {
      minX = Math.min(minX,p.x); maxX = Math.max(maxX,p.x); minY = Math.min(minY,p.y); maxY = Math.max(maxY,p.y);
    }
    for(const entity of visibleFoundation||[])for(const p of foundationFootprint(entity)??foundationPoints(entity)){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
    // Include nodes in bounding box
    if (state.nodes.length > 0) {
      state.nodes.forEach((n) => {
        minX = Math.min(minX, n.x);
        maxX = Math.max(maxX, n.x);
        minY = Math.min(minY, n.y);
        maxY = Math.max(maxY, n.y);
      });
    }

    // Include underlay in bounding box if it exists and is visible
    if (state.underlay && state.underlay.isVisible && underlayImageRef.current) {
      const uw = underlayImageRef.current.naturalWidth * state.underlay.feetPerPixel;
      const uh = underlayImageRef.current.naturalHeight * state.underlay.feetPerPixel;
      minX = Math.min(minX, state.underlay.worldX);
      maxX = Math.max(maxX, state.underlay.worldX + uw);
      minY = Math.min(minY, state.underlay.worldY);
      maxY = Math.max(maxY, state.underlay.worldY + uh);
    }

    // If still nothing found, use default view
    if (minX === Infinity) {
      setTransform({ scale: 24, x: 200, y: 150 });
      return;
    }

    const pad = 6; // 6ft padding
    minX -= pad;
    maxX += pad;
    minY -= pad;
    maxY += pad;

    const widthFt = Math.max(10, maxX - minX);
    const heightFt = Math.max(10, maxY - minY);

    const scaleX = canvas.clientWidth / widthFt;
    const scaleY = canvas.clientHeight / heightFt;
    const newScale = Math.max(10, Math.min(60, Math.min(scaleX, scaleY) * 0.85));

    const centerFtX = (minX + maxX) / 2;
    const centerFtY = (minY + maxY) / 2;

    const newX = canvas.clientWidth / 2 - centerFtX * newScale;
    const newY = canvas.clientHeight / 2 - centerFtY * newScale;

    setTransform({ scale: newScale, x: newX, y: newY });
  };

  // 1. Auto-Fit Viewport on Project Load or Switch
  useEffect(() => {
    if (state.activeProjectId !== lastProjectId.current) {
      lastProjectId.current = state.activeProjectId;
      // Fit the committed workspace before the browser can accept drawing input.
      // A delayed fit can move an already placed transient vertex under the pointer.
      handleZoomFit();
    }
  }, [state.activeProjectId]);

  // 2. Auto-Zoom-Fit on new underlay import (WITHOUT overwriting feetPerPixel)
  useEffect(() => {
    const underlay = state.underlay;
    const source = underlay?.src || underlay?.url;
    if (source && source !== lastUnderlayId.current) {
      lastUnderlayId.current = source;
      setTimeout(handleZoomFit, 100);
    }
  }, [state.underlay?.src, state.underlay?.url]);

  // Prevent default for wheel and touchmove events (passive event listener fix)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const clientX = e.clientX - rect.left;
      const clientY = e.clientY - rect.top;

      const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
      handleZoom(zoomFactor, clientX, clientY);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    };

    container.addEventListener('wheel', onWheel, { passive: false });
    container.addEventListener('touchmove', onTouchMove, { passive: false });

    return () => {
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('touchmove', onTouchMove);
    };
  }, [handleZoom]);

  // Keyboard shortcut listener (Delete, Escape, Space, universal M)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && calibrationReview) {
        e.preventDefault();
        setCalibrationReview(null);
        return;
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement || (e.target instanceof HTMLElement && e.target.isContentEditable)) return;
      if(e.defaultPrevented)return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (roofEntities||foundationEntities||siteEntities) return; // App owns specialist deletion.
        if (selection.type !== 'none') {
          e.preventDefault();
          onDeleteSelected();
        }
      } else if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey && activeTool === 'wall_pen' && !dimensionA && state.settings.wallJustification !== 'centerline') {
        e.preventDefault();
        setWallFlipSide((prev) => (prev === 1 ? -1 : 1));
      } else if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey && !dimensionA && !document.querySelector('[aria-modal="true"]')) {
        e.preventDefault();
        onToolChange('ruler_measure');
        return;
      } else if ((e.key === 'v' || e.key === 'V') && !e.ctrlKey && !e.metaKey && !e.altKey && !dimensionA && !document.querySelector('[aria-modal="true"]')) {
        e.preventDefault();
        onToolChange('select');
        return;
      } else if ((e.key === 't' || e.key === 'T') && !e.ctrlKey && !e.metaKey && !e.altKey && !dimensionA && !document.querySelector('[aria-modal="true"]')) {
        e.preventDefault();
        onToolChange('text_label');
        return;
      } else if (e.key === 'Escape' && overlayDragRef.current) {
        e.preventDefault();
        cancelOverlayDrag(true);
        return;
      } else if (!roofEntities && !foundationEntities && !siteEntities && !e.ctrlKey && !e.metaKey && !e.altKey && !dimensionA && !document.querySelector('[aria-modal="true"]')) {
        const lower = e.key.toLowerCase();
        const shortcutMap: Record<string, ActiveTool> = isElevationWorkspace
          ? {
              r: 'elevation_surface_rect',
              p: 'elevation_surface_polygon',
              d: 'elevation_divide_surface',
              o: 'elevation_opening_rect',
              g: 'elevation_opening_polygon',
              l: 'elevation_linear',
            }
          : {
              w: 'wall_pen',
              r: 'room_box',
              p: 'floor_polygon',
            };
        if (isElevationWorkspace && e.key === 'Enter' && elevationDraftPoints.length >= 2) {
          e.preventDefault();
          finishElevationMultiPointDraft(elevationDraftPoints);
          return;
        }
        if (lower in shortcutMap) {
          e.preventDefault();
          onToolChange(shortcutMap[lower]);
          return;
        }
        if (e.key === 'Escape') {
          if (roofMoveRef.current || foundationMoveRef.current) {
            e.preventDefault();
            clearRoofMove(true);
            clearFoundationMove(true);
            return;
          }
          if (isElevationWorkspace && (elevationMoveRef.current || elevationMarqueeRef.current)) {
            e.preventDefault();
            clearElevationMove(true);
            elevationMarqueeRef.current = null;
            setElevationMarquee(null);
            return;
          }
          if (isElevationWorkspace && elevationDraftPoints.length > 0) {
            e.preventDefault();
            setElevationDraftPoints([]);
            setElevationCursor(null);
            setElevationError(null);
            return;
          }
          if (activeTool === 'ruler_measure') {
            e.preventDefault();
            const esc = escapeTapeMeasure(tapeMeasure);
            setTapeMeasure(esc.next);
            if (esc.exitTool) {
              setTapeUnderlayRefMode(false);
              onToolChange('select');
            }
            return;
          }
          setCorrection(null);setPendingWallStart(null);pendingStartWall.current=undefined;pendingStartState.current=null;wallPenChainRef.current=null;setFloorPolygonDraft([]);
          clearFoundationDrag();clearRoofDrag();roofSession.cancel();setRoofVertices([]); setRoofCursor(null); setRoofSnapResult(null); setRoofVertex(null);
          setActiveWallStartNodeId(null);
          setDraftMousePos(null);
          setRoomBoxStart(null);
          setTapeMeasure(createIdleTapeMeasure());
          lockedSnapNodeRef.current = null;
          onSelect({ type: 'none' });
          onToolChange('select');
        }
      } else if (e.key === 'Escape') {
        if (
          roofDrag.current ||
          foundationDrag.current ||
          roofMoveRef.current ||
          foundationMoveRef.current ||
          siteDrag.current ||
          siteMoveRef.current ||
          siteHandleDragRef.current
        ) {
          e.preventDefault();
          clearRoofDrag();
          clearFoundationDrag();
          clearRoofMove(true);
          clearFoundationMove(true);
          clearSiteDrag();
          clearSiteMove(true);
          clearSiteHandleDrag(true);
          setSiteFeedback(null);
          return;
        }
        if (siteEntities && siteSession.points.length > 0) {
          e.preventDefault();
          siteSession.cancel();
          setSiteVertices([]);
          setSiteCursor(null);
          setSiteSnapResult(null);
          setSiteFeedback(null);
          setDimensionError('');
          return;
        }
        if (foundationEntities && isFoundationPointTool(activeTool)) {
          e.preventDefault();
          setFoundationCursor(null);
          setFoundationSnapResult(null);
          onToolChange('select');
          return;
        }
        if (activeTool === 'ruler_measure') {
          e.preventDefault();
          const esc = escapeTapeMeasure(tapeMeasure);
          setTapeMeasure(esc.next);
          if (esc.exitTool) {
            setTapeUnderlayRefMode(false);
            onToolChange('select');
          }
          return;
        }
        setCorrection(null);setPendingWallStart(null);pendingStartWall.current=undefined;pendingStartState.current=null;wallPenChainRef.current=null;setFloorPolygonDraft([]);
        clearFoundationDrag();clearRoofDrag();roofSession.cancel();setRoofVertices([]); setRoofCursor(null); setRoofSnapResult(null); setRoofVertex(null);
        clearSiteDrag();siteSession.cancel();setSiteVertices([]);setSiteCursor(null);setSiteSnapResult(null);setSiteFeedback(null);
        setActiveWallStartNodeId(null);
        setDraftMousePos(null);
        setRoomBoxStart(null);
        setTapeMeasure(createIdleTapeMeasure());
        lockedSnapNodeRef.current = null;
        onSelect({ type: 'none' });
        onToolChange('select');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selection, onDeleteSelected, onSelect, onToolChange, roofEntities, foundationEntities, siteEntities, isElevationWorkspace, elevationDraftPoints, finishElevationMultiPointDraft, roofSession, siteSession, dimensionA, activeTool, tapeMeasure, calibrationReview, state.settings.wallJustification, cancelOverlayDrag, clearRoofMove, clearFoundationMove, clearSiteDrag, clearSiteMove, clearSiteHandleDrag]);

  // Main rendering function
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle high DPI
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();

    if (canvas.width !== rect.width * dpr || canvas.height !== rect.height * dpr) {
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    // Background & Theme styling
    const theme = state.settings.theme || 'dark';
    let bgCol = '#090d16';
    let minorGridCol = 'rgba(255, 255, 255, 0.04)';
    let majorGridCol = 'rgba(255, 255, 255, 0.09)';
    let wallOutlineCol = '#334155';
    let wallExtCol = '#475569';
    let textPrimaryCol = '#e2e8f0';
    let textDimCol = '#94a3b8';

    if (theme === 'light') {
      bgCol = '#f8fafc';
      minorGridCol = 'rgba(0, 0, 0, 0.06)';
      majorGridCol = 'rgba(0, 0, 0, 0.14)';
      wallOutlineCol = '#94a3b8';
      wallExtCol = '#64748b';
      textPrimaryCol = '#0f172a';
      textDimCol = '#475569';
    } else if (theme === 'blueprint') {
      bgCol = '#0b2545';
      minorGridCol = 'rgba(255, 255, 255, 0.08)';
      majorGridCol = 'rgba(255, 255, 255, 0.2)';
      wallOutlineCol = '#134074';
      wallExtCol = '#8da9c4';
      textPrimaryCol = '#ffffff';
      textDimCol = '#cbd5e1';
    }

    ctx.fillStyle = bgCol;
    ctx.fillRect(0, 0, width, height);

    const { scale, x: panX, y: panY } = transform;

    const isEntitySelected = (type: string, id: string) => {
      if (selection.type === type && selection.id === id) return true;
      if (selection.type === 'multiple' && selection.ids?.includes(id)) return true;
      return false;
    };

    // --- DRAW UNDERLAY IMAGE (BLUEPRINT) ---
    const underlay = state.underlay;
    const img = underlayImageRef.current;
    if (underlay && underlay.isVisible && img && img.complete && img.naturalWidth !== 0) {
      ctx.save();
      const feetPerPixel = underlay.feetPerPixel || 0.05;
      const screenPos = worldToScreen(underlay.worldX || 0, underlay.worldY || 0);
      const renderWidth = img.naturalWidth * feetPerPixel * scale;
      const renderHeight = img.naturalHeight * feetPerPixel * scale;

      // Draw Image
      ctx.globalAlpha = underlay.opacity ?? 0.7;
      ctx.drawImage(img, screenPos.x, screenPos.y, renderWidth, renderHeight);
      ctx.globalAlpha = 1.0;

      // Draw subtle bounding box when selected/unlocked so user can always see location
      if (!underlay.isLocked || isEntitySelected('underlay', 'underlay_main')) {
        ctx.strokeStyle = '#3b82f6';
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = isEntitySelected('underlay', 'underlay_main') ? 3 : 1.5;
        ctx.strokeRect(screenPos.x, screenPos.y, renderWidth, renderHeight);
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // Draw Grid
    const gridFt = state.settings.gridSnapSize || 1.0;
    const gridPixels = gridFt * scale;

    if (gridPixels >= 8) {
      const startWorldX = Math.floor(-panX / gridPixels) * gridFt;
      const endWorldX = Math.ceil((width - panX) / gridPixels) * gridFt;
      const startWorldY = Math.floor(-panY / gridPixels) * gridFt;
      const endWorldY = Math.ceil((height - panY) / gridPixels) * gridFt;

      // Minor grid lines
      ctx.lineWidth = 1;
      ctx.strokeStyle = minorGridCol;
      ctx.beginPath();
      for (let gx = startWorldX; gx <= endWorldX; gx += gridFt) {
        const sx = gx * scale + panX;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, height);
      }
      for (let gy = startWorldY; gy <= endWorldY; gy += gridFt) {
        const sy = gy * scale + panY;
        ctx.moveTo(0, sy);
        ctx.lineTo(width, sy);
      }
      ctx.stroke();

      // Major grid lines (every 5ft or 10ft)
      const majorStep = gridFt < 1 ? 5 : 5;
      ctx.strokeStyle = majorGridCol;
      ctx.beginPath();
      for (let gx = Math.floor(startWorldX / majorStep) * majorStep; gx <= endWorldX; gx += majorStep) {
        const sx = gx * scale + panX;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, height);
      }
      for (let gy = Math.floor(startWorldY / majorStep) * majorStep; gy <= endWorldY; gy += majorStep) {
        const sy = gy * scale + panY;
        ctx.moveTo(0, sy);
        ctx.lineTo(width, sy);
      }
      ctx.stroke();

      // CAD Origin Axes Rendering
      const originScreen = worldToScreen(0, 0);
      
      // X-Axis (Red horizontal line along Y=0)
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)'; // red-500 with opacity
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, originScreen.y);
      ctx.lineTo(width, originScreen.y);
      ctx.stroke();

      // Y-Axis (Green vertical line along X=0)
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.5)'; // green-500 with opacity
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(originScreen.x, 0);
      ctx.lineTo(originScreen.x, height);
      ctx.stroke();

      // Label origin point cleanly as (0, 0)
      ctx.fillStyle = textDimCol;
      ctx.font = '600 10px font-mono';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('(0, 0)', originScreen.x + 4, originScreen.y + 4);
    }

    const nodeMap = new Map<string, CadNode>();
    state.nodes.forEach((n) => nodeMap.set(n.id, n));

    // 1. Draw Decks & Hardscapes
    state.decks.forEach((deck) => {
      if (deck.points.length < 3) return;
      const isSelected = isEntitySelected('deck', deck.id);
      ctx.beginPath();
      deck.points.forEach((p, idx) => {
        const sp = worldToScreen(p.x, p.y);
        if (idx === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      });
      ctx.closePath();
      ctx.fillStyle = isSelected ? 'rgba(245, 158, 11, 0.3)' : 'rgba(180, 83, 9, 0.16)';
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#38bdf8' : '#b45309';
      ctx.lineWidth = isSelected ? 3 : 2;
      ctx.stroke();

      // Deck Label
      const cent = calculatePolygonCentroid(deck.points);
      const scent = worldToScreen(cent.x, cent.y);
      ctx.fillStyle = isSelected ? '#38bdf8' : '#f59e0b';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(deck.name, scent.x, scent.y - 6);
      ctx.fillStyle = isSelected ? '#e2e8f0' : '#d97706';
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillText(`${deck.area} SF Timber Deck`, scent.x, scent.y + 8);
    });

    state.hardscapes.forEach((h) => {
      if (h.points.length < 3) return;
      const isSelected = isEntitySelected('hardscape', h.id);
      ctx.beginPath();
      h.points.forEach((p, idx) => {
        const sp = worldToScreen(p.x, p.y);
        if (idx === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      });
      ctx.closePath();
      ctx.fillStyle = isSelected ? 'rgba(56, 189, 248, 0.25)' : 'rgba(100, 116, 139, 0.2)';
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#38bdf8' : '#64748b';
      ctx.lineWidth = isSelected ? 2.5 : 1.5;
      ctx.stroke();

      const cent = calculatePolygonCentroid(h.points);
      const scent = worldToScreen(cent.x, cent.y);
      ctx.fillStyle = isSelected ? '#38bdf8' : '#94a3b8';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${h.name} (${h.area} SF)`, scent.x, scent.y);
    });

    // 2. Draw Detected Room Polygons (Faces)
    const roomFaces = state.rooms.map(room => {
      const wallThicknesses = room.wallIds.map(wid => {
        const wall = state.walls.find(w => w.id === wid);
        return wall ? getWallThickness(wall) : (state.settings.defaultWallThickness || 0.375);
      });
      return {
        ...room,
        netInteriorPoints: getNetInteriorPolygon(room.points, wallThicknesses)
      };
    });

    roomFaces.forEach((room) => {
      if (room.points.length < 3) return;
      const isSelected = isEntitySelected('room', room.id);

      ctx.beginPath();
      room.points.forEach((pt, idx) => {
        const sp = worldToScreen(pt.x, pt.y);
        if (idx === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      });
      ctx.closePath();

      // Color-coded room polygon tint by usage category
      const roomCat = getRoomCategory(room.name);
      let fillCol = state.settings.theme === 'light'
        ? roomCat.fillColorLight
        : state.settings.theme === 'blueprint'
        ? roomCat.fillColorBlueprint
        : roomCat.fillColorDark;

      if (isSelected) {
        fillCol = 'rgba(56, 189, 248, 0.32)';
      }

      ctx.fillStyle = fillCol;
      ctx.fill();

      // Category perimeter accent border
      ctx.strokeStyle = isSelected ? '#38bdf8' : roomCat.color + '55';
      ctx.lineWidth = isSelected ? 2.5 : 1;
      ctx.stroke();

      // Room Area & Name Callout Centroid
      if (state.settings.showRoomLabels) {
        const scent = worldToScreen(room.centroid.x, room.centroid.y);
        ctx.save();
        ctx.fillStyle = isSelected ? '#ffffff' : state.settings.theme === 'light' ? '#0f172a' : '#f8fafc';
        ctx.font = '700 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(room.name, scent.x, scent.y - 9);

        // Area badge & Finish tag
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.fillStyle = isSelected ? '#38bdf8' : roomCat.color;
        
        // Fix: Use net interior area instead of centerline area to match MTO Matrix
        const wallThicknesses = room.wallIds.map(wid => {
          const wall = state.walls.find(w => w.id === wid);
          return wall ? getWallThickness(wall) : (state.settings.defaultWallThickness || 0.375);
        });
        const netInteriorPoints = getNetInteriorPolygon(room.points, wallThicknesses);
        const netArea = Math.abs(calculateSignedPolygonArea(netInteriorPoints));
        const displayArea = Math.round(netArea * 10) / 10;

        const areaStr = state.settings.unitSystem === 'metric'
          ? `${(displayArea * 0.092903).toFixed(1)} m²`
          : `${displayArea.toFixed(1)} SF`;
        const finishLabel = room.floorFinish.replace(/_/g, ' ');
        ctx.fillText(`${areaStr} • ${finishLabel}`, scent.x, scent.y + 8);
        ctx.restore();
      }
    });

    // 4. Draw Walls (Framing + Finish outline + Centerline) with T-Junction Partition Clipping (Part B)
    const wallClassifications = classifyWalls(state.walls, state.rooms);
    const detectedShells = detectFloorExteriorShells(state.nodes, state.walls, state.rooms);
    const closedShellWallIds = new Set<string>();
    detectedShells.forEach((s) => {
      if (s.status === 'closed') s.wallIds.forEach((wid) => closedShellWallIds.add(wid));
    });

    // 3b. Non-interactive Floor Platform Intermediate Bearing / Support Beam Line Overlays
    if (
      !foundationEntities &&
      !roofEntities &&
      !siteEntities &&
      !isElevationWorkspace &&
      (floorLayerVisibility === 'all' || floorLayerVisibility === 'framing_finishes')
    ) {
      for (const shell of detectedShells) {
        if (shell.status !== 'closed' || shell.exteriorFacePolygon.length < 3) continue;
        const platform = resolveShellPlatformSpec(shell, state);
        if (platform.system !== '2x10_spf' && platform.system !== '2x12_spf') continue;
        const framingCalc = computeFloorPlatformFraming(shell, platform, {
          maxDimensionalJoistStockFt,
        });
        if (framingCalc.effectiveInteriorBeams <= 0 || framingCalc.shortSpan <= 0.25) continue;

        const beamDef = FLOOR_PLATFORM_BEARING_BEAM_DEFS[framingCalc.bearingBeamSpec];
        const placementWord = framingCalc.bearingBeamPlacement === 'flush' ? 'Flush' : 'Drop';
        const overlayLabel =
          framingCalc.bearingBeamSpec === 'none'
            ? beamDef.canvasLabel
            : `${beamDef.canvasLabel} ${placementWord} Beam`;
        const strokeColor =
          state.settings.theme === 'light'
            ? 'rgba(180, 83, 9, 0.58)'
            : 'rgba(245, 158, 11, 0.62)';
        const pillBg =
          state.settings.theme === 'light'
            ? 'rgba(255, 251, 235, 0.88)'
            : 'rgba(15, 23, 42, 0.80)';
        const pillText = state.settings.theme === 'light' ? '#92400e' : '#fcd34d';

        ctx.save();
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([8, 5]);

        const k = framingCalc.effectiveInteriorBeams;
        for (let i = 1; i <= k; i++) {
          const jOffset = framingCalc.minJ + (i / (k + 1)) * framingCalc.shortSpan;
          const segs = clipAxisLineToPolygon(
            shell.exteriorFacePolygon,
            framingCalc.uJoist,
            framingCalc.uDist,
            jOffset
          );
          for (const seg of segs) {
            const p1 = worldToScreen(seg.start.x, seg.start.y);
            const p2 = worldToScreen(seg.end.x, seg.end.y);
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();

            if (Math.hypot(p2.x - p1.x, p2.y - p1.y) >= 72) {
              const mx = (p1.x + p2.x) / 2;
              const my = (p1.y + p2.y) / 2;
              ctx.save();
              ctx.setLineDash([]);
              ctx.font = '600 9.5px system-ui, sans-serif';
              const tw = ctx.measureText(overlayLabel).width + 10;
              ctx.fillStyle = pillBg;
              ctx.fillRect(mx - tw / 2, my - 7.5, tw, 15);
              ctx.strokeStyle = strokeColor;
              ctx.lineWidth = 0.75;
              ctx.strokeRect(mx - tw / 2, my - 7.5, tw, 15);
              ctx.fillStyle = pillText;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(overlayLabel, mx, my);
              ctx.restore();
            }
          }
        }
        ctx.restore();
      }
    }
    const roomWallIds = new Set<string>();
    state.rooms.forEach((r) => (r.wallIds || []).forEach((wid) => roomWallIds.add(wid)));

    state.walls.forEach((wall) => {
      const geom = getWallGeometry(wall, nodeMap);
      if (!geom) return;

      const isSelected = isEntitySelected('wall', wall.id);
      const isExtWall = isExteriorEnvelopeWall(wall);

      // Decoupled visual endpoint offsets for interior partitions (zero impact on FLR-05B wallMeasurements)
      const { startOffset, endOffset } = computePartitionVisualEndpointOffsets(
        wall,
        state.walls,
        nodeMap,
        isExtWall
      );
      if (!isExtWall && geom.length + startOffset + endOffset <= 1e-4) return;

      const renderStart = isExtWall
        ? geom.start
        : { x: geom.start.x - geom.dir.x * startOffset, y: geom.start.y - geom.dir.y * startOffset };
      const renderEnd = isExtWall
        ? geom.end
        : { x: geom.end.x + geom.dir.x * endOffset, y: geom.end.y + geom.dir.y * endOffset };
      if (distance(renderStart, renderEnd) <= 1e-4) return;

      const s1 = worldToScreen(renderStart.x, renderStart.y);
      const s2 = worldToScreen(renderEnd.x, renderEnd.y);

      const clStartOffset = isExtWall ? 0 : Math.min(0, startOffset);
      const clEndOffset = isExtWall ? 0 : Math.min(0, endOffset);
      const clStart =
        clStartOffset !== 0
          ? { x: geom.start.x - geom.dir.x * clStartOffset, y: geom.start.y - geom.dir.y * clStartOffset }
          : geom.start;
      const clEnd =
        clEndOffset !== 0
          ? { x: geom.end.x + geom.dir.x * clEndOffset, y: geom.end.y + geom.dir.y * clEndOffset }
          : geom.end;
      const c1 = worldToScreen(clStart.x, clStart.y);
      const c2 = worldToScreen(clEnd.x, clEnd.y);

      const halfThickPx = (wall.thickness / 2) * scale;

      // Draw Wall Body (exterior keeps square caps; interior uses butt caps with per-endpoint visual offsets)
      ctx.save();
      ctx.lineCap = isExtWall ? 'square' : 'butt';
      ctx.lineJoin = 'miter';

      // Outline fill
      ctx.lineWidth = Math.max(3, wall.thickness * scale);
      ctx.strokeStyle = isSelected
        ? '#38bdf8'
        : wall.wallType === 'exterior_2x6'
        ? '#475569'
        : '#334155';
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.stroke();

      // Exterior wall accent skin
      if (wall.wallType === 'exterior_2x6' || wall.isExteriorManualOverride) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#0284c7';
        ctx.beginPath();
        const nx = geom.normal.x * halfThickPx;
        const ny = geom.normal.y * halfThickPx;
        ctx.moveTo(s1.x + nx, s1.y + ny);
        ctx.lineTo(s2.x + nx, s2.y + ny);
        ctx.stroke();
      }

      // Centerline (clamps positive L-corner extensions to 0 so line terminates cleanly at node)
      ctx.lineWidth = 1;
      ctx.strokeStyle = isSelected ? '#7dd3fc' : 'rgba(255, 255, 255, 0.2)';
      ctx.beginPath();
      ctx.moveTo(c1.x, c1.y);
      ctx.lineTo(c2.x, c2.y);
      ctx.stroke();

      // Freestanding / unclosed wall centerline callout only (closed shells & rooms use Part A architectural dimensions below)
      if (
        state.settings.showDimensions &&
        geom.length >= 2.0 &&
        !closedShellWallIds.has(wall.id) &&
        !roomWallIds.has(wall.id)
      ) {
        const midX = (s1.x + s2.x) / 2;
        const midY = (s1.y + s2.y) / 2;
        const dimOffset = halfThickPx + 14;
        const dimX = midX + geom.normal.x * dimOffset;
        const dimY = midY + geom.normal.y * dimOffset;

        ctx.save();
        ctx.translate(dimX, dimY);
        let angle = geom.angleRad;
        if (angle > Math.PI / 2 || angle < -Math.PI / 2) {
          angle += Math.PI;
        }
        ctx.rotate(angle);
        ctx.fillStyle = isSelected ? '#38bdf8' : '#94a3b8';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(formatLength(geom.length), 0, 0);
        ctx.restore();
      }

      ctx.restore();
    });

    // 4b. Architectural Canvas Dimensions (Part A: Outside Exterior Face Runs + Inside Clear Room Dimensions)
    if (state.settings.showDimensions) {
      const drawEdgeDimension = (
        p1: Point2D,
        p2: Point2D,
        polygon: Point2D[],
        placeOutside: boolean,
        offsetPx: number,
        color: string,
        avoidScreenPoint?: { x: number; y: number }
      ) => {
        const edgeLen = distance(p1, p2);
        if (edgeLen < 1.5) return;
        const midWorld = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
        const dx = (p2.x - p1.x) / edgeLen;
        const dy = (p2.y - p1.y) / edgeLen;
        let nx = -dy;
        let ny = dx;
        const testPt = { x: midWorld.x + nx * 0.05, y: midWorld.y + ny * 0.05 };
        const testInside = isPointInPolygon(testPt, polygon);
        if ((placeOutside && testInside) || (!placeOutside && !testInside)) {
          nx = -nx;
          ny = -ny;
        }
        const sMid = worldToScreen(midWorld.x, midWorld.y);
        const dimX = sMid.x + nx * offsetPx;
        const dimY = sMid.y + ny * offsetPx;
        if (avoidScreenPoint && Math.hypot(dimX - avoidScreenPoint.x, dimY - avoidScreenPoint.y) < 18) {
          return;
        }
        let angle = Math.atan2(dy, dx);
        if (angle > Math.PI / 2 || angle < -Math.PI / 2) {
          angle += Math.PI;
        }
        ctx.save();
        ctx.translate(dimX, dimY);
        ctx.rotate(angle);
        ctx.fillStyle = color;
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(formatLength(edgeLen), 0, 0);
        ctx.restore();
      };

      // A1. Closed Exterior Shell Dimensions — strictly OUTSIDE, merging collinear split edges
      for (const sh of detectedShells) {
        if (sh.status !== 'closed' || sh.exteriorFacePolygon.length < 3) continue;
        const poly = sh.exteriorFacePolygon;
        const n = poly.length;
        // Merge consecutive collinear edges into continuous exterior facade runs
        const mergedRuns: Array<{ start: Point2D; end: Point2D }> = [];
        for (let i = 0; i < n; i++) {
          const a = poly[i];
          const b = poly[(i + 1) % n];
          const len = distance(a, b);
          if (len <= 1e-6) continue;
          const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
          const prev = mergedRuns[mergedRuns.length - 1];
          if (prev) {
            const pLen = distance(prev.start, prev.end);
            const pDir = { x: (prev.end.x - prev.start.x) / pLen, y: (prev.end.y - prev.start.y) / pLen };
            const cross = Math.abs(pDir.x * dir.y - pDir.y * dir.x);
            const dot = pDir.x * dir.x + pDir.y * dir.y;
            if (cross < 1e-4 && dot > 0.99) {
              prev.end = b;
              continue;
            }
          }
          mergedRuns.push({ start: a, end: b });
        }
        // Check wrap-around collinearity between last and first run
        if (mergedRuns.length >= 2) {
          const first = mergedRuns[0];
          const last = mergedRuns[mergedRuns.length - 1];
          const fLen = distance(first.start, first.end);
          const lLen = distance(last.start, last.end);
          const fDir = { x: (first.end.x - first.start.x) / fLen, y: (first.end.y - first.start.y) / fLen };
          const lDir = { x: (last.end.x - last.start.x) / lLen, y: (last.end.y - last.start.y) / lLen };
          if (Math.abs(fDir.x * lDir.y - fDir.y * lDir.x) < 1e-4 && fDir.x * lDir.x + fDir.y * lDir.y > 0.99) {
            first.start = last.start;
            mergedRuns.pop();
          }
        }

        for (const run of mergedRuns) {
          drawEdgeDimension(run.start, run.end, poly, true, 16, '#cbd5e1');
        }
      }

      // A1b. Floor Gable Exterior Envelope Canvas Indicators (exterior-face accent bar + end-ticks + pill badge)
      if (!roofEntities && !foundationEntities && (state.floorGables?.length ?? 0) > 0) {
        const gableOverlays = computeFloorGableCanvasOverlays(state, detectedShells);
        const isLightTheme = state.settings.theme === 'light';
        for (const ov of gableOverlays) {
          const isSpotlighted = highlightedGableId === ov.gableId;
          const isUnresolved = ov.status === 'unquantified';
          const sStart = worldToScreen(ov.startPt.x, ov.startPt.y);
          const sEnd = worldToScreen(ov.endPt.x, ov.endPt.y);
          const barLenPx = Math.hypot(sEnd.x - sStart.x, sEnd.y - sStart.y);
          if (barLenPx < 8) continue;

          const nx = ov.outwardNormal.x;
          const ny = ov.outwardNormal.y;
          const barOffsetPx = 10;
          const bx1 = sStart.x + nx * barOffsetPx;
          const by1 = sStart.y + ny * barOffsetPx;
          const bx2 = sEnd.x + nx * barOffsetPx;
          const by2 = sEnd.y + ny * barOffsetPx;

          const accentColor = isUnresolved
            ? isLightTheme
              ? '#d97706'
              : '#f59e0b'
            : isSpotlighted
            ? isLightTheme
              ? '#d97706'
              : '#fbbf24'
            : isLightTheme
            ? '#0284c7'
            : '#38bdf8';

          ctx.save();
          // Dashed exterior-face accent bar
          ctx.strokeStyle = accentColor;
          ctx.lineWidth = isSpotlighted || isUnresolved ? 3.5 : 2.5;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(bx1, by1);
          ctx.lineTo(bx2, by2);
          ctx.stroke();

          // Crisp perpendicular end-ticks
          ctx.setLineDash([]);
          ctx.lineWidth = 2;
          const tickHalf = 5;
          ctx.beginPath();
          ctx.moveTo(bx1 - nx * tickHalf, by1 - ny * tickHalf);
          ctx.lineTo(bx1 + nx * tickHalf, by1 + ny * tickHalf);
          ctx.moveTo(bx2 - nx * tickHalf, by2 - ny * tickHalf);
          ctx.lineTo(bx2 + nx * tickHalf, by2 + ny * tickHalf);
          ctx.stroke();

          // Compact pill badge outside the dimension line, aligned with the wall orientation
          const midX = (sStart.x + sEnd.x) / 2 + nx * 34;
          const midY = (sStart.y + sEnd.y) / 2 + ny * 34;
          let badgeAngle = Math.atan2(sEnd.y - sStart.y, sEnd.x - sStart.x);
          if (badgeAngle > Math.PI / 2) badgeAngle -= Math.PI;
          else if (badgeAngle < -Math.PI / 2) badgeAngle += Math.PI;
          const badgeText = isUnresolved
            ? `⚠ ${ov.label} · Unresolved`
            : `▲ ${ov.label} · ${ov.pitchRise}:12${ov.isPartialSpan ? ` · ${ov.spanFt.toFixed(0)}'` : ''}`;
          ctx.font = '600 11px Inter, system-ui, sans-serif';
          const textW = ctx.measureText(badgeText).width;
          const pillW = textW + 14;
          const pillH = 20;
          const radius = pillH / 2;

          ctx.translate(midX, midY);
          ctx.rotate(badgeAngle);
          ctx.fillStyle = isLightTheme
            ? 'rgba(255, 255, 255, 0.94)'
            : state.settings.theme === 'blueprint'
            ? 'rgba(12, 35, 64, 0.92)'
            : 'rgba(15, 23, 42, 0.92)';
          ctx.strokeStyle = accentColor;
          ctx.lineWidth = isSpotlighted ? 2 : 1.25;
          ctx.beginPath();
          ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, radius);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isSpotlighted || isUnresolved ? accentColor : isLightTheme ? '#0f172a' : '#e0f2fe';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(badgeText, 0, 0.5);
          ctx.restore();
        }
      }

      // A2. Clear Interior Room Dimensions — strictly INSIDE each room via getNetInteriorPolygon
      for (const room of state.rooms) {
        if (!room.points || room.points.length < 3) continue;
        const thicknesses = (room.wallIds || []).map((wid) => {
          const w = state.walls.find((wall) => wall.id === wid);
          return w ? getWallThickness(w) : state.settings.defaultWallThickness || 0.375;
        });
        const netPoly = getNetInteriorPolygon(room.points, thicknesses);
        if (netPoly.length < 3) continue;
        const centroidScreen = worldToScreen(room.centroid.x, room.centroid.y);
        for (let i = 0; i < netPoly.length; i++) {
          drawEdgeDimension(
            netPoly[i],
            netPoly[(i + 1) % netPoly.length],
            netPoly,
            false,
            13,
            '#94a3b8',
            centroidScreen
          );
        }
      }
    }

    // 5. Draw Apertures (Doors, Windows, Openings)
    state.apertures.forEach((ap) => {
      const parentWall = state.walls.find((w) => w.id === ap.wallId);
      if (!parentWall) return;

      const geom = getApertureGeometry(ap, parentWall, nodeMap);
      if (!geom) return;

      const isSelected = isEntitySelected('aperture', ap.id);
      const sStart = worldToScreen(geom.start.x, geom.start.y);
      const sEnd = worldToScreen(geom.end.x, geom.end.y);
      const sCenter = worldToScreen(geom.center.x, geom.center.y);
      const wallHalfThickPx = (parentWall.thickness / 2) * scale;
      const apWidthPx = geom.width * scale;

      ctx.save();

      // Clear wall opening slot
      ctx.strokeStyle = '#0b0f19';
      ctx.lineWidth = Math.max(4, parentWall.thickness * scale + 2);
      ctx.beginPath();
      ctx.moveTo(sStart.x, sStart.y);
      ctx.lineTo(sEnd.x, sEnd.y);
      ctx.stroke();

      // Frame jambs
      ctx.fillStyle = isSelected ? '#38bdf8' : '#cbd5e1';
      const jambSize = 3;
      ctx.fillRect(sStart.x - jambSize / 2, sStart.y - jambSize / 2, jambSize, jambSize);
      ctx.fillRect(sEnd.x - jambSize / 2, sEnd.y - jambSize / 2, jambSize, jambSize);

      if (ap.type.startsWith('window_')) {
        // Window architectural symbol: 3 parallel lines & sill
        const nx = geom.normal.x * wallHalfThickPx;
        const ny = geom.normal.y * wallHalfThickPx;

        ctx.strokeStyle = isSelected ? '#38bdf8' : '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        // Glass pane line
        ctx.moveTo(sStart.x, sStart.y);
        ctx.lineTo(sEnd.x, sEnd.y);
        ctx.stroke();

        // Exterior & Interior sill lines
        ctx.strokeStyle = isSelected ? '#7dd3fc' : '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sStart.x + nx * 0.8, sStart.y + ny * 0.8);
        ctx.lineTo(sEnd.x + nx * 0.8, sEnd.y + ny * 0.8);
        ctx.moveTo(sStart.x - nx * 0.8, sStart.y - ny * 0.8);
        ctx.lineTo(sEnd.x - nx * 0.8, sEnd.y - ny * 0.8);
        ctx.stroke();

        // Label
        ctx.fillStyle = '#38bdf8';
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        const wIn = Math.round(ap.width * 12);
        const hIn = Math.round(ap.height * 12);
        ctx.fillText(`W${wIn}"x${hIn}"`, sCenter.x + nx * 1.6, sCenter.y + ny * 1.6);
      } else if (ap.type === 'door_garage') {
        // Overhead garage door: segmented rolling panels
        ctx.strokeStyle = isSelected ? '#38bdf8' : '#f59e0b';
        ctx.lineWidth = 3;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(sStart.x, sStart.y);
        ctx.lineTo(sEnd.x, sEnd.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#f59e0b';
        ctx.font = '700 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`GARAGE ${ap.width}'`, sCenter.x, sCenter.y - 6);
      } else if (ap.type === 'door_pocket') {
        // Pocket door: opening + dashed wall pocket recess
        ctx.strokeStyle = isSelected ? '#38bdf8' : '#a855f7';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(sStart.x, sStart.y);
        ctx.lineTo(sEnd.x, sEnd.y);
        ctx.stroke();

        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = '#c084fc';
        ctx.beginPath();
        const isReversed = ap.pocketDirection === 'right';
        const pocketDir = isReversed ? { x: -geom.dir.x, y: -geom.dir.y } : geom.dir;
        const pocketStart = isReversed ? sStart : sEnd;
        const pocketEnd = {
          x: pocketStart.x + pocketDir.x * apWidthPx,
          y: pocketStart.y + pocketDir.y * apWidthPx,
        };
        ctx.moveTo(pocketStart.x, pocketStart.y);
        ctx.lineTo(pocketEnd.x, pocketEnd.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Direction arrow
        const arrowSize = 6;
        const arrowTip = {
          x: pocketStart.x + pocketDir.x * (apWidthPx * 0.8),
          y: pocketStart.y + pocketDir.y * (apWidthPx * 0.8),
        };
        const arrowAngle = Math.atan2(pocketDir.y, pocketDir.x);
        ctx.beginPath();
        ctx.moveTo(arrowTip.x, arrowTip.y);
        ctx.lineTo(
          arrowTip.x - arrowSize * Math.cos(arrowAngle - Math.PI / 6),
          arrowTip.y - arrowSize * Math.sin(arrowAngle - Math.PI / 6)
        );
        ctx.moveTo(arrowTip.x, arrowTip.y);
        ctx.lineTo(
          arrowTip.x - arrowSize * Math.cos(arrowAngle + Math.PI / 6),
          arrowTip.y - arrowSize * Math.sin(arrowAngle + Math.PI / 6)
        );
        ctx.stroke();
      } else if (ap.type === 'door_sliding_patio') {
        // Sliding patio door: two overlapping panels
        ctx.strokeStyle = isSelected ? '#38bdf8' : '#10b981';
        ctx.lineWidth = 2.5;
        const nx = geom.normal.x * (wallHalfThickPx * 0.5);
        const ny = geom.normal.y * (wallHalfThickPx * 0.5);

        ctx.beginPath();
        ctx.moveTo(sStart.x + nx, sStart.y + ny);
        ctx.lineTo(sCenter.x + nx, sCenter.y + ny);
        ctx.moveTo(sCenter.x - nx, sCenter.y - ny);
        ctx.lineTo(sEnd.x - nx, sEnd.y - ny);
        ctx.stroke();
      } else if (ap.type === 'door_bifold_single' || ap.type === 'door_bifold_double') {
        // Bifold door: chevron/accordion panels
        const isDouble = ap.type === 'door_bifold_double';
        const swingNormal = ap.swingSide === 'inward' ? -1 : 1;
        const panelColor = isSelected ? '#38bdf8' : '#34d399';
        ctx.strokeStyle = panelColor;
        ctx.lineWidth = 2.5;

        const drawBifoldPair = (start: Point2D, end: Point2D) => {
          const dx = end.x - start.x;
          const dy = end.y - start.y;
          const spanLen = Math.hypot(dx, dy);
          if (spanLen < 0.01) return;

          const ux = dx / spanLen;
          const uy = dy / spanLen;

          // Single, unified normal vector perpendicular to the segment
          const nx = -uy * swingNormal;
          const ny = ux * swingNormal;

          // Apex is at 1/4 of the span, projected out using the same normal
          const apexOffset = spanLen / 4;
          const apex = {
            x: start.x + (ux * spanLen) / 4 + nx * apexOffset,
            y: start.y + (uy * spanLen) / 4 + ny * apexOffset,
          };

          const mid = {
            x: start.x + (ux * spanLen) / 2,
            y: start.y + (uy * spanLen) / 2,
          };

          ctx.beginPath();
          ctx.moveTo(start.x, start.y);
          ctx.lineTo(apex.x, apex.y);
          ctx.lineTo(mid.x, mid.y);
          ctx.stroke();
        };

        if (isDouble) {
          // Parametric Vector Formula for Symmetric Double Bifold Doors
          const dx_ap = sEnd.x - sStart.x;
          const dy_ap = sEnd.y - sStart.y;
          const L = Math.hypot(dx_ap, dy_ap);
          const ux = dx_ap / L;
          const uy = dy_ap / L;
          const nx = -uy;
          const ny = ux;
          
          const d = ap.swingSide === 'inward' ? -0.2 * L : 0.2 * L;

          // 1. Left/Top Pair (Jamb sStart to Midpoint sCenter)
          const p1 = {
            x: sStart.x + 0.25 * dx_ap + d * nx,
            y: sStart.y + 0.25 * dy_ap + d * ny,
          };
          ctx.beginPath();
          ctx.moveTo(sStart.x, sStart.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.lineTo(sCenter.x, sCenter.y);
          ctx.stroke();

          // 2. Right/Bottom Pair (Jamb sEnd to Midpoint sCenter)
          const p2 = {
            x: sEnd.x - 0.25 * dx_ap + d * nx,
            y: sEnd.y - 0.25 * dy_ap + d * ny,
          };
          ctx.beginPath();
          ctx.moveTo(sEnd.x, sEnd.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.lineTo(sCenter.x, sCenter.y);
          ctx.stroke();
        } else {
          const hinge = ap.hingeSide === 'right' ? sEnd : sStart;
          const moving = ap.hingeSide === 'right' ? sStart : sEnd;
          drawBifoldPair(hinge, moving);
        }

        ctx.fillStyle = panelColor;
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`BIFOLD ${ap.width}'`, sCenter.x, sCenter.y + 12 * swingNormal);

      } else if (ap.type === 'cased_opening') {
        // Cased Opening: Clean opening with dashed header line
        ctx.strokeStyle = isSelected ? '#38bdf8' : '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(sStart.x, sStart.y);
        ctx.lineTo(sEnd.x, sEnd.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = isSelected ? '#38bdf8' : '#94a3b8';
        ctx.font = 'italic 600 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`OPENING ${ap.width}'`, sCenter.x, sCenter.y);
      } else {
        // Standard Passage / Exterior Door swing arc
        const swingNormal = ap.swingSide === 'inward' ? -1 : 1;
        const isRightHinge = ap.hingeSide === 'right';
        const hinge = isRightHinge ? sEnd : sStart;
        const leafEnd = {
          x: hinge.x + geom.normal.x * apWidthPx * swingNormal,
          y: hinge.y + geom.normal.y * apWidthPx * swingNormal,
        };

        // Door Leaf Panel Line
        ctx.strokeStyle = isSelected ? '#38bdf8' : '#f8fafc';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(hinge.x, hinge.y);
        ctx.lineTo(leafEnd.x, leafEnd.y);
        ctx.stroke();

        // Door 90-degree swing arc
        ctx.strokeStyle = isSelected ? '#7dd3fc' : 'rgba(248, 250, 252, 0.4)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 3]);

        const otherPoint = isRightHinge ? sStart : sEnd;
        const startAngle = Math.atan2(otherPoint.y - hinge.y, otherPoint.x - hinge.x);
        const endAngle = Math.atan2(leafEnd.y - hinge.y, leafEnd.x - hinge.x);

        ctx.beginPath();
        ctx.arc(hinge.x, hinge.y, apWidthPx, startAngle, endAngle, isRightHinge ? swingNormal > 0 : swingNormal < 0);
        ctx.stroke();
        ctx.setLineDash([]);

        // Label
        ctx.fillStyle = isSelected ? '#38bdf8' : '#cbd5e1';
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        const wIn = Math.round(ap.width * 12);
        const hIn = Math.round(ap.height * 12);
        ctx.fillText(`D${wIn}"x${hIn}"`, sCenter.x, sCenter.y);
      }

      ctx.restore();
    });

    // 6. Draw MEP Stamps & Structural Elements
    if (state.settings.showMepIcons) {
      state.stamps.forEach((st) => {
        if (!isStampVisibleInLayer(st.type, floorLayerVisibility)) return;
        const sp = worldToScreen(st.x, st.y);
        const isSelected = isEntitySelected('stamp', st.id);

        ctx.save();
        ctx.translate(sp.x, sp.y);

        if (st.rotation) {
          ctx.rotate((st.rotation * Math.PI) / 180);
        }

        // Structural Elements
        if (st.type === 'beam_segment') {
          const lenPx = (st.length || 12) * scale;
          const wPx = Math.max(8, 0.75 * scale);
          ctx.fillStyle = isSelected ? 'rgba(56, 189, 248, 0.2)' : 'rgba(226, 232, 240, 0.15)';
          ctx.fillRect(-lenPx / 2, -wPx / 2, lenPx, wPx);
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#e2e8f0';
          ctx.lineWidth = 2;
          ctx.strokeRect(-lenPx / 2, -wPx / 2, lenPx, wPx);
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#f43f5e';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(-lenPx / 2, 0);
          ctx.lineTo(lenPx / 2, 0);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = isSelected ? '#38bdf8' : '#f43f5e';
          ctx.font = '700 10px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(`BEAM ${st.length || 12}'`, 0, -wPx / 2 - 3);
        } else if (st.type === 'utility_trench') {
          const lenPx = (st.length || 25) * scale;
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#f59e0b';
          ctx.lineWidth = 3;
          ctx.setLineDash([8, 4]);
          ctx.beginPath();
          ctx.moveTo(-lenPx / 2, 0);
          ctx.lineTo(lenPx / 2, 0);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = isSelected ? '#38bdf8' : '#f59e0b';
          ctx.font = '700 10px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(`TRENCH ${st.length || 25}'`, 0, -4);
        } else if (st.type === 'column_post') {
          const sz = 14;
          ctx.fillStyle = isSelected ? '#38bdf8' : '#0f172a';
          ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
          ctx.strokeStyle = isSelected ? '#7dd3fc' : '#e2e8f0';
          ctx.lineWidth = 2;
          ctx.strokeRect(-sz / 2, -sz / 2, sz, sz);
          ctx.beginPath();
          ctx.moveTo(-sz / 2, -sz / 2);
          ctx.lineTo(sz / 2, sz / 2);
          ctx.moveTo(-sz / 2, sz / 2);
          ctx.lineTo(sz / 2, -sz / 2);
          ctx.stroke();
        } else if (st.type === 'helical_pier') {
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#f59e0b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-11, 0);
          ctx.lineTo(11, 0);
          ctx.moveTo(0, -11);
          ctx.lineTo(0, 11);
          ctx.stroke();
        } else if (st.type === 'stair_run') {
          // True-scale architectural stair footprint: widthFt × ((risers - 1) × treadRunIn / 12)
          const risers = st.stairRisers && st.stairRisers > 0 ? Math.round(st.stairRisers) : 14;
          const widthFt = st.stairWidth && st.stairWidth > 0 ? st.stairWidth : 3.0;
          const treadRunIn =
            st.stairTreadRunInches && st.stairTreadRunInches > 0 ? st.stairTreadRunInches : 10;
          const treadCount = Math.max(1, risers - 1);
          const runFt = treadCount * (treadRunIn / 12);
          const szW = Math.max(18, widthFt * scale);
          const szH = Math.max(28, runFt * scale);

          ctx.fillStyle = isSelected ? 'rgba(56, 189, 248, 0.16)' : 'rgba(203, 213, 225, 0.09)';
          ctx.fillRect(-szW / 2, -szH / 2, szW, szH);
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#cbd5e1';
          ctx.lineWidth = 2;
          ctx.strokeRect(-szW / 2, -szH / 2, szW, szH);

          // Individual architectural tread lines
          ctx.strokeStyle = isSelected ? 'rgba(125, 211, 252, 0.75)' : 'rgba(203, 213, 225, 0.55)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          const treadStepPx = szH / treadCount;
          for (let i = 1; i < treadCount; i++) {
            const sy = -szH / 2 + i * treadStepPx;
            ctx.moveTo(-szW / 2, sy);
            ctx.lineTo(szW / 2, sy);
          }
          ctx.stroke();

          // Centerline directional arrow pointing UP
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(0, szH / 2 - 8);
          ctx.lineTo(0, -szH / 2 + 8);
          ctx.moveTo(-5, -szH / 2 + 14);
          ctx.lineTo(0, -szH / 2 + 8);
          ctx.lineTo(5, -szH / 2 + 14);
          ctx.stroke();

          // Crisp UP badge
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          const stairLabel = `UP ${risers}R · ${Math.round(widthFt * 12)}"W`;
          ctx.font = '700 9px system-ui, sans-serif';
          const tw = ctx.measureText(stairLabel).width;
          ctx.fillRect(-tw / 2 - 3, -7, tw + 6, 14);
          ctx.fillStyle = '#38bdf8';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(stairLabel, 0, 0);
        } else if (st.type.startsWith('switch_')) {
          // Switch symbol
          ctx.fillStyle = isSelected ? '#38bdf8' : '#e2e8f0';
          ctx.font = '700 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const sym = st.type === 'switch_dimmer' ? '$D' : st.type === 'switch_3way' ? '$3W' : '$';
          ctx.fillText(sym, 0, 0);
        } else if (st.type === 'stamp_electrical_panel' || st.type === 'electrical_panel') {
          // Electrical Panel: Rectangular symbol with a diagonal line
          const pw = Math.max(12, 1.0 * scale);
          const ph = Math.max(20, 1.67 * scale);
          ctx.fillStyle = isSelected ? 'rgba(56, 189, 248, 0.2)' : 'rgba(100, 116, 139, 0.15)';
          ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#64748b';
          ctx.lineWidth = 2;
          ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);
          // Diagonal line
          ctx.beginPath();
          ctx.moveTo(-pw / 2, -ph / 2);
          ctx.lineTo(pw / 2, ph / 2);
          ctx.stroke();
          // Panel Label
          ctx.fillStyle = isSelected ? '#38bdf8' : '#94a3b8';
          ctx.font = '700 8px system-ui, sans-serif';
          ctx.textAlign = 'center';
          const pType = st.panelType || 'main';
          const pAmp = st.panelAmperage || (pType === 'main' ? '200A' : '100A');
          ctx.fillText(`PANEL ${pType.toUpperCase()} ${pAmp}`, 0, ph / 2 + 10);
        } else if (st.type.startsWith('outlet_')) {
          // Duplex outlet circle with 2 prongs
          ctx.fillStyle = isSelected ? '#38bdf8' : '#0f172a';
          ctx.beginPath();
          ctx.arc(0, 0, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#38bdf8';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          // 2 hash prongs
          ctx.beginPath();
          ctx.moveTo(-4, -8);
          ctx.lineTo(-4, -4);
          ctx.moveTo(4, -8);
          ctx.lineTo(4, -4);
          ctx.stroke();

          if (st.type === 'outlet_gfci') {
            ctx.fillStyle = '#38bdf8';
            ctx.font = '700 8px system-ui, sans-serif';
            ctx.fillText('GFI', 0, 14);
          } else if (st.type === 'outlet_240v') {
            ctx.fillStyle = '#f59e0b';
            ctx.font = '700 8px system-ui, sans-serif';
            ctx.fillText('240V', 0, 14);
          } else if (st.type === 'outlet_ev') {
            ctx.fillStyle = '#10b981';
            ctx.font = '700 8px system-ui, sans-serif';
            ctx.fillText('EV', 0, 14);
          }
        } else if (st.type === 'light_potlight') {
          // Potlight dashed circle with center cross
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#facc15';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([2, 2]);
          ctx.beginPath();
          ctx.arc(0, 0, 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (st.type === 'light_coach') {
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#facc15';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(-6, -6, 12, 12);
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(0, 0, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = '700 7px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('CL', 0, 14);
        } else if (st.type === 'light_soffit') {
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#facc15';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(0, 0, 7, 0, Math.PI * 2);
          ctx.stroke();
          ctx.font = '700 7px system-ui, sans-serif';
          ctx.fillStyle = '#facc15';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('SL', 0, 0);
        } else if (st.type === 'light_fixture') {
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#facc15';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, 8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-6, 0); ctx.lineTo(6, 0);
          ctx.moveTo(0, -6); ctx.lineTo(0, 6);
          ctx.moveTo(-4, -4); ctx.lineTo(4, 4);
          ctx.moveTo(-4, 4); ctx.lineTo(4, -4);
          ctx.stroke();
        } else if (st.type === 'fan_ceiling') {
          // 4-blade fan
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#60a5fa';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, 11, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-9, -9);
          ctx.lineTo(9, 9);
          ctx.moveTo(-9, 9);
          ctx.lineTo(9, -9);
          ctx.stroke();
        } else if (st.type === 'fan_exhaust') {
          const sz = 16;
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#38bdf8';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(-sz / 2, -sz / 2, sz, sz);
          ctx.beginPath();
          ctx.arc(0, 0, 5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#38bdf8';
          ctx.font = '700 8px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('EF', 0, 0);
        } else if (st.type === 'fan_rangehood') {
          const rw = Math.max(24, 2.5 * scale);
          const rd = Math.max(16, 1.67 * scale);
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#94a3b8';
          ctx.lineWidth = 2;
          ctx.strokeRect(-rw / 2, -rd / 2, rw, rd);
          ctx.fillStyle = isSelected ? '#38bdf8' : '#cbd5e1';
          ctx.font = '700 8px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('HOOD', 0, 0);
        } else if (st.type === 'alarm_smoke_co') {
          // Octagonal safety detector
          ctx.fillStyle = '#ef4444';
          ctx.strokeStyle = '#f87171';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, 7, 0, Math.PI * 2);
          ctx.stroke();
          ctx.font = '700 8px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('SD', 0, 0);
        } else if (st.type.startsWith('plumbing_')) {
          // Plumbing Architectural fixtures (proportional to scale)
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#06b6d4';
          ctx.lineWidth = 1.6;
          if (st.type === 'plumbing_toilet') {
            const tw = Math.max(14, 1.5 * scale);
            const td = Math.max(22, 2.3 * scale);
            const tankD = td * 0.32;
            ctx.strokeRect(-tw / 2, -td / 2, tw, tankD);
            ctx.beginPath();
            ctx.ellipse(0, -td / 2 + tankD + (td - tankD) / 2, tw * 0.42, (td - tankD) / 2, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(-tw / 2 + 4, -td / 2 + 4, 1.5, 0, Math.PI * 2);
            ctx.stroke();
          } else if (st.type === 'plumbing_tub') {
            const tw = Math.max(26, 2.67 * scale);
            const tl = Math.max(48, 5.0 * scale);
            ctx.fillStyle = isSelected ? 'rgba(56, 189, 248, 0.15)' : 'rgba(6, 182, 212, 0.08)';
            ctx.fillRect(-tl / 2, -tw / 2, tl, tw);
            ctx.strokeRect(-tl / 2, -tw / 2, tl, tw);
            ctx.beginPath();
            ctx.roundRect(-tl / 2 + 3, -tw / 2 + 3, tl - 6, tw - 6, 6);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(-tl / 2 + 10, 0, 3, 0, Math.PI * 2);
            ctx.stroke();
          } else if (st.type === 'plumbing_shower') {
            if (st.showerMode === 'custom_tiled') {
              const sp = resolveCustomShowerParams(st);
              const szW = Math.max(24, sp.widthFt * scale);
              const szH = Math.max(24, sp.depthFt * scale);

              // Translucent wet-room base fill
              ctx.fillStyle = isSelected ? 'rgba(56, 189, 248, 0.20)' : 'rgba(6, 182, 212, 0.12)';
              ctx.fillRect(-szW / 2, -szH / 2, szW, szH);

              // Subtle architectural tile grid lines
              const tileStep = Math.max(8, 0.5 * scale);
              ctx.strokeStyle = isSelected ? 'rgba(125, 211, 252, 0.30)' : 'rgba(34, 211, 238, 0.20)';
              ctx.lineWidth = 0.75;
              ctx.beginPath();
              for (let gx = -szW / 2 + tileStep; gx < szW / 2 - 1; gx += tileStep) {
                ctx.moveTo(gx, -szH / 2);
                ctx.lineTo(gx, szH / 2);
              }
              for (let gy = -szH / 2 + tileStep; gy < szH / 2 - 1; gy += tileStep) {
                ctx.moveTo(-szW / 2, gy);
                ctx.lineTo(szW / 2, gy);
              }
              ctx.stroke();

              // Outer boundary
              ctx.strokeStyle = isSelected ? '#38bdf8' : '#06b6d4';
              ctx.lineWidth = 1.25;
              ctx.strokeRect(-szW / 2, -szH / 2, szW, szH);

              // Emphasized tiled surround walls (3-wall alcove = top + left + right; 2-wall corner = top + left)
              ctx.strokeStyle = isSelected ? '#7dd3fc' : '#22d3ee';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(-szW / 2, szH / 2);
              ctx.lineTo(-szW / 2, -szH / 2);
              ctx.lineTo(szW / 2, -szH / 2);
              if (sp.wallCount === 3) {
                ctx.lineTo(szW / 2, szH / 2);
              }
              ctx.stroke();

              // Drain cue (linear drain near back wall vs. center square/round drain)
              ctx.strokeStyle = isSelected ? '#38bdf8' : '#06b6d4';
              ctx.lineWidth = 1.5;
              if (sp.panType === 'custom_tiled' && sp.drainType === 'kerdi_line') {
                const barW = Math.max(12, szW * 0.65);
                ctx.strokeRect(-barW / 2, -szH / 2 + 5, barW, 4);
              } else {
                ctx.beginPath();
                ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
                ctx.stroke();
              }

              // Crisp architectural dimension badge
              const showerBadge = `${Math.round(sp.widthFt * 12)}"×${Math.round(sp.depthFt * 12)}"`;
              ctx.font = '700 9px system-ui, sans-serif';
              const bw = ctx.measureText(showerBadge).width;
              ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
              ctx.fillRect(-bw / 2 - 3, szH / 2 - 15, bw + 6, 12);
              ctx.fillStyle = isSelected ? '#7dd3fc' : '#22d3ee';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(showerBadge, 0, szH / 2 - 9);
            } else {
              const sz = Math.max(30, 3.0 * scale);
              ctx.fillStyle = isSelected ? 'rgba(56, 189, 248, 0.15)' : 'rgba(6, 182, 212, 0.08)';
              ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
              ctx.strokeRect(-sz / 2, -sz / 2, sz, sz);
              ctx.beginPath();
              ctx.moveTo(-sz / 2, -sz / 2);
              ctx.lineTo(sz / 2, sz / 2);
              ctx.moveTo(-sz / 2, sz / 2);
              ctx.lineTo(sz / 2, -sz / 2);
              ctx.stroke();
              ctx.beginPath();
              ctx.arc(0, 0, 3, 0, Math.PI * 2);
              ctx.stroke();
            }
          } else if (st.type === 'plumbing_water_heater') {
            const r = Math.max(14, 1.25 * scale);
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = isSelected ? '#38bdf8' : '#06b6d4';
            ctx.font = '700 9px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('WH', 0, 0);
          } else if (st.type === 'plumbing_hose_bib') {
            ctx.fillStyle = '#06b6d4';
            ctx.font = '700 11px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('HB 🚰', 0, 0);
          } else {
            // Sink / Lavatory
            const sw = Math.max(18, 2.0 * scale);
            const sd = Math.max(16, 1.75 * scale);
            ctx.strokeRect(-sw / 2, -sd / 2, sw, sd);
            ctx.beginPath();
            ctx.roundRect(-sw / 2 + 3, -sd / 2 + 3, sw - 6, sd - 6, 4);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else if (st.type.startsWith('hvac_')) {
          // HVAC & Mechanical Equipment symbols (Orange accent)
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#fb923c';
          ctx.fillStyle = isSelected ? 'rgba(56, 189, 248, 0.18)' : 'rgba(251, 146, 60, 0.14)';
          ctx.lineWidth = 1.8;
          const hvacCodes: Record<string, { w: number; d: number; tag: string }> = {
            hvac_furnace: { w: 2.0, d: 2.2, tag: 'FURN' },
            hvac_ac_condenser: { w: 2.5, d: 2.5, tag: 'A/C' },
            hvac_heat_pump_outdoor: { w: 2.5, d: 2.5, tag: 'HP' },
            hvac_heat_pump_head: { w: 2.8, d: 0.9, tag: 'HEAD' },
            hvac_air_handler: { w: 2.0, d: 2.2, tag: 'AHU' },
            hvac_hrv_erv: { w: 2.2, d: 1.6, tag: 'HRV' },
            hvac_baseboard_heater: { w: 4.0, d: 0.5, tag: 'BBH' },
            hvac_thermostat: { w: 0.8, d: 0.8, tag: 'T' },
            hvac_gas_fireplace: { w: 3.5, d: 1.8, tag: 'FP' },
            hvac_dryer_vent: { w: 0.9, d: 0.9, tag: 'DV' },
          };
          const spec = hvacCodes[st.type] ?? { w: 1.8, d: 1.8, tag: 'HVAC' };
          const hw = Math.max(16, spec.w * scale);
          const hd = Math.max(12, spec.d * scale);
          ctx.fillRect(-hw / 2, -hd / 2, hw, hd);
          ctx.strokeRect(-hw / 2, -hd / 2, hw, hd);
          ctx.fillStyle = isSelected ? '#38bdf8' : '#fdba74';
          ctx.font = '700 8px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(spec.tag, 0, 0);
        }

        ctx.restore();
      });
    }

    // 6.5 Draw Text Annotations / Notes (UWS-ANN-01 / UWS-SEL-01 shared pill layout)
    (state.annotations || []).forEach((ann) => {
      const isSelected = isEntitySelected('annotation', ann.id);
      const sp = worldToScreen(ann.x, ann.y);
      const rad = ((ann.rotation || 0) * Math.PI) / 180;

      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(rad);

      const fontSize = ann.fontSize || 14;
      ctx.font = `600 ${fontSize}px system-ui, sans-serif`;
      const layout = layoutAnnotationPill(ann, (line) => ctx.measureText(line).width);

      // Draw pill background
      ctx.fillStyle = isSelected
        ? 'rgba(14, 165, 233, 0.25)'
        : 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = isSelected ? '#38bdf8' : 'rgba(148, 163, 184, 0.4)';
      ctx.lineWidth = isSelected ? 2 : 1;

      ctx.beginPath();
      ctx.roundRect(layout.rectX, layout.rectY, layout.rectWidth, layout.rectHeight, 4);
      ctx.fill();
      ctx.stroke();

      // Text (supports multiline notes and 280px max-width wrapping)
      ctx.fillStyle = ann.color || '#38bdf8';
      ctx.textBaseline = 'alphabetic';
      layout.lines.forEach((line, idx) => {
        ctx.fillText(line, 0, idx * layout.lineHeight);
      });

      ctx.restore();
    });

    // 7. Draw Nodes (Junction Handles — suppress inline exterior T-junction circles during normal Select viewing)
    state.nodes.forEach((n) => {
      const isSelected = isEntitySelected('node', n.id);
      if (activeTool === 'select' && !isSelected) {
        const incident = state.walls.filter((w) => w.startNodeId === n.id || w.endNodeId === n.id);
        const extWallsAtNode = incident.filter(
          (w) =>
            w.wallType === 'exterior_2x6' ||
            Boolean(w.isExteriorManualOverride) ||
            wallClassifications.get(w.id)?.classification === 'exterior'
        );
        if (extWallsAtNode.length === 2 && incident.length >= 3) {
          const g1 = getWallGeometry(extWallsAtNode[0], nodeMap);
          const g2 = getWallGeometry(extWallsAtNode[1], nodeMap);
          if (g1 && g2 && Math.abs(g1.dir.x * g2.dir.x + g1.dir.y * g2.dir.y) > 0.99) {
            return; // Hide inline T-node circle so exterior facade reads visually unbroken
          }
        }
      }

      const sp = worldToScreen(n.x, n.y);

      ctx.save();
      ctx.fillStyle = isSelected ? '#38bdf8' : '#64748b';
      ctx.strokeStyle = isSelected ? '#ffffff' : '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, isSelected ? 6 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    // 8. Draw Active Drafting Feedback
    // A. Active wall drafting rubber band line (with traced reference face & justified wall thickness band)
    if (activeTool === 'wall_pen' && activeWallStartNodeId && draftMousePos) {
      const chainPoints = wallPenChainRef.current?.points;
      const startNode =
        (chainPoints && chainPoints.length > 0 ? chainPoints[chainPoints.length - 1] : null) ||
        nodeMap.get(activeWallStartNodeId) ||
        pendingWallStart;
      if (startNode) {
        const sStart = worldToScreen(startNode.x, startNode.y);
        const sEnd = worldToScreen(draftMousePos.x, draftMousePos.y);
        const presetProps = getWallPropertiesFromPreset(activeWallPreset);
        const wallT = getWallThickness(presetProps);

        ctx.save();
        if (state.settings.wallJustification !== 'centerline') {
          const offsetPreview = offsetWallSegmentByJustification(
            startNode,
            draftMousePos,
            wallT,
            state.settings.wallJustification
          );
          const ox = offsetPreview.offsetVector.x * wallFlipSide;
          const oy = offsetPreview.offsetVector.y * wallFlipSide;
          const cStart = worldToScreen(startNode.x + ox, startNode.y + oy);
          const cEnd = worldToScreen(draftMousePos.x + ox, draftMousePos.y + oy);
          // Translucent wall thickness band centered on justified centerline
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
          ctx.lineWidth = Math.max(4, wallT * transform.scale);
          ctx.lineCap = 'butt';
          ctx.beginPath();
          ctx.moveTo(cStart.x, cStart.y);
          ctx.lineTo(cEnd.x, cEnd.y);
          ctx.stroke();
          // Justified centerline preview
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(cStart.x, cStart.y);
          ctx.lineTo(cEnd.x, cEnd.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 5;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(sStart.x, sStart.y);
        ctx.lineTo(sEnd.x, sEnd.y);
        ctx.stroke();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        if (chainPoints && chainPoints.length >= 3) {
          const firstPt = worldToScreen(chainPoints[0].x, chainPoints[0].y);
          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(firstPt.x, firstPt.y, 9, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Live length & angle badge
        const dLen = distance(startNode, draftMousePos);
        const dx = draftMousePos.x - startNode.x;
        const dy = draftMousePos.y - startNode.y;
        const deg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
        const midX = (sStart.x + sEnd.x) / 2;
        const midY = (sStart.y + sEnd.y) / 2;

        const label = `${formatLength(dLen)} @ ${deg}°`;
        ctx.font = '700 12px system-ui, sans-serif';
        const labelWidth = Math.max(90, ctx.measureText(label).width + 16);
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(midX - labelWidth / 2, midY - 25, labelWidth, 22, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fef3c7';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, midX, midY - 14);
        ctx.restore();
      }
    }

    // A2. Active Floor Polygon Perimeter / Room drafting preview (open wall chain + active rubber-band only)
    if (activeTool === 'floor_polygon' && floorPolygonDraft.length > 0) {
      ctx.save();
      const lastVertex = floorPolygonDraft[floorPolygonDraft.length - 1];
      const isSnappingToStart =
        floorPolygonDraft.length >= 3 &&
        Boolean(
          draftMousePos &&
            distance(draftMousePos, floorPolygonDraft[0]) * transform.scale <= SNAP_CAPTURE_RADIUS_PX
        );

      // 1. Placed open wall chain (solid cyan, never prematurely closed)
      if (floorPolygonDraft.length >= 2) {
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        floorPolygonDraft.forEach((p, idx) => {
          const sp = worldToScreen(p.x, p.y);
          if (idx === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        });
        ctx.stroke();
      }

      // 2. Active rubber-band segment from last placed vertex to cursor (or closing chord when snapping/hovering Close Perimeter)
      const activeTarget =
        isSnappingToStart || (closePerimeterHovered && floorPolygonDraft.length >= 3)
          ? floorPolygonDraft[0]
          : draftMousePos;
      if (activeTarget && distance(lastVertex, activeTarget) > 1e-4) {
        const sPrev = worldToScreen(lastVertex.x, lastVertex.y);
        const sCurr = worldToScreen(activeTarget.x, activeTarget.y);
        ctx.strokeStyle = isSnappingToStart || closePerimeterHovered ? '#4ade80' : '#22d3ee';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(sPrev.x, sPrev.y);
        ctx.lineTo(sCurr.x, sCurr.y);
        ctx.stroke();
        ctx.setLineDash([]);

        const len = distance(lastVertex, activeTarget);
        const midX = (sPrev.x + sCurr.x) / 2;
        const midY = (sPrev.y + sCurr.y) / 2;
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = isSnappingToStart || closePerimeterHovered ? '#4ade80' : '#22d3ee';
        ctx.lineWidth = 1;
        const label = formatLength(len);
        ctx.font = '700 11px system-ui, sans-serif';
        const w = Math.max(64, ctx.measureText(label).width + 14);
        ctx.beginPath();
        ctx.roundRect(midX - w / 2, midY - 22, w, 20, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#cffafe';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, midX, midY - 12);
      }

      // 3. Placed vertex markers + start-node close target indicator
      floorPolygonDraft.forEach((p, idx) => {
        const sp = worldToScreen(p.x, p.y);
        ctx.fillStyle = idx === 0 ? '#4ade80' : '#22d3ee';
        ctx.fillRect(sp.x - 3.5, sp.y - 3.5, 7, 7);
      });
      if (floorPolygonDraft.length >= 3) {
        const firstSp = worldToScreen(floorPolygonDraft[0].x, floorPolygonDraft[0].y);
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(firstSp.x, firstSp.y, 10, 0, Math.PI * 2);
        ctx.stroke();
        if (isSnappingToStart) {
          ctx.fillStyle = '#4ade80';
          ctx.font = '700 10px system-ui, sans-serif';
          ctx.fillText('CLOSE POLYGON', firstSp.x + 12, firstSp.y - 10);
        }
      }
      ctx.restore();
    }

    // B. Rectangle Room Box preview
    if ((activeTool === 'wall_rect' || activeTool === 'room_box') && roomBoxStart && draftMousePos) {
      const sp1 = worldToScreen(roomBoxStart.x, roomBoxStart.y);
      const sp2 = worldToScreen(draftMousePos.x, draftMousePos.y);

      const rW = Math.abs(draftMousePos.x - roomBoxStart.x);
      const rH = Math.abs(draftMousePos.y - roomBoxStart.y);
      const area = Math.round(rW * rH);

      ctx.save();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 4;
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.08)';
      ctx.beginPath();
      ctx.rect(
        Math.min(sp1.x, sp2.x),
        Math.min(sp1.y, sp2.y),
        Math.abs(sp2.x - sp1.x),
        Math.abs(sp2.y - sp1.y)
      );
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      const centX = (sp1.x + sp2.x) / 2;
      const centY = (sp1.y + sp2.y) / 2;
      const label = `${formatLength(rW)} × ${formatLength(rH)} (${area} SF)`;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const labelWidth = ctx.measureText(label).width + 16;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(centX - labelWidth / 2, centY - 11, labelWidth, 22, 4);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      ctx.fillText(label, centX, centY);
      ctx.restore();
    }

    // C. Unified Tape Measure (live preview & completed measurement)
    if (activeTool === 'ruler_measure' && tapeMeasure.phase !== 'idle') {
      const startPt = tapeMeasure.start.point;
      const endPt = tapeMeasure.phase === 'measuring' ? tapeMeasure.previewEnd.point : tapeMeasure.end.point;
      const sp1 = worldToScreen(startPt.x, startPt.y);
      const sp2 = worldToScreen(endPt.x, endPt.y);
      const metrics = computeTapeMeasureMetrics(startPt, endPt);
      const isMeasuring = tapeMeasure.phase === 'measuring';
      const accent = tapeUnderlayRefMode ? '#ffea00' : '#f59e0b';

      ctx.save();
      // High-contrast dark halo under line for legibility on light/PDF backgrounds
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(sp1.x, sp1.y);
      ctx.lineTo(sp2.x, sp2.y);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      if (isMeasuring) ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(sp1.x, sp1.y);
      ctx.lineTo(sp2.x, sp2.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Start marker (high-contrast ring + filled dot)
      ctx.beginPath();
      ctx.arc(sp1.x, sp1.y, 7, 0, Math.PI * 2);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sp1.x, sp1.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();

      // End marker (high-contrast crosshair + ring)
      ctx.beginPath();
      ctx.arc(sp2.x, sp2.y, 7, 0, Math.PI * 2);
      ctx.moveTo(sp2.x - 10, sp2.y);
      ctx.lineTo(sp2.x + 10, sp2.y);
      ctx.moveTo(sp2.x, sp2.y - 10);
      ctx.lineTo(sp2.x, sp2.y + 10);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.stroke();

      // High-contrast midpoint distance pill
      const primaryLabel = formatTapeDistance(metrics.distanceFt, state.settings.unitSystem);
      const label = metrics.isDiagonal
        ? `${primaryLabel}  (ΔX ${formatTapeDistance(metrics.absDxFt, state.settings.unitSystem)} · ΔY ${formatTapeDistance(metrics.absDyFt, state.settings.unitSystem)})`
        : primaryLabel;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lx = (sp1.x + sp2.x) / 2;
      const ly = (sp1.y + sp2.y) / 2 - 18;
      const tw = ctx.measureText(label).width;
      const padX = 8;
      const pillW = tw + padX * 2;
      const pillH = 22;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(lx - pillW / 2, ly - pillH / 2, pillW, pillH, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillText(label, lx, ly);
      ctx.restore();
    }

    // D. Magnetic Snap Indicator Ring & Dynamic Wall Offset Dimension Callouts
    // Draw Sticky Lock Indicator first if active
    if (lockedSnapNodeRef.current) {
      const locked = lockedSnapNodeRef.current;
      const sp = worldToScreen(locked.x, locked.y);
      ctx.save();
      // Glowing green ring
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      // Green fill
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 4, 0, Math.PI * 2);
      ctx.fill();
      
      ctx.fillStyle = '#22c55e';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('LOCKED', sp.x, sp.y - 14);
      ctx.restore();
    }

    // Underlay Reference (Unsnapped) mode uses a high-contrast free-point crosshair, not the normal snap ring.
    if (activeTool === 'ruler_measure' && tapeUnderlayRefMode && draftMousePos) {
      const sp = worldToScreen(draftMousePos.x, draftMousePos.y);
      ctx.save();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 8, 0, Math.PI * 2);
      ctx.moveTo(sp.x - 11, sp.y);
      ctx.lineTo(sp.x + 11, sp.y);
      ctx.moveTo(sp.x, sp.y - 11);
      ctx.lineTo(sp.x, sp.y + 11);
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = '#ffea00';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    if (snapCandidate && !(activeTool === 'ruler_measure' && tapeUnderlayRefMode)) {
      const sp = worldToScreen(snapCandidate.point.x, snapCandidate.point.y);
      ctx.save();
      const drafting = activeTool === 'wall_pen' || activeTool === 'wall_rect' || activeTool === 'room_box';
      const snapColor = snapCandidate.type === 'node' ? '#10b981' : snapCandidate.type === 'wall' ? '#f59e0b' : snapCandidate.type === 'tracking' ? '#22d3ee' : drafting ? '#fbbf24' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 7, 0, Math.PI * 2);
      if (drafting) {
        ctx.moveTo(sp.x - 10, sp.y);
        ctx.lineTo(sp.x + 10, sp.y);
        ctx.moveTo(sp.x, sp.y - 10);
        ctx.lineTo(sp.x, sp.y + 10);
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 5;
        ctx.stroke();
      }
      ctx.strokeStyle = snapColor;
      ctx.lineWidth = 2;
      ctx.stroke();

      if (snapCandidate.type === 'node') {
        ctx.fillStyle = '#10b981';
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.fillText('SNAP NODE', sp.x + 10, sp.y - 6);
      } else if (snapCandidate.type === 'wall' && snapCandidate.wallId) {
        // Dynamic linear offset dimension callouts from wall nodes/interior corners
        const hostWall = state.walls.find((w) => w.id === snapCandidate.wallId);
        if (hostWall) {
          const n1 = nodeMap.get(hostWall.startNodeId);
          const n2 = nodeMap.get(hostWall.endNodeId);
          if (n1 && n2) {
            let p1 = { x: n1.x, y: n1.y };
            let p2 = { x: n2.x, y: n2.y };
            let snapPoint = snapCandidate.point;

            // Project onto interior face if in a room
            const hostRoom = roomFaces.find(r => r.wallIds.includes(hostWall.id));
            if (hostRoom) {
              const wallIdx = hostRoom.wallIds.indexOf(hostWall.id);
              const ip1 = hostRoom.netInteriorPoints[wallIdx];
              const ip2 = hostRoom.netInteriorPoints[(wallIdx + 1) % hostRoom.netInteriorPoints.length];
              
              const proj = projectPointOntoSegment(snapCandidate.point, ip1, ip2);
              p1 = ip1;
              p2 = ip2;
              snapPoint = proj.point;
            }

            const sn1 = worldToScreen(p1.x, p1.y);
            const sn2 = worldToScreen(p2.x, p2.y);
            const sSnap = worldToScreen(snapPoint.x, snapPoint.y);

            const d1 = distance(p1, snapPoint);
            const d2 = distance(snapPoint, p2);

            const dx = sn2.x - sn1.x;
            const dy = sn2.y - sn1.y;
            const len = Math.hypot(dx, dy);
            if (len > 0.001) {
              const nx = -dy / len;
              const ny = dx / len;
              const offsetPx = 22;

              const offStart1 = { x: sn1.x + nx * offsetPx, y: sn1.y + ny * offsetPx };
              const offSnap = { x: sSnap.x + nx * offsetPx, y: sSnap.y + ny * offsetPx };
              const offEnd2 = { x: sn2.x + nx * offsetPx, y: sn2.y + ny * offsetPx };

              ctx.strokeStyle = '#f59e0b';
              ctx.lineWidth = 1.5;
              ctx.setLineDash([2, 2]);
              // Witness lines
              ctx.beginPath();
              ctx.moveTo(sn1.x, sn1.y);
              ctx.lineTo(offStart1.x, offStart1.y);
              ctx.moveTo(sSnap.x, sSnap.y);
              ctx.lineTo(offSnap.x, offSnap.y);
              ctx.moveTo(sn2.x, sn2.y);
              ctx.lineTo(offEnd2.x, offEnd2.y);
              ctx.stroke();

              ctx.setLineDash([]);
              // Dimension lines
              ctx.beginPath();
              ctx.moveTo(offStart1.x, offStart1.y);
              ctx.lineTo(offSnap.x, offSnap.y);
              ctx.moveTo(offSnap.x, offSnap.y);
              ctx.lineTo(offEnd2.x, offEnd2.y);
              ctx.stroke();

              // Dimension Badges (rotate -90° on vertical walls so text & arrows run cleanly north-south)
              const mid1 = { x: (offStart1.x + offSnap.x) / 2, y: (offStart1.y + offSnap.y) / 2 };
              const mid2 = { x: (offSnap.x + offEnd2.x) / 2, y: (offSnap.y + offEnd2.y) / 2 };

              const isVerticalWall = Math.abs(dy) > Math.abs(dx);
              const text1 = isVerticalWall
                ? dy >= 0
                  ? `${formatLength(d1)} ⟶`
                  : `⟵ ${formatLength(d1)}`
                : dx >= 0
                ? `⟵ ${formatLength(d1)}`
                : `${formatLength(d1)} ⟶`;
              const text2 = isVerticalWall
                ? dy >= 0
                  ? `⟵ ${formatLength(d2)}`
                  : `${formatLength(d2)} ⟶`
                : dx >= 0
                ? `${formatLength(d2)} ⟶`
                : `⟵ ${formatLength(d2)}`;

              ctx.font = '700 11px system-ui, sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';

              const padX = 7;
              const padY = 4;

              if (d1 > 0.4) {
                const m1 = ctx.measureText(text1);
                ctx.save();
                ctx.translate(mid1.x, mid1.y);
                if (isVerticalWall) ctx.rotate(-Math.PI / 2);
                ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
                ctx.beginPath();
                ctx.roundRect(-m1.width / 2 - padX, -7 - padY, m1.width + padX * 2, 14 + padY * 2, 4);
                ctx.fill();
                ctx.strokeStyle = '#f59e0b';
                ctx.stroke();
                ctx.fillStyle = '#fbbf24';
                ctx.fillText(text1, 0, 0);
                ctx.restore();
              }

              if (d2 > 0.4) {
                const m2 = ctx.measureText(text2);
                ctx.save();
                ctx.translate(mid2.x, mid2.y);
                if (isVerticalWall) ctx.rotate(-Math.PI / 2);
                ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
                ctx.beginPath();
                ctx.roundRect(-m2.width / 2 - padX, -7 - padY, m2.width + padX * 2, 14 + padY * 2, 4);
                ctx.fill();
                ctx.strokeStyle = '#f59e0b';
                ctx.stroke();
                ctx.fillStyle = '#fbbf24';
                ctx.fillText(text2, 0, 0);
                ctx.restore();
              }
            }
          }
        }
      }
      ctx.restore();
    }

    if (floorPlacementActive && floorAcquired) {
      const anchor = worldToScreen(floorAcquired.point.x, floorAcquired.point.y);
      ctx.save();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.5;
      if (snapCandidate?.type === 'tracking') {
        const point = worldToScreen(snapCandidate.point.x, snapCandidate.point.y);
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(anchor.x, anchor.y);
        ctx.lineTo(point.x, point.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeRect(point.x - 3, point.y - 3, 6, 6);
      }
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y - 6);
      ctx.lineTo(anchor.x + 6, anchor.y);
      ctx.lineTo(anchor.x, anchor.y + 6);
      ctx.lineTo(anchor.x - 6, anchor.y);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // Dynamic offset indicators for selected aperture
    if (selection.type === 'aperture' && selection.id) {
      const ap = state.apertures.find((a) => a.id === selection.id);
      if (ap) {
        const hostWall = state.walls.find((w) => w.id === ap.wallId);
        if (hostWall) {
          const n1 = nodeMap.get(hostWall.startNodeId);
          const n2 = nodeMap.get(hostWall.endNodeId);
          const geom = getApertureGeometry(ap, hostWall, nodeMap);
          if (n1 && n2 && geom) {
            const sn1 = worldToScreen(n1.x, n1.y);
            const sn2 = worldToScreen(n2.x, n2.y);
            const sStart = worldToScreen(geom.start.x, geom.start.y);
            const sEnd = worldToScreen(geom.end.x, geom.end.y);

            const dx = sn2.x - sn1.x;
            const dy = sn2.y - sn1.y;
            const len = Math.hypot(dx, dy);
            if (len > 0.001) {
              const nx = -dy / len;
              const ny = dx / len;
              const offsetPx = 28;

              const offStartNode = { x: sn1.x + nx * offsetPx, y: sn1.y + ny * offsetPx };
              const offApStart = { x: sStart.x + nx * offsetPx, y: sStart.y + ny * offsetPx };
              const offApEnd = { x: sEnd.x + nx * offsetPx, y: sEnd.y + ny * offsetPx };
              const offEndNode = { x: sn2.x + nx * offsetPx, y: sn2.y + ny * offsetPx };

              const d1 = ap.offset;
              const hostLen = distance(n1, n2);
              const d2 = Math.max(0, hostLen - (ap.offset + ap.width));

              ctx.save();
              ctx.strokeStyle = '#38bdf8';
              ctx.lineWidth = 1.5;
              ctx.setLineDash([2, 2]);

              // Witness lines
              ctx.beginPath();
              ctx.moveTo(sn1.x, sn1.y);
              ctx.lineTo(offStartNode.x, offStartNode.y);
              ctx.moveTo(sStart.x, sStart.y);
              ctx.lineTo(offApStart.x, offApStart.y);
              ctx.moveTo(sEnd.x, sEnd.y);
              ctx.lineTo(offApEnd.x, offApEnd.y);
              ctx.moveTo(sn2.x, sn2.y);
              ctx.lineTo(offEndNode.x, offEndNode.y);
              ctx.stroke();

              ctx.setLineDash([]);
              // Dimension lines
              ctx.beginPath();
              ctx.moveTo(offStartNode.x, offStartNode.y);
              ctx.lineTo(offApStart.x, offApStart.y);
              ctx.moveTo(offApEnd.x, offApEnd.y);
              ctx.lineTo(offEndNode.x, offEndNode.y);
              ctx.stroke();

              // Labels
              ctx.font = '700 11px system-ui, sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';

              const mid1 = { x: (offStartNode.x + offApStart.x) / 2, y: (offStartNode.y + offApStart.y) / 2 };
              const mid2 = { x: (offApEnd.x + offEndNode.x) / 2, y: (offApEnd.y + offEndNode.y) / 2 };

              const isVerticalWall = Math.abs(dy) > Math.abs(dx);
              const text1 = isVerticalWall
                ? dy >= 0
                  ? `${formatLength(d1)} ⟶`
                  : `⟵ ${formatLength(d1)}`
                : dx >= 0
                ? `⟵ ${formatLength(d1)}`
                : `${formatLength(d1)} ⟶`;
              const text2 = isVerticalWall
                ? dy >= 0
                  ? `⟵ ${formatLength(d2)}`
                  : `${formatLength(d2)} ⟶`
                : dx >= 0
                ? `${formatLength(d2)} ⟶`
                : `⟵ ${formatLength(d2)}`;

              const padX = 7;
              const padY = 4;

              if (d1 > 0.4) {
                const m1 = ctx.measureText(text1);
                ctx.save();
                ctx.translate(mid1.x, mid1.y);
                if (isVerticalWall) ctx.rotate(-Math.PI / 2);
                ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
                ctx.beginPath();
                ctx.roundRect(-m1.width / 2 - padX, -8 - padY, m1.width + padX * 2, 16 + padY * 2, 4);
                ctx.fill();
                ctx.strokeStyle = '#38bdf8';
                ctx.stroke();
                ctx.fillStyle = '#e0f2fe';
                ctx.fillText(text1, 0, 0);
                ctx.restore();
              }

              if (d2 > 0.4) {
                const m2 = ctx.measureText(text2);
                ctx.save();
                ctx.translate(mid2.x, mid2.y);
                if (isVerticalWall) ctx.rotate(-Math.PI / 2);
                ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
                ctx.beginPath();
                ctx.roundRect(-m2.width / 2 - padX, -8 - padY, m2.width + padX * 2, 16 + padY * 2, 4);
                ctx.fill();
                ctx.strokeStyle = '#38bdf8';
                ctx.stroke();
                ctx.fillStyle = '#e0f2fe';
                ctx.fillText(text2, 0, 0);
                ctx.restore();
              }

              ctx.restore();
            }
          }
        }
      }
    }

    // E. Room Magnetic Snap Target Indicator
    if (roomSnapFeedback) {
      const sMoving = worldToScreen(roomSnapFeedback.movingNode.x, roomSnapFeedback.movingNode.y);
      const sTarget = worldToScreen(roomSnapFeedback.targetNode.x, roomSnapFeedback.targetNode.y);

      ctx.save();
      // Draw glowing target ring at the stationary target
      ctx.strokeStyle = '#22d3ee'; // Cyan-400
      ctx.lineWidth = 3;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.arc(sTarget.x, sTarget.y, 10, 0, Math.PI * 2);
      ctx.stroke();

      // Draw solid ring at the moving corner
      ctx.setLineDash([]);
      ctx.strokeStyle = '#10b981'; // Green-500
      ctx.beginPath();
      ctx.arc(sMoving.x, sMoving.y, 7, 0, Math.PI * 2);
      ctx.stroke();

      // Connection line
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.4)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(sMoving.x, sMoving.y);
      ctx.lineTo(sTarget.x, sTarget.y);
      ctx.stroke();
      
      ctx.restore();
    }

    // E. Active Tool Cursor Ghost Preview
    if (draftMousePos && (activeTool.startsWith('stamp_') || activeTool.startsWith('aperture_') || activeTool === 'alarm_smoke_co')) {
      const gp = worldToScreen(draftMousePos.x, draftMousePos.y);
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '600 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const label = activeTool.replace('stamp_', '').replace('aperture_', '').replace(/_/g, ' ').toUpperCase();
      ctx.fillText(`+ ${label}`, gp.x, gp.y - 18);
      ctx.restore();
    }

    if (
      foundationSnapResult &&
      foundationCursor &&
      (isFoundationDrawingTool(activeTool) || isFoundationPointTool(activeTool))
    ) {
      if (foundationSnapResult.trackingGuides.length > 0) {
        ctx.save();
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 4]);
        for (const guide of foundationSnapResult.trackingGuides) {
          const a = worldToScreen(guide.reference.point.x, guide.reference.point.y);
          const b = worldToScreen(foundationSnapResult.point.x, foundationSnapResult.point.y);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (foundationSnapResult.kind !== 'free') {
        const sp = worldToScreen(foundationSnapResult.point.x, foundationSnapResult.point.y);
        ctx.save();
        ctx.strokeStyle =
          foundationSnapResult.kind === 'close_vertex'
            ? '#4ade80'
            : foundationSnapResult.kind === 'vertex'
              ? '#fbbf24'
              : '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, foundationSnapResult.kind === 'close_vertex' ? 9 : 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    if (visibleFoundation) {
      ctx.save();
      const orderedFoundation = [
        ...visibleFoundation.filter((e) => e.kind !== 'foundationPier'),
        ...visibleFoundation.filter((e) => e.kind === 'foundationPier'),
      ];
      for (const e of orderedFoundation) {
        const isDimmedByMove = Boolean(foundationMovePreview?.movedIds.has(e.id));
        const selected =
          selection.type === 'foundation' &&
          (selection.id === e.id || selection.ids?.includes(e.id));
        const hovered = activeTool === 'select' && canvasHoveredFoundationId === e.id;
        const stroke = foundationStroke(e);

        if (e.kind === 'foundationPier') {
          const sp = worldToScreen(e.point.x, e.point.y);
          const pierStyle = foundationPierStyle(e.foundation?.material);
          ctx.save();
          if (isDimmedByMove) ctx.globalAlpha = 0.25;
          const markerStroke = selected
            ? '#38bdf8'
            : hovered
              ? pierStyle.hoverStroke
              : pierStyle.stroke;
          ctx.fillStyle = selected ? 'rgba(56, 189, 248, 0.26)' : pierStyle.fill;
          ctx.strokeStyle = markerStroke;
          ctx.lineWidth = selected ? 2.5 : 2;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Subtle outer double-ring for Heavy-Duty Structural helical piers
          if (pierStyle.doubleRing) {
            ctx.save();
            ctx.lineWidth = 1.25;
            ctx.globalAlpha = isDimmedByMove ? 0.2 : 0.85;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 11.5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          // Concentric helical shaft dot + 4-point crosshair ticks
          ctx.fillStyle = markerStroke;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 2.75, 0, Math.PI * 2);
          ctx.fill();
          const tickOuter = pierStyle.doubleRing ? 14 : 11;
          ctx.beginPath();
          ctx.moveTo(sp.x - tickOuter, sp.y);
          ctx.lineTo(sp.x - 5, sp.y);
          ctx.moveTo(sp.x + 5, sp.y);
          ctx.lineTo(sp.x + tickOuter, sp.y);
          ctx.moveTo(sp.x, sp.y - tickOuter);
          ctx.lineTo(sp.x, sp.y - 5);
          ctx.moveTo(sp.x, sp.y + 5);
          ctx.lineTo(sp.x, sp.y + tickOuter);
          ctx.stroke();
          if (e.count > 1) {
            const countText = `×${e.count}`;
            ctx.font = '700 9px monospace';
            const cw = ctx.measureText(countText).width + 6;
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(sp.x + 7, sp.y - 15, cw, 13);
            ctx.strokeStyle = markerStroke;
            ctx.lineWidth = 1;
            ctx.strokeRect(sp.x + 7, sp.y - 15, cw, 13);
            ctx.fillStyle = selected ? '#7dd3fc' : pierStyle.badgeText;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(countText, sp.x + 7 + cw / 2, sp.y - 8.5);
          }
          if (selected || hovered) {
            const label = `${pierStyle.labelPrefix} (${e.count} EA)`;
            ctx.font = '600 10px system-ui, sans-serif';
            const bw = ctx.measureText(label).width + 10;
            const pillY = pierStyle.doubleRing ? sp.y + 15 : sp.y + 12;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
            ctx.fillRect(sp.x - bw / 2, pillY, bw, 16);
            ctx.strokeStyle = markerStroke;
            ctx.lineWidth = 1;
            ctx.strokeRect(sp.x - bw / 2, pillY, bw, 16);
            ctx.fillStyle = '#f8fafc';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, sp.x, pillY + 8);
          }
          ctx.restore();
          continue;
        }

        const footprint =
          e.kind === 'foundationWall'
            ? foundationWallMiterMap.get(e.id) ?? foundationFootprint(e)
            : foundationFootprint(e);
        const points = (footprint ?? foundationPoints(e)).map((p) => worldToScreen(p.x, p.y));
        const isCmu =
          e.kind === 'foundationWall' && isCmuWallMaterial(e.foundation?.material);
        ctx.save();
        if (isDimmedByMove) ctx.globalAlpha = 0.25;
        ctx.strokeStyle = selected ? '#ffffff' : stroke;
        ctx.lineWidth = selected ? 3 : 2;
        ctx.beginPath();
        points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        if (footprint) {
          ctx.closePath();
          ctx.fillStyle = isCmu ? 'rgba(129, 140, 248, 0.20)' : stroke + '22';
          ctx.fill();
        }
        // Subtle 16" (1.333 ft) modular masonry course-joint ticks clipped inside CMU wall polygon
        if (isCmu && footprint && 'start' in e && e.widthFt && e.widthFt > 0) {
          const wallLen = Math.hypot(e.end.x - e.start.x, e.end.y - e.start.y);
          if (wallLen > 1e-4) {
            const ux = (e.end.x - e.start.x) / wallLen;
            const uy = (e.end.y - e.start.y) / wallLen;
            const nx = -uy;
            const ny = ux;
            const halfW = e.widthFt * 0.55;
            const blockStepFt = Math.max(16 / 12, 6 / Math.max(transform.scale, 1));
            ctx.save();
            ctx.clip();
            ctx.strokeStyle = selected
              ? 'rgba(224, 231, 255, 0.72)'
              : 'rgba(165, 180, 252, 0.55)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let d = blockStepFt; d < wallLen; d += blockStepFt) {
              const cx = e.start.x + ux * d;
              const cy = e.start.y + uy * d;
              const p1 = worldToScreen(cx + nx * halfW, cy + ny * halfW);
              const p2 = worldToScreen(cx - nx * halfW, cy - ny * halfW);
              ctx.moveTo(p1.x, p1.y);
              ctx.lineTo(p2.x, p2.y);
            }
            ctx.stroke();
            ctx.restore();
            // Rebuild outline path for outer stroke after clip
            ctx.beginPath();
            points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
            ctx.closePath();
          }
        }
        ctx.stroke();
        if (footprint && 'start' in e) {
          const a = worldToScreen(e.start.x, e.start.y);
          const b = worldToScreen(e.end.x, e.end.y);
          ctx.save();
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }
      if (isFoundationPointTool(activeTool) && foundationCursor) {
        const gp = worldToScreen(foundationCursor.x, foundationCursor.y);
        const ghostStyle = foundationPierStyle(foundationDraftOptions?.pierMaterial);
        ctx.save();
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = ghostStyle.fill;
        ctx.strokeStyle = ghostStyle.stroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(gp.x, gp.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (ghostStyle.doubleRing) {
          ctx.save();
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(gp.x, gp.y, 11.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        const ghostTick = ghostStyle.doubleRing ? 14 : 11;
        ctx.beginPath();
        ctx.moveTo(gp.x - ghostTick, gp.y);
        ctx.lineTo(gp.x + ghostTick, gp.y);
        ctx.moveTo(gp.x, gp.y - ghostTick);
        ctx.lineTo(gp.x, gp.y + ghostTick);
        ctx.stroke();
        ctx.restore();
      }
      if (foundationMovePreview) {
        const ghostColor = foundationMovePreview.valid ? '#38bdf8' : '#f87171';
        const ghostFill = foundationMovePreview.valid
          ? 'rgba(56, 189, 248, 0.18)'
          : 'rgba(248, 113, 113, 0.18)';
        const ghostMiterMap = computeFoundationWallMiterPolygons(foundationMovePreview.entities);
        ctx.save();
        ctx.strokeStyle = ghostColor;
        ctx.fillStyle = ghostFill;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        for (const e of foundationMovePreview.entities) {
          if (!foundationMovePreview.movedIds.has(e.id)) continue;
          if (e.kind === 'foundationPier') {
            const sp = worldToScreen(e.point.x, e.point.y);
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            continue;
          }
          const footprint =
            e.kind === 'foundationWall'
              ? ghostMiterMap.get(e.id) ?? foundationFootprint(e)
              : foundationFootprint(e);
          const pts = (footprint ?? foundationPoints(e)).map((p) => worldToScreen(p.x, p.y));
          ctx.beginPath();
          pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          if (footprint) {
            ctx.closePath();
            ctx.fill();
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);
        if (foundationMovePreview.snapPoint) {
          const sp = worldToScreen(
            foundationMovePreview.snapPoint.x,
            foundationMovePreview.snapPoint.y
          );
          ctx.strokeStyle = foundationMovePreview.snapType === 'vertex' ? '#fbbf24' : '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 7, 0, Math.PI * 2);
          ctx.stroke();
        }
        const cur = worldToScreen(foundationMovePreview.cursor.x, foundationMovePreview.cursor.y);
        const unitLabel = state.settings.unitSystem === 'metric' ? 'm' : 'ft';
        const factor = state.settings.unitSystem === 'metric' ? 0.3048 : 1;
        const badge = `ΔX ${(foundationMovePreview.dx * factor).toFixed(2)} · ΔY ${(foundationMovePreview.dy * factor).toFixed(2)} ${unitLabel}`;
        ctx.font = 'bold 11px monospace';
        const tw = ctx.measureText(badge).width;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fillRect(cur.x + 12, cur.y - 26, tw + 12, 20);
        ctx.strokeStyle = ghostColor;
        ctx.lineWidth = 1;
        ctx.strokeRect(cur.x + 12, cur.y - 26, tw + 12, 20);
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge, cur.x + 18, cur.y - 16);
        ctx.restore();
      }
      for (const e of visibleFoundation) {
        for (const detail of foundationDetailOutlines(e)) {
          ctx.save();
          ctx.strokeStyle = detail.kind === 'opening' ? '#fbbf24' : '#c084fc';
          ctx.fillStyle =
            detail.kind === 'opening'
              ? 'rgba(251,191,36,.14)'
              : 'rgba(192,132,252,.18)';
          ctx.lineWidth = 2;
          ctx.setLineDash(detail.kind === 'opening' ? [5, 3] : []);
          ctx.beginPath();
          detail.points
            .map((p) => worldToScreen(p.x, p.y))
            .forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      if (foundationMarquee) {
        const a = worldToScreen(foundationMarquee.start.x, foundationMarquee.start.y);
        const b = worldToScreen(foundationMarquee.end.x, foundationMarquee.end.y);
        const crossing = foundationMarquee.start.x > foundationMarquee.end.x;
        ctx.save();
        ctx.strokeStyle = crossing ? '#4ade80' : '#38bdf8';
        ctx.fillStyle = crossing ? 'rgba(74,222,128,.10)' : 'rgba(56,189,248,.10)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash(crossing ? [5, 4] : []);
        ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
        ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
        ctx.restore();
      }
      // Active Stage 1 DraftSessionController rubber-band preview
      if (foundationVertices.length > 0 && foundationPrimitiveSpec) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        if (
          foundationPrimitiveSpec.primitive === 'rectangle' &&
          foundationCursor &&
          Math.abs(foundationVertices[0].x - foundationCursor.x) > 1e-6 &&
          Math.abs(foundationVertices[0].y - foundationCursor.y) > 1e-6
        ) {
          const rectPts = rectanglePoints(foundationVertices[0], foundationCursor).map((p) =>
            worldToScreen(p.x, p.y)
          );
          ctx.beginPath();
          rectPts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          ctx.closePath();
          ctx.fillStyle = 'rgba(251,191,36,.10)';
          ctx.fill();
          ctx.stroke();
        } else {
          if (
            activeTool === 'foundation_wall' &&
            foundationDraftOptions &&
            foundationVertices.length > 0 &&
            foundationCursor
          ) {
            const seg = offsetWallSegmentByReference(
              foundationVertices[foundationVertices.length - 1],
              foundationCursor,
              foundationDraftOptions.wallWidthFt,
              foundationDraftOptions.wallReference
            );
            const cStart = worldToScreen(seg.start.x, seg.start.y);
            const cEnd = worldToScreen(seg.end.x, seg.end.y);
            ctx.save();
            // Translucent wall thickness band centered on justified centerline
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
            ctx.lineWidth = Math.max(4, foundationDraftOptions.wallWidthFt * transform.scale);
            ctx.lineCap = 'butt';
            ctx.beginPath();
            ctx.moveTo(cStart.x, cStart.y);
            ctx.lineTo(cEnd.x, cEnd.y);
            ctx.stroke();
            if (foundationDraftOptions.wallReference !== 'centreline') {
              // Justified centerline preview
              ctx.strokeStyle = '#38bdf8';
              ctx.lineWidth = 1.5;
              ctx.setLineDash([4, 3]);
              ctx.beginPath();
              ctx.moveTo(cStart.x, cStart.y);
              ctx.lineTo(cEnd.x, cEnd.y);
              ctx.stroke();
              ctx.setLineDash([]);
            }
            ctx.restore();
          }
          const chain = [...foundationVertices, ...(foundationCursor ? [foundationCursor] : [])];
          ctx.beginPath();
          chain
            .map((p) => worldToScreen(p.x, p.y))
            .forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          ctx.stroke();
          for (const p of foundationVertices) {
            const q = worldToScreen(p.x, p.y);
            ctx.fillStyle = '#fbbf24';
            ctx.fillRect(q.x - 3, q.y - 3, 6, 6);
          }
        }
      }
      ctx.restore();
    }
    if (selection.type === 'foundation' && visibleFoundation) {
      const ids = selection.ids ?? (selection.id ? [selection.id] : []);
      const wall =
        ids.length === 1
          ? visibleFoundation.find((e) => e.kind === 'foundationWall' && e.id === ids[0])
          : undefined;
      if (wall?.kind === 'foundationWall') {
        const start = worldToScreen(wall.start.x, wall.start.y);
        const end = worldToScreen(wall.end.x, wall.end.y);
        ctx.save();
        ctx.font = '12px sans-serif';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#0f172a';
        ctx.fillStyle = '#f8fafc';
        for (const [label, point] of [
          ['Start', start],
          ['End', end],
        ] as const) {
          ctx.strokeText(label, point.x + 6, point.y - 8);
          ctx.fillText(label, point.x + 6, point.y - 8);
        }
        ctx.restore();
      }
    }
    if (
      foundationPrimitiveSpec?.primitive === 'polygon' &&
      foundationVertices.length > 0
    ) {
      const first = foundationVertices[0];
      const p = worldToScreen(first.x, first.y);
      const closing = Boolean(foundationSnapResult?.isClosingVertex);
      ctx.save();
      ctx.strokeStyle = closing ? '#4ade80' : '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, closing ? 10 : 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Specialist entities share the calibrated CAD world transform.
    if (roofEntities) {
      ctx.save();
      for (const e of [...roofEntities].sort((a,b)=>Number(a.kind==='roofEdge')-Number(b.kind==='roofEdge'))) {
        const isDimmedByMove = Boolean(roofMovePreview?.movedIds.has(e.id));
        const points=roofPoints(e).map(p=>worldToScreen(p.x,p.y));
        const color=e.kind==='roofEdge'?({eave:'#4ade80',rake:'#a3e635',ridge:'#fbbf24',hip:'#38bdf8',valley:'#c084fc',abutment:'#fb923c',parapet:'#f472b6',unclassified:'#94a3b8'}[e.edgeType]):e.kind==='roofOpening'?'#f87171':e.kind==='roofSurface'?(e.purpose==='soffit'?'#2dd4bf':'#c084fc'):'#38bdf8';
        const selected=selection.type==='roof'&&(selection.id===e.id||selection.ids?.includes(e.id));
        ctx.save();
        if (isDimmedByMove) ctx.globalAlpha = 0.25;
        ctx.strokeStyle=selected?'#ffffff':color;
        ctx.lineWidth=selected?3:1.8;
        ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
        if ('polygon' in e) { ctx.closePath();ctx.globalAlpha=isDimmedByMove?0.05:.13;ctx.fillStyle=color;ctx.fill();ctx.globalAlpha=isDimmedByMove?0.25:1; }
        ctx.stroke();
        const center=points.reduce((a,p)=>({x:a.x+p.x/points.length,y:a.y+p.y/points.length}),{x:0,y:0});
        ctx.fillStyle=color;ctx.font='12px sans-serif';ctx.textAlign='center';
        if (e.kind === 'roofEdge' && points.length >= 2) {
          const dx = points[1].x - points[0].x;
          const dy = points[1].y - points[0].y;
          const len = Math.hypot(dx, dy) || 1;
          let angle = Math.atan2(dy, dx);
          if (angle > Math.PI / 2) angle -= Math.PI;
          else if (angle <= -Math.PI / 2) angle += Math.PI;
          if (Math.abs(Math.abs(angle) - Math.PI / 2) < 1e-3) angle = -Math.PI / 2;

          let labelX = center.x;
          let labelY = center.y;
          let localOffsetY = -6;
          if (e.edgeType === 'eave' || e.edgeType === 'rake') {
            const parentPlane = roofEntities.find(
              (p): p is Extract<RoofEntity, { kind: 'roofPlane' }> =>
                p.kind === 'roofPlane' && e.planeIds.includes(p.id)
            );
            if (parentPlane && parentPlane.polygon.length > 0) {
              const pPts = parentPlane.polygon.map((pt) => worldToScreen(pt.x, pt.y));
              const pc = pPts.reduce(
                (acc, pt) => ({ x: acc.x + pt.x / pPts.length, y: acc.y + pt.y / pPts.length }),
                { x: 0, y: 0 }
              );
              let nx = -dy / len;
              let ny = dx / len;
              // Ensure normal points outward (away from parent plane centroid)
              if (nx * (center.x - pc.x) + ny * (center.y - pc.y) < 0) {
                nx = -nx;
                ny = -ny;
              }
              labelX = center.x + nx * 10;
              labelY = center.y + ny * 10;
              localOffsetY = 0;
            }
          }
          ctx.save();
          ctx.translate(labelX, labelY);
          ctx.rotate(angle);
          ctx.fillStyle = color;
          ctx.font = '11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = localOffsetY === 0 ? 'middle' : 'bottom';
          ctx.fillText(e.edgeType, 0, localOffsetY);
          ctx.restore();
        } else if (e.kind === 'roofSurface' && e.purpose === 'soffit' && points.length >= 3) {
          const xs = points.map((p) => p.x);
          const ys = points.map((p) => p.y);
          const bw = Math.max(...xs) - Math.min(...xs);
          const bh = Math.max(...ys) - Math.min(...ys);
          ctx.save();
          ctx.translate(center.x, center.y);
          if (bh > bw * 1.5) ctx.rotate(-Math.PI / 2);
          ctx.fillStyle = color;
          ctx.font = '11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('soffit', 0, 0);
          ctx.restore();
        } else if (e.kind === 'roofSurface' && e.purpose === 'insulation' && points.length >= 3) {
          const xs = points.map((p) => p.x);
          const ys = points.map((p) => p.y);
          const minX = Math.min(...xs);
          const minY = Math.min(...ys);
          const bw = Math.max(...xs) - minX;
          const bh = Math.max(...ys) - minY;
          ctx.save();
          ctx.fillStyle = color;
          ctx.font = '11px sans-serif';
          if (bw >= 70 && bh >= 32) {
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText('insulation', minX + 10, minY + 10);
          } else {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('insulation', center.x, center.y + 18);
          }
          ctx.restore();
        } else {
          ctx.fillText(e.kind==='roofPlane'?(e.pitchRise===null?'Pitch pending':e.pitchRise+':12'):e.kind==='roofOpening'?'Opening':e.purpose,center.x,center.y-5);
        }
        if(e.kind==='roofPlane'&&e.slopeDegrees!==null&&e.pitchRise!==0){
          const t=e.slopeDegrees*Math.PI/180,dx=Math.cos(t),dy=Math.sin(t),x=center.x+dx*24,y=center.y+dy*24;
          ctx.beginPath();ctx.moveTo(center.x,center.y);ctx.lineTo(x,y);ctx.lineTo(x-dx*7-dy*5,y-dy*7+dx*5);ctx.moveTo(x,y);ctx.lineTo(x-dx*7+dy*5,y-dy*7-dx*5);ctx.stroke();
        }
        const showVertexHandles =
          activeTool === 'roof_vertex'
            ? isRoofVertexEditable(e)
            : (selected || activeTool.startsWith('roof_')) &&
              'polygon' in e &&
              !(e.kind === 'roofSurface' && Boolean(e.derivation));
        if (showVertexHandles) {
          for (const [i, p] of points.entries()) {
            const isPicked = selected && roofVertex === i;
            ctx.fillStyle = isPicked ? '#fbbf24' : '#fff';
            ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
          }
        }
        ctx.restore();
      }
      if (roofMovePreview) {
        const ghostColor = roofMovePreview.valid ? '#38bdf8' : '#f87171';
        const ghostFill = roofMovePreview.valid
          ? 'rgba(56, 189, 248, 0.16)'
          : 'rgba(248, 113, 113, 0.18)';
        ctx.save();
        ctx.strokeStyle = ghostColor;
        ctx.fillStyle = ghostFill;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        for (const e of roofMovePreview.entities) {
          if (!roofMovePreview.movedIds.has(e.id)) continue;
          const pts = roofPoints(e).map((p) => worldToScreen(p.x, p.y));
          ctx.beginPath();
          pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          if ('polygon' in e) {
            ctx.closePath();
            ctx.fill();
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);
        if (roofMovePreview.snapPoint) {
          const sp = worldToScreen(roofMovePreview.snapPoint.x, roofMovePreview.snapPoint.y);
          ctx.strokeStyle = roofMovePreview.snapType === 'vertex' ? '#fbbf24' : '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 7, 0, Math.PI * 2);
          ctx.stroke();
        }
        const cur = worldToScreen(roofMovePreview.cursor.x, roofMovePreview.cursor.y);
        const unitLabel = state.settings.unitSystem === 'metric' ? 'm' : 'ft';
        const factor = state.settings.unitSystem === 'metric' ? 0.3048 : 1;
        const badge = `ΔX ${(roofMovePreview.dx * factor).toFixed(2)} · ΔY ${(roofMovePreview.dy * factor).toFixed(2)} ${unitLabel}`;
        ctx.font = 'bold 11px monospace';
        const tw = ctx.measureText(badge).width;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fillRect(cur.x + 12, cur.y - 26, tw + 12, 20);
        ctx.strokeStyle = ghostColor;
        ctx.lineWidth = 1;
        ctx.strokeRect(cur.x + 12, cur.y - 26, tw + 12, 20);
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge, cur.x + 18, cur.y - 16);
        ctx.restore();
      }
      if(identifiedRoofEdges?.length){
        ctx.save();
        ctx.lineCap='round';
        for(const edge of roofEntities){
          if(edge.kind!=='roofEdge'||!identifiedRoofEdges.includes(edge.id))continue;
          const start=worldToScreen(edge.start.x,edge.start.y),end=worldToScreen(edge.end.x,edge.end.y);
          ctx.beginPath();
          ctx.moveTo(start.x,start.y);
          ctx.lineTo(end.x,end.y);
          ctx.strokeStyle='#0f172a';ctx.lineWidth=8;ctx.stroke();
          ctx.strokeStyle='#facc15';ctx.lineWidth=4;ctx.stroke();
        }
        ctx.restore();
      }
      if (identifiedRoofSegment) {
        ctx.save();
        ctx.lineCap = 'round';
        const start = worldToScreen(identifiedRoofSegment.start.x, identifiedRoofSegment.start.y);
        const end = worldToScreen(identifiedRoofSegment.end.x, identifiedRoofSegment.end.y);
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 8;
        ctx.stroke();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 4;
        ctx.stroke();
        if (identifiedRoofSegment.label) {
          const mx = (start.x + end.x) / 2;
          const my = (start.y + end.y) / 2;
          ctx.font = 'bold 11px sans-serif';
          const tw = ctx.measureText(identifiedRoofSegment.label).width;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(mx - tw / 2 - 5, my - 9, tw + 10, 18);
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(mx - tw / 2 - 5, my - 9, tw + 10, 18);
          ctx.fillStyle = '#fef08a';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(identifiedRoofSegment.label, mx, my);
        }
        ctx.restore();
      }
      if (roofFlipHover && activeTool === 'roof_flip_end') {
        ctx.save();
        ctx.lineCap = 'round';
        for (const edge of roofEntities) {
          if (edge.kind !== 'roofEdge' || !roofFlipHover.edgeIds.includes(edge.id)) continue;
          const start = worldToScreen(edge.start.x, edge.start.y);
          const end = worldToScreen(edge.end.x, edge.end.y);
          ctx.beginPath();
          ctx.moveTo(start.x, start.y);
          ctx.lineTo(end.x, end.y);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 8;
          ctx.stroke();
          ctx.strokeStyle = roofFlipHover.direction === 'hip_to_gable' ? '#fbbf24' : '#38bdf8';
          ctx.lineWidth = 4;
          ctx.stroke();
        }
        const label =
          roofFlipHover.direction === 'hip_to_gable'
            ? 'Click to flip → Gable'
            : 'Click to flip → Hip';
        const anchor = worldToScreen(roofFlipHover.anchor.x, roofFlipHover.anchor.y);
        ctx.font = 'bold 11px sans-serif';
        const tw = ctx.measureText(label).width;
        const px = anchor.x;
        const py = anchor.y - 22;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(px - tw / 2 - 7, py - 10, tw + 14, 20);
        ctx.strokeStyle = roofFlipHover.direction === 'hip_to_gable' ? '#fbbf24' : '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px - tw / 2 - 7, py - 10, tw + 14, 20);
        ctx.fillStyle = roofFlipHover.direction === 'hip_to_gable' ? '#fef08a' : '#bae6fd';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, px, py);
        ctx.restore();
      }
      if(roofMarquee){
        const a=worldToScreen(roofMarquee.start.x,roofMarquee.start.y),b=worldToScreen(roofMarquee.end.x,roofMarquee.end.y),crossing=roofMarquee.start.x>roofMarquee.end.x;
        ctx.save();ctx.strokeStyle=crossing?'#4ade80':'#38bdf8';ctx.fillStyle=crossing?'rgba(74,222,128,.10)':'rgba(56,189,248,.10)';ctx.lineWidth=1.5;ctx.setLineDash(crossing?[5,4]:[]);
        ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);ctx.restore();
      }
      if (roofVertices.length > 0) {
        const isRect = roofPrimitiveSpec?.primitive === 'rectangle';
        ctx.beginPath();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        const preview =
          isRect &&
          roofVertices.length === 1 &&
          roofCursor &&
          roofVertices[0].x !== roofCursor.x &&
          roofVertices[0].y !== roofCursor.y
            ? rectanglePoints(roofVertices[0], roofCursor)
            : [...roofVertices, ...(roofCursor ? [roofCursor] : [])];
        preview
          .map((p) => worldToScreen(p.x, p.y))
          .forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        if (isRect && preview.length === 4) ctx.closePath();
        ctx.stroke();

        if (!isRect) {
          for (const [i, p] of roofVertices.entries()) {
            const q = worldToScreen(p.x, p.y);
            ctx.fillStyle = i === 0 ? '#4ade80' : '#fbbf24';
            ctx.fillRect(q.x - 3, q.y - 3, 6, 6);
          }
          if (roofVertices.length >= 3) {
            const q = worldToScreen(roofVertices[0].x, roofVertices[0].y);
            ctx.strokeStyle = '#4ade80';
            ctx.beginPath();
            ctx.arc(q.x, q.y, 8, 0, Math.PI * 2);
            ctx.stroke();
            if (roofSnapResult?.kind === 'close_vertex') {
              ctx.fillStyle = '#4ade80';
              ctx.fillText('CLOSE POLYGON', q.x + 12, q.y - 12);
            }
          }
        }
        if (roofCursor) {
          const a = roofVertices[roofVertices.length - 1];
          const q = worldToScreen(roofCursor.x, roofCursor.y);
          ctx.fillStyle = '#fef3c7';
          ctx.font = '12px sans-serif';
          ctx.fillText(
            isRect
              ? formatLength(Math.abs(a.x - roofCursor.x)) +
                  ' × ' +
                  formatLength(Math.abs(a.y - roofCursor.y))
              : formatLength(distance(a, roofCursor)),
            q.x,
            q.y - 18
          );
        }
      }
      if (roofSnapResult && roofCursor && isRoofDrawingTool(activeTool)) {
        for (const guide of roofSnapResult.trackingGuides) {
          const from = worldToScreen(guide.reference.point.x, guide.reference.point.y);
          const to = worldToScreen(roofSnapResult.point.x, roofSnapResult.point.y);
          ctx.save();
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(to.x, to.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(from.x, from.y - 6);
          ctx.lineTo(from.x + 6, from.y);
          ctx.lineTo(from.x, from.y + 6);
          ctx.lineTo(from.x - 6, from.y);
          ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }
        if (
          roofSnapResult.kind === 'vertex' ||
          roofSnapResult.kind === 'close_vertex' ||
          roofSnapResult.kind === 'edge'
        ) {
          const q = worldToScreen(roofSnapResult.point.x, roofSnapResult.point.y);
          ctx.strokeStyle = roofSnapResult.kind === 'edge' ? '#fbbf24' : '#4ade80';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(q.x, q.y, 12, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = ctx.strokeStyle;
          ctx.fillText(
            roofSnapResult.kind === 'close_vertex'
              ? 'CLOSE'
              : roofSnapResult.kind === 'edge'
                ? 'EDGE'
                : 'LOCKED',
            q.x,
            q.y + 23
          );
        }
      }
      ctx.restore();
    }
    // --- DRAW MARQUEE SELECTION BOX ---
    if (marqueeStart && marqueeEnd) {
      const sp1 = worldToScreen(marqueeStart.x, marqueeStart.y);
      const sp2 = worldToScreen(marqueeEnd.x, marqueeEnd.y);
      const mx = Math.min(sp1.x, sp2.x);
      const my = Math.min(sp1.y, sp2.y);
      const mw = Math.abs(sp2.x - sp1.x);
      const mh = Math.abs(sp2.y - sp1.y);

      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.15)';
      ctx.strokeRect(mx, my, mw, mh);
      ctx.fillRect(mx, my, mw, mh);
      ctx.restore();
    }

    if (isElevationWorkspace) {
      renderElevationWorkspaceOverlay(
        ctx,
        worldToScreen,
        elevationEntities,
        selection,
        hoveredElevationId ?? canvasHoveredElevationId,
        {
          tool: activeTool,
          points: elevationDraftPoints,
          cursor: elevationCursor,
          snap: elevationSnap,
          closeHovered: elevationCloseHovered,
        },
        state.settings.unitSystem === 'metric',
        elevationMarquee,
        elevationMovePreview
      );
    }

    if (siteEntities) {
      renderSiteWorkspace({
        ctx,
        worldToScreen,
        scalePxPerFt: transform.scale,
        entities: siteEntities,
        selectedIds:
          selection.type === 'site'
            ? (selection.ids ?? (selection.id ? [selection.id] : []))
            : [],
        hoveredEntityId: canvasHoveredSiteId,
        hoveredHandle: canvasHoveredSiteHandle,
        identifiedEdgeIds: identifiedSiteEdges,
        hoveredDeckEdgeId: canvasHoveredSiteDeckEdgeId,
        pointPreview:
          isSitePointTool(activeTool) && siteCursor
            ? { point: siteCursor, purpose: siteCountPurpose }
            : null,
        activeTool,
        draftPrimitive: sitePrimitiveSpec?.primitive ?? null,
        draftVertices: siteVertices,
        draftCursor: siteCursor,
        draftSnap: siteSnapResult,
        marquee: siteMarquee,
        movePreview: siteMovePreview,
        handlePreview: siteHandlePreview,
        metric: state.settings.unitSystem === 'metric',
        maxDimensionalJoistStockFt,
        formatLength,
      });
    }

    ctx.restore();
  }, [
    state,
    transform,
    selection,
    activeTool,
    activeWallStartNodeId, pendingWallStart,
    draftMousePos,
    snapCandidate,
    roomBoxStart,
    tapeMeasure,
    tapeUnderlayRefMode,
    formatLength,
    worldToScreen,
    isHoveringUnderlay,
    roomSnapFeedback,
    marqueeStart,
    marqueeEnd,
    foundationEntities,visibleFoundation,canvasHoveredFoundationId,foundationWallMiterMap,foundationDraftOptions,foundationPrimitiveSpec,foundationCursor,foundationSnapResult,foundationVertices,foundationMarquee,foundationMovePreview,
    roofEntities, identifiedRoofEdges, identifiedRoofSegment, roofFlipHover, highlightedGableId, roofPrimitiveSpec, roofVertices, roofCursor, roofSnapResult, roofVertex, roofMarquee, roofMovePreview,
    siteEntities, canvasHoveredSiteId, canvasHoveredSiteHandle, identifiedSiteEdges, canvasHoveredSiteDeckEdgeId, siteCountPurpose, sitePrimitiveSpec, siteVertices, siteCursor, siteSnapResult, siteMarquee, siteMovePreview, siteHandlePreview,
    floorPlacementActive, floorAcquired, floorLayerVisibility, wallFlipSide, floorPolygonDraft, closePerimeterHovered, activeWallPreset, maxDimensionalJoistStockFt,
    isElevationWorkspace, elevationEntities, hoveredElevationId, canvasHoveredElevationId, elevationDraftPoints, elevationCursor, elevationSnap, elevationCloseHovered, elevationMarquee, elevationMovePreview,
  ]);

  useEffect(() => {
    if (!locateBoundsRequest || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const bw = Math.max(locateBoundsRequest.maxX - locateBoundsRequest.minX, 1);
    const bh = Math.max(locateBoundsRequest.maxY - locateBoundsRequest.minY, 1);
    const paddingPx = 80;
    const availW = Math.max(rect.width - paddingPx * 2, 100);
    const availH = Math.max(rect.height - paddingPx * 2, 100);
    const nextScale = Math.max(4, Math.min(120, Math.min(availW / bw, availH / bh)));
    const cx = (locateBoundsRequest.minX + locateBoundsRequest.maxX) / 2;
    const cy = (locateBoundsRequest.minY + locateBoundsRequest.maxY) / 2;
    setTransform({
      scale: nextScale,
      x: rect.width / 2 - cx * nextScale,
      y: rect.height / 2 - cy * nextScale,
    });
  }, [locateBoundsRequest]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  const roofTool = Boolean(roofEntities && isRoofDrawingTool(activeTool));
  const roofPolygon = roofTool && roofPrimitiveSpec?.primitive === 'polygon';

  const resolveRoofMods = (shiftKey = false) => {
    if (shiftKey !== roofModifiers.isShiftHeld) {
      roofModifiers.setShiftHeld(shiftKey);
    }
    return roofModifiers.resolve(
      {
        orthoToggle: state.settings.orthoMode,
        gridSnap: state.settings.gridSnap,
        gridSnapSize: state.settings.gridSnapSize,
        angleSnapIncrement: state.settings.angleSnapIncrement,
      },
      roofPrimitiveSpec?.constraint
    );
  };

  const resolveRoofPoint = (raw: Point2D, shiftKey = false): DraftingSnapResult => {
    const mods = resolveRoofMods(shiftKey);
    const provider = createRoofGeometryProvider(roofEntities ?? [], roofSession.points);
    const res = roofSnapEngine.resolve(raw, provider, {
      scalePxPerFt: transform.scale,
      modifiers: mods,
      canClosePolygon: roofSession.canClosePolygon,
      nowMs: Date.now(),
    });
    setRoofResolvedMods(mods);
    return res;
  };

  const restoreRoofPolygonDraft = (vertices: readonly Point2D[]) => {
    if (roofPrimitiveSpec?.primitive !== 'polygon') return;
    roofSession.start('polygon', { chained: false });
    for (const pt of vertices) {
      roofSession.addPoint(pt);
    }
    setRoofVertices([...roofSession.points]);
  };

  const dispatchRoofCommit = (action: DraftSessionAction): boolean => {
    if (action.type === 'point_added') {
      setRoofVertices([...roofSession.points]);
      setRoofDraftError('');
      setDimensionError('');
      return true;
    }
    if (action.type === 'error') {
      setRoofDraftError(action.message);
      setDimensionError(action.message);
      return false;
    }
    if (action.type === 'noop' || action.type === 'ignored_micro_vertex') {
      return false;
    }
    if (!roofEntities || !onRoofChange) return false;

    const before = roofEntities;
    let res: ReturnType<typeof commitRoofPlane>;
    let isRectEntity = false;
    let rectStart: Point2D | null = null;
    let rectEnd: Point2D | null = null;

    if (action.type === 'commit_rectangle') {
      rectStart = action.start;
      rectEnd = action.end;
      if (activeTool === 'roof_generate') {
        res = commitRectangularRoofAssembly(
          before,
          action.start,
          action.end,
          activeRoofOptions,
          uuidv4
        );
      } else if (activeTool === 'roof_plane') {
        isRectEntity = true;
        res = commitRoofPlane(before, action.corners, activeRoofOptions.planePitch, uuidv4);
      } else if (activeTool === 'roof_opening') {
        isRectEntity = true;
        res = commitRoofOpening(before, selection.id, action.corners, uuidv4);
      } else if (activeTool === 'roof_soffit' || activeTool === 'roof_insulation') {
        isRectEntity = true;
        res = commitRoofSurface(
          before,
          activeTool === 'roof_soffit' ? 'soffit' : 'insulation',
          action.corners,
          uuidv4
        );
      } else {
        return false;
      }
    } else if (action.type === 'commit_polygon') {
      if (activeTool === 'roof_generate') {
        res = commitPolygonRoofAssembly(
          workspaceId,
          before,
          action.vertices,
          activeRoofOptions.assemblyPitch,
          uuidv4
        );
      } else if (activeTool === 'roof_plane') {
        res = commitRoofPlane(before, action.vertices, activeRoofOptions.planePitch, uuidv4);
      } else if (activeTool === 'roof_opening') {
        res = commitRoofOpening(before, selection.id, action.vertices, uuidv4);
      } else if (activeTool === 'roof_soffit' || activeTool === 'roof_insulation') {
        res = commitRoofSurface(
          before,
          activeTool === 'roof_soffit' ? 'soffit' : 'insulation',
          action.vertices,
          uuidv4
        );
      } else {
        return false;
      }
    } else {
      return false;
    }

    if (res.ok === false) {
      setRoofDraftError(res.error);
      if (action.type === 'commit_polygon') {
        restoreRoofPolygonDraft(action.vertices);
      } else {
        setRoofVertices([...roofSession.points]);
      }
      return false;
    }

    const token = uuidv4();
    const committed =
      isRectEntity && commitDraftPlacement
        ? commitDraftPlacement(token, res.nextEntities)
        : onRoofChange(res.nextEntities);

    if (!committed) {
      setRoofDraftError('Could not commit roof geometry.');
      return false;
    }

    if (isRectEntity && commitDraftPlacement && rectStart && rectEnd && res.created.length === 1) {
      const createdEntity = res.created[0];
      const anchorStart = { ...rectStart };
      setCorrection({
        token,
        start: anchorStart,
        toward: { ...rectEnd },
        rectangle: true,
        correct: (end) => {
          const updated = { ...createdEntity, polygon: rectanglePoints(anchorStart, end) };
          const next = [...before, updated];
          validateRoofTopology(next);
          if (!placementHandler.current?.(token, next, true)) {
            throw Error('Correction is no longer available. Select the entity to edit it.');
          }
        },
      });
    } else {
      setCorrection(null);
    }

    setRoofVertices([]);
    setRoofCursor(null);
    setRoofSnapResult(null);
    setRoofDraftError('');
    setDimensionA('');
    setDimensionError('');
    draftDirection.current = null;
    onToolChange('select');
    if (activeTool === 'roof_generate') {
      onGeneratedRoof?.(res.created);
    } else if (res.created.length === 1) {
      onSelect({ type: 'roof', id: res.created[0].id });
    }
    return true;
  };

  const finishRoofPolygon = () => {
    if (!roofPolygon) return;
    dispatchRoofCommit(roofSession.closePolygon());
  };

  const roofSnapActive =
    roofTool ||
    Boolean(roofMovePreview) ||
    Boolean(roofEntities && activeTool === 'roof_vertex' && roofVertex !== null) ||
    Boolean(roofEntities && activeTool === 'ruler_measure' && !tapeUnderlayRefMode);

  const roofKeyListenerActive =
    roofSnapActive || Boolean(roofEntities && (activeTool === 'select' || activeTool === 'roof_vertex'));

  useEffect(() => {
    if (!roofKeyListenerActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('input,textarea,select,[role="dialog"]'))
      ) {
        return;
      }
      if (e.key === 's' || e.key === 'S') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          roofModifiers.setHoldSActive(true);
          setRoofResolvedMods(
            roofModifiers.resolve(
              {
                orthoToggle: state.settings.orthoMode,
                gridSnap: state.settings.gridSnap,
                gridSnapSize: state.settings.gridSnapSize,
                angleSnapIncrement: state.settings.angleSnapIncrement,
              },
              roofPrimitiveSpec?.constraint
            )
          );
          if (roofMoveRef.current?.active) {
            const drag = roofMoveRef.current;
            updateRoofMovePreview(drag.lastWorld, drag.lastShiftKey, drag.lastScale);
          }
        }
      } else if (e.key === 'Shift') {
        roofModifiers.setShiftHeld(true);
        if (roofMoveRef.current?.active) {
          const drag = roofMoveRef.current;
          drag.lastShiftKey = true;
          updateRoofMovePreview(drag.lastWorld, true, drag.lastScale);
        }
      } else if (e.key === 'Enter' && !dimensionA && roofSession.canClosePolygon) {
        e.preventDefault();
        dispatchRoofCommit(roofSession.closePolygon());
      } else if (e.key === 'Escape' && !dimensionA) {
        if (roofSession.points.length > 0) {
          e.preventDefault();
          roofSession.cancel();
          setRoofVertices([]);
          setRoofCursor(null);
          setRoofSnapResult(null);
          setRoofDraftError('');
          setDimensionError('');
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 's' || e.key === 'S') {
        roofModifiers.setHoldSActive(false);
        setRoofResolvedMods(
          roofModifiers.resolve(
            {
              orthoToggle: state.settings.orthoMode,
              gridSnap: state.settings.gridSnap,
              gridSnapSize: state.settings.gridSnapSize,
              angleSnapIncrement: state.settings.angleSnapIncrement,
            },
            roofPrimitiveSpec?.constraint
          )
        );
        if (roofMoveRef.current?.active) {
          const drag = roofMoveRef.current;
          updateRoofMovePreview(drag.lastWorld, drag.lastShiftKey, drag.lastScale);
        }
      } else if (e.key === 'Shift') {
        roofModifiers.setShiftHeld(false);
        if (roofMoveRef.current?.active) {
          const drag = roofMoveRef.current;
          drag.lastShiftKey = false;
          updateRoofMovePreview(drag.lastWorld, false, drag.lastScale);
        }
      }
    };
    const onBlur = () => {
      roofModifiers.resetTransient();
      setRoofResolvedMods(null);
      if (roofMoveRef.current?.active) {
        const drag = roofMoveRef.current;
        drag.lastShiftKey = false;
        updateRoofMovePreview(drag.lastWorld, false, drag.lastScale);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    roofKeyListenerActive,
    roofModifiers,
    roofSession,
    roofPrimitiveSpec,
    updateRoofMovePreview,
    state.settings.orthoMode,
    state.settings.gridSnap,
    state.settings.gridSnapSize,
    state.settings.angleSnapIncrement,
    dimensionA,
  ]);
  const commitFloorRectangle=(start:Point2D,end:Point2D,exact=false)=>{
    const token=uuidv4(),idPrefix=uuidv4();
    const build=(end:Point2D,exact:boolean):FloorplanState=>{
      const x1=start.x,y1=start.y,x2=end.x,y2=end.y;
      if(Math.abs(x2-x1)<=1e-6||Math.abs(y2-y1)<=1e-6)throw Error('Rectangle requires nonzero width and depth.');
      {

          const presetProps = getWallPropertiesFromPreset(activeWallPreset);
          const rawPoints = [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }];
          const fullWallThickness = getWallThickness(presetProps);
          const centerlinePoints = convertInputToCenterlineNodes(rawPoints, fullWallThickness, state.settings.wallJustification);
          const n1: CadNode = { id: `n_${idPrefix}_1`, x: centerlinePoints[0].x, y: centerlinePoints[0].y };
          const n2: CadNode = { id: `n_${idPrefix}_2`, x: centerlinePoints[1].x, y: centerlinePoints[1].y };
          const n3: CadNode = { id: `n_${idPrefix}_3`, x: centerlinePoints[2].x, y: centerlinePoints[2].y };
          const n4: CadNode = { id: `n_${idPrefix}_4`, x: centerlinePoints[3].x, y: centerlinePoints[3].y };
          const w1: CadWall = { id: `w_${idPrefix}_1`, startNodeId: n1.id, endNodeId: n2.id, ...presetProps, height: state.settings.defaultWallHeight };
          const w2: CadWall = { id: `w_${idPrefix}_2`, startNodeId: n2.id, endNodeId: n3.id, ...presetProps, height: state.settings.defaultWallHeight };
          const w3: CadWall = { id: `w_${idPrefix}_3`, startNodeId: n3.id, endNodeId: n4.id, ...presetProps, height: state.settings.defaultWallHeight };
          const w4: CadWall = { id: `w_${idPrefix}_4`, startNodeId: n4.id, endNodeId: n1.id, ...presetProps, height: state.settings.defaultWallHeight };
          const newNodes = [n1, n2, n3, n4];
          const newWalls = [w1, w2, w3, w4];

          // Auto-merge with existing topology and deduplicate overlapping walls
          const { nodes: mergedNodes, walls: mergedWalls, rooms: mergedRooms } = mergeCoincidentNodes([...state.nodes, ...newNodes], [...state.walls, ...newWalls], state.rooms, exact?1e-7:0.4);
          const { walls: dedupWalls, rooms: dedupRooms, apertures: dedupApertures } = deduplicateWalls(mergedWalls, mergedRooms, state.apertures, mergedNodes);
          const partitioned = partitionCrossingWalls(mergedNodes, dedupWalls, dedupApertures);
          const detectedRooms = detectRoomFaces(partitioned.nodes, partitioned.walls, dedupRooms, state.settings.defaultWallHeight);
          if(exact&&(partitioned.walls.length!==state.walls.length+4||partitioned.nodes.length!==state.nodes.length+4||partitioned.apertures.length!==state.apertures.length))throw Error('Exact rectangle conflicts with existing connected geometry.');
          const floorGables = reconcileFloorGablesAfterWallTopology(state.floorGables, state.nodes, state.walls, partitioned.nodes, partitioned.walls);
          return { ...state, nodes: partitioned.nodes, walls: partitioned.walls, rooms: detectedRooms, apertures: partitioned.apertures, floorGables };
        }
    };
    try{
      const next=build(end,exact);
      if(commitDraftPlacement){if(!commitDraftPlacement(token,next))throw Error('Placement rejected.');setCorrection({token,start,toward:end,rectangle:true,correct:q=>{if(!placementHandler.current?.(token,build(q,true),true))throw Error('Correction is no longer available or conflicts with geometry.');}});}
      else onChange(next);
      return true;
    }catch(err){setDimensionError(err instanceof Error?err.message:String(err));return false;}
  };
  const buildFloorChainState = (
    baseState: FloorplanState,
    tracedPoints: Point2D[],
    closed: boolean,
    justification: typeof state.settings.wallJustification,
    flip: 1 | -1,
    exact = false
  ) => {
    const presetProps = getWallPropertiesFromPreset(activeWallPreset);
    const centerlines = closed
      ? convertPolygonToCenterlineNodes(tracedPoints, presetProps.thickness, justification)
      : offsetOpenWallChainByJustification(tracedPoints, presetProps.thickness, justification, flip);
    const idPrefix = uuidv4();
    const newNodes: CadNode[] = centerlines.map((p, i) => ({ id: `n_${idPrefix}_${i}`, x: p.x, y: p.y }));
    const newWalls: CadWall[] = [];
    const segCount = closed ? newNodes.length : newNodes.length - 1;
    for (let i = 0; i < segCount; i++) {
      const a = newNodes[i];
      const b = newNodes[(i + 1) % newNodes.length];
      if (distance(a, b) <= 1e-6) throw Error('Wall requires a nonzero length.');
      newWalls.push({
        id: `w_${idPrefix}_${i}`,
        startNodeId: a.id,
        endNodeId: b.id,
        ...presetProps,
        height: baseState.settings.defaultWallHeight,
      });
    }
    const mergeTol = closed ? (exact ? 1e-7 : 0.4) : 1e-7;
    const { nodes: mergedNodes, walls: mergedWalls, rooms: mergedRooms } = mergeCoincidentNodes(
      [...baseState.nodes, ...newNodes],
      [...baseState.walls, ...newWalls],
      baseState.rooms,
      mergeTol
    );
    const { walls: dedupWalls, rooms: dedupRooms, apertures: dedupApertures } = deduplicateWalls(
      mergedWalls,
      mergedRooms,
      baseState.apertures,
      mergedNodes
    );
    const partitioned = partitionCrossingWalls(mergedNodes, dedupWalls, dedupApertures);
    const rooms = detectRoomFaces(partitioned.nodes, partitioned.walls, dedupRooms, baseState.settings.defaultWallHeight);
    const map = new Map(partitioned.nodes.map((n) => [n.id, n]));
    const floorGables = reconcileFloorGablesAfterWallTopology(baseState.floorGables, baseState.nodes, baseState.walls, partitioned.nodes, partitioned.walls);
    return {
      firstNodeId: newNodes[0].id,
      endId: newNodes[newNodes.length - 1].id,
      next: {
        ...baseState,
        nodes: partitioned.nodes,
        walls: partitioned.walls,
        apertures: partitioned.apertures,
        rooms,
        floorGables,
        decks: baseState.decks.map((d) => ({ ...d, ledgerLengthLf: computeDeckLedger(d.points, partitioned.walls, map) })),
      },
    };
  };

  const finishFloorPolygon = (points = floorPolygonDraft) => {
    if (points.length < 3) {
      setDimensionError('Polygon perimeter requires at least three vertices.');
      return;
    }
    try {
      const token = uuidv4();
      const placed = buildFloorChainState(state, points, true, state.settings.wallJustification, 1, false);
      if (commitDraftPlacement) {
        if (!commitDraftPlacement(token, placed.next)) throw Error('Polygon perimeter placement rejected.');
      } else {
        onChange(placed.next);
      }
      setFloorPolygonDraft([]);
      setDraftMousePos(null);
      setDimensionA('');
      setDimensionError('');
      draftDirection.current = null;
      lockedSnapNodeRef.current = null;
      onToolChange('select');
    } catch (err) {
      setDimensionError(err instanceof Error ? err.message : String(err));
    }
  };

  const addFloorPolygonVertex = (point: Point2D, fromKeyboard = false) => {
    const closeRadius = fromKeyboard ? 1e-3 : Math.max(1e-6, SNAP_CAPTURE_RADIUS_PX / transform.scale);
    if (floorPolygonDraft.length >= 3 && distance(point, floorPolygonDraft[0]) <= closeRadius) {
      finishFloorPolygon(floorPolygonDraft);
      return;
    }
    if (floorPolygonDraft.some((q) => distance(point, q) <= 1e-6)) {
      setDimensionError('This vertex already exists. Choose another point or close at the first vertex.');
      return;
    }
    setDimensionError('');
    setFloorPolygonDraft((prev) => [...prev, point]);
    if (fromKeyboard) {
      // Advance rubber-band anchor to the newly committed vertex so subsequent segments never spike backward
      setDraftMousePos(point);
    }
  };

  const commitFloorSegment=(draftResult:{point:Point2D;type:string;nodeId?:string;wallId?:string})=>{
    if(!activeWallStartNodeId)return;
    const anchor=state.nodes.find(n=>n.id===activeWallStartNodeId)||pendingWallStart;
    if(!anchor)return;
    if(pendingWallStart&&pendingStartState.current!==state){setDimensionError('Drawing changed. Cancel and restart the wall.');return;}
    const token=uuidv4(),wallId=uuidv4(),freeEndId=uuidv4(),startWallId=pendingStartWall.current;

    // Freestanding justified chain path: miters consecutive wall_pen corners & closes loops identically to room_box.
    const existingChain = wallPenChainRef.current;
    const startingFreestandingChain =
      !!pendingWallStart && !startWallId && !draftResult.nodeId && draftResult.type !== 'wall' && state.settings.wallJustification !== 'centerline';
    const continuingChain =
      !!existingChain && state.settings.wallJustification !== 'centerline';

    if (startingFreestandingChain || continuingChain) {
      try {
        const chainBase = existingChain
          ? existingChain
          : { points: [{ x: anchor.x, y: anchor.y }], baseState: state, flip: wallFlipSide };
        const closeRadius = Math.max(1e-6, SNAP_CAPTURE_RADIUS_PX / transform.scale);
        const isClosingLoop =
          chainBase.points.length >= 3 &&
          (distance(draftResult.point, chainBase.points[0]) <= closeRadius ||
            (chainBase.firstNodeId !== undefined && draftResult.nodeId === chainBase.firstNodeId));

        if (isClosingLoop) {
          const closedBuilt = buildFloorChainState(
            chainBase.baseState,
            chainBase.points,
            true,
            state.settings.wallJustification,
            chainBase.flip,
            false
          );
          if (commitDraftPlacement) {
            if (!commitDraftPlacement(token, closedBuilt.next)) throw Error('Wall loop placement rejected.');
          } else {
            onChange(closedBuilt.next);
          }
          wallPenChainRef.current = null;
          setPendingWallStart(null);pendingStartWall.current=undefined;pendingStartState.current=null;
          lockedSnapNodeRef.current=null;
          setActiveWallStartNodeId(null);setDraftMousePos(null);onToolChange('select');
          return;
        }

        const prevPoints = chainBase.points;
        const nextPoints = [...prevPoints, draftResult.point];
        const placed = buildFloorChainState(
          chainBase.baseState,
          nextPoints,
          false,
          state.settings.wallJustification,
          chainBase.flip,
          false
        );
        if (commitDraftPlacement) {
          if (!commitDraftPlacement(token, placed.next)) throw Error('Wall placement rejected.');
        } else {
          onChange(placed.next);
        }
        wallPenChainRef.current = {
          points: nextPoints,
          baseState: chainBase.baseState,
          firstNodeId: placed.firstNodeId,
          flip: chainBase.flip,
        };
        const tracedStart = prevPoints[prevPoints.length - 1];
        if (commitDraftPlacement) {
          setCorrection({
            token,
            start: tracedStart,
            toward: draftResult.point,
            rectangle: false,
            correct: (q) => {
              const correctedPoints = [...prevPoints, q];
              const corrected = buildFloorChainState(
                chainBase.baseState,
                correctedPoints,
                false,
                state.settings.wallJustification,
                chainBase.flip,
                true
              );
              if (!placementHandler.current?.(token, corrected.next, true)) {
                throw Error('Correction is no longer available or conflicts with geometry.');
              }
              wallPenChainRef.current = {
                points: correctedPoints,
                baseState: chainBase.baseState,
                firstNodeId: corrected.firstNodeId,
                flip: chainBase.flip,
              };
              setActiveWallStartNodeId(corrected.endId);
            },
          });
        }
        setPendingWallStart(null);pendingStartWall.current=undefined;pendingStartState.current=null;
        lockedSnapNodeRef.current=null;
        setActiveWallStartNodeId(placed.endId);
        return;
      } catch (err) {
        setDimensionError(err instanceof Error ? err.message : String(err));
        return;
      }
    }

    const build=(result:typeof draftResult,correction=false)=>{
      let nodes=[...state.nodes],walls=[...state.walls],apertures=[...state.apertures],floorGables=state.floorGables;
      const presetProps=getWallPropertiesFromPreset(activeWallPreset);
      let startId=anchor.id;
      if(pendingWallStart){
        if(startWallId){const split=splitWallAtPoint(startWallId,anchor,nodes,walls,apertures);nodes=split.nodes;walls=split.walls;apertures=split.apertures;startId=split.splitNodeId;if(split.splitWallIds)floorGables=reconcileFloorGablesAfterWallSplit(floorGables,startWallId,split.splitWallIds);}
        else nodes.push(anchor);
      }
      let endId=result.nodeId;
      if(result.type==='wall'&&result.wallId){const split=splitWallAtPoint(result.wallId,result.point,nodes,walls,apertures);nodes=split.nodes;walls=split.walls;apertures=split.apertures;endId=split.splitNodeId;if(split.splitWallIds)floorGables=reconcileFloorGablesAfterWallSplit(floorGables,result.wallId,split.splitWallIds);}
      else if(!endId){endId=freeEndId;nodes.push({id:endId,...result.point});}
      if(endId===startId||distance(anchor,result.point)<=1e-6)throw Error('Wall requires a nonzero length.');
      walls.push({id:wallId,startNodeId:startId,endNodeId:endId,...presetProps,height:state.settings.defaultWallHeight});
      const partitioned=partitionCrossingWalls(nodes,walls,apertures);
      if(correction&&(partitioned.nodes.length!==nodes.length||partitioned.walls.length!==walls.length||partitioned.apertures.length!==apertures.length))throw Error('Exact length intersects existing geometry.');
      const rooms=detectRoomFaces(partitioned.nodes,partitioned.walls,state.rooms,state.settings.defaultWallHeight);
      const map=new Map(partitioned.nodes.map(n=>[n.id,n]));
      floorGables=reconcileFloorGablesAfterWallTopology(floorGables,nodes,walls,partitioned.nodes,partitioned.walls);
      return {endId,next:{...state,nodes:partitioned.nodes,walls:partitioned.walls,apertures:partitioned.apertures,rooms,floorGables,decks:state.decks.map(d=>({...d,ledgerLengthLf:computeDeckLedger(d.points,partitioned.walls,map)}))}};
    };
    try{
      const placed=build(draftResult);
      if(commitDraftPlacement){if(!commitDraftPlacement(token,placed.next))throw Error('Wall placement rejected.');}
      else onChange(placed.next);
      const connected=draftResult.type==='wall'||!!draftResult.nodeId;
      if(commitDraftPlacement)setCorrection({token,start:anchor,toward:draftResult.point,rectangle:false,correct:q=>{
        if(connected||startWallId)throw Error('Connected geometry requires coordinated editing.');
        if(state.nodes.some(n=>n.id!==anchor.id&&distance(n,q)<=1e-6))throw Error('Exact endpoint coincides with existing geometry.');
        const corrected=build({point:q,type:'none'},true);
        if(!placementHandler.current?.(token,corrected.next,true))throw Error('Correction is no longer available or conflicts with geometry.');
        setActiveWallStartNodeId(corrected.endId);
      }});
      setPendingWallStart(null);pendingStartWall.current=undefined;pendingStartState.current=null;
      lockedSnapNodeRef.current=null;
      if(connected){setActiveWallStartNodeId(null);setDraftMousePos(null);onToolChange('select');}
      else setActiveWallStartNodeId(placed.endId);
    }catch(err){setDimensionError(err instanceof Error?err.message:String(err));}
  };
  const foundationTool = Boolean(foundationEntities && isFoundationDrawingTool(activeTool));
  const foundationPointTool = Boolean(foundationEntities && isFoundationPointTool(activeTool));
  const foundationPolygon = foundationTool && foundationPrimitiveSpec?.primitive === 'polygon';

  const resolveFoundationMods = (shiftKey = false) => {
    if (shiftKey !== foundationModifiers.isShiftHeld) {
      foundationModifiers.setShiftHeld(shiftKey);
    }
    return foundationModifiers.resolve(
      {
        orthoToggle: state.settings.orthoMode,
        gridSnap: state.settings.gridSnap,
        gridSnapSize: state.settings.gridSnapSize,
        angleSnapIncrement: state.settings.angleSnapIncrement,
      },
      foundationPrimitiveSpec?.constraint
    );
  };

  const resolveFoundationPoint = (raw: Point2D, shiftKey = false): DraftingSnapResult => {
    const mods = resolveFoundationMods(shiftKey);
    const provider = createFoundationGeometryProvider(
      foundationEntities ?? [],
      foundationSession.points
    );
    const res = foundationSnapEngine.resolve(raw, provider, {
      scalePxPerFt: transform.scale,
      modifiers: mods,
      canClosePolygon: foundationSession.canClosePolygon,
      nowMs: Date.now(),
    });
    setFoundationResolvedMods(mods);
    return res;
  };

  const dispatchFoundationCommit = (action: DraftSessionAction): boolean => {
    if (action.type === 'point_added') {
      setFoundationVertices([...foundationSession.points]);
      setDimensionError('');
      return true;
    }
    if (action.type === 'error') {
      setDimensionError(action.message);
      return false;
    }
    if (action.type === 'noop' || action.type === 'ignored_micro_vertex') {
      return false;
    }

    let ok = false;
    if (action.type === 'commit_line') {
      if (activeTool === 'foundation_wall') {
        const seg = foundationDraftOptions
          ? offsetWallSegmentByReference(
              action.start,
              action.end,
              foundationDraftOptions.wallWidthFt,
              foundationDraftOptions.wallReference
            )
          : { start: action.start, end: action.end };
        ok = Boolean(
          onFoundationCommitWalls?.([{ start: seg.start, end: seg.end }], 'Foundation wall trace')
        );
      }
    } else if (action.type === 'commit_rectangle') {
      if (activeTool === 'foundation_rectangle') {
        ok = Boolean(
          onFoundationCommitPerimeter?.(action.corners, 'Rectangle foundation')
        );
      } else if (activeTool === 'foundation_slab') {
        ok = Boolean(onFoundationCommitSlab?.(action.corners, 'Rectangular slab'));
      } else if (activeTool === 'foundation_pad') {
        ok = Boolean(onFoundationCommitPad?.(action.corners));
      } else if (activeTool === 'foundation_granular') {
        ok = Boolean(
          onFoundationCommitSpecialist?.(activeTool, { polygon: action.corners })
        );
      }
    } else if (action.type === 'commit_polygon') {
      if (activeTool === 'foundation_perimeter') {
        ok = Boolean(
          onFoundationCommitPerimeter?.(action.vertices, 'Polygon foundation perimeter')
        );
      } else if (activeTool === 'foundation_slab') {
        ok = Boolean(onFoundationCommitSlab?.(action.vertices, 'Polygon slab'));
      } else if (activeTool === 'foundation_pad') {
        ok = Boolean(onFoundationCommitPad?.(action.vertices));
      } else if (activeTool === 'foundation_granular') {
        ok = Boolean(
          onFoundationCommitSpecialist?.(activeTool, { polygon: action.vertices })
        );
      }
    }

    setFoundationVertices([...foundationSession.points]);
    setFoundationCursor(null);
    setFoundationSnapResult(null);
    setDimensionA('');
    setDimensionError('');
    draftDirection.current = null;
    if (ok && activeTool !== 'foundation_wall') {
      onToolChange('select');
    }
    return ok;
  };

  const finishFoundationPolygon = () => {
    if (!foundationPolygon) return;
    dispatchFoundationCommit(foundationSession.closePolygon());
  };

  const foundationSnapHudActive =
    foundationTool || foundationPointTool || Boolean(foundationMovePreview);
  const foundationKeyListenerActive =
    foundationSnapHudActive || Boolean(foundationEntities && activeTool === 'select');

  useEffect(() => {
    if (!foundationKeyListenerActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('input,textarea,select,[role="dialog"]'))
      ) {
        return;
      }
      if (e.key === 's' || e.key === 'S') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          foundationModifiers.setHoldSActive(true);
          setFoundationResolvedMods(
            foundationModifiers.resolve(
              {
                orthoToggle: state.settings.orthoMode,
                gridSnap: state.settings.gridSnap,
                gridSnapSize: state.settings.gridSnapSize,
                angleSnapIncrement: state.settings.angleSnapIncrement,
              },
              foundationPrimitiveSpec?.constraint
            )
          );
          if (foundationMoveRef.current?.active) {
            const drag = foundationMoveRef.current;
            updateFoundationMovePreview(drag.lastWorld, drag.lastShiftKey, drag.lastScale);
          }
        }
      } else if (e.key === 'Shift') {
        foundationModifiers.setShiftHeld(true);
        if (foundationMoveRef.current?.active) {
          const drag = foundationMoveRef.current;
          drag.lastShiftKey = true;
          updateFoundationMovePreview(drag.lastWorld, true, drag.lastScale);
        }
      } else if (e.key === 'Enter' && !dimensionA && foundationSession.canClosePolygon) {
        e.preventDefault();
        dispatchFoundationCommit(foundationSession.closePolygon());
      } else if (e.key === 'Escape' && !dimensionA) {
        if (foundationSession.points.length > 0) {
          e.preventDefault();
          foundationSession.cancel();
          setFoundationVertices([]);
          setFoundationCursor(null);
          setFoundationSnapResult(null);
          setDimensionError('');
        } else if (foundationPointTool) {
          e.preventDefault();
          setFoundationCursor(null);
          setFoundationSnapResult(null);
          onToolChange('select');
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 's' || e.key === 'S') {
        foundationModifiers.setHoldSActive(false);
        setFoundationResolvedMods(
          foundationModifiers.resolve(
            {
              orthoToggle: state.settings.orthoMode,
              gridSnap: state.settings.gridSnap,
              gridSnapSize: state.settings.gridSnapSize,
              angleSnapIncrement: state.settings.angleSnapIncrement,
            },
            foundationPrimitiveSpec?.constraint
          )
        );
        if (foundationMoveRef.current?.active) {
          const drag = foundationMoveRef.current;
          updateFoundationMovePreview(drag.lastWorld, drag.lastShiftKey, drag.lastScale);
        }
      } else if (e.key === 'Shift') {
        foundationModifiers.setShiftHeld(false);
        if (foundationMoveRef.current?.active) {
          const drag = foundationMoveRef.current;
          drag.lastShiftKey = false;
          updateFoundationMovePreview(drag.lastWorld, false, drag.lastScale);
        }
      }
    };
    const onBlur = () => {
      foundationModifiers.resetTransient();
      setFoundationResolvedMods(null);
      if (foundationMoveRef.current?.active) {
        const drag = foundationMoveRef.current;
        drag.lastShiftKey = false;
        updateFoundationMovePreview(drag.lastWorld, false, drag.lastScale);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    foundationKeyListenerActive,
    foundationPointTool,
    foundationModifiers,
    foundationSession,
    foundationPrimitiveSpec,
    onToolChange,
    updateFoundationMovePreview,
    state.settings.orthoMode,
    state.settings.gridSnap,
    state.settings.gridSnapSize,
    state.settings.angleSnapIncrement,
    dimensionA,
  ]);

  const siteTool = Boolean(siteEntities && isSiteDrawingTool(activeTool));
  const sitePointTool = Boolean(siteEntities && isSitePointTool(activeTool));
  const siteDeckEdgeTool = Boolean(siteEntities && isSiteDeckEdgeTool(activeTool));
  const sitePolygon = siteTool && sitePrimitiveSpec?.primitive === 'polygon';
  const sitePolyline = siteTool && sitePrimitiveSpec?.primitive === 'polyline';

  const resolveSiteMods = (shiftKey = false) => {
    if (shiftKey !== siteModifiers.isShiftHeld) {
      siteModifiers.setShiftHeld(shiftKey);
    }
    return siteModifiers.resolve(
      {
        orthoToggle: state.settings.orthoMode,
        gridSnap: state.settings.gridSnap,
        gridSnapSize: state.settings.gridSnapSize,
        angleSnapIncrement: state.settings.angleSnapIncrement,
      },
      sitePrimitiveSpec?.constraint
    );
  };

  const resolveSitePoint = (raw: Point2D, shiftKey = false): DraftingSnapResult => {
    const mods = resolveSiteMods(shiftKey);
    const provider = createSiteGeometryProvider(siteEntities ?? [], siteSession.points);
    const res = siteSnapEngine.resolve(raw, provider, {
      scalePxPerFt: transform.scale,
      modifiers: mods,
      canClosePolygon: siteSession.canClosePolygon,
      nowMs: Date.now(),
    });
    setSiteResolvedMods(mods);
    return res;
  };

  const dispatchSiteCommit = (action: DraftSessionAction): boolean => {
    if (action.type === 'point_added') {
      setSiteVertices([...siteSession.points]);
      setDimensionError('');
      setSiteFeedback(null);
      return true;
    }
    if (action.type === 'error') {
      setDimensionError(action.message);
      setSiteFeedback({ tone: 'error', message: action.message });
      return false;
    }
    if (action.type === 'noop' || action.type === 'ignored_micro_vertex') {
      return false;
    }

    let ok = false;
    if (action.type === 'commit_polyline' && isSiteLinearTool(activeTool)) {
      ok = Boolean(onSiteCommitLinear?.(activeTool, action.points));
    } else if (action.type === 'commit_line' && isSiteLinearTool(activeTool)) {
      ok = Boolean(onSiteCommitLinear?.(activeTool, [action.start, action.end]));
    } else if (
      (action.type === 'commit_rectangle' || action.type === 'commit_polygon') &&
      isSiteAreaTool(activeTool)
    ) {
      const pts = action.type === 'commit_rectangle' ? action.corners : action.vertices;
      ok = Boolean(onSiteCommitRegion?.(activeTool, pts));
    }

    setSiteVertices([...siteSession.points]);
    setSiteCursor(null);
    setSiteSnapResult(null);
    setDimensionA('');
    setDimensionError('');
    draftDirection.current = null;
    if (ok) {
      onToolChange('select');
    }
    return ok;
  };

  const finishSitePolygon = () => {
    if (!sitePolygon) return;
    dispatchSiteCommit(siteSession.closePolygon());
  };

  const finishSitePolyline = () => {
    if (!sitePolyline) return;
    dispatchSiteCommit(siteSession.finishPolyline());
  };

  const siteSnapHudActive =
    siteTool || sitePointTool || Boolean(siteMovePreview) || Boolean(siteHandlePreview);
  const siteKeyListenerActive =
    siteSnapHudActive || siteDeckEdgeTool || Boolean(siteEntities && activeTool === 'select');

  useEffect(() => {
    if (!siteKeyListenerActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('input,textarea,select,[role="dialog"]'))
      ) {
        return;
      }
      if (e.key === 's' || e.key === 'S') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          siteModifiers.setHoldSActive(true);
          setSiteResolvedMods(
            siteModifiers.resolve(
              {
                orthoToggle: state.settings.orthoMode,
                gridSnap: state.settings.gridSnap,
                gridSnapSize: state.settings.gridSnapSize,
                angleSnapIncrement: state.settings.angleSnapIncrement,
              },
              sitePrimitiveSpec?.constraint
            )
          );
          if (siteMoveRef.current?.active) {
            const drag = siteMoveRef.current;
            updateSiteMovePreview(drag.lastWorld, drag.lastShiftKey, drag.lastScale);
          } else if (siteHandleDragRef.current?.active) {
            const drag = siteHandleDragRef.current;
            updateSiteHandlePreview(drag.lastWorld, drag.lastShiftKey, drag.lastScale);
          }
        }
      } else if (e.key === 'Shift') {
        siteModifiers.setShiftHeld(true);
        if (siteMoveRef.current?.active) {
          const drag = siteMoveRef.current;
          drag.lastShiftKey = true;
          updateSiteMovePreview(drag.lastWorld, true, drag.lastScale);
        } else if (siteHandleDragRef.current?.active) {
          const drag = siteHandleDragRef.current;
          drag.lastShiftKey = true;
          updateSiteHandlePreview(drag.lastWorld, true, drag.lastScale);
        }
      } else if (e.key === 'Enter' && !dimensionA && siteSession.canClosePolygon) {
        e.preventDefault();
        dispatchSiteCommit(siteSession.closePolygon());
      } else if (e.key === 'Enter' && !dimensionA && siteSession.canFinishPolyline) {
        e.preventDefault();
        dispatchSiteCommit(siteSession.finishPolyline());
      } else if (e.key === 'Escape' && !dimensionA) {
        if (siteMoveRef.current || siteHandleDragRef.current || siteDrag.current) {
          e.preventDefault();
          clearSiteDrag();
          setSiteFeedback(null);
          return;
        }
        if (siteSession.points.length > 0) {
          e.preventDefault();
          siteSession.cancel();
          setSiteVertices([]);
          setSiteCursor(null);
          setSiteSnapResult(null);
          setDimensionError('');
          setSiteFeedback(null);
          return;
        }
        if (sitePointTool || siteDeckEdgeTool) {
          e.preventDefault();
          setSiteCursor(null);
          setSiteSnapResult(null);
          setCanvasHoveredSiteDeckEdgeId(null);
          setSiteFeedback(null);
          onToolChange('select');
          return;
        }
        if (activeTool === 'select' && selection.type === 'site') {
          e.preventDefault();
          onSelect({ type: 'none' });
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 's' || e.key === 'S') {
        siteModifiers.setHoldSActive(false);
        setSiteResolvedMods(
          siteModifiers.resolve(
            {
              orthoToggle: state.settings.orthoMode,
              gridSnap: state.settings.gridSnap,
              gridSnapSize: state.settings.gridSnapSize,
              angleSnapIncrement: state.settings.angleSnapIncrement,
            },
            sitePrimitiveSpec?.constraint
          )
        );
        if (siteMoveRef.current?.active) {
          const drag = siteMoveRef.current;
          updateSiteMovePreview(drag.lastWorld, drag.lastShiftKey, drag.lastScale);
        } else if (siteHandleDragRef.current?.active) {
          const drag = siteHandleDragRef.current;
          updateSiteHandlePreview(drag.lastWorld, drag.lastShiftKey, drag.lastScale);
        }
      } else if (e.key === 'Shift') {
        siteModifiers.setShiftHeld(false);
        if (siteMoveRef.current?.active) {
          const drag = siteMoveRef.current;
          drag.lastShiftKey = false;
          updateSiteMovePreview(drag.lastWorld, false, drag.lastScale);
        } else if (siteHandleDragRef.current?.active) {
          const drag = siteHandleDragRef.current;
          drag.lastShiftKey = false;
          updateSiteHandlePreview(drag.lastWorld, false, drag.lastScale);
        }
      }
    };
    const onBlur = () => {
      siteModifiers.resetTransient();
      setSiteResolvedMods(null);
      if (siteMoveRef.current?.active) {
        const drag = siteMoveRef.current;
        drag.lastShiftKey = false;
        updateSiteMovePreview(drag.lastWorld, false, drag.lastScale);
      } else if (siteHandleDragRef.current?.active) {
        const drag = siteHandleDragRef.current;
        drag.lastShiftKey = false;
        updateSiteHandlePreview(drag.lastWorld, false, drag.lastScale);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    siteKeyListenerActive,
    sitePointTool,
    siteDeckEdgeTool,
    siteModifiers,
    siteSession,
    sitePrimitiveSpec,
    updateSiteMovePreview,
    updateSiteHandlePreview,
    clearSiteDrag,
    activeTool,
    selection.type,
    onSelect,
    onToolChange,
    state.settings.orthoMode,
    state.settings.gridSnap,
    state.settings.gridSnapSize,
    state.settings.angleSnapIncrement,
    dimensionA,
  ]);

  const rectangularDraft =
    (foundationTool && foundationPrimitiveSpec?.primitive === 'rectangle') ||
    (siteTool && sitePrimitiveSpec?.primitive === 'rectangle') ||
    (roofTool && roofPrimitiveSpec?.primitive === 'rectangle') ||
    activeTool === 'wall_rect' ||
    activeTool === 'room_box';
  const dimensionStart = foundationTool
    ? foundationVertices[foundationVertices.length - 1] ?? null
    : siteTool
      ? siteVertices[siteVertices.length - 1] ?? null
      : roofTool
        ? roofVertices[roofVertices.length - 1] ?? null
        : activeTool === 'floor_polygon'
          ? floorPolygonDraft[floorPolygonDraft.length - 1] || null
          : activeTool === 'wall_pen'
            ? wallPenChainRef.current?.points[wallPenChainRef.current.points.length - 1] ||
              state.nodes.find((n) => n.id === activeWallStartNodeId) ||
              pendingWallStart
            : rectangularDraft
              ? roomBoxStart
              : null;
  const dimensionToward = foundationTool
    ? foundationCursor
    : siteTool
      ? siteCursor
      : roofTool
        ? roofCursor
        : draftMousePos;
  const liveStart = recent?.start || dimensionStart;
  const liveEnd = recent?.toward || draftDirection.current || dimensionToward;
  const liveRect = recent?.rectangle ?? rectangularDraft;
  const liveUnit = state.settings.unitSystem === 'metric' ? 'm' : 'ft';
  const liveFormat = (v: number) => (v * (liveUnit === 'm' ? 0.3048 : 1)).toFixed(2);
  const liveValue =
    liveStart && liveEnd
      ? (liveRect
          ? liveFormat(Math.abs(liveEnd.x - liveStart.x)) +
            ' × ' +
            liveFormat(Math.abs(liveEnd.y - liveStart.y))
          : liveFormat(Math.hypot(liveEnd.x - liveStart.x, liveEnd.y - liveStart.y))) +
        ' ' +
        liveUnit
      : null;
  const nextFoundationLength: string | null = null;
  const commitDimensions=(value=dimensionA)=>{
    try{
      if (foundationTool) {
        foundationSession.setCursor(draftDirection.current || foundationCursor);
        const mods = resolveFoundationMods(false);
        const res = resolveDraftDimension(foundationSession.getState(), value, {
          metric: state.settings.unitSystem === 'metric',
          effectiveOrtho: mods.effectiveOrtho,
        });
        if (res.ok === false) throw Error(res.error);
        const targetPt = res.kind === 'rectangle' ? res.end : res.point;
        dispatchFoundationCommit(foundationSession.addPoint(targetPt));
        return;
      }
      if (siteTool) {
        siteSession.setCursor(draftDirection.current || siteCursor);
        const mods = resolveSiteMods(false);
        const res = resolveDraftDimension(siteSession.getState(), value, {
          metric: state.settings.unitSystem === 'metric',
          effectiveOrtho: mods.effectiveOrtho,
        });
        if (res.ok === false) throw Error(res.error);
        const targetPt = res.kind === 'rectangle' ? res.end : res.point;
        const action = siteSession.addPoint(targetPt);
        const ok = dispatchSiteCommit(action);
        if (ok && action.type === 'point_added') {
          setDimensionA('');
          setDimensionError('');
          draftDirection.current = null;
          setSiteCursor(targetPt);
          siteSession.setCursor(targetPt);
        }
        return;
      }
      if (roofTool) {
        roofSession.setCursor(draftDirection.current || roofCursor);
        const mods = resolveRoofMods(false);
        const res = resolveDraftDimension(roofSession.getState(), value, {
          metric: state.settings.unitSystem === 'metric',
          effectiveOrtho: mods.effectiveOrtho,
        });
        if (res.ok === false) throw Error(res.error);
        const targetPt = res.kind === 'rectangle' ? res.end : res.point;
        dispatchRoofCommit(roofSession.addPoint(targetPt));
        return;
      }
      const last=recentRef.current;
      const start=last?.start||dimensionStart,toward=last?.toward||draftDirection.current||dimensionToward;
      const rectangle=last?.rectangle??rectangularDraft;
      if(!start||!toward)throw Error('Place geometry or indicate a drafting direction first.');
      const fields=value.split(',');const metric=state.settings.unitSystem==='metric';
      const parse=(text:string)=>parseDimension(text,metric);
      const a=parse(fields[0]||''),b=parse(fields[1]||'');
      if((a!==null&&a<=0)||(b!==null&&b<=0))throw Error('Enter positive dimensions.');
      if(a===null||(rectangle?(b===null||fields.length!==2):fields.length!==1))throw Error(rectangle?'Enter positive width,depth.':'Enter one positive length.');
      const end=rectangle?exactRectangleCorner(start,toward,a,b!):exactEndpoint(start,toward,a);
      if(last){
        last.correct(end);
        if(recentRef.current?.token===last.token)setCorrection({...last,toward:end});
      }
      else if(activeTool==='floor_polygon'){
        if(distance(start,toward)<=1e-6)throw Error('Move cursor in the desired direction before entering length.');
        addFloorPolygonVertex(end,true);
      }
      else if(rectangle){if(!commitFloorRectangle(start,end,true))return;setRoomBoxStart(null);onToolChange('select');}
      else commitFloorSegment({point:end,type:'none'});
      setDimensionA('');setDimensionError('');draftDirection.current=null;
    }catch(err){setDimensionError(err instanceof Error?err.message:String(err));}
  };
  dimensionCommand.current=commitDimensions;
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{
      const target=e.target;
      if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing||e.defaultPrevented||document.querySelector('[aria-modal="true"]'))return;
      if(target instanceof HTMLElement&&(target.isContentEditable||target.closest('input,textarea,select,button,[role="dialog"]')))return;
      if(!recentRef.current&&!dimensionStart)return;
      if(e.key==='Escape'&&dimensionA){e.preventDefault();e.stopImmediatePropagation();setDimensionA('');setDimensionError('');draftDirection.current=null;return;}
      if(e.key==='Enter'&&dimensionA){e.preventDefault();e.stopImmediatePropagation();dimensionCommand.current(dimensionA);return;}
      if(e.key==='Backspace'&&dimensionA){e.preventDefault();e.stopImmediatePropagation();setDimensionA(v=>v.slice(0,-1));return;}
      if(/^[0-9.,'"/ mmcftine-]$/.test(e.key)&&(/^\d|^\./.test(e.key)||dimensionA)){
        e.preventDefault();e.stopImmediatePropagation();
        if(!dimensionA)draftDirection.current=dimensionToward?{...dimensionToward}:null;
        setDimensionA(v=>v+e.key);
      }
    };
    window.addEventListener('keydown',handler,true);return()=>window.removeEventListener('keydown',handler,true);
  },[activeTool,dimensionA,dimensionStart,dimensionToward]);
  // Handle Mouse Down
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;
    const rawWorld = screenToWorld(clientX, clientY);

    if (e.button === 2) {
      // Right Click Context Menu
      if (onContextMenu) {
        onContextMenu(e, rawWorld);
      }
      return;
    }

    // Pan with Middle Click or Shift/Space drag
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      if (roofTool) roofSnapEngine.reset();
      setIsPanning(true);
      setPanStart({ x: clientX, y: clientY });
      return;
    }

    if (e.button !== 0) return; // Only left click for drawing/selecting
    setCorrection(null);setDimensionA('');setDimensionError('');draftDirection.current=null;
    if((foundationTool||siteTool||roofTool)&&document.activeElement instanceof HTMLElement)document.activeElement.blur();
    // UWS-SEL-01 Layer 1 (Top — Universal Overlays): Check rotated, word-wrapped Text Label / Note
    // pills FIRST across all workspaces (even over roof planes, elevation surfaces, foundation slabs,
    // or active Foundation construction drafts).
    if (activeTool === 'select') {
      const hitAnn = hitTestAnnotations(
        state.annotations || [],
        { x: clientX, y: clientY },
        worldToScreen,
        measureAnnotationTextWidth
      );
      if (hitAnn) {
        onSelect({ type: 'annotation', id: hitAnn.id });
        overlayDragRef.current = {
          kind: 'annotation',
          annotationId: hitAnn.id,
          startWorld: rawWorld,
          startScreen: { x: clientX, y: clientY },
          initialState: state,
          hasMoved: false,
        };
        return;
      }
    }

    if (isElevationWorkspace && onElevationChange && elevationDraftOptions && (isElevationDrawingTool(activeTool) || activeTool === 'select')) {
      const toleranceWorld = 10 / transform.scale;
      if (activeTool === 'select') {
        const hit = hitTestElevationEntities(rawWorld, elevationEntities, toleranceWorld);
        if (hit && hit.type === 'elevation' && hit.id) {
          // Direct click-and-drag move on hit Elevation entity (or active multi-selection);
          // plain click (< 4px) selects/narrows or Shift+click toggles selection.
          const currentSelectedIds = getSelectedElevationIds(selection);
          const isInCurrentSelection = currentSelectedIds.includes(hit.id);
          const dragIds =
            !e.shiftKey && isInCurrentSelection && currentSelectedIds.length > 1
              ? currentSelectedIds
              : [hit.id];
          elevationMoveRef.current = {
            startWorld: rawWorld,
            startScreen: { x: clientX, y: clientY },
            dragIds,
            hit,
            shiftKey: e.shiftKey,
            active: false,
            lastWorld: rawWorld,
            lastShiftKey: e.shiftKey,
            lastScale: transform.scale,
          };
          return;
        }
        if (!e.shiftKey && isPointInUnlockedUnderlay(rawWorld)) {
          onSelect({ type: 'underlay', id: 'underlay_main' });
          overlayDragRef.current = {
            kind: 'underlay',
            startWorld: rawWorld,
            startScreen: { x: clientX, y: clientY },
            initialState: state,
            hasMoved: false,
          };
          return;
        }
        // Empty-canvas directional marquee drag (window L→R, crossing R→L)
        setElevationError(null);
        elevationMarqueeRef.current = {
          start: rawWorld,
          screen: { x: clientX, y: clientY },
          hit: null,
        };
        return;
      } else {

      const snapped = resolveElevationPlacementPoint(
        rawWorld,
        elevationEntities,
        elevationDraftPoints,
        transform.scale,
        elevationTracking,
        elevationLockedVertexRef,
        {
          tool: activeTool,
          gridSnap: !!state.settings.gridSnap,
          gridSnapSize: state.settings.gridSnapSize,
          ortho: e.shiftKey || state.settings.orthoMode,
          angleSnapIncrement: state.settings.angleSnapIncrement,
        }
      );
      const pt = snapped.point;

      if (activeTool === 'elevation_surface_rect' || activeTool === 'elevation_opening_rect') {
        if (elevationDraftPoints.length === 0) {
          setElevationDraftPoints([pt]);
          setElevationCursor(pt);
          setElevationError(null);
        } else {
          const poly = buildElevationRectPolygon(elevationDraftPoints[0], pt);
          const res =
            activeTool === 'elevation_surface_rect'
              ? commitElevationSurface(poly, elevationAssemblies, elevationEntities, elevationDraftOptions)
              : commitElevationOpening(poly, elevationAssemblies, elevationEntities, elevationDraftOptions);
          if (res.ok === false) {
            setElevationError(res.reason);
          } else {
            setElevationError(null);
            onElevationChange(res.assemblies, res.entities, res.selection);
          }
          setElevationDraftPoints([]);
          setElevationCursor(null);
        }
        return;
      }

      if (activeTool === 'elevation_divide_surface') {
        if (elevationDraftPoints.length === 0) {
          setElevationDraftPoints([pt]);
          setElevationCursor(pt);
          setElevationError(null);
        } else {
          const res = commitElevationDivideLine(
            elevationDraftPoints[0],
            pt,
            elevationAssemblies,
            elevationEntities,
            elevationDraftOptions,
            selection
          );
          if (res.ok === false) {
            setElevationError(res.reason);
          } else {
            setElevationError(null);
            onElevationChange(res.assemblies, res.entities, res.selection);
          }
          setElevationDraftPoints([]);
          setElevationCursor(null);
        }
        return;
      }

      if (activeTool === 'elevation_surface_polygon' || activeTool === 'elevation_opening_polygon') {
        if (snapped.isClosingVertex) {
          finishElevationMultiPointDraft(elevationDraftPoints);
          return;
        }
        setElevationDraftPoints((prev) => [...prev, pt]);
        setElevationCursor(pt);
        setElevationError(null);
        return;
      }

      if (activeTool === 'elevation_linear') {
        setElevationDraftPoints((prev) => [...prev, pt]);
        setElevationCursor(pt);
        setElevationError(null);
        return;
      }
      }
    }

    if(foundationEntities&&(foundationTool||foundationPointTool||activeTool==='select')){
      setFoundationFeedback(null);
      if(foundationTool){
        const snap = resolveFoundationPoint(rawWorld, e.shiftKey);
        setFoundationSnapResult(snap);
        setFoundationCursor(snap.point);
        const action = foundationSession.addPoint(
          snap.point,
          { screenX: clientX, screenY: clientY, timeMs: Date.now() },
          { isClosingVertex: snap.isClosingVertex }
        );
        dispatchFoundationCommit(action);
      } else if (foundationPointTool) {
        const snap = resolveFoundationPoint(rawWorld, e.shiftKey);
        setFoundationSnapResult(snap);
        setFoundationCursor(snap.point);
        onFoundationCommitPier?.(snap.point);
      } else {
        const hit = hitTestFoundationEntity(rawWorld, visibleFoundation ?? [], 10 / transform.scale);
        if (hit) {
          const canonicalHitId =
            resolveFoundationMovingIds(foundationEntities, [hit.id]).canonicalIds[0] ?? hit.id;
          const currentSelectedIds = foundationSelectionIds();
          const isInCurrentSelection =
            currentSelectedIds.includes(hit.id) || currentSelectedIds.includes(canonicalHitId);
          const dragIds =
            !e.shiftKey && isInCurrentSelection && currentSelectedIds.length > 1
              ? currentSelectedIds
              : [canonicalHitId];
          foundationMoveRef.current = {
            startWorld: rawWorld,
            startScreen: { x: clientX, y: clientY },
            dragIds,
            hitId: hit.id,
            canonicalHitId,
            shiftKey: e.shiftKey,
            active: false,
            lastWorld: rawWorld,
            lastShiftKey: e.shiftKey,
            lastScale: transform.scale,
          };
          return;
        }
        if(!e.shiftKey&&isPointInUnlockedUnderlay(rawWorld)){onSelect({type:'underlay',id:'underlay_main'});overlayDragRef.current={kind:'underlay',startWorld:rawWorld,startScreen:{x:clientX,y:clientY},initialState:state,hasMoved:false};return;}
        foundationDrag.current={start:rawWorld,screen:{x:clientX,y:clientY},hitId:undefined,shift:e.shiftKey};
      }
      return;
    }
    if (siteEntities && (siteTool || sitePointTool || siteDeckEdgeTool || activeTool === 'select')) {
      setSiteFeedback(null);
      if (siteTool) {
        const snap = resolveSitePoint(rawWorld, e.shiftKey);
        setSiteSnapResult(snap);
        setSiteCursor(snap.point);
        const action = siteSession.addPoint(
          snap.point,
          { screenX: clientX, screenY: clientY, timeMs: Date.now() },
          { isClosingVertex: snap.isClosingVertex }
        );
        dispatchSiteCommit(action);
      } else if (sitePointTool) {
        const snap = resolveSitePoint(rawWorld, e.shiftKey);
        setSiteSnapResult(snap);
        setSiteCursor(snap.point);
        onSiteCommitCount?.(snap.point);
      } else if (siteDeckEdgeTool) {
        const tol = 12 / transform.scale;
        const edgeHit = hitTestSiteDeckEdge(rawWorld, siteEntities, tol);
        if (!edgeHit) {
          setSiteFeedback({
            tone: 'info',
            message: 'Click a deck perimeter edge to classify (Open / Railing / Ledger).',
          });
          return;
        }
        const nextPurpose =
          siteDeckEdgeClickMode === 'cycle'
            ? nextDeckEdgePurpose(edgeHit.purpose)
            : siteDeckEdgeClickMode;
        try {
          const nextEntities = setSiteDeckEdgePurpose(siteEntities, edgeHit.id, nextPurpose);
          if (onSiteChange?.(nextEntities)) {
            onSelect({ type: 'site', id: edgeHit.parentId });
          }
        } catch (err) {
          setSiteFeedback({
            tone: 'error',
            message: err instanceof Error ? err.message : String(err),
          });
        }
      } else {
        const tol = 10 / transform.scale;
        // Layer 2a: Direct corner-vertex / trench-endpoint handle drag on single selected Site entity
        const handleHit = !e.shiftKey
          ? hitTestSiteHandle(rawWorld, siteEntities, siteSelectionIds(), tol)
          : null;
        if (handleHit) {
          siteHandleDragRef.current = {
            target: handleHit,
            startScreen: { x: clientX, y: clientY },
            active: false,
            lastWorld: rawWorld,
            lastShiftKey: e.shiftKey,
            lastScale: transform.scale,
          };
          return;
        }
        // Layer 2b: Rigid body drag / click-select
        const hit = hitTestSiteEntity(rawWorld, siteEntities, tol);
        if (hit) {
          const currentSelectedIds = siteSelectionIds();
          const isInCurrentSelection = currentSelectedIds.includes(hit.id);
          const dragIds =
            !e.shiftKey && isInCurrentSelection && currentSelectedIds.length > 1
              ? currentSelectedIds
              : [hit.id];
          siteMoveRef.current = {
            startWorld: rawWorld,
            startScreen: { x: clientX, y: clientY },
            dragIds,
            hitId: hit.id,
            shiftKey: e.shiftKey,
            active: false,
            lastWorld: rawWorld,
            lastShiftKey: e.shiftKey,
            lastScale: transform.scale,
          };
          return;
        }
        // Layer 3: Universal unlocked Blueprint Underlay drag
        if (!e.shiftKey && isPointInUnlockedUnderlay(rawWorld)) {
          onSelect({ type: 'underlay', id: 'underlay_main' });
          overlayDragRef.current = {
            kind: 'underlay',
            startWorld: rawWorld,
            startScreen: { x: clientX, y: clientY },
            initialState: state,
            hasMoved: false,
          };
          return;
        }
        // Empty-space directional marquee selection
        siteDrag.current = {
          start: rawWorld,
          screen: { x: clientX, y: clientY },
          hitId: undefined,
          shift: e.shiftKey,
        };
      }
      return;
    }
    if (roofEntities && onRoofChange && (activeTool.startsWith('roof_') || activeTool==='select')) {
      const tolerance=10/transform.scale;
      if(activeTool==='roof_edge'){
        const existing=roofEntities.find(q=>q.kind==='roofEdge'&&segmentDistance(rawWorld,q.start,q.end).distance<=tolerance);
        if(existing){setRoofDraftError('');onSelect({type:'roof',id:existing.id});return;}
        const boundary=boundaryAt(rawWorld,roofEntities,tolerance);
        if(!boundary){setRoofDraftError('Click a roof plane boundary to classify an edge.');return;}
        const id=uuidv4(),entity:RoofEntity={id,physicalId:id,assemblyId:id,source:{reference:'Roof workspace drawing'},kind:'roofEdge',...boundary,edgeType:'unclassified',applicability:{fascia:'excluded',gutter:'excluded',soffit:'excluded'}};
        if(onRoofChange([...roofEntities,entity])){setRoofDraftError('');onSelect({type:'roof',id});}
        return;
      }
      if(activeTool==='roof_flip_end'){
        const existing=roofEntities.find(q=>q.kind==='roofEdge'&&q.planeIds.length===1&&segmentDistance(rawWorld,q.start,q.end).distance<=tolerance);
        if(!existing){setRoofDraftError('Click an exterior eave or gable rake edge to flip Hip ↔ Gable.');return;}
        const inspection=inspectRoofEndFlip(roofEntities,existing.id);
        if(inspection.eligible===false){setRoofDraftError(inspection.reason);return;}
        try{
          const next=flipRoofAssemblyEnd(roofEntities,existing.id,uuidv4);
          if(onRoofChange(next)){setRoofDraftError('');setRoofFlipHover(null);}
        }catch(err){
          setRoofDraftError(err instanceof Error?err.message:String(err));
        }
        return;
      }
      if(activeTool==='roof_vertex'){
        const selectedIds = roofSelectionIds();
        const singleSelected =
          selectedIds.length === 1
            ? roofEntities.find((q) => q.id === selectedIds[0])
            : undefined;
        if (roofVertex === null) {
          // 1. Prefer a vertex on the currently selected editable polygon
          if (singleSelected && isRoofVertexEditable(singleSelected) && 'polygon' in singleSelected) {
            const idx = singleSelected.polygon.findIndex((p) => distance(p, rawWorld) <= tolerance);
            if (idx >= 0) {
              setRoofDraftError('');
              setRoofVertex(idx);
              return;
            }
          }
          // 2. Allow clicking directly on any standalone editable polygon vertex without pre-selecting
          const editableReversed = [...roofEntities]
            .reverse()
            .filter(
              (q): q is Extract<RoofEntity, { polygon: Point2D[] }> =>
                isRoofVertexEditable(q) && 'polygon' in q
            )
            .sort((a, b) => {
              const rank = (k: RoofEntity['kind']) =>
                k === 'roofOpening' ? 0 : k === 'roofSurface' ? 1 : 2;
              return rank(a.kind) - rank(b.kind);
            });
          for (const candidate of editableReversed) {
            const idx = candidate.polygon.findIndex((p) => distance(p, rawWorld) <= tolerance);
            if (idx >= 0) {
              setRoofDraftError('');
              onSelect({ type: 'roof', id: candidate.id });
              setRoofVertex(idx);
              return;
            }
          }
          // 3. Clicking inside an editable polygon body selects it and prompts to click a corner handle
          const bodyHit = editableReversed.find((q) => isPointInPolygon(rawWorld, q.polygon));
          if (bodyHit) {
            onSelect({ type: 'roof', id: bodyHit.id });
            setRoofDraftError('Polygon selected — click a white corner handle, then click its new position.');
            return;
          }
          // 4. Explain clearly when targeting a generated Roof Assembly or derived surface (zero window.alert)
          const anyHit = hitTestRoofEntity(rawWorld, roofEntities, tolerance);
          const hitIsAssembly =
            Boolean(anyHit && 'roofGroupId' in anyHit && anyHit.roofGroupId) ||
            Boolean(anyHit && anyHit.kind === 'roofSurface' && anyHit.derivation);
          const selectionHasAssembly = selectedIds.some((id) => {
            const item = roofEntities.find((q) => q.id === id);
            return Boolean(
              item &&
                (('roofGroupId' in item && item.roofGroupId) ||
                  (item.kind === 'roofSurface' && item.derivation))
            );
          });
          if (hitIsAssembly || selectionHasAssembly) {
            setRoofDraftError(
              'Edit vertex applies to standalone manual roof planes, openings, and manual surfaces. Use Select & Move (V) to reposition a Roof Assembly, or Flip Hip ↔ Gable to change roof ends.'
            );
            return;
          }
          setRoofDraftError(
            'Click a vertex on a standalone manual roof plane, opening, or manual surface to edit it.'
          );
          return;
        }
        // Placing the picked vertex
        if (!singleSelected || !isRoofVertexEditable(singleSelected) || !('polygon' in singleSelected)) {
          setRoofVertex(null);
          setRoofDraftError(
            'Click a vertex on a standalone manual roof plane, opening, or manual surface to edit it.'
          );
          return;
        }
        try {
          const snap = resolveRoofPoint(rawWorld, e.shiftKey);
          const next = moveRoofVertex(roofEntities, singleSelected.id, roofVertex, snap.point);
          if (onRoofChange(next)) {
            setRoofVertex(null);
            setRoofDraftError('');
          }
        } catch (err) {
          setRoofDraftError(err instanceof Error ? err.message : String(err));
        }
        return;
      }
      if(activeTool==='select'){
        setRoofDraftError('');
        const hit = hitTestRoofEntity(rawWorld, roofEntities, tolerance);
        if (hit) {
          const currentSelectedIds = roofSelectionIds();
          const isInCurrentSelection = currentSelectedIds.includes(hit.id);
          const dragIds =
            !e.shiftKey && isInCurrentSelection && currentSelectedIds.length > 1
              ? currentSelectedIds
              : [hit.id];
          roofMoveRef.current = {
            startWorld: rawWorld,
            startScreen: { x: clientX, y: clientY },
            dragIds,
            hitId: hit.id,
            shiftKey: e.shiftKey,
            active: false,
            lastWorld: rawWorld,
            lastShiftKey: e.shiftKey,
            lastScale: transform.scale,
          };
          return;
        }
        if(!e.shiftKey&&isPointInUnlockedUnderlay(rawWorld)){
          onSelect({type:'underlay',id:'underlay_main'});
          overlayDragRef.current={kind:'underlay',startWorld:rawWorld,startScreen:{x:clientX,y:clientY},initialState:state,hasMoved:false};
          return;
        }
        roofDrag.current={start:rawWorld,screen:{x:clientX,y:clientY},hitId:undefined,shift:e.shiftKey};
        return;
      }
      if (roofTool) {
        if (
          activeTool === 'roof_opening' &&
          !roofEntities.some((q) => q.id === selection.id && q.kind === 'roofPlane')
        ) {
          // Skip roofSurface overlays completely so clicking inside a covered roof hits the parent roofPlane
          const hitPlane = [...roofEntities]
            .reverse()
            .find((q) => q.kind === 'roofPlane' && isPointInPolygon(rawWorld, q.polygon));
          if (!hitPlane) {
            setRoofDraftError('Select the parent roof plane before drafting an opening.');
            return;
          }
          onSelect({ type: 'roof', id: hitPlane.id });
        }
        const snap = resolveRoofPoint(rawWorld, e.shiftKey);
        const action = roofSession.addPoint(
          snap.point,
          { screenX: clientX, screenY: clientY, timeMs: Date.now() },
          { isClosingVertex: snap.kind === 'close_vertex' }
        );
        dispatchRoofCommit(action);
        return;
      }
    }
    const snap = getSmartSnapPoint(rawWorld, activeWallStartNodeId);
    const isSnapEnabled = state.settings.gridSnap;
    const shouldSnap = isSnapEnabled && activeTool !== 'calibrate_scale';

    const toggleSelection = (type: SelectionState['type'], id: string, event: React.MouseEvent) => {
      const isShift = event.shiftKey;
      const isCtrl = event.ctrlKey || event.metaKey;
      
      let currentIds = selection.ids ? [...selection.ids] : (selection.id ? [selection.id] : []);
      let newIds = [...currentIds];

      if (isCtrl && isShift) {
        // Subtract Mode: Strictly remove
        newIds = newIds.filter(i => i !== id);
      } else if (isCtrl) {
        // Add Mode: Strictly add
        if (!newIds.includes(id)) newIds.push(id);
      } else if (isShift) {
        // Toggle Mode: Invert
        if (newIds.includes(id)) {
          newIds = newIds.filter(i => i !== id);
        } else {
          newIds.push(id);
        }
      } else {
        // No Modifier: Replace
        // If already part of a multi-selection, defer replacement to handle group drag
        if (currentIds.includes(id) && currentIds.length > 1) {
          setPendingSelectionOnMouseUp({ type, id, ids: [id] });
          return; 
        }
        newIds = [id];
      }

      if (newIds.length === 0) {
        onSelect({ type: 'none' });
      } else if (newIds.length === 1) {
        // If it's a single item, use its specific type to open the Inspector
        onSelect({ type, id: newIds[0], ids: newIds });
      } else {
        onSelect({ type: 'multiple', ids: newIds });
      }
    };
    
    const resolveTapeMeasureEndpoint = (
      world: Point2D,
      shiftKey: boolean,
      startPoint: Point2D | null
    ): TapeMeasureEndpoint => {
      const applyOrtho = !!startPoint && (shiftKey || (!tapeUnderlayRefMode && state.settings.orthoMode));
      if (tapeUnderlayRefMode) {
        const pt = applyOrtho && startPoint ? orthoPoint(startPoint, world) : { x: world.x, y: world.y };
        return { point: pt, snapKind: 'free' };
      }

      if (roofEntities) {
        const provider = createRoofGeometryProvider(
          roofEntities,
          startPoint ? [startPoint] : []
        );
        const mods = roofModifiers.resolve({
          orthoToggle: applyOrtho,
          gridSnap: state.settings.gridSnap,
          gridSnapSize: state.settings.gridSnapSize,
        });
        const snap = roofSnapEngine.resolve(world, provider, {
          scalePxPerFt: transform.scale,
          modifiers: mods,
          nowMs: Date.now(),
        });
        const snapKind =
          snap.kind === 'vertex' || snap.kind === 'edge'
            ? 'roof'
            : snap.kind === 'ost_guide' || snap.kind === 'ost_dual_intersection'
              ? 'tracking'
              : snap.kind === 'grid'
                ? 'grid'
                : 'free';
        return { point: snap.point, snapKind };
      }

      if (foundationEntities) {
        const provider = createFoundationGeometryProvider(
          foundationEntities,
          startPoint ? [startPoint] : []
        );
        const mods = foundationModifiers.resolve({
          orthoToggle: applyOrtho,
          gridSnap: state.settings.gridSnap,
          gridSnapSize: state.settings.gridSnapSize,
        });
        const snap = foundationSnapEngine.resolve(world, provider, {
          scalePxPerFt: transform.scale,
          modifiers: mods,
          nowMs: Date.now(),
        });
        const snapKind =
          snap.kind === 'vertex' || snap.kind === 'edge'
            ? 'foundation'
            : snap.kind === 'ost_guide' || snap.kind === 'ost_dual_intersection'
              ? 'tracking'
              : snap.kind === 'grid'
                ? 'grid'
                : 'free';
        return { point: snap.point, snapKind };
      }

      if (siteEntities) {
        const provider = createSiteGeometryProvider(
          siteEntities,
          startPoint ? [startPoint] : []
        );
        const mods = siteModifiers.resolve({
          orthoToggle: applyOrtho,
          gridSnap: state.settings.gridSnap,
          gridSnapSize: state.settings.gridSnapSize,
        });
        const snap = siteSnapEngine.resolve(world, provider, {
          scalePxPerFt: transform.scale,
          modifiers: mods,
          nowMs: Date.now(),
        });
        const snapKind =
          snap.kind === 'vertex' || snap.kind === 'edge'
            ? 'node'
            : snap.kind === 'ost_guide' || snap.kind === 'ost_dual_intersection'
              ? 'tracking'
              : snap.kind === 'grid'
                ? 'grid'
                : 'free';
        return { point: snap.point, snapKind };
      }

      // Floor workspace: OSNAP, OST-B, hold-S override, grid snap, and Ortho
      if (floorPlacementActive && floorTracking.overridden) {
        const pt = applyOrtho && startPoint ? orthoPoint(startPoint, world) : { x: world.x, y: world.y };
        return { point: pt, snapKind: 'free' };
      }
      if (applyOrtho && startPoint) {
        const constrained = orthoPoint(startPoint, world);
        const travel: { axis: TrackingAxis; start: Point2D } = {
          axis: constrained.y === startPoint.y ? 'x' : 'y',
          start: startPoint,
        };
        const floorSnap = getSmartSnapPoint(constrained, null, travel);
        const pt =
          floorSnap.type === 'node' || floorSnap.type === 'wall' || floorSnap.type === 'tracking'
            ? Math.abs(floorSnap.point.x - startPoint.x) < 1e-6 || Math.abs(floorSnap.point.y - startPoint.y) < 1e-6
              ? floorSnap.point
              : orthoPoint(startPoint, floorSnap.point)
            : orthoPoint(startPoint, floorSnap.point);
        const snapKind =
          floorSnap.type === 'grid' ? (state.settings.gridSnap ? 'grid' : 'free') : floorSnap.type === 'none' ? 'free' : floorSnap.type;
        return { point: pt, snapKind };
      }

      const floorSnap = getSmartSnapPoint(world);
      const snapKind =
        floorSnap.type === 'grid' ? (state.settings.gridSnap ? 'grid' : 'free') : floorSnap.type === 'none' ? 'free' : floorSnap.type;
      return { point: floorSnap.point, snapKind };
    };

    const snapInc = state.settings.gridSnapSize || 0.5;
    let worldPoint = snap.point;

    if (activeTool === 'ruler_measure') {
      const startPt = tapeMeasure.phase === 'measuring' ? tapeMeasure.start.point : null;
      const acquired = resolveTapeMeasureEndpoint(rawWorld, e.shiftKey, startPt);
      if (floorPlacementActive) {
        cancelFloorDwell();
        floorTracking.clearHover();
      }
      const nextTape = clickTapeMeasure(tapeMeasure, acquired, tapeUnderlayRefMode);
      setTapeMeasure(nextTape);
      if (tapeUnderlayRefMode && state.underlay && nextTape.phase === 'measured') {
        openUnderlayCalibrationReview(nextTape.start, nextTape.end);
      } else {
        setCalibrationReview(null);
      }
      setDraftMousePos(acquired.point);
      return;
    }

    if (activeTool === 'wall_rect' || activeTool === 'room_box') {
      cancelFloorDwell();
      floorTracking.clearHover();
      if (!roomBoxStart) { setRoomBoxStart(worldPoint); }
      else {
        if(!commitFloorRectangle(roomBoxStart,worldPoint))return;
        setRoomBoxStart(null);
        lockedSnapNodeRef.current = null;
        onToolChange('select');
      }
      return;
    }

    if (activeTool === 'floor_polygon') {
      cancelFloorDwell();
      floorTracking.clearHover();
      if (e.detail >= 2 && floorPolygonDraft.length >= 3) {
        finishFloorPolygon(floorPolygonDraft);
        return;
      }
      const polyStart = floorPolygonDraft.length > 0 ? floorPolygonDraft[floorPolygonDraft.length - 1] : null;
      const polyPoint = polyStart ? computeDraftPoint(rawWorld, null, polyStart).point : worldPoint;
      addFloorPolygonVertex(polyPoint);
      return;
    }

    if (activeTool === 'wall_pen') {
      cancelFloorDwell();
      floorTracking.clearHover();
      if (e.detail >= 2) {
        wallPenChainRef.current = null;
        setActiveWallStartNodeId(null);
        setDraftMousePos(null);
        lockedSnapNodeRef.current = null;
        onToolChange('select');
        return;
      }

      if (!activeWallStartNodeId) {
        wallPenChainRef.current = null;
        if(snap.nodeId){setActiveWallStartNodeId(snap.nodeId);setPendingWallStart(null);}
        else {const node={id:uuidv4(),...worldPoint};setPendingWallStart(node);pendingStartState.current=state;pendingStartWall.current=snap.type==='wall'?snap.wallId:undefined;setActiveWallStartNodeId(node.id);}
        lockedSnapNodeRef.current=null;
      } else {
        const tracedAnchor = wallPenChainRef.current?.points[wallPenChainRef.current.points.length - 1] ?? null;
        const draftResult = computeDraftPoint(rawWorld, activeWallStartNodeId, tracedAnchor);
        commitFloorSegment(draftResult);
      }
      return;
    }

    if (activeTool === 'text_label') {
      const newAnnotation: CadAnnotation = { id: `ann_${Date.now()}`, x: Math.round(worldPoint.x * 10) / 10, y: Math.round(worldPoint.y * 10) / 10, text: 'Plan Note / Specification', fontSize: 14, color: '#38bdf8', rotation: 0 };
      onChange({ ...state, annotations: [...(state.annotations || []), newAnnotation] });
      onSelect({ type: 'annotation', id: newAnnotation.id });
      if (!isStickyMode) { onToolChange('select'); }
      return;
    }

    if (activeTool.startsWith('aperture_')) {
      const nodeMap = new Map<string, CadNode>(); state.nodes.forEach((n) => nodeMap.set(n.id, n));
      let hitWall: CadWall | null = null; let hitOffset = 0;
      state.walls.forEach((w) => {
        const n1 = nodeMap.get(w.startNodeId), n2 = nodeMap.get(w.endNodeId);
        if (!n1 || !n2) return;
        const proj = projectPointOntoSegment(rawWorld, n1, n2);
        if (proj.distance < 1.2) { hitWall = w; hitOffset = proj.t * distance(n1, n2); }
      });
      if (hitWall) {
        let apType: Aperture['type'] = 'door_passage';
        let width = 32 / 12; // Passage Door (32")
        let height = 80 / 12; // Standard 80" door height
        let sillHeight = 0;
        let windowStyle: Aperture['windowStyle'] | undefined;
        let pocketDirection: Aperture['pocketDirection'] | undefined;

        if (activeTool === 'aperture_window') {
          apType = 'window_standard';
          width = DEFAULT_WINDOW_WIDTH;
          height = DEFAULT_WINDOW_HEIGHT;
          sillHeight = 3.0;
          windowStyle = 'slider';
        } else if (activeTool === 'aperture_pocket_door') {
          apType = 'door_pocket';
          width = 32 / 12;
          pocketDirection = 'left';
        } else if (activeTool === 'aperture_exterior_door') {
          apType = 'door_exterior';
          width = 3.0;
        } else if (activeTool === 'aperture_garage') {
          apType = 'door_garage';
          width = 9.0;
          height = 8.0;
        } else if (activeTool === 'aperture_patio_slider') {
          apType = 'door_sliding_patio';
          width = 6.0;
        } else if (activeTool === 'aperture_bifold_single') {
          apType = 'door_bifold_single';
          width = 2.5;
        } else if (activeTool === 'aperture_bifold_double') {
          apType = 'door_bifold_double';
          width = 5.0;
        } else if (activeTool === 'aperture_cased_opening') {
          apType = 'cased_opening';
          width = 3.0;
        }

        // Boundary clamp: keep aperture fully within wall (min 1" jamb from each end)
        const wallGeom = getWallGeometry(hitWall, nodeMap);
        const wallLen = wallGeom ? wallGeom.length : width + 2;
        const minJamb = 1 / 12; // 1 inch minimum from wall end
        const halfW = width / 2;
        let clampedOffset = Math.max(minJamb, Math.min(wallLen - width - minJamb, hitOffset - halfW));

        // Overlap prevention: push new aperture away from existing apertures on this wall
        const existingOnWall = state.apertures.filter((a) => a.wallId === (hitWall as CadWall).id);
        existingOnWall.sort((a, b) => a.offset - b.offset);
        for (const existing of existingOnWall) {
          const existEnd = existing.offset + existing.width;
          const newEnd = clampedOffset + width;
          // Overlap: push right past existing
          if (clampedOffset < existEnd && newEnd > existing.offset) {
            if (clampedOffset + halfW < existing.offset + existing.width / 2) {
              // Cursor is left of existing center → push left
              clampedOffset = Math.max(minJamb, existing.offset - width - minJamb / 2);
            } else {
              // Cursor is right of existing center → push right
              clampedOffset = Math.min(wallLen - width - minJamb, existEnd + minJamb / 2);
            }
          }
        }

        // Final clamp after overlap resolution
        clampedOffset = Math.max(minJamb, Math.min(wallLen - width - minJamb, clampedOffset));

        const newAperture: Aperture = {
          id: `ap_${uuidv4().slice(0, 8)}`,
          wallId: (hitWall as CadWall).id,
          offset: Math.round(clampedOffset * 100) / 100,
          width,
          height,
          sillHeight,
          type: apType,
          swingSide: 'inward',
          ...(windowStyle ? { windowStyle } : {}),
          ...(pocketDirection ? { pocketDirection } : {}),
        };
        onChange({ ...state, apertures: [...state.apertures, newAperture] });
        onSelect({ type: 'aperture', id: newAperture.id });
        if (!isStickyMode) { onToolChange('select'); }
      }
      return;
    }

    const stampTypeMap: Record<string, CadStamp['type']> = {
      stamp_column: 'column_post', stamp_beam: 'beam_segment', stamp_stair: 'stair_run',
      stamp_switch: 'switch_std', stamp_dimmer: 'switch_dimmer', stamp_3way: 'switch_3way', stamp_electrical_panel: 'electrical_panel', stamp_outlet: 'outlet_std',
      stamp_gfci: 'outlet_gfci', stamp_240v: 'outlet_240v', stamp_ev: 'outlet_ev', stamp_potlight: 'light_potlight',
      stamp_light_fixture: 'light_fixture', stamp_coach_light: 'light_coach', stamp_soffit_light: 'light_soffit',
      stamp_sconce: 'light_fixture', // Mapping sconce to light_fixture
      stamp_fan_ceiling: 'fan_ceiling', stamp_fan_exhaust: 'fan_exhaust', stamp_rangehood: 'fan_rangehood',
      alarm_smoke_co: 'alarm_smoke_co', stamp_plumbing_toilet: 'plumbing_toilet', stamp_plumbing_sink: 'plumbing_sink',
      stamp_plumbing_shower: 'plumbing_shower', stamp_plumbing_tub: 'plumbing_tub', stamp_plumbing_hose_bib: 'plumbing_hose_bib',
      stamp_plumbing_water_heater: 'plumbing_water_heater', stamp_plumbing_fixture: 'plumbing_fixture',
      stamp_hvac_furnace: 'hvac_furnace', stamp_hvac_ac_condenser: 'hvac_ac_condenser',
      stamp_hvac_heat_pump_outdoor: 'hvac_heat_pump_outdoor', stamp_hvac_heat_pump_head: 'hvac_heat_pump_head',
      stamp_hvac_air_handler: 'hvac_air_handler', stamp_hvac_hrv_erv: 'hvac_hrv_erv',
      stamp_hvac_baseboard_heater: 'hvac_baseboard_heater', stamp_hvac_thermostat: 'hvac_thermostat',
      stamp_hvac_gas_fireplace: 'hvac_gas_fireplace', stamp_hvac_dryer_vent: 'hvac_dryer_vent',
      stamp_utility_trench: 'utility_trench',
    };

    if (activeTool !== 'stamp_pier' && (activeTool in stampTypeMap || activeTool.startsWith('stamp_') || activeTool === 'alarm_smoke_co')) {
      const stampType = stampTypeMap[activeTool] || (activeTool.replace('stamp_', '') as CadStamp['type']);
      const newStamp: CadStamp = {
        id: `st_${uuidv4().slice(0, 8)}`,
        type: stampType,
        x: Math.round(worldPoint.x * 10) / 10,
        y: Math.round(worldPoint.y * 10) / 10,
        parentType: 'canvas',
        rotation: 0,
        length: stampType === 'beam_segment' ? 12.0 : stampType === 'utility_trench' ? 25.0 : undefined,
        columnHeight: stampType === 'column_post' ? 9.0 : undefined,
        stairRisers: stampType === 'stair_run' ? 14 : undefined,
        stairWidth: stampType === 'stair_run' ? 3.0 : undefined,
        stairTreadRunInches: stampType === 'stair_run' ? 10 : undefined,
        panelType: (stampType === 'electrical_panel' || (stampType as string) === 'stamp_electrical_panel') ? 'main' : undefined,
        panelAmperage: (stampType === 'electrical_panel' || (stampType as string) === 'stamp_electrical_panel') ? '200A' : undefined
      };
      onChange({ ...state, stamps: [...state.stamps, newStamp] });
      onSelect({ type: 'stamp', id: newStamp.id });
      if (!isStickyMode) { onToolChange('select'); }
      return;
    }

    if (activeTool === 'select') {
      dragInitialStateRef.current = state;
      draggedApertureIdRef.current = null;
      const hitNode = state.nodes.find((n) => distance(rawWorld, n) < 0.8);
      if (hitNode) { toggleSelection('node', hitNode.id, e); setIsDraggingElement(true); setDragStartPoint(worldPoint); setHasMovedDuringDrag(false); return; }
      const nodeMap = new Map<string, CadNode>(); state.nodes.forEach((n) => nodeMap.set(n.id, n));
      const hitAperture = state.apertures.find((ap) => {
        const wall = state.walls.find((w) => w.id === ap.wallId); if (!wall) return false;
        const geom = getApertureGeometry(ap, wall, nodeMap); if (!geom) return false;
        return distance(rawWorld, geom.center) < geom.width / 2 + 0.5;
      });
      if (hitAperture) {
        draggedApertureIdRef.current = !e.shiftKey ? hitAperture.id : null;
        toggleSelection('aperture', hitAperture.id, e);
        setIsDraggingElement(true);
        setDragStartPoint(worldPoint);
        setHasMovedDuringDrag(false);
        return;
      }
      const hitStamp = state.stamps.find((st) => {
        if (!isStampVisibleInLayer(st.type, floorLayerVisibility)) return false;
        if (st.type === 'beam_segment' || st.type === 'utility_trench') {
          const len = st.length || 12, rad = ((st.rotation || 0) * Math.PI) / 180;
          const p1 = { x: st.x - (len / 2) * Math.cos(rad), y: st.y - (len / 2) * Math.sin(rad) }, p2 = { x: st.x + (len / 2) * Math.cos(rad), y: st.y + (len / 2) * Math.sin(rad) };
          return projectPointOntoSegment(rawWorld, p1, p2).distance < 1.4;
        }
        const rad = -((st.rotation || 0) * Math.PI) / 180, dx = rawWorld.x - st.x, dy = rawWorld.y - st.y;
        const localX = Math.abs(dx * Math.cos(rad) - dy * Math.sin(rad)), localY = Math.abs(dx * Math.sin(rad) + dy * Math.cos(rad));
        let halfW = 1.0, halfH = 1.0;
        if (st.type === 'stair_run') {
          const risers = st.stairRisers && st.stairRisers > 0 ? Math.round(st.stairRisers) : 14;
          const widthFt = st.stairWidth && st.stairWidth > 0 ? st.stairWidth : 3.0;
          const treadRunIn = st.stairTreadRunInches && st.stairTreadRunInches > 0 ? st.stairTreadRunInches : 10;
          halfW = widthFt / 2;
          halfH = (Math.max(1, risers - 1) * (treadRunIn / 12)) / 2;
        } else if (st.type === 'plumbing_tub') { halfW = 2.7; halfH = 1.6; } else if (st.type === 'plumbing_shower') { if (st.showerMode === 'custom_tiled') { const sp = resolveCustomShowerParams(st); halfW = sp.widthFt / 2; halfH = sp.depthFt / 2; } else { halfW = 1.8; halfH = 1.8; } } else if (st.type === 'plumbing_toilet') { halfW = 1.2; halfH = 1.6; } else if (st.type === 'plumbing_sink' || st.type === 'plumbing_water_heater') { halfW = 1.4; halfH = 1.4; } else if (st.type === 'fan_exhaust' || st.type === 'fan_rangehood') { halfW = 1.6; halfH = 1.4; } else if (st.type === 'column_post' || st.type === 'helical_pier') { halfW = 1.2; halfH = 1.2; } else if (st.type === 'fan_ceiling') { halfW = 1.8; halfH = 1.8; } else if (st.type === 'hvac_baseboard_heater') { halfW = 2.0; halfH = 0.6; } else if (st.type === 'hvac_gas_fireplace') { halfW = 1.8; halfH = 1.1; } else if (st.type.startsWith('hvac_')) { halfW = 1.3; halfH = 1.3; }
        return localX <= halfW + 0.4 && localY <= halfH + 0.4;
      });
      if (hitStamp) { toggleSelection('stamp', hitStamp.id, e); setIsDraggingElement(true); setDragStartPoint(worldPoint); setHasMovedDuringDrag(false); return; }
      const hitWall = state.walls.find((w) => {
        const n1 = nodeMap.get(w.startNodeId), n2 = nodeMap.get(w.endNodeId); if (!n1 || !n2) return false;
        return projectPointOntoSegment(rawWorld, n1, n2).distance < (w.thickness / 2) + 0.5;
      });
      if (hitWall) {
        const isolateSingle = (e.ctrlKey || e.metaKey || e.altKey) && !e.shiftKey;
        if (isolateSingle) {
          onSelect({ type: 'wall', id: hitWall.id, ids: [hitWall.id] });
          setIsDraggingElement(true);
          setDragStartPoint(worldPoint);
          setHasMovedDuringDrag(false);
          return;
        }
        if (!e.shiftKey) {
          const runIds = getCollinearExteriorWallRun(hitWall.id, state.walls, state.nodes, state.rooms);
          if (runIds.length >= 2) {
            onSelect({ type: 'multiple', ids: runIds });
            setIsDraggingElement(true);
            setDragStartPoint(worldPoint);
            setHasMovedDuringDrag(false);
            return;
          }
        }
        toggleSelection('wall', hitWall.id, e);
        setIsDraggingElement(true);
        setDragStartPoint(worldPoint);
        setHasMovedDuringDrag(false);
        return;
      }
      const hitRoom = state.rooms.find((room) => isPointInPolygon(rawWorld, room.points) || distance(rawWorld, room.centroid) < 4.0);
      if (hitRoom) {
        toggleSelection('room', hitRoom.id, e); setIsDraggingElement(true); setDragStartPoint(worldPoint); setHasMovedDuringDrag(false);
        const cornerNode = state.nodes.find(n => hitRoom.nodeIds.includes(n.id) && distance(rawWorld, n) < 0.8);
        if (cornerNode) setActiveDragAnchorNodeId(cornerNode.id); else setActiveDragAnchorNodeId(null);
        return;
      }
      const hitDeck = state.decks.find((d) => isPointInPolygon(rawWorld, d.points));
      if (hitDeck) { toggleSelection('deck', hitDeck.id, e); setIsDraggingElement(true); setDragStartPoint(worldPoint); setHasMovedDuringDrag(false); return; }
      const hitHardscape = state.hardscapes.find((h) => isPointInPolygon(rawWorld, h.points));
      if (hitHardscape) { toggleSelection('hardscape', hitHardscape.id, e); setIsDraggingElement(true); setDragStartPoint(worldPoint); setHasMovedDuringDrag(false); return; }
      if (!e.shiftKey && isPointInUnlockedUnderlay(rawWorld)) {
        onSelect({ type: 'underlay', id: 'underlay_main' });
        overlayDragRef.current = {
          kind: 'underlay',
          startWorld: rawWorld,
          startScreen: { x: clientX, y: clientY },
          initialState: state,
          hasMoved: false,
        };
        return;
      }
      if (!e.shiftKey && !(e.ctrlKey || e.metaKey)) onSelect({ type: 'none' });
      setMarqueeStart(rawWorld); setMarqueeEnd(rawWorld); setHasMovedDuringDrag(false);
    }
  };

  // Handle Mouse Move
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current; if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.clientX - rect.left, clientY = e.clientY - rect.top;
    if (isPanning) {
      setTransform((prev) => ({ ...prev, x: prev.x + (clientX - panStart.x), y: prev.y + (clientY - panStart.y) }));
      setPanStart({ x: clientX, y: clientY }); return;
    }
    const rawWorld = screenToWorld(clientX, clientY);

    // UWS-SEL-01: Universal overlay drag (Layer 1 annotations & Layer 3 unlocked underlay)
    if (overlayDragRef.current) {
      if (!(e.buttons & 1)) {
        cancelOverlayDrag(true);
        return;
      }
      const drag = overlayDragRef.current;
      if (!drag.hasMoved && distance(drag.startScreen, { x: clientX, y: clientY }) < 4) {
        return;
      }
      if (!drag.hasMoved) {
        drag.hasMoved = true;
        setIsDraggingOverlay(true);
      }
      const dx = rawWorld.x - drag.startWorld.x;
      const dy = rawWorld.y - drag.startWorld.y;
      if (drag.kind === 'annotation' && drag.annotationId) {
        const nextAnnotations = (drag.initialState.annotations || []).map((ann) =>
          ann.id === drag.annotationId
            ? {
                ...ann,
                x: Math.round((ann.x + dx) * 100) / 100,
                y: Math.round((ann.y + dy) * 100) / 100,
              }
            : ann
        );
        onChange({ ...drag.initialState, annotations: nextAnnotations }, false);
      } else if (drag.kind === 'underlay' && drag.initialState.underlay) {
        onChange(
          {
            ...drag.initialState,
            underlay: {
              ...drag.initialState.underlay,
              worldX: (drag.initialState.underlay.worldX || 0) + dx,
              worldY: (drag.initialState.underlay.worldY || 0) + dy,
            },
          },
          false
        );
      }
      return;
    }

    // Hover feedback for Layer 1 universal annotations across all workspaces
    if (activeTool === 'select' && !isDraggingElement) {
      const hoveredAnn = !!hitTestAnnotations(
        state.annotations || [],
        { x: clientX, y: clientY },
        worldToScreen,
        measureAnnotationTextWidth
      );
      setIsHoveringAnnotation((prev) => (prev === hoveredAnn ? prev : hoveredAnn));
    } else if (isHoveringAnnotation) {
      setIsHoveringAnnotation(false);
    }
    
    if (elevationMoveRef.current) {
      if (!(e.buttons & 1)) {
        clearElevationMove(false);
        return;
      }
      const drag = elevationMoveRef.current;
      drag.lastWorld = rawWorld;
      drag.lastShiftKey = e.shiftKey;
      drag.lastScale = transform.scale;
      if (!drag.active && distance(drag.startScreen, { x: clientX, y: clientY }) >= 4) {
        drag.active = true;
      }
      if (drag.active) {
        updateElevationMovePreview(rawWorld, e.shiftKey, transform.scale);
      }
      return;
    }
    if (elevationMarqueeRef.current) {
      if (!(e.buttons & 1)) {
        elevationMarqueeRef.current = null;
        setElevationMarquee(null);
        return;
      }
      const drag = elevationMarqueeRef.current;
      if (distance(drag.screen, { x: clientX, y: clientY }) >= 4 || elevationMarquee) {
        setElevationMarquee({ start: drag.start, end: rawWorld });
      }
      return;
    }
    if (isElevationWorkspace && activeTool === 'select') {
      const hoverHit = hitTestElevationEntities(rawWorld, elevationEntities, 10 / transform.scale);
      const nextHoverId = hoverHit?.type === 'elevation' && hoverHit.id ? hoverHit.id : null;
      setCanvasHoveredElevationId((prev) => (prev === nextHoverId ? prev : nextHoverId));
    }
    if (foundationMoveRef.current) {
      if (!(e.buttons & 1)) {
        clearFoundationMove(false);
        return;
      }
      const drag = foundationMoveRef.current;
      drag.lastWorld = rawWorld;
      drag.lastShiftKey = e.shiftKey;
      drag.lastScale = transform.scale;
      if (!drag.active && distance(drag.startScreen, { x: clientX, y: clientY }) >= 4) {
        drag.active = true;
      }
      if (drag.active) {
        updateFoundationMovePreview(rawWorld, e.shiftKey, transform.scale);
      }
      return;
    }
    if (roofMoveRef.current) {
      if (!(e.buttons & 1)) {
        clearRoofMove(false);
        return;
      }
      const drag = roofMoveRef.current;
      drag.lastWorld = rawWorld;
      drag.lastShiftKey = e.shiftKey;
      drag.lastScale = transform.scale;
      if (!drag.active && distance(drag.startScreen, { x: clientX, y: clientY }) >= 4) {
        drag.active = true;
      }
      if (drag.active) {
        updateRoofMovePreview(rawWorld, e.shiftKey, transform.scale);
      }
      return;
    }
    if (siteHandleDragRef.current) {
      if (!(e.buttons & 1)) {
        clearSiteHandleDrag(false);
        return;
      }
      const drag = siteHandleDragRef.current;
      drag.lastWorld = rawWorld;
      drag.lastShiftKey = e.shiftKey;
      drag.lastScale = transform.scale;
      if (!drag.active && distance(drag.startScreen, { x: clientX, y: clientY }) >= 4) {
        drag.active = true;
      }
      if (drag.active) {
        updateSiteHandlePreview(rawWorld, e.shiftKey, transform.scale);
      }
      return;
    }
    if (siteMoveRef.current) {
      if (!(e.buttons & 1)) {
        clearSiteMove(false);
        return;
      }
      const drag = siteMoveRef.current;
      drag.lastWorld = rawWorld;
      drag.lastShiftKey = e.shiftKey;
      drag.lastScale = transform.scale;
      if (!drag.active && distance(drag.startScreen, { x: clientX, y: clientY }) >= 4) {
        drag.active = true;
      }
      if (drag.active) {
        updateSiteMovePreview(rawWorld, e.shiftKey, transform.scale);
      }
      return;
    }
    if(foundationDrag.current){if(!(e.buttons&1)){clearFoundationDrag();return;}const drag=foundationDrag.current;if(distance(drag.screen,{x:clientX,y:clientY})>=4||foundationMarquee)setFoundationMarquee({start:drag.start,end:rawWorld});return;}
    if (siteDrag.current) {
      if (!(e.buttons & 1)) {
        clearSiteDrag();
        return;
      }
      const drag = siteDrag.current;
      if (distance(drag.screen, { x: clientX, y: clientY }) >= 4 || siteMarquee) {
        setSiteMarquee({ start: drag.start, end: rawWorld });
      }
      return;
    }
    if(roofDrag.current){
      if(!(e.buttons&1)){clearRoofDrag();return;}
      const drag=roofDrag.current;
      if(distance(drag.screen,{x:clientX,y:clientY})>=4||roofMarquee)setRoofMarquee({start:drag.start,end:rawWorld});
      return;
    }
    if (foundationEntities && activeTool === 'select') {
      const hoverHit = hitTestFoundationEntity(rawWorld, visibleFoundation ?? [], 10 / transform.scale);
      const nextHoverId = hoverHit?.id ?? null;
      setCanvasHoveredFoundationId((prev) => (prev === nextHoverId ? prev : nextHoverId));
    }
    if (siteEntities && activeTool === 'select') {
      const tol = 10 / transform.scale;
      const handleHover = hitTestSiteHandle(rawWorld, siteEntities, siteSelectionIds(), tol);
      setCanvasHoveredSiteHandle(handleHover);
      const hoverHit = handleHover ? undefined : hitTestSiteEntity(rawWorld, siteEntities, tol);
      const nextHoverId = hoverHit?.id ?? null;
      setCanvasHoveredSiteId((prev) => (prev === nextHoverId ? prev : nextHoverId));
    }
    if (roofEntities && activeTool === 'select') {
      const hoverHit = hitTestRoofEntity(rawWorld, roofEntities, 10 / transform.scale);
      const nextHoverId = hoverHit?.id ?? null;
      setCanvasHoveredRoofId((prev) => (prev === nextHoverId ? prev : nextHoverId));
    }
    if (isElevationWorkspace && isElevationDrawingTool(activeTool)) {
      elevationPointerWorldRef.current = { world: rawWorld, shiftKey: e.shiftKey, scale: transform.scale };
      refreshElevationSnap(rawWorld, e.shiftKey, transform.scale, true);
      return;
    }

    if(foundationTool){
      const snap = resolveFoundationPoint(rawWorld, e.shiftKey);
      setFoundationSnapResult(snap);
      setFoundationCursor(snap.point);
      foundationSession.setCursor(snap.point);
      return;
    }
    if (foundationPointTool) {
      const snap = resolveFoundationPoint(rawWorld, e.shiftKey);
      setFoundationSnapResult(snap);
      setFoundationCursor(snap.point);
      return;
    }
    if (siteTool) {
      const snap = resolveSitePoint(rawWorld, e.shiftKey);
      setSiteSnapResult(snap);
      setSiteCursor(snap.point);
      siteSession.setCursor(snap.point);
      return;
    }
    if (sitePointTool) {
      const snap = resolveSitePoint(rawWorld, e.shiftKey);
      setSiteSnapResult(snap);
      setSiteCursor(snap.point);
      return;
    }
    if (siteDeckEdgeTool && siteEntities) {
      const edgeHit = hitTestSiteDeckEdge(rawWorld, siteEntities, 12 / transform.scale);
      const nextId = edgeHit?.id ?? null;
      setCanvasHoveredSiteDeckEdgeId((prev) => (prev === nextId ? prev : nextId));
      return;
    }
    if (roofTool) {
      const snap = resolveRoofPoint(rawWorld, e.shiftKey);
      setRoofSnapResult(snap);
      setRoofCursor(snap.point);
      roofSession.setCursor(snap.point);
      return;
    }
    if (roofEntities && activeTool === 'roof_flip_end') {
      const tolerance = 12 / transform.scale;
      const edge = roofEntities.find(
        (q) =>
          q.kind === 'roofEdge' &&
          q.planeIds.length === 1 &&
          segmentDistance(rawWorld, q.start, q.end).distance <= tolerance
      );
      if (edge) {
        const inspection = inspectRoofEndFlip(roofEntities, edge.id);
        setRoofFlipHover(
          inspection.eligible
            ? {
                edgeIds: inspection.highlightEdgeIds,
                direction: inspection.direction,
                anchor: rawWorld,
              }
            : null
        );
      } else {
        setRoofFlipHover(null);
      }
      return;
    }
    // Check for underlay hover
    if (state.underlay && state.underlay.isVisible && !state.underlay.isLocked && underlayImageRef.current) {
      const uw = underlayImageRef.current.naturalWidth * state.underlay.feetPerPixel;
      const uh = underlayImageRef.current.naturalHeight * state.underlay.feetPerPixel;
      const isOver = rawWorld.x >= state.underlay.worldX && rawWorld.x <= state.underlay.worldX + uw &&
                     rawWorld.y >= state.underlay.worldY && rawWorld.y <= state.underlay.worldY + uh;
      setIsHoveringUnderlay(isOver);
    } else {
      setIsHoveringUnderlay(false);
    }

    if (floorPlacementActive) {
      floorPointer.current = { x: clientX, y: clientY };
      cancelFloorDwell();
      const delay = floorTracking.hover(rawWorld, transform.scale, floorReferences, performance.now());
      if (delay !== null) {
        floorDwellTimer.current = window.setTimeout(() => {
          if (floorPointer.current) floorPlacementEvents.current.refreshFloorPlacement(floorPointer.current, true);
        }, Math.ceil(delay));
      }
      setFloorAcquired(floorTracking.acquired);
    }

    if (activeTool === 'ruler_measure') {
      const startPt = tapeMeasure.phase === 'measuring' ? tapeMeasure.start.point : null;
      const applyOrtho = !!startPt && (e.shiftKey || (!tapeUnderlayRefMode && state.settings.orthoMode));
      let previewEndpoint: TapeMeasureEndpoint;

      if (tapeUnderlayRefMode) {
        const pt = applyOrtho && startPt ? orthoPoint(startPt, rawWorld) : { x: rawWorld.x, y: rawWorld.y };
        previewEndpoint = { point: pt, snapKind: 'free' };
        setSnapCandidate({ point: pt, type: 'free' });
      } else if (roofEntities) {
        const provider = createRoofGeometryProvider(
          roofEntities,
          startPt ? [startPt] : []
        );
        const mods = roofModifiers.resolve({
          orthoToggle: applyOrtho,
          gridSnap: state.settings.gridSnap,
          gridSnapSize: state.settings.gridSnapSize,
        });
        const snap = roofSnapEngine.resolve(rawWorld, provider, {
          scalePxPerFt: transform.scale,
          modifiers: mods,
          nowMs: Date.now(),
        });
        const snapKind =
          snap.kind === 'vertex' || snap.kind === 'edge'
            ? 'roof'
            : snap.kind === 'ost_guide' || snap.kind === 'ost_dual_intersection'
              ? 'tracking'
              : snap.kind === 'grid'
                ? 'grid'
                : 'free';
        previewEndpoint = { point: snap.point, snapKind };
        setSnapCandidate({
          point: snap.point,
          type:
            snap.kind === 'vertex' || snap.kind === 'edge'
              ? 'node'
              : snap.kind === 'ost_guide' || snap.kind === 'ost_dual_intersection'
                ? 'tracking'
                : snap.kind === 'grid'
                  ? 'grid'
                  : 'free',
        });
      } else if (foundationEntities) {
        const provider = createFoundationGeometryProvider(
          foundationEntities,
          startPt ? [startPt] : []
        );
        const mods = foundationModifiers.resolve({
          orthoToggle: applyOrtho,
          gridSnap: state.settings.gridSnap,
          gridSnapSize: state.settings.gridSnapSize,
        });
        const snap = foundationSnapEngine.resolve(rawWorld, provider, {
          scalePxPerFt: transform.scale,
          modifiers: mods,
          nowMs: Date.now(),
        });
        const snapKind =
          snap.kind === 'vertex' || snap.kind === 'edge'
            ? 'foundation'
            : snap.kind === 'ost_guide' || snap.kind === 'ost_dual_intersection'
              ? 'tracking'
              : snap.kind === 'grid'
                ? 'grid'
                : 'free';
        previewEndpoint = { point: snap.point, snapKind };
        setSnapCandidate({
          point: snap.point,
          type:
            snap.kind === 'vertex' || snap.kind === 'edge'
              ? 'node'
              : snap.kind === 'ost_guide' || snap.kind === 'ost_dual_intersection'
                ? 'tracking'
                : snap.kind === 'grid'
                  ? 'grid'
                  : 'free',
        });
      } else if (siteEntities) {
        const provider = createSiteGeometryProvider(
          siteEntities,
          startPt ? [startPt] : []
        );
        const mods = siteModifiers.resolve({
          orthoToggle: applyOrtho,
          gridSnap: state.settings.gridSnap,
          gridSnapSize: state.settings.gridSnapSize,
        });
        const snap = siteSnapEngine.resolve(rawWorld, provider, {
          scalePxPerFt: transform.scale,
          modifiers: mods,
          nowMs: Date.now(),
        });
        const snapKind =
          snap.kind === 'vertex' || snap.kind === 'edge'
            ? 'node'
            : snap.kind === 'ost_guide' || snap.kind === 'ost_dual_intersection'
              ? 'tracking'
              : snap.kind === 'grid'
                ? 'grid'
                : 'free';
        previewEndpoint = { point: snap.point, snapKind };
        setSnapCandidate({
          point: snap.point,
          type: snapKind,
        });
      } else if (floorPlacementActive && floorTracking.overridden) {
        const pt = applyOrtho && startPt ? orthoPoint(startPt, rawWorld) : { x: rawWorld.x, y: rawWorld.y };
        previewEndpoint = { point: pt, snapKind: 'free' };
        setSnapCandidate({ point: pt, type: 'free' });
      } else if (applyOrtho && startPt) {
        const constrained = orthoPoint(startPt, rawWorld);
        const travel: { axis: TrackingAxis; start: Point2D } = {
          axis: constrained.y === startPt.y ? 'x' : 'y',
          start: startPt,
        };
        const floorSnap = getSmartSnapPoint(constrained, null, travel);
        const pt =
          floorSnap.type === 'node' || floorSnap.type === 'wall' || floorSnap.type === 'tracking'
            ? Math.abs(floorSnap.point.x - startPt.x) < 1e-6 || Math.abs(floorSnap.point.y - startPt.y) < 1e-6
              ? floorSnap.point
              : orthoPoint(startPt, floorSnap.point)
            : orthoPoint(startPt, floorSnap.point);
        const snapKind =
          floorSnap.type === 'grid' ? (state.settings.gridSnap ? 'grid' : 'free') : floorSnap.type === 'none' ? 'free' : floorSnap.type;
        previewEndpoint = { point: pt, snapKind };
        setSnapCandidate({ ...floorSnap, point: pt });
      } else {
        const floorSnap = getSmartSnapPoint(rawWorld);
        const snapKind =
          floorSnap.type === 'grid' ? (state.settings.gridSnap ? 'grid' : 'free') : floorSnap.type === 'none' ? 'free' : floorSnap.type;
        previewEndpoint = { point: floorSnap.point, snapKind };
        setSnapCandidate(floorSnap);
      }

      setDraftMousePos(previewEndpoint.point);
      if (tapeMeasure.phase === 'measuring') {
        setTapeMeasure((prev) => moveTapeMeasure(prev, previewEndpoint));
      }
      return;
    }

    const snap = getSmartSnapPoint(rawWorld, activeWallStartNodeId);
    setSnapCandidate(snap);
    let currentPoint = snap.point;

    if (activeTool === 'wall_pen' && activeWallStartNodeId) {
      const tracedAnchor = wallPenChainRef.current?.points[wallPenChainRef.current.points.length - 1] ?? null;
      const draftResult = computeDraftPoint(rawWorld, activeWallStartNodeId, tracedAnchor);
      currentPoint = draftResult.point;
      setSnapCandidate(draftResult);
    } else if (activeTool === 'floor_polygon' && floorPolygonDraft.length > 0) {
      const polyStart = floorPolygonDraft[floorPolygonDraft.length - 1];
      const draftResult = computeDraftPoint(rawWorld, null, polyStart);
      currentPoint = draftResult.point;
      setSnapCandidate(draftResult);
    }
    setDraftMousePos(currentPoint);
    if (marqueeStart && !isDraggingElement) { setMarqueeEnd(rawWorld); return; }
    if (isDraggingElement && draggedApertureIdRef.current) {
      const ap = state.apertures.find((a) => a.id === draggedApertureIdRef.current);
      if (ap) {
        const wall = state.walls.find((w) => w.id === ap.wallId);
        if (wall) {
          const n1 = state.nodes.find((n) => n.id === wall.startNodeId);
          const n2 = state.nodes.find((n) => n.id === wall.endNodeId);
          if (n1 && n2) {
            const wallLen = distance(n1, n2);
            const proj = projectPointOntoSegment(rawWorld, n1, n2);
            const minJamb = wallLen >= ap.width + 2 / 12 ? 1 / 12 : 0;
            const maxOffset = Math.max(minJamb, wallLen - ap.width - minJamb);
            const rawStartOffset = proj.t * wallLen - ap.width / 2;
            const snapInc = state.settings.gridSnapSize || 0.5;
            let newOffset = state.settings.gridSnap
              ? Math.round(rawStartOffset / snapInc) * snapInc
              : Math.round(rawStartOffset * 100) / 100;
            newOffset = Math.max(minJamb, Math.min(maxOffset, newOffset));

            const siblings = state.apertures
              .filter((a) => a.wallId === ap.wallId && a.id !== ap.id)
              .sort((a, b) => a.offset - b.offset);
            const overlapsAny = (candidate: number) =>
              siblings.some((sib) => candidate < sib.offset + sib.width - 1e-4 && candidate + ap.width > sib.offset + 1e-4);
            if (overlapsAny(newOffset)) {
              const overlapping = siblings.find(
                (sib) => newOffset < sib.offset + sib.width - 1e-4 && newOffset + ap.width > sib.offset + 1e-4
              );
              if (overlapping) {
                const leftCand = Math.max(minJamb, Math.min(maxOffset, overlapping.offset - ap.width));
                const rightCand = Math.max(minJamb, Math.min(maxOffset, overlapping.offset + overlapping.width));
                const leftValid = !overlapsAny(leftCand);
                const rightValid = !overlapsAny(rightCand);
                if (leftValid && rightValid) {
                  newOffset = Math.abs(newOffset - leftCand) <= Math.abs(newOffset - rightCand) ? leftCand : rightCand;
                } else if (leftValid) {
                  newOffset = leftCand;
                } else if (rightValid) {
                  newOffset = rightCand;
                } else {
                  newOffset = ap.offset;
                }
              }
            }

            const roundedOffset = Math.round(newOffset * 100) / 100;
            if (Math.abs(roundedOffset - ap.offset) > 0.001) {
              setHasMovedDuringDrag(true);
              onChange(
                { ...state, apertures: state.apertures.map((a) => (a.id === ap.id ? { ...a, offset: roundedOffset } : a)) },
                false
              );
            }
          }
        }
      }
      return;
    }
    if (isDraggingElement && selection.type !== 'none') {
      const snapInc = state.settings.gridSnapSize || 0.5;
      const isSnapEnabled = state.settings.gridSnap;
      const currentPointSnapped = isSnapEnabled 
        ? { x: Math.round(currentPoint.x / snapInc) * snapInc, y: Math.round(currentPoint.y / snapInc) * snapInc }
        : currentPoint;
      
      const dx = currentPointSnapped.x - dragStartPoint.x, dy = currentPointSnapped.y - dragStartPoint.y;
      if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) {
        setHasMovedDuringDrag(true);
        const selectionIds = selection.ids || (selection.id ? [selection.id] : []);
        if (selectionIds.length > 1 || (selectionIds.length === 1 && !['node', 'wall', 'room', 'aperture'].includes(selection.type))) {
          const allSelectedNodeIds = new Set<string>();
          state.walls.forEach(w => { if (selectionIds.includes(w.id)) { allSelectedNodeIds.add(w.startNodeId); allSelectedNodeIds.add(w.endNodeId); } });
          state.rooms.forEach(r => { if (selectionIds.includes(r.id)) r.nodeIds.forEach(nid => allSelectedNodeIds.add(nid)); });
          state.nodes.forEach(n => { if (selectionIds.includes(n.id)) allSelectedNodeIds.add(n.id); });
          const nextNodes = state.nodes.map(n => allSelectedNodeIds.has(n.id) ? { ...n, x: Math.round((n.x + dx) * 100) / 100, y: Math.round((n.y + dy) * 100) / 100 } : n);
          const nextStamps = state.stamps.map(st => {
            if (selectionIds.includes(st.id)) return { ...st, x: Math.round((st.x + dx) * 100) / 100, y: Math.round((st.y + dy) * 100) / 100 };
            const roomHit = state.rooms.find(r => selectionIds.includes(r.id) && isPointInPolygon({ x: st.x, y: st.y }, r.points));
            if (roomHit) return { ...st, x: Math.round((st.x + dx) * 100) / 100, y: Math.round((st.y + dy) * 100) / 100 };
            return st;
          });
          const nextAnnotations = (state.annotations || []).map(ann => selectionIds.includes(ann.id) ? { ...ann, x: Math.round((ann.x + dx) * 100) / 100, y: Math.round((ann.y + dy) * 100) / 100 } : ann);
          const nextDecks = state.decks.map(d => selectionIds.includes(d.id) ? { ...d, points: d.points.map(pt => ({ x: Math.round((pt.x + dx) * 100) / 100, y: Math.round((pt.y + dy) * 100) / 100 })) } : d);
          const nextHardscapes = state.hardscapes.map(h => selectionIds.includes(h.id) ? { ...h, points: h.points.map(pt => ({ x: Math.round((pt.x + dx) * 100) / 100, y: Math.round((pt.y + dy) * 100) / 100 })) } : h);
          let nextUnderlay = state.underlay; 
          if (state.underlay && (selectionIds.includes(state.underlay.url) || selectionIds.includes('underlay_main'))) {
            nextUnderlay = { 
              ...state.underlay, 
              worldX: (state.underlay.worldX || 0) + dx, 
              worldY: (state.underlay.worldY || 0) + dy,
            };
          }
          const nextRooms = detectRoomFaces(nextNodes, state.walls, state.rooms, state.settings.defaultWallHeight);
          onChange({ ...state, nodes: nextNodes, stamps: nextStamps, annotations: nextAnnotations, rooms: nextRooms, decks: nextDecks, hardscapes: nextHardscapes, underlay: nextUnderlay }, false);
          setDragStartPoint(currentPointSnapped); return;
        }
        if (selection.type === 'node' && selection.id) {
            const snappedPoint = currentPointSnapped;
            const parentRooms = state.rooms.filter(r => r.nodeIds.includes(selection.id!));
            const isOrthogonalRoom = parentRooms.length === 1 && parentRooms[0].nodeIds.length === 4;
            let updatedNodes = state.nodes.map((n) => n.id === selection.id ? { ...n, x: snappedPoint.x, y: snappedPoint.y } : n);
            if (isOrthogonalRoom) {
              const room = parentRooms[0], nodeIdx = room.nodeIds.indexOf(selection.id!), prevNodeId = room.nodeIds[(nodeIdx - 1 + 4) % 4], nextNodeId = room.nodeIds[(nodeIdx + 1) % 4];
              const nodeMap = new Map<string, CadNode>(); state.nodes.forEach(n => nodeMap.set(n.id, n));
              const currNode = nodeMap.get(selection.id!), prevNode = nodeMap.get(prevNodeId), nextNode = nodeMap.get(nextNodeId);
              if (currNode && prevNode && nextNode) {
                const isPrevHorizontal = Math.abs(currNode.y - prevNode.y) < 0.01, isNextVertical = Math.abs(currNode.x - nextNode.x) < 0.01;
                updatedNodes = updatedNodes.map(n => {
                  if (n.id === prevNodeId) return isPrevHorizontal ? { ...n, y: snappedPoint.y } : { ...n, x: snappedPoint.x };
                  if (n.id === nextNodeId) return isNextVertical ? { ...n, x: snappedPoint.x } : { ...n, y: snappedPoint.y };
                  return n;
                });
              }
            }
            const updatedRooms = detectRoomFaces(updatedNodes, state.walls, state.rooms, state.settings.defaultWallHeight);
            onChange({ ...state, nodes: updatedNodes, rooms: updatedRooms }, false);
          } else if (selection.type === 'wall') {
          const wall = state.walls.find((w) => w.id === selection.id);
          if (wall) {
            const startNode = state.nodes.find((n) => n.id === wall.startNodeId), endNode = state.nodes.find((n) => n.id === wall.endNodeId);
            if (startNode && endNode) {
              const wallDx = endNode.x - startNode.x, wallDy = endNode.y - startNode.y, wallLen = Math.hypot(wallDx, wallDy);
              let effectiveDx = dx, effectiveDy = dy;
              const isHorizontal = Math.abs(wallDy) < 0.05, isVertical = Math.abs(wallDx) < 0.05;
              if (wallLen > 0.001) {
                if (isHorizontal) { effectiveDx = 0; effectiveDy = dy; } else if (isVertical) { effectiveDx = dx; effectiveDy = 0; } else {
                  const nx = -wallDy / wallLen, ny = wallDx / wallLen, proj = dx * nx + dy * ny;
                  effectiveDx = proj * nx; effectiveDy = proj * ny;
                }
              }
              if (Math.abs(effectiveDx) > 0.0001 || Math.abs(effectiveDy) > 0.0001) {
                let snapDelta = { x: 0, y: 0 }; const projectedStart = { x: startNode.x + effectiveDx, y: startNode.y + effectiveDy }, snapRadius = state.settings.gridSnapSize || 0.5;
                let minSnapDist = snapRadius;
                state.nodes.forEach(n => {
                  if (n.id === wall.startNodeId || n.id === wall.endNodeId) return;
                  if (isHorizontal) { const distY = Math.abs(projectedStart.y - n.y); if (distY < minSnapDist) { minSnapDist = distY; snapDelta = { x: 0, y: n.y - projectedStart.y }; } }
                  else if (isVertical) { const distX = Math.abs(projectedStart.x - n.x); if (distX < minSnapDist) { minSnapDist = distX; snapDelta = { x: n.x - projectedStart.x, y: 0 }; } }
                });
                state.walls.forEach(sw => {
                  if (sw.id === wall.id) return;
                  const sn1 = state.nodes.find(n => n.id === sw.startNodeId), sn2 = state.nodes.find(n => n.id === sw.endNodeId); if (!sn1 || !sn2) return;
                  const swIsHorizontal = Math.abs(sn1.y - sn2.y) < 0.01, swIsVertical = Math.abs(sn1.x - sn2.x) < 0.01;
                  if (isHorizontal && swIsHorizontal) { const distY = Math.abs(projectedStart.y - sn1.y); if (distY < minSnapDist) { minSnapDist = distY; snapDelta = { x: 0, y: sn1.y - projectedStart.y }; } }
                  else if (isVertical && swIsVertical) { const distX = Math.abs(projectedStart.x - sn1.x); if (distX < minSnapDist) { minSnapDist = distX; snapDelta = { x: sn1.x - projectedStart.x, y: 0 }; } }
                });
                const finalDx = effectiveDx + snapDelta.x, finalDy = effectiveDy + snapDelta.y;
                const updatedNodes = state.nodes.map((n) => (n.id === wall.startNodeId || n.id === wall.endNodeId) ? { ...n, x: Math.round((n.x + finalDx) * 100) / 100, y: Math.round((n.y + finalDy) * 100) / 100 } : n);
                const updatedRooms = detectRoomFaces(updatedNodes, state.walls, state.rooms, state.settings.defaultWallHeight);
                onChange({ ...state, nodes: updatedNodes, rooms: updatedRooms }, false);
              }
            }
          }
        } else if (selection.type === 'aperture') {
          const ap = state.apertures.find((a) => a.id === selection.id);
          if (ap) {
            const wall = state.walls.find((w) => w.id === ap.wallId);
            if (wall) {
              const n1 = state.nodes.find((n) => n.id === wall.startNodeId), n2 = state.nodes.find((n) => n.id === wall.endNodeId);
              if (n1 && n2) {
                const wallLen = distance(n1, n2), proj = projectPointOntoSegment(rawWorld, n1, n2), snapInc = state.settings.gridSnapSize || 0.5;
                let newOffset = Math.round((proj.t * wallLen - ap.width / 2) / snapInc) * snapInc;
                newOffset = Math.max(0, Math.min(Math.max(0, wallLen - ap.width), newOffset));
                onChange({ ...state, apertures: state.apertures.map((a) => a.id === ap.id ? { ...a, offset: Math.round(newOffset * 100) / 100 } : a) }, false);
              }
            }
          }
        } else if (selection.type === 'room') {
          const room = state.rooms.find((r) => r.id === selection.id);
          if (room) {
            const roomNodeSet = new Set(room.nodeIds), nodeMap = new Map<string, CadNode>(); state.nodes.forEach((n) => nodeMap.set(n.id, n));
            const movingNodesActual = room.nodeIds.map((nid) => nodeMap.get(nid)).filter((n): n is CadNode => !!n).map((n) => ({ x: n.x + dx, y: n.y + dy }));
            const stationaryNodes = state.nodes.filter((n) => !roomNodeSet.has(n.id)), stationaryWalls = state.walls.filter((w) => !roomNodeSet.has(w.startNodeId) || !roomNodeSet.has(w.endNodeId));
            const anchorIdx = activeDragAnchorNodeId ? room.nodeIds.indexOf(activeDragAnchorNodeId) : -1;
            const nodesToCheck = anchorIdx !== -1 ? [movingNodesActual[anchorIdx], ...movingNodesActual.filter((_, i) => i !== anchorIdx)] : movingNodesActual;
            const snapResult = calculateMultiCornerSnap(nodesToCheck, stationaryNodes, stationaryWalls, nodeMap, 0.75);
            let finalDx = dx, finalDy = dy;
            if (snapResult.snapType !== 'none') {
              finalDx += snapResult.delta.x; finalDy += snapResult.delta.y;
              const originalIdx = anchorIdx !== -1 && snapResult.snappedNodeIndex === 0 ? anchorIdx : (anchorIdx !== -1 && snapResult.snappedNodeIndex > 0 ? (snapResult.snappedNodeIndex <= anchorIdx ? snapResult.snappedNodeIndex - 1 : snapResult.snappedNodeIndex) : snapResult.snappedNodeIndex);
              setRoomSnapFeedback({ movingNode: { x: movingNodesActual[originalIdx].x + snapResult.delta.x, y: movingNodesActual[originalIdx].y + snapResult.delta.y }, targetNode: snapResult.snapTarget, type: snapResult.snapType });
            } else setRoomSnapFeedback(null);
            const updatedNodes = state.nodes.map((n) => roomNodeSet.has(n.id) ? { ...n, x: Math.round((n.x + finalDx) * 1000) / 1000, y: Math.round((n.y + finalDy) * 1000) / 1000 } : n);
            const updatedStamps = state.stamps.map((st) => isPointInPolygon({ x: st.x, y: st.y }, room.points) ? { ...st, x: Math.round((st.x + finalDx) * 1000) / 1000, y: Math.round((st.y + finalDy) * 1000) / 1000 } : st);
            const updatedRooms = detectRoomFaces(updatedNodes, state.walls, state.rooms, state.settings.defaultWallHeight);
            onChange({ ...state, nodes: updatedNodes, stamps: updatedStamps, rooms: updatedRooms }, false);
          }
        }
        setDragStartPoint(currentPointSnapped);
      }
    }
  };

  // Handle Mouse Up
  const handleMouseUp = (e: React.MouseEvent) => {
    if (overlayDragRef.current && e.button === 0) {
      const drag = overlayDragRef.current;
      overlayDragRef.current = null;
      setIsDraggingOverlay(false);
      if (drag.hasMoved) {
        onChange(state, true, drag.initialState);
      }
      return;
    }
    if (elevationMoveRef.current && e.button === 0) {
      const drag = elevationMoveRef.current;
      clearElevationMove(false);
      if (!drag.active) {
        setElevationError(null);
        onSelect(drag.shiftKey ? toggleElevationSelectionId(selection, drag.hit) : drag.hit);
        return;
      }
      const rect = canvasRef.current?.getBoundingClientRect();
      const endWorld = rect
        ? screenToWorld(e.clientX - rect.left, e.clientY - rect.top)
        : drag.lastWorld;
      const delta = resolveElevationDragDelta(
        endWorld.x - drag.startWorld.x,
        endWorld.y - drag.startWorld.y,
        elevationEntities,
        drag.dragIds,
        transform.scale,
        {
          ortho: e.shiftKey || state.settings.orthoMode,
          snapOverridden: elevationTracking.overridden,
          gridSnap: !!state.settings.gridSnap,
          gridSnapSize: state.settings.gridSnapSize,
        }
      );
      if (Math.hypot(delta.dx, delta.dy) <= ELEVATION_EPS_COORD_FT) {
        setElevationError(null);
        return;
      }
      const res = translateElevationEntities(elevationEntities, drag.dragIds, delta.dx, delta.dy);
      if (res.ok === false) {
        setElevationError(res.reason);
        return;
      }
      setElevationError(null);
      const nextSelection: SelectionState =
        drag.dragIds.length > 1 ? { type: 'elevation', ids: drag.dragIds } : drag.hit;
      onElevationChange?.(elevationAssemblies, res.entities, nextSelection);
      return;
    }
    if (elevationMarqueeRef.current && e.button === 0) {
      const drag = elevationMarqueeRef.current;
      elevationMarqueeRef.current = null;
      setElevationMarquee(null);
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const screen = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      if (distance(drag.screen, screen) >= 4) {
        const end = screenToWorld(screen.x, screen.y);
        const ids = selectElevationEntitiesInMarquee(elevationEntities, drag.start, end);
        onSelect(
          ids.length === 0
            ? { type: 'none' }
            : ids.length === 1
            ? { type: 'elevation', id: ids[0] }
            : { type: 'elevation', ids }
        );
      } else {
        onSelect(drag.hit ?? { type: 'none' });
      }
      return;
    }
    if (foundationMoveRef.current && foundationEntities && e.button === 0) {
      const drag = foundationMoveRef.current;
      clearFoundationMove(false);
      if (!drag.active) {
        const ids = new Set(drag.shiftKey ? foundationSelectionIds() : []);
        if (drag.shiftKey && ids.has(drag.hitId)) ids.delete(drag.hitId);
        else ids.add(drag.hitId);
        selectFoundationIds([...ids]);
        return;
      }
      const rect = canvasRef.current?.getBoundingClientRect();
      const endWorld = rect
        ? screenToWorld(e.clientX - rect.left, e.clientY - rect.top)
        : drag.lastWorld;
      const delta = computeFoundationDragDelta(
        endWorld.x - drag.startWorld.x,
        endWorld.y - drag.startWorld.y,
        drag.dragIds,
        e.shiftKey,
        transform.scale
      );
      if (Math.hypot(delta.dx, delta.dy) <= 1e-6) {
        return;
      }
      const res = translateFoundationEntities(foundationEntities, drag.dragIds, delta.dx, delta.dy);
      if (res.ok === false) {
        setFoundationFeedback({ tone: 'error', message: res.reason });
        return;
      }
      if (onFoundationChange?.(res.entities)) {
        selectFoundationIds(res.canonicalIds);
        if (res.movedUnlinkedLoopOverSlab) {
          setFoundationFeedback({
            tone: 'info',
            message:
              'Walls moved. Tip: Shift-click or box-select the interior slab with walls to move them together.',
          });
        } else {
          setFoundationFeedback(null);
        }
      }
      return;
    }
    if (roofMoveRef.current && roofEntities && e.button === 0) {
      const drag = roofMoveRef.current;
      clearRoofMove(false);
      if (!drag.active) {
        const selected = new Set<string>(drag.shiftKey ? roofSelectionIds() : []);
        if (drag.shiftKey && selected.has(drag.hitId)) selected.delete(drag.hitId);
        else selected.add(drag.hitId);
        selectRoofIds([...selected]);
        return;
      }
      const rect = canvasRef.current?.getBoundingClientRect();
      const endWorld = rect
        ? screenToWorld(e.clientX - rect.left, e.clientY - rect.top)
        : drag.lastWorld;
      const delta = computeRoofDragDelta(
        endWorld.x - drag.startWorld.x,
        endWorld.y - drag.startWorld.y,
        drag.dragIds,
        e.shiftKey,
        transform.scale
      );
      if (Math.hypot(delta.dx, delta.dy) <= 1e-6) {
        setRoofDraftError('');
        return;
      }
      const res = translateRoofEntities(roofEntities, drag.dragIds, delta.dx, delta.dy);
      if (res.ok === false) {
        setRoofDraftError(res.reason);
        return;
      }
      if (onRoofChange?.(res.entities)) {
        setRoofDraftError('');
        selectRoofIds(res.selectionIds);
      }
      return;
    }
    if (siteHandleDragRef.current && siteEntities && e.button === 0) {
      const drag = siteHandleDragRef.current;
      clearSiteHandleDrag(false);
      if (!drag.active) return;
      const rect = canvasRef.current?.getBoundingClientRect();
      const endWorld = rect
        ? screenToWorld(e.clientX - rect.left, e.clientY - rect.top)
        : drag.lastWorld;
      const snap = resolveSiteHandleSnap(endWorld, drag.target, e.shiftKey, transform.scale);
      const res =
        drag.target.kind === 'vertex'
          ? moveSiteRegionVertex(siteEntities, drag.target.entityId, drag.target.index, snap.point)
          : moveSiteLineVertex(siteEntities, drag.target.entityId, drag.target.index, snap.point);
      if (res.ok === false) {
        setSiteFeedback({ tone: 'error', message: res.reason });
        return;
      }
      if (onSiteChange?.(res.entities)) {
        setSiteFeedback(null);
        selectSiteIds(res.selectionIds);
      }
      return;
    }
    if (siteMoveRef.current && siteEntities && e.button === 0) {
      const drag = siteMoveRef.current;
      clearSiteMove(false);
      if (!drag.active) {
        const selected = new Set<string>(drag.shiftKey ? siteSelectionIds() : []);
        if (drag.shiftKey && selected.has(drag.hitId)) selected.delete(drag.hitId);
        else selected.add(drag.hitId);
        selectSiteIds([...selected]);
        return;
      }
      const rect = canvasRef.current?.getBoundingClientRect();
      const endWorld = rect
        ? screenToWorld(e.clientX - rect.left, e.clientY - rect.top)
        : drag.lastWorld;
      const delta = computeSiteDragDelta(
        endWorld.x - drag.startWorld.x,
        endWorld.y - drag.startWorld.y,
        drag.dragIds,
        e.shiftKey,
        transform.scale
      );
      if (Math.hypot(delta.dx, delta.dy) <= 1e-6) {
        setSiteFeedback(null);
        return;
      }
      const res = translateSiteEntities(siteEntities, drag.dragIds, delta.dx, delta.dy);
      if (res.ok === false) {
        setSiteFeedback({ tone: 'error', message: res.reason });
        return;
      }
      if (onSiteChange?.(res.entities)) {
        setSiteFeedback(null);
        selectSiteIds(res.selectionIds);
      }
      return;
    }
    if(foundationDrag.current&&foundationEntities&&e.button===0){const drag=foundationDrag.current,rect=canvasRef.current?.getBoundingClientRect();clearFoundationDrag();if(!rect)return;const screen={x:e.clientX-rect.left,y:e.clientY-rect.top},end=screenToWorld(screen.x,screen.y);const hits=distance(drag.screen,screen)>=4?foundationWindowSelection(visibleFoundation??[],drag.start,end):drag.hitId?[drag.hitId]:[];const ids=new Set<string>(drag.shift&&selection.type==='foundation'?(selection.ids??(selection.id?[selection.id]:[])):[]);for(const id of hits){if(drag.shift&&ids.has(id))ids.delete(id);else ids.add(id);}selectFoundationIds([...ids]);return;}
    if (siteDrag.current && siteEntities && e.button === 0) {
      const drag = siteDrag.current;
      const rect = canvasRef.current?.getBoundingClientRect();
      clearSiteDrag();
      if (!rect) return;
      const screen = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const end = screenToWorld(screen.x, screen.y);
      const hits =
        distance(drag.screen, screen) >= 4
          ? siteWindowSelection(siteEntities, drag.start, end)
          : drag.hitId
            ? [drag.hitId]
            : [];
      const selected = new Set<string>(drag.shift ? siteSelectionIds() : []);
      for (const id of hits) {
        if (drag.shift && selected.has(id)) selected.delete(id);
        else selected.add(id);
      }
      selectSiteIds([...selected]);
      return;
    }
    if(roofDrag.current&&roofEntities&&e.button===0){
      const drag=roofDrag.current,rect=canvasRef.current?.getBoundingClientRect();
      clearRoofDrag();
      if(!rect)return;
      const screen={x:e.clientX-rect.left,y:e.clientY-rect.top};
      const end=screenToWorld(screen.x,screen.y);
      const hits=distance(drag.screen,screen)>=4?roofWindowSelection(roofEntities,drag.start,end):drag.hitId?[drag.hitId]:[];
      const selected=new Set<string>(drag.shift?roofSelectionIds():[]);
      for(const id of hits){if(drag.shift&&selected.has(id))selected.delete(id);else selected.add(id);}
      selectRoofIds([...selected]);return;
    }
    setIsPanning(false); setIsDraggingElement(false); draggedApertureIdRef.current = null; setActiveDragAnchorNodeId(null); setRoomSnapFeedback(null);
    if (!hasMovedDuringDrag && pendingSelectionOnMouseUp) onSelect(pendingSelectionOnMouseUp);
    setPendingSelectionOnMouseUp(null); setHasMovedDuringDrag(false);
    lockedSnapNodeRef.current = null;

    if (marqueeStart && marqueeEnd && distance(marqueeStart, marqueeEnd) > 0.1) {
      const x1 = Math.min(marqueeStart.x, marqueeEnd.x), y1 = Math.min(marqueeStart.y, marqueeEnd.y), x2 = Math.max(marqueeStart.x, marqueeEnd.x), y2 = Math.max(marqueeStart.y, marqueeEnd.y);
      const isInside = (p: Point2D) => p.x >= x1 && p.x <= x2 && p.y >= y1 && p.y <= y2;
      const itemsInBox: string[] = [];
      state.nodes.forEach(n => { if (isInside(n)) itemsInBox.push(n.id); });
      state.walls.forEach(w => {
        const n1 = state.nodes.find(n => n.id === w.startNodeId), n2 = state.nodes.find(n => n.id === w.endNodeId);
        if (n1 && n2 && (isInside(n1) || isInside(n2) || isInside({ x: (n1.x + n2.x) / 2, y: (n1.y + n2.y) / 2 }))) itemsInBox.push(w.id);
      });
      state.apertures.forEach(ap => {
        const wall = state.walls.find(w => w.id === ap.wallId);
        if (wall) {
          const n1 = state.nodes.find(n => n.id === wall.startNodeId), n2 = state.nodes.find(n => n.id === wall.endNodeId);
          if (n1 && n2) {
            const wallLen = distance(n1, n2);
            const centerOffset = ap.offset + ap.width / 2;
            const t = centerOffset / wallLen;
            if (isInside({ x: n1.x + (n2.x - n1.x) * t, y: n1.y + (n2.y - n1.y) * t })) itemsInBox.push(ap.id);
          }
        }
      });
      state.stamps.forEach(st => { if (isStampVisibleInLayer(st.type, floorLayerVisibility) && isInside({ x: st.x, y: st.y })) itemsInBox.push(st.id); });
      (state.annotations || []).forEach(ann => { if (isInside({ x: ann.x, y: ann.y })) itemsInBox.push(ann.id); });
      state.rooms.forEach(r => { if (isInside(r.centroid)) itemsInBox.push(r.id); });
      state.decks.forEach(d => { if (d.points.some(p => isInside(p))) itemsInBox.push(d.id); });
      state.hardscapes.forEach(h => { if (h.points.some(p => isInside(p))) itemsInBox.push(h.id); });

      const isShift = e.shiftKey, isCtrl = e.ctrlKey || e.metaKey;
      let currentIds = selection.ids ? [...selection.ids] : (selection.id ? [selection.id] : []);
      let newIds = [...currentIds];
      if (isCtrl && isShift) newIds = newIds.filter(id => !itemsInBox.includes(id));
      else if (isCtrl) itemsInBox.forEach(id => { if (!newIds.includes(id)) newIds.push(id); });
      else if (isShift) itemsInBox.forEach(id => { if (newIds.includes(id)) newIds = newIds.filter(i => i !== id); else newIds.push(id); });
      else newIds = itemsInBox;

      if (newIds.length === 0) onSelect({ type: 'none' });
      else if (newIds.length === 1) onSelect({ type: 'multiple', ids: newIds, id: newIds[0] });
      else onSelect({ type: 'multiple', ids: newIds });
      setMarqueeStart(null); setMarqueeEnd(null); return;
    }
    setMarqueeStart(null); setMarqueeEnd(null);

    if(activeTool==='wall_pen'||activeTool==='wall_rect'||activeTool==='room_box'||activeTool.startsWith('roof_')||activeTool.startsWith('foundation_')||activeTool.startsWith('site_')||recentRef.current)return;
    if (hasMovedDuringDrag && dragInitialStateRef.current) {
      const { nodes: mergedNodes, walls: mergedWalls, rooms: mergedRooms } = mergeCoincidentNodes(state.nodes, state.walls, state.rooms, 0.4);
      const { walls: finalWalls, rooms: finalRooms, apertures: finalApertures } = deduplicateWalls(mergedWalls, mergedRooms, state.apertures, mergedNodes);
      const partitioned = partitionCrossingWalls(mergedNodes, finalWalls, finalApertures);
      const reDetectedRooms = detectRoomFaces(partitioned.nodes, partitioned.walls, finalRooms, state.settings.defaultWallHeight);

      const nodeMap = new Map<string, CadNode>();
      partitioned.nodes.forEach((n) => nodeMap.set(n.id, n));
      const nextDecks = state.decks.map((deck) => ({
        ...deck,
        ledgerLengthLf: computeDeckLedger(deck.points, partitioned.walls, nodeMap),
      }));

      const finalState: FloorplanState = {
        ...state,
        nodes: partitioned.nodes,
        walls: partitioned.walls,
        rooms: reDetectedRooms,
        apertures: partitioned.apertures,
        floorGables: reconcileFloorGablesAfterWallTopology(state.floorGables, state.nodes, state.walls, partitioned.nodes, partitioned.walls),
        decks: nextDecks,
      };

      onChange(finalState, true, dragInitialStateRef.current);
      dragInitialStateRef.current = null;
      setHasMovedDuringDrag(false);
      return;
    }

    const { nodes: mergedNodes, walls: mergedWalls, rooms: mergedRooms } = mergeCoincidentNodes(state.nodes, state.walls, state.rooms, 0.4);
    const { walls: finalWalls, rooms: finalRooms, apertures: finalApertures } = deduplicateWalls(mergedWalls, mergedRooms, state.apertures, mergedNodes);
    const partitioned = partitionCrossingWalls(mergedNodes, finalWalls, finalApertures);
    const reDetectedRooms = detectRoomFaces(partitioned.nodes, partitioned.walls, finalRooms, state.settings.defaultWallHeight);
    const nodeMap = new Map<string, CadNode>();
    partitioned.nodes.forEach((n) => nodeMap.set(n.id, n));
    const nextDecks = state.decks.map((deck) => ({
      ...deck,
      ledgerLengthLf: computeDeckLedger(deck.points, partitioned.walls, nodeMap),
    }));
    if (finalWalls.length !== state.walls.length || mergedNodes.length !== state.nodes.length || finalApertures.length !== state.apertures.length || reDetectedRooms.length !== state.rooms.length) {
      onChange({ ...state, nodes: partitioned.nodes, walls: partitioned.walls, rooms: reDetectedRooms, apertures: partitioned.apertures, floorGables: reconcileFloorGablesAfterWallTopology(state.floorGables, state.nodes, state.walls, partitioned.nodes, partitioned.walls), decks: nextDecks });
    }
    dragInitialStateRef.current = null;
    setHasMovedDuringDrag(false);
  };

  // Handle Double Click to finish wall drawing chain
  const handleDoubleClick = () => {
    if (isElevationWorkspace && isElevationDrawingTool(activeTool)) {
      if (elevationDraftPoints.length >= 2) {
        finishElevationMultiPointDraft(elevationDraftPoints);
      }
      return;
    }
    if (isSiteLinearTool(activeTool)) {
      if (siteSession.canFinishPolyline) {
        dispatchSiteCommit(siteSession.finishPolyline());
      }
      return;
    }
    if(activeTool.startsWith('roof_')||activeTool.startsWith('site_'))return;
    if (activeTool === 'wall_pen') {
      setActiveWallStartNodeId(null);
      setDraftMousePos(null);
      lockedSnapNodeRef.current = null;
      onToolChange('select');
    }
  };

  const cursorClass =
    isPanning ||
    elevationMovePreview ||
    foundationMovePreview ||
    roofMovePreview ||
    siteMovePreview ||
    siteHandlePreview ||
    isDraggingOverlay
      ? 'cursor-grabbing'
      : Boolean(siteEntities) && activeTool === 'select' && canvasHoveredSiteHandle
        ? 'cursor-crosshair'
        : (activeTool === 'select' && isHoveringAnnotation) ||
            (isHoveringUnderlay && !state.underlay?.isLocked) ||
            (isElevationWorkspace && activeTool === 'select' && canvasHoveredElevationId) ||
            (Boolean(foundationEntities) && activeTool === 'select' && canvasHoveredFoundationId) ||
            (Boolean(roofEntities) && activeTool === 'select' && canvasHoveredRoofId) ||
            (Boolean(siteEntities) && activeTool === 'select' && canvasHoveredSiteId)
          ? 'cursor-move'
          : 'cursor-crosshair';

  return (
    <div
      ref={containerRef}
      className={`relative flex-1 w-full h-full bg-slate-950 overflow-hidden select-none ${cursorClass}`}
    >
      {isElevationWorkspace && elevationError && (
        <div
          role="alert"
          aria-label="Elevation drafting feedback"
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 rounded-lg border border-amber-500/50 bg-slate-900/95 px-3 py-1.5 text-xs text-amber-200 shadow-lg"
        >
          {elevationError}
        </div>
      )}
      {foundationEntities && foundationFeedback && (
        <div
          role={foundationFeedback.tone === 'error' ? 'alert' : 'status'}
          aria-label="Foundation drafting feedback"
          className={`absolute top-14 left-1/2 -translate-x-1/2 z-20 max-w-[min(42rem,calc(100vw-2rem))] rounded-lg border bg-slate-900/95 px-3 py-1.5 text-xs leading-relaxed whitespace-normal break-words text-center shadow-lg ${
            foundationFeedback.tone === 'error'
              ? 'border-amber-500/60 text-amber-200'
              : 'border-sky-500/50 text-sky-200'
          }`}
        >
          {foundationFeedback.message}
        </div>
      )}
      {siteEntities && siteFeedback && (
        <div
          role={siteFeedback.tone === 'error' ? 'alert' : 'status'}
          aria-label="Site drafting feedback"
          className={`absolute top-14 left-1/2 -translate-x-1/2 z-20 max-w-[min(42rem,calc(100vw-2rem))] rounded-lg border bg-slate-900/95 px-3 py-1.5 text-xs leading-relaxed whitespace-normal break-words text-center shadow-lg ${
            siteFeedback.tone === 'error'
              ? 'border-amber-500/60 text-amber-200'
              : 'border-sky-500/50 text-sky-200'
          }`}
        >
          {siteFeedback.message}
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="w-full h-full block"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={()=>{
          if(roofDrag.current)clearRoofDrag();
          if(roofMoveRef.current)clearRoofMove(false);
          if(foundationDrag.current)clearFoundationDrag();
          if(foundationMoveRef.current)clearFoundationMove(false);
          if(siteDrag.current)clearSiteDrag();
          if(siteMoveRef.current)clearSiteMove(false);
          if(siteHandleDragRef.current)clearSiteHandleDrag(false);
          if(elevationMoveRef.current)clearElevationMove(false);
          if(elevationMarqueeRef.current){elevationMarqueeRef.current=null;setElevationMarquee(null);}
          if(overlayDragRef.current)cancelOverlayDrag(true);
          setIsHoveringAnnotation(false);
          setCanvasHoveredElevationId(null);
          setCanvasHoveredFoundationId(null);
          setCanvasHoveredRoofId(null);
          setCanvasHoveredSiteId(null);
          setCanvasHoveredSiteHandle(null);
          setCanvasHoveredSiteDeckEdgeId(null);
        }}
        onDoubleClick={handleDoubleClick}
        onContextMenu={(e) => {
          e.preventDefault();
          const rect = canvasRef.current?.getBoundingClientRect();
          if (rect) {
            const clientX = e.clientX - rect.left;
            const clientY = e.clientY - rect.top;
            const rawWorld = screenToWorld(clientX, clientY);
            if (onContextMenu) {
              onContextMenu(e as any, rawWorld);
            }
          }
        }}
      />

      {/* Floating Canvas Overlays & Controls */}
      {/* Top Center Tool Info Banner */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 max-w-[calc(100%-2rem)] bg-slate-900/90 border border-slate-800 backdrop-blur-md px-3 py-1 rounded-full text-xs text-slate-300 shadow-xl flex items-center gap-2 whitespace-nowrap">
        <span className={`flex items-center gap-1.5 font-medium shrink-0 ${activeTool === 'wall_pen' || activeTool === 'wall_rect' || activeTool === 'room_box' ? 'text-amber-200' : 'text-sky-400'}`}>
          <Compass className="w-3.5 h-3.5 shrink-0" />
          {foundationTool
            ? foundationPrimitiveSpec?.primitive === 'rectangle'
              ? foundationVertices.length > 0
                ? 'Click opposite corner or enter width,depth'
                : 'Click first corner'
              : foundationPolygon
                ? 'Click vertices; close at first or Finish polygon (Enter)'
                : foundationVertices.length > 0
                  ? 'Click next wall endpoint or enter length (ESC to finish)'
                  : 'Click start point'
            : foundationPointTool
              ? 'Click anywhere to place helical pier (ESC to exit)'
            : siteTool
              ? sitePrimitiveSpec?.primitive === 'rectangle'
                ? siteVertices.length > 0
                  ? 'Click opposite corner or enter width,depth'
                  : 'Click first corner'
                : sitePolygon
                  ? 'Click vertices; close at first or Finish polygon (Enter)'
                  : siteVertices.length >= 2
                    ? 'Click next bend, or Double-click / Enter / Finish run (ESC to cancel)'
                    : siteVertices.length === 1
                      ? 'Click next point or enter length (ESC to cancel)'
                      : 'Click start point'
            : sitePointTool
              ? 'Click anywhere to place site feature (ESC to exit)'
            : siteDeckEdgeTool
              ? 'Click deck perimeter edges to classify Open / Railing / Ledger (ESC to exit)'
            : activeTool.startsWith('roof_')
              ? activeTool === 'roof_edge'
                ? 'Click roof boundaries to classify edges continuously (ESC to exit)'
                : activeTool === 'roof_flip_end'
                  ? 'Click any exterior eave or gable rake to flip Hip ↔ Gable (ESC to exit)'
                  : activeTool === 'roof_vertex'
                  ? roofVertex === null
                    ? 'Click a vertex on a standalone plane, opening, or manual surface (ESC to exit)'
                    : 'Click new vertex position (ESC to cancel)'
                  : roofPrimitiveSpec?.primitive === 'rectangle'
                    ? roofVertices.length > 0
                      ? 'Click opposite corner or enter width,depth'
                      : activeTool === 'roof_generate'
                        ? 'Click first corner for rectangular roof assembly'
                        : 'Click first corner'
                    : activeTool === 'roof_generate'
                      ? 'Trace orthogonal 90° eave perimeter (hip solver); close at first or Finish polygon (Enter)'
                      : 'Click vertices; close at first or Finish polygon (Enter)'
              : activeTool === 'wall_pen'
            ? activeWallStartNodeId
              ? 'Click to place next wall node (Double-click / ESC to finish)'
              : 'Click to drop start node for wall'
            : activeTool === 'wall_rect' || activeTool === 'room_box'
            ? 'Click & drag or click 2 points to create 4-wall Room'
            : activeTool === 'floor_polygon'
            ? 'Click vertices to trace perimeter (click first vertex or Close Perimeter to finish)'
            : activeTool.startsWith('aperture_')
            ? 'Click on any wall to snap aperture'
            : activeTool.startsWith('stamp_')
            ? 'Click to drop stamp'
            : activeTool === 'text_label'
            ? 'Click anywhere on canvas to drop Text Note'
            : activeTool === 'ruler_measure'
            ? tapeUnderlayRefMode
              ? tapeMeasure.phase === 'measuring'
                ? 'Underlay Reference (Unsnapped): Click second point (Shift for 90° · ESC to clear)'
                : tapeMeasure.phase === 'measured'
                ? 'Underlay reference measured · Click to measure again or Calibrate Underlay'
                : 'Underlay Reference (Unsnapped): Click first reference point on drawing'
              : tapeMeasure.phase === 'measuring'
              ? 'Tape Measure: Click end point (ESC to clear)'
              : tapeMeasure.phase === 'measured'
              ? 'Tape Measure: Click to start next measurement (ESC to clear)'
              : 'Tape Measure: Click two points to measure distance'
            : foundationEntities?'Select & Move foundation components · Drag to move · Shift-click toggles · Drag empty space for marquee':siteEntities?'Select & Move site components · Drag to move · Drag handles to reshape · Shift-click toggles':roofEntities?'Select & Move roof assemblies & entities · Drag to move · Shift-click toggles · Drag empty space for marquee':'Select & Move (Click wall, node, room, stamp, or note)'}
        </span>
        <div className="w-[1px] h-3.5 bg-slate-700 mx-1" />
        {foundationSnapHudActive && foundationResolvedMods && getHudOverrideLabel(foundationResolvedMods) && (
          <span role="status" className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-500/50 text-amber-300 font-medium">
            {getHudOverrideLabel(foundationResolvedMods)}
          </span>
        )}
        {foundationSnapHudActive && (!foundationResolvedMods || !getHudOverrideLabel(foundationResolvedMods)) && (
          <span role="status" className="text-slate-400">Hold S to bypass snaps</span>
        )}
        {foundationPolygon && foundationVertices.length >= 3 && (
          <button type="button" className="bg-sky-700 hover:bg-sky-600 px-2 py-1 rounded text-white" onClick={finishFoundationPolygon}>
            Finish polygon
          </button>
        )}
        {foundationTool && foundationArea(activeTool) && (
          <select
            aria-label="Foundation drawing mode"
            title="Choose rectangle or polygon for this component"
            value={foundationMode}
            onChange={(e) => setFoundationMode(e.target.value as 'rectangle' | 'polygon')}
            className="bg-slate-800 rounded px-2 py-1"
          >
            <option value="rectangle">Rectangle</option>
            <option value="polygon">Polygon</option>
          </select>
        )}
        {siteSnapHudActive && siteResolvedMods && getHudOverrideLabel(siteResolvedMods) && (
          <span role="status" className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-500/50 text-amber-300 font-medium">
            {getHudOverrideLabel(siteResolvedMods)}
          </span>
        )}
        {siteSnapHudActive && (!siteResolvedMods || !getHudOverrideLabel(siteResolvedMods)) && (
          <span role="status" className="text-slate-400">Hold S to bypass snaps</span>
        )}
        {sitePolygon && siteVertices.length >= 3 && (
          <button type="button" className="bg-sky-700 hover:bg-sky-600 px-2 py-1 rounded text-white" onClick={finishSitePolygon}>
            Finish polygon
          </button>
        )}
        {sitePolyline && siteVertices.length >= 2 && (
          <button type="button" className="bg-sky-700 hover:bg-sky-600 px-2 py-1 rounded text-white" onClick={finishSitePolyline}>
            Finish run
          </button>
        )}
        {roofSnapActive && roofResolvedMods && getHudOverrideLabel(roofResolvedMods) && (
          <span role="status" className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-500/50 text-amber-300 font-medium">
            {getHudOverrideLabel(roofResolvedMods)}
          </span>
        )}
        {roofSnapActive && (!roofResolvedMods || !getHudOverrideLabel(roofResolvedMods)) && (
          <span role="status" className="text-slate-400">Hold S to bypass snaps</span>
        )}
        {roofPolygon && roofVertices.length >= 3 && (
          <button type="button" className="bg-sky-700 hover:bg-sky-600 px-2 py-1 rounded text-white" onClick={finishRoofPolygon}>
            Finish polygon
          </button>
        )}
        {floorPlacementActive&&<span role="status">{floorOverride?'Snaps temporarily off':'Hold S to bypass snaps'}</span>}
        {activeTool==='ruler_measure'&&tapeMeasure.phase!=='idle'&&(()=>{
          const endPt=tapeMeasure.phase==='measuring'?tapeMeasure.previewEnd.point:tapeMeasure.end.point;
          const m=computeTapeMeasureMetrics(tapeMeasure.start.point,endPt);
          const distLabel=formatTapeDistance(m.distanceFt,state.settings.unitSystem);
          return <span role="status" aria-label="Tape measure distance" className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-500/50 text-amber-300 font-mono font-semibold">
            {distLabel}
            {m.isDiagonal?` (ΔX ${formatTapeDistance(m.absDxFt,state.settings.unitSystem)} · ΔY ${formatTapeDistance(m.absDyFt,state.settings.unitSystem)})`:''}
          </span>;
        })()}
        {activeTool==='ruler_measure'&&state.underlay&&(
          <button
            type="button"
            aria-pressed={tapeUnderlayRefMode}
            onClick={()=>{
              setTapeUnderlayRefMode((prev)=>!prev);
              setTapeMeasure(createIdleTapeMeasure());
              setCalibrationReview(null);
            }}
            className={`px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer ${tapeUnderlayRefMode?'bg-amber-400 text-slate-950 border-amber-300':'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-600'}`}
          >
            Underlay Reference (Unsnapped)
          </button>
        )}
        {activeTool!=='ruler_measure'&&state.underlay&&(()=>{
          const calInfo=getUnderlayCalibrationDisplay(state.underlay);
          if(!calInfo||!calInfo.needsVerification)return null;
          return <button
            type="button"
            onClick={()=>onToolChange('calibrate_scale')}
            title={calInfo.detailLabel}
            className="px-2 py-0.5 rounded bg-amber-950/80 hover:bg-amber-900/90 border border-amber-500/60 text-amber-200 text-[11px] font-semibold whitespace-nowrap cursor-pointer"
          >
            {calInfo.shortLabel} · Verify
          </button>;
        })()}
        {activeTool==='ruler_measure'&&tapeMeasure.phase==='measured'&&state.underlay&&(
          <button
            type="button"
            onClick={() => openUnderlayCalibrationReview(tapeMeasure.start, tapeMeasure.end)}
            className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold cursor-pointer"
          >
            Calibrate Underlay…
          </button>
        )}
        {activeTool==='wall_pen'&&state.settings.wallJustification!=='centerline'&&(
          <button
            type="button"
            onClick={()=>setWallFlipSide(prev=>prev===1?-1:1)}
            className="bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-0.5 rounded text-[10px] font-semibold text-sky-300 cursor-pointer"
          >
            Flip Side (F)
          </button>
        )}
        {activeTool==='floor_polygon'&&floorPolygonDraft.length>=3&&(
          <button
            type="button"
            onMouseEnter={()=>setClosePerimeterHovered(true)}
            onMouseLeave={()=>setClosePerimeterHovered(false)}
            onClick={()=>finishFloorPolygon()}
            className="bg-sky-700 hover:bg-sky-600 px-2 py-0.5 rounded text-[10px] font-semibold text-white cursor-pointer"
          >
            Close Perimeter
          </button>
        )}
        {isElevationWorkspace &&
          (activeTool === 'elevation_surface_polygon' || activeTool === 'elevation_opening_polygon') &&
          elevationDraftPoints.length >= 3 && (
            <button
              type="button"
              onMouseEnter={() => setElevationCloseHovered(true)}
              onMouseLeave={() => setElevationCloseHovered(false)}
              onClick={() => {
                setElevationCloseHovered(false);
                finishElevationMultiPointDraft(elevationDraftPoints);
              }}
              className="bg-emerald-700 hover:bg-emerald-600 px-2 py-0.5 rounded text-[10px] font-semibold text-white cursor-pointer"
            >
              Close Polygon
            </button>
          )}
        {isElevationWorkspace &&
          activeTool === 'elevation_linear' &&
          elevationDraftPoints.length >= 2 && (
            <button
              type="button"
              onClick={() => finishElevationMultiPointDraft(elevationDraftPoints)}
              className="bg-rose-700 hover:bg-rose-600 px-2 py-0.5 rounded text-[10px] font-semibold text-white cursor-pointer"
            >
              Finish Linear
            </button>
          )}
        {!roofEntities&&!foundationEntities&&!siteEntities&&!isElevationWorkspace&&onFloorLayerVisibilityChange&&(
          <div className="flex items-center gap-1 bg-slate-950/80 border border-slate-800 rounded-lg px-1.5 py-0.5 shrink-0" role="group" aria-label="Floor layer visibility">
            {([
              { id: 'all', label: 'All' },
              { id: 'framing_finishes', label: 'Framing & Finishes' },
              { id: 'electrical_lighting', label: 'Electrical & Lighting' },
              { id: 'plumbing', label: 'Plumbing' },
              { id: 'hvac_mechanical', label: 'HVAC & Mechanical' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={floorLayerVisibility === opt.id}
                onClick={() => onFloorLayerVisibilityChange(opt.id)}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  floorLayerVisibility === opt.id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
        {/* Precision Grid Snapping Selector */}
        <div className="flex items-center gap-1 bg-slate-950/80 border border-slate-800 rounded-lg px-1.5 py-0.5 shrink-0">
          <button
            onClick={() => {
              onChange({
                ...state,
                settings: {
                  ...state.settings,
                  gridSnap: !state.settings.gridSnap,
                },
              });
            }}
            className={`p-1 rounded text-xs transition-colors cursor-pointer ${
              state.settings.gridSnap
                ? 'text-sky-400 bg-sky-500/20'
                : 'text-slate-500 hover:text-slate-300'
            }`}
            title={state.settings.gridSnap ? 'Grid Snap: ON (Node snap remains active)' : 'Grid Snap: OFF (Node snap remains active)'}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] text-slate-400 font-bold uppercase">Snap:</span>
          {[
            { label: `1'`, value: 1.0, title: `1 Foot Snap (12")` },
            { label: `6"`, value: 0.5, title: `6 Inch Snap (0.5')` },
            { label: `1"`, value: 0.0833, title: `1 Inch Snap (1/12')` },
          ].map((item) => {
            const isActive =
              state.settings.gridSnap &&
              Math.abs(state.settings.gridSnapSize - item.value) < 0.01;
            return (
              <button
                key={item.label}
                onClick={() => {
                  onChange({
                    ...state,
                    settings: {
                      ...state.settings,
                      gridSnap: true,
                      gridSnapSize: item.value,
                    },
                  });
                }}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-sky-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
                title={item.title}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <div className="w-[1px] h-3.5 bg-slate-700 mx-0.5 shrink-0" />
        <button
          onClick={() =>
            onChange({
              ...state,
              settings: {
                ...state.settings,
                orthoMode: !state.settings.orthoMode,
              },
            })
          }
          className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
            state.settings.orthoMode
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-400'
          }`}
          title="Ortho Mode (Lock 90° angles)"
        >
          <Compass className="w-3 h-3 shrink-0" />
          Ortho 90°
        </button>
        <div className="w-[1px] h-3.5 bg-slate-700 mx-0.5 shrink-0" />
        <button
          onClick={() => setIsStickyMode(!isStickyMode)}
          className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
            isStickyMode
              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-400'
          }`}
          title={isStickyMode ? 'Continuous (Sticky) placement is ON' : 'Continuous (Sticky) placement is OFF'}
        >
          {isStickyMode ? <Pin className="w-3 h-3 text-sky-400 fill-sky-400" /> : <PinOff className="w-3 h-3 text-slate-400" />}
          Sticky: {isStickyMode ? 'ON' : 'OFF'}
        </button>
        {activeWallStartNodeId && (
          <button
            onClick={() => {
              setActiveWallStartNodeId(null);
              setDraftMousePos(null);
            }}
            className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 rounded text-[11px] text-amber-400 font-medium cursor-pointer"
          >
            End Sequence
          </button>
        )}
        {roofDraftError && (
          <div
            role="alert"
            className="pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-2 w-max max-w-[min(42rem,calc(100vw-2rem))] z-20 bg-slate-900 border border-amber-600 text-amber-300 rounded-lg px-3.5 py-2 text-xs leading-relaxed whitespace-normal break-words text-center shadow-xl"
          >
            {roofDraftError}
          </div>
        )}
      </div>

      {/* Non-blocking Underlay Scale Calibration Review (UTM-R1) */}
      {calibrationReview && (() => {
        const { proposal, input, error } = calibrationReview;
        const proposalCurrent = isCalibrationProposalCurrent(proposal, liveCalibrationContext);
        const evaluation = !error && proposalCurrent && proposal.unsnappedReference && input.trim()
          ? evaluateCalibrationProposal(proposal, input, state.settings.unitSystem)
          : null;
        const discrepancy = evaluation?.ok
          ? evaluatePresetVerificationDiscrepancy(proposal.measuredWorldFt, evaluation.knownFeet)
          : null;
        const canApply = !error && proposalCurrent && proposal.unsnappedReference && !!evaluation?.ok && !!state.underlay;
        const canConfirmPreset =
          canApply &&
          proposal.source === 'preset_verification' &&
          state.underlay?.calibration?.status === 'preset_unverified' &&
          !!discrepancy?.withinTolerance;

        const handleApplyScale = (e: React.FormEvent) => {
          e.preventDefault();
          if (!state.underlay || !isCalibrationProposalCurrent(proposal, liveCalibrationContext)) {
            setCalibrationReview((prev) => prev ? { ...prev, error: 'Calibration review is stale because the active workspace or underlay changed. Measure again to calibrate.' } : null);
            return;
          }
          if (!proposal.unsnappedReference) {
            setCalibrationReview((prev) => prev ? { ...prev, error: 'Acquire unsnapped underlay reference points before applying calibration.' } : null);
            return;
          }
          const result = evaluateCalibrationProposal(proposal, input, state.settings.unitSystem);
          if ('error' in result) {
            setCalibrationReview((prev) => prev ? { ...prev, error: result.error } : null);
            return;
          }
          const disc = evaluatePresetVerificationDiscrepancy(proposal.measuredWorldFt, result.knownFeet);
          const updatedUnderlay = applyUnderlayCalibration(state.underlay, result.newFeetPerPixel, {
            method: 'two_point',
            referenceDistanceFeet: result.knownFeet,
            measuredDistanceFeet: proposal.measuredWorldFt,
            discrepancyRatio: disc?.discrepancyRatio,
          });
          onChange({ ...state, underlay: updatedUnderlay });
          setCalibrationReview(null);
          setTapeMeasure(createIdleTapeMeasure());
          setTapeUnderlayRefMode(false);
        };

        const handleConfirmPresetScale = () => {
          if (!state.underlay || !canConfirmPreset || !evaluation?.ok || !discrepancy) return;
          const confirmedUnderlay = confirmPresetUnderlayCalibration(state.underlay, {
            referenceDistanceFeet: evaluation.knownFeet,
            measuredDistanceFeet: proposal.measuredWorldFt,
            discrepancyRatio: discrepancy.discrepancyRatio,
          });
          onChange({ ...state, underlay: confirmedUnderlay });
          setCalibrationReview(null);
          setTapeMeasure(createIdleTapeMeasure());
          setTapeUnderlayRefMode(false);
        };

        return (
          <section
            role="region"
            aria-label="Underlay scale calibration review"
            className="absolute top-16 left-1/2 -translate-x-1/2 z-30 w-[26rem] max-w-[calc(100%-2rem)] bg-slate-900/95 border border-sky-500/60 rounded-xl shadow-2xl p-4 text-xs text-slate-200 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-sm text-sky-300">Underlay Scale Calibration Review</h3>
              <button
                type="button"
                onClick={() => setCalibrationReview(null)}
                className="text-slate-400 hover:text-slate-200 px-1.5 py-0.5 rounded cursor-pointer"
                aria-label="Close calibration review"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">Measured distance:</span>
                <span className="font-mono font-semibold text-amber-300">
                  {formatTapeDistance(proposal.measuredWorldFt, state.settings.unitSystem)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Reference points:</span>
                <span className={proposal.unsnappedReference ? 'text-emerald-300 font-medium' : 'text-amber-300 font-medium'}>
                  {proposal.unsnappedReference ? 'Unsnapped underlay reference' : 'Snapped to geometry/grid'}
                </span>
              </div>
              {proposal.source === 'preset_verification' && state.underlay?.calibration?.scaleLabel && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Proposed preset:</span>
                  <span className="font-semibold text-amber-200">
                    {state.underlay.calibration.scaleLabel} (Unverified)
                  </span>
                </div>
              )}
              {evaluation?.ok && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Proposed scale change:</span>
                  <span className="font-mono text-sky-300">
                    {evaluation.scaleRatio.toFixed(4)}× ({evaluation.newFeetPerPixel.toFixed(6)} ft/px)
                  </span>
                </div>
              )}
              {discrepancy && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Reference discrepancy:</span>
                  <span className={discrepancy.withinTolerance ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                    {discrepancy.discrepancyPercent.toFixed(2)}% ({discrepancy.withinTolerance ? '≤ 0.5% review threshold' : '> 0.5% — apply measured calibration'})
                  </span>
                </div>
              )}
            </div>

            {state.underlay?.calibration?.mixedScaleAdvisory && (
              <div role="note" className="rounded-lg bg-slate-800/80 border border-slate-600 p-2 text-[11px] text-slate-300">
                Mixed-scale sheet advisory: verification applies only to the selected scale and reference region.
              </div>
            )}

            {!proposalCurrent && (
              <div role="alert" className="rounded-lg bg-red-950/60 border border-red-500/50 p-2.5 text-red-200">
                This calibration review is stale because the active workspace, underlay, position, or scale changed. Cancel and re-measure on the current underlay.
              </div>
            )}

            {proposalCurrent && !proposal.unsnappedReference && (
              <div role="alert" className="rounded-lg bg-amber-950/60 border border-amber-500/50 p-2.5 text-amber-200 space-y-2">
                <p>
                  This measurement used geometry or grid snapping. Acquire unsnapped underlay reference points directly on the drawing before calibrating.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCalibrationReview(null);
                    setTapeUnderlayRefMode(true);
                    setTapeMeasure(createIdleTapeMeasure());
                  }}
                  className="px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold cursor-pointer"
                >
                  Acquire Underlay Reference Points
                </button>
              </div>
            )}

            {proposalCurrent && proposal.context.hasCommittedGeometry && (
              <div role="note" className="rounded-lg bg-amber-950/40 border border-amber-600/40 p-2.5 text-amber-200">
                {COMMITTED_GEOMETRY_CALIBRATION_WARNING}
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-lg bg-red-950/60 border border-red-500/50 p-2.5 text-red-200">
                {error}
              </div>
            )}

            <form onSubmit={handleApplyScale} className="space-y-2.5">
              <label className="block space-y-1">
                <span className="text-slate-300 font-medium">
                  Known drawing distance ({state.settings.unitSystem === 'metric' ? 'e.g. 3.81 m, 3810 mm, or 12\' 6"' : 'e.g. 12\' 6", 12\'-6 1/2", 12.5 ft, or 3 m'})
                </span>
                <input
                  type="text"
                  aria-label="Known drawing distance"
                  autoFocus
                  disabled={!proposalCurrent || !proposal.unsnappedReference || !!error}
                  value={input}
                  onChange={(e) => setCalibrationReview((prev) => prev ? { ...prev, input: e.target.value, error: '' } : null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      setCalibrationReview(null);
                    }
                  }}
                  placeholder={state.settings.unitSystem === 'metric' ? 'e.g. 3.81 m' : `e.g. 12' 6"`}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 focus:outline-none px-2.5 py-1.5 text-xs text-slate-100 disabled:opacity-50"
                />
              </label>

              {evaluation && 'error' in evaluation && (
                <div role="alert" className="text-amber-300">
                  {evaluation.error}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCalibrationReview(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                {canConfirmPreset && (
                  <button
                    type="button"
                    onClick={handleConfirmPresetScale}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-semibold cursor-pointer"
                  >
                    Confirm Proposed Scale
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!canApply}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold cursor-pointer"
                >
                  Apply Scale
                </button>
              </div>
            </form>
          </section>
        );
      })()}

      {/* Drafting dimensions and zoom controls */}
      <div className="absolute bottom-4 right-4 z-20 flex flex-col items-end gap-2">
        {!isElevationWorkspace && Boolean(dimensionStart || recent) && (
          <form className="bg-slate-900 border border-slate-700 rounded p-2 text-xs shadow-xl" onSubmit={e=>{e.preventDefault();if(!dimensionA.trim()&&sitePolyline&&siteSession.canFinishPolyline){finishSitePolyline();return;}commitDimensions()}}>
            <label className="flex items-center gap-2">Dimensions ({state.settings.unitSystem==='metric'?'m':'ft'})
              <input aria-label="Dimensions" className="w-36 bg-slate-800 border rounded p-1" placeholder={(recent?.rectangle??rectangularDraft)?'Width,depth':'Length'} value={dimensionA} disabled={!recent&&!dimensionStart} onFocus={()=>{if(!draftDirection.current&&dimensionToward)draftDirection.current={...dimensionToward};}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setDimensionA('');setDimensionError('');draftDirection.current=null;e.currentTarget.blur();}}} onChange={e=>{setDimensionA(e.target.value);}}/>
              <button type="submit" disabled={!dimensionA} className="bg-sky-700 disabled:opacity-40 rounded px-2 py-1">Apply</button>
            </label>
            {liveValue&&<p aria-label="Live drafting dimensions" className="text-sky-300">{recent?'Placement reference':'Live'}: {liveValue}</p>}
            {nextFoundationLength&&<p aria-label="Next foundation segment dimensions" className="text-amber-300">Next segment: {nextFoundationLength} · click to place</p>}
            <p>{recent?'Type dimensions to correct last placement':dimensionStart?'Type dimensions or click endpoint':'Ready'}</p>
            {dimensionError&&<p role="alert" className="text-amber-300">{dimensionError}</p>}
          </form>
        )}
        <div className="bg-slate-900/90 border border-slate-800 backdrop-blur-md p-1.5 rounded-xl shadow-2xl flex items-center gap-1">
          <button
            onClick={() => handleZoom(1.2)}
            className="p-2 hover:bg-slate-800 text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleZoom(0.83)}
            className="p-2 hover:bg-slate-800 text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            onClick={handleZoomFit}
            className="p-2 hover:bg-slate-800 text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer"
            title="Zoom to Fit"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <div className="w-[1px] h-5 bg-slate-800 mx-1" />
          <div className="px-2 text-[11px] font-mono text-slate-400">
            {Math.round((transform.scale / 24) * 100)}%
          </div>
        </div>
      </div>

      {/* Floating Selected Element Quick Toolbar (Foundation R5.12 & Roof C.1S-B1 only — Floor uses Construction inspector) */}
      {Boolean(foundationEntities || roofEntities) &&
        selection.type !== 'none' &&
        (selection.id || (selection.ids && selection.ids.length > 0)) && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-slate-900/95 border border-sky-500/30 backdrop-blur-md px-4 py-2 rounded-xl shadow-2xl flex items-center gap-3">
          <span className="text-xs font-semibold text-sky-400 uppercase tracking-wider">
            {(selection.type === 'multiple' || (selection.ids?.length ?? 0) > 1)
              ? `Selected: ${selection.ids?.length || 0} Items`
              : selection.type==='foundation'?'Selected foundation component':`Selected: ${selection.type} (${(selection.id ?? selection.ids?.[0])?.slice(0, 8)})`}
          </span>

          {selection.type === 'aperture' && (
            <>
              <button
                onClick={() => {
                  const updated = state.apertures.map((ap) =>
                    ap.id === selection.id
                      ? { ...ap, swingSide: ap.swingSide === 'inward' ? ('outward' as const) : ('inward' as const) }
                      : ap
                  );
                  onChange({ ...state, apertures: updated });
                }}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                title="Flip Inward/Outward Swing"
              >
                <RotateCw className="w-3.5 h-3.5 text-sky-400" />
                Flip Swing
              </button>
              <button
                onClick={() => {
                  const updated = state.apertures.map((ap) =>
                    ap.id === selection.id
                      ? { ...ap, hingeSide: ap.hingeSide === 'right' ? ('left' as const) : ('right' as const) }
                      : ap
                  );
                  onChange({ ...state, apertures: updated });
                }}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                title="Flip Left/Right Hinge"
              >
                <RotateCw className="w-3.5 h-3.5 text-emerald-400" />
                Flip Hinge
              </button>
            </>
          )}

          {selection.type === 'stamp' && (
            <button
              onClick={() => {
                const updated = state.stamps.map((st) =>
                  st.id === selection.id
                    ? { ...st, rotation: ((st.rotation || 0) + 90) % 360 }
                    : st
                );
                onChange({ ...state, stamps: updated });
              }}
              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Rotate 90°
            </button>
          )}

          {selection.type === 'annotation' && (
            <button
              onClick={() => {
                const updated = (state.annotations || []).map((ann) =>
                  ann.id === selection.id
                    ? { ...ann, rotation: ((ann.rotation || 0) + 45) % 360 }
                    : ann
                );
                onChange({ ...state, annotations: updated });
              }}
              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Rotate 45°
            </button>
          )}

          <button
            onClick={onDeleteSelected}
            aria-label={selection.type==='foundation'?'Delete selected construction':undefined}
            className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900/80 border border-red-500/30 text-red-300 text-xs rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      )}
    </div>
  );
};
