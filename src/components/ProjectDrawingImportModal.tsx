import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { v4 as uuidv4 } from 'uuid';
import type { UnderlayImage } from '../types';
import type { ProjectDocument, WorkspaceType } from '../engine/projectDocument';
import {
  EXTERIOR_ENVELOPE_AUTHORITY_LAYERS,
  EXTERIOR_ENVELOPE_LAYER_LABELS,
  buildSuggestedElevationImportAuthorityLayers,
  type ExteriorEnvelopeAuthorityLayer,
  type ExteriorEnvelopeAuthorityPolicy,
  type ExteriorEnvelopeAuthoritySource,
  type ExteriorEnvelopeLayerPolicy,
} from '../engine/models/exteriorEnvelopeAuthority';
import {
  ARCHITECTURAL_SCALE_PRESETS,
  MAX_SESSION_PDF_DOCUMENTS,
  MAX_SESSION_TOTAL_BYTES,
  RESIDENTIAL_WORKSPACE_PRESETS,
  computeAdaptiveBatchBudgets,
  computeCustomScaleFeetPerPaperInch,
  computePdfScaleCalibration,
  formatPdfSheetDimensions,
  getScalePresetById,
  type CustomScaleInput,
  type PdfStorageProfile,
} from '../engine/pdfScaleCalibration';
import {
  type ProjectDrawingTarget,
  isUntouchedStarterWorkspace,
  workspaceHasCommittedGeometry,
} from '../engine/workspaceController';
import { COMMITTED_GEOMETRY_CALIBRATION_WARNING } from '../engine/tapeMeasure';
import type {
  BlueprintPageMetadata,
  BlueprintPdf,
  RenderedBlueprintPage,
} from '../utils/pdfUnderlayImporter';
import {
  buildPhotoUnderlayImage,
  decodePhotoToCanvas,
  encodeCanvasToPhotoUnderlay,
  rectifyPhotoCanvas,
  validatePhotoFile,
} from '../utils/photoUnderlayImporter';
import {
  PhotoPerspectiveRectifyModal,
  type PhotoRectificationResultPayload,
} from './PhotoPerspectiveRectifyModal';

const MAX_PDF_BYTES = 80 * 1024 * 1024;
const PHOTO_ELEVATION_PRESET_ORDER = [
  'Front Elevation',
  'Rear Elevation',
  'Left Elevation',
  'Right Elevation',
  'Exterior Elevations',
] as const;

interface SessionPdfDoc {
  sourceDocumentId: string;
  filename: string;
  fileSize: number;
  numPages: number;
  pdf: BlueprintPdf;
}

interface SessionPhotoDoc {
  photoId: string;
  filename: string;
  fileSize: number;
  originalWidth: number;
  originalHeight: number;
  canvas: HTMLCanvasElement;
  thumbSrc: string;
}

/** Extensible row contract for IMPORT-UX-R1 & ELEV-PHOTO-R1-B. */
export type ImportRowItem =
  | {
      kind: 'pdf_page';
      key: string;
      sourceDocumentId: string;
      pageNumber: number;
      filename: string;
    }
  | {
      kind: 'photo';
      key: string;
      photoId: string;
      filename: string;
    };

interface StagedPhotoAssignment {
  photoId: string;
  targetWorkspaceId: string;
  targetMode: 'existing' | 'create';
  rectification?: PhotoRectificationResultPayload;
}

interface StagedWorkspace {
  id: string;
  name: string;
  type: WorkspaceType;
}

type ScaleSelection =
  | { kind: 'uncalibrated' }
  | { kind: 'preset'; presetId: string }
  | { kind: 'custom'; custom: CustomScaleInput };

interface StagedAssignment {
  targetWorkspaceId: string;
  targetMode: 'existing' | 'create';
  sourceDocumentId: string;
  pageNumber: number;
  edge: number;
  scale: ScaleSelection;
  mixedScaleAdvisory: boolean;
}

export interface ProjectImportCommitSummary {
  assignedCount: number;
  createdCount: number;
  replacedCount: number;
  unverifiedPresetCount: number;
  downsampledCount: number;
  serializedChars: number;
  details: string[];
}

interface Props {
  initialFiles: File[];
  originDocument: ProjectDocument;
  onCommitBatch: (
    targets: ProjectDrawingTarget[],
    originDocument: ProjectDocument,
    exteriorEnvelopeAuthority?: ExteriorEnvelopeAuthorityPolicy
  ) => { serializedChars: number };
  onComplete: (summary: ProjectImportCommitSummary) => void;
  onCancel: () => void;
}

const WORKSPACE_TYPES: readonly WorkspaceType[] = [
  'floor',
  'foundation',
  'roof',
  'elevation',
  'site',
];

const WORKSPACE_TYPE_LABELS: Record<WorkspaceType, string> = {
  floor: 'Floor',
  foundation: 'Foundation',
  roof: 'Roof',
  elevation: 'Elevation',
  site: 'Site',
};

/** Ordered residential preset preferences for smart auto-defaulting (Main Floor before Basement). */
function getOrderedPresetsForType(wsType: WorkspaceType): readonly string[] {
  const base = RESIDENTIAL_WORKSPACE_PRESETS[wsType];
  if (wsType !== 'floor') return base;
  const preferred = ['Main Floor', 'Second Floor', 'Basement', 'Third Floor', 'Loft / Mezzanine', 'Garage'];
  const rest = base.filter((p) => !preferred.includes(p));
  return [...preferred.filter((p) => base.includes(p)), ...rest];
}

const COMMON_SCALE_IDS = new Set([
  'imp_1_8',
  'imp_3_16',
  'imp_1_4',
  'imp_3_8',
  'imp_1_2',
  'met_1_50',
  'met_1_100',
]);

const COMMON_SCALE_PRESETS = ARCHITECTURAL_SCALE_PRESETS.filter((p) =>
  COMMON_SCALE_IDS.has(p.id)
);
const OTHER_SCALE_PRESETS = ARCHITECTURAL_SCALE_PRESETS.filter(
  (p) => !COMMON_SCALE_IDS.has(p.id)
);

interface InlineCustomState {
  pageKey: string;
  sourceDocumentId: string;
  pageNumber: number;
  replaceWorkspaceId?: string;
  wsType: WorkspaceType;
  label: string;
}

export function ProjectDrawingImportModal({
  initialFiles,
  originDocument,
  onCommitBatch,
  onComplete,
  onCancel,
}: Props) {
  const unitSystem = originDocument.settings.unitSystem;
  const sessionTokenRef = useRef(0);
  const docsRef = useRef<Map<string, SessionPdfDoc>>(new Map());
  const photosRef = useRef<Map<string, SessionPhotoDoc>>(new Map());

  const [docs, setDocs] = useState<SessionPdfDoc[]>([]);
  const [photos, setPhotos] = useState<SessionPhotoDoc[]>([]);
  const [photoAssignments, setPhotoAssignments] = useState<StagedPhotoAssignment[]>([]);
  const [rectifyingPhotoId, setRectifyingPhotoId] = useState<string | null>(null);
  const [photoInlineCustom, setPhotoInlineCustom] = useState<{
    photoId: string;
    replaceWorkspaceId?: string;
    label: string;
  } | null>(null);
  const [activeDocId, setActiveDocId] = useState<string>('');
  const [batchIndex, setBatchIndex] = useState(0);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [zoomPreviews, setZoomPreviews] = useState<Record<string, string>>({});
  const [lightboxKey, setLightboxKey] = useState<string | null>(null);
  const [lightboxLoading, setLightboxLoading] = useState(false);
  const [pageMeta, setPageMeta] = useState<Record<string, BlueprintPageMetadata>>({});

  const [stagedWorkspaces, setStagedWorkspaces] = useState<StagedWorkspace[]>([]);
  const [assignments, setAssignments] = useState<StagedAssignment[]>([]);

  // Per-row inline UI state
  const [inlineCustom, setInlineCustom] = useState<InlineCustomState | null>(null);
  const [addingSecondForPage, setAddingSecondForPage] = useState<string | null>(null);
  const [expandedOptions, setExpandedOptions] = useState<Record<string, boolean>>({});

  // Step & status state
  const [step, setStep] = useState<'assign' | 'review'>('assign');
  const [replacementConfirmed, setReplacementConfirmed] = useState(false);
  const existingAuthority = originDocument.exteriorEnvelopeAuthority;
  const [importAuthorityLayers, setImportAuthorityLayers] = useState<
    Partial<Record<ExteriorEnvelopeAuthorityLayer, ExteriorEnvelopeLayerPolicy>>
  >(() =>
    existingAuthority
      ? structuredClone(existingAuthority.layers)
      : buildSuggestedElevationImportAuthorityLayers()
  );
  const showImportAuthoritySetup = useMemo(() => {
    const workspaceTypeById = new Map<string, WorkspaceType>();
    const assignedIds = new Set([
      ...assignments.map((a) => a.targetWorkspaceId),
      ...photoAssignments.map((p) => p.targetWorkspaceId),
    ]);
    const hasCreatedAssignment = stagedWorkspaces.some((sw) => assignedIds.has(sw.id));
    const prunedStarterId =
      isUntouchedStarterWorkspace(originDocument) &&
      hasCreatedAssignment &&
      !assignedIds.has(originDocument.workspaces[0].id)
        ? originDocument.workspaces[0].id
        : null;
    const types = new Set<WorkspaceType>();
    for (const w of originDocument.workspaces) {
      workspaceTypeById.set(w.id, w.type);
      if (w.id !== prunedStarterId) {
        types.add(w.type);
      }
    }
    for (const sw of stagedWorkspaces) {
      workspaceTypeById.set(sw.id, sw.type);
      if (assignedIds.has(sw.id)) types.add(sw.type);
    }
    if (!types.has('floor') || !types.has('elevation')) return false;
    if (!originDocument.exteriorEnvelopeAuthority) return true;
    return (
      photoAssignments.length > 0 ||
      assignments.some((a) => {
        const targetType = workspaceTypeById.get(a.targetWorkspaceId);
        return targetType === 'floor' || targetType === 'elevation';
      })
    );
  }, [
    originDocument,
    stagedWorkspaces,
    assignments,
    photoAssignments,
  ]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [commitProgress, setCommitProgress] = useState('');
  const [error, setError] = useState('');
  const [failedWorkspaceId, setFailedWorkspaceId] = useState<string | null>(null);

  const destroyAllDocs = () => {
    for (const d of docsRef.current.values()) {
      void d.pdf.destroy();
    }
    docsRef.current.clear();
    for (const p of photosRef.current.values()) {
      p.canvas.width = 0;
      p.canvas.height = 0;
    }
    photosRef.current.clear();
  };

  useEffect(() => {
    return () => {
      sessionTokenRef.current++;
      destroyAllDocs();
    };
  }, []);

  useEffect(() => {
    if (!lightboxKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxKey(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxKey]);

  const addPdfFiles = async (files: File[], isInitial = false) => {
    if (!files.length) return;
    setError('');
    setLoadingFiles(true);
    const token = sessionTokenRef.current;

    const currentDocs: SessionPdfDoc[] = Array.from(docsRef.current.values());
    let totalBytes: number = currentDocs.reduce((sum, d) => sum + d.fileSize, 0);
    let docCount = currentDocs.length;

    const errors: string[] = [];
    const added: SessionPdfDoc[] = [];
    const addedPhotos: SessionPhotoDoc[] = [];

    for (const file of files) {
      if (token !== sessionTokenRef.current) break;
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      if (!isPdf) {
        const check = validatePhotoFile(file);
        if (check.ok === false) {
          errors.push(`"${file.name}": ${check.error}`);
          continue;
        }
        if (totalBytes + file.size > MAX_SESSION_TOTAL_BYTES) {
          errors.push(`"${file.name}" would exceed the 200 MB combined session limit.`);
          continue;
        }
        try {
          const decoded = await decodePhotoToCanvas(file);
          if (token !== sessionTokenRef.current) {
            decoded.canvas.width = 0;
            decoded.canvas.height = 0;
            break;
          }
          // Generate lightweight thumbnail data URL
          const thumbCanvas = document.createElement('canvas');
          const thumbScale = Math.min(1, 360 / Math.max(1, decoded.originalWidth, decoded.originalHeight));
          thumbCanvas.width = Math.max(1, Math.round(decoded.originalWidth * thumbScale));
          thumbCanvas.height = Math.max(1, Math.round(decoded.originalHeight * thumbScale));
          const tCtx = thumbCanvas.getContext('2d');
          let thumbSrc = '';
          if (tCtx) {
            tCtx.drawImage(decoded.canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
            thumbSrc = thumbCanvas.toDataURL('image/jpeg', 0.8);
          }
          thumbCanvas.width = 0;
          thumbCanvas.height = 0;

          const entry: SessionPhotoDoc = {
            photoId: uuidv4(),
            filename: file.name,
            fileSize: file.size,
            originalWidth: decoded.originalWidth,
            originalHeight: decoded.originalHeight,
            canvas: decoded.canvas,
            thumbSrc,
          };
          photosRef.current.set(entry.photoId, entry);
          addedPhotos.push(entry);
          totalBytes += file.size;
        } catch (err) {
          errors.push(`"${file.name}": ${err instanceof Error ? err.message : 'Unable to decode photo.'}`);
        }
        continue;
      }
      if (docCount >= MAX_SESSION_PDF_DOCUMENTS) {
        errors.push(`Session limit reached (${MAX_SESSION_PDF_DOCUMENTS} PDF documents max).`);
        break;
      }
      if (file.size > MAX_PDF_BYTES) {
        errors.push(`"${file.name}" exceeds the 80 MB per-file limit.`);
        continue;
      }
      if (totalBytes + file.size > MAX_SESSION_TOTAL_BYTES) {
        errors.push(`"${file.name}" would exceed the 200 MB combined session limit.`);
        continue;
      }
      try {
        const { openBlueprintPdf } = await import('../utils/pdfUnderlayImporter');
        const pdf = await openBlueprintPdf(file);
        if (token !== sessionTokenRef.current) {
          await pdf.destroy();
          break;
        }
        const entry: SessionPdfDoc = {
          sourceDocumentId: uuidv4(),
          filename: file.name,
          fileSize: file.size,
          numPages: pdf.numPages,
          pdf,
        };
        docsRef.current.set(entry.sourceDocumentId, entry);
        added.push(entry);
        docCount++;
        totalBytes += file.size;
      } catch (err) {
        errors.push(`"${file.name}": ${err instanceof Error ? err.message : 'Unable to open PDF.'}`);
      }
    }

    if (token !== sessionTokenRef.current) return;

    if (added.length > 0) {
      const nextDocs = Array.from(docsRef.current.values());
      setDocs(nextDocs);
      if (!activeDocId || isInitial) {
        setActiveDocId(added[0].sourceDocumentId);
        setBatchIndex(0);
      }
      // Streamlined 1-page single-PDF default: pre-stage Page 1 onto the active workspace if it has no assignment yet
      if (isInitial && added.length === 1 && added[0].numPages === 1) {
        const activeWs = originDocument.workspaces.find((w) => w.id === originDocument.activeWorkspaceId);
        if (activeWs) {
          setAssignments([
            {
              targetWorkspaceId: activeWs.id,
              targetMode: 'existing',
              sourceDocumentId: added[0].sourceDocumentId,
              pageNumber: 1,
              edge: 5000,
              scale: { kind: 'uncalibrated' },
              mixedScaleAdvisory: false,
            },
          ]);
        }
      }
    }

    if (addedPhotos.length > 0) {
      setPhotos(Array.from(photosRef.current.values()));
    }

    if (errors.length > 0) {
      setError(errors.join(' '));
    }
    setLoadingFiles(false);
  };

  useEffect(() => {
    void addPdfFiles(initialFiles, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeDoc = useMemo(
    () => docs.find((d) => d.sourceDocumentId === activeDocId) ?? docs[0] ?? null,
    [docs, activeDocId]
  );

  // Distinguish duplicate filenames across documents (PDF-D07)
  const docDisplayNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of docs) counts.set(d.filename, (counts.get(d.filename) ?? 0) + 1);
    const seen = new Map<string, number>();
    const map = new Map<string, string>();
    for (const d of docs) {
      if ((counts.get(d.filename) ?? 0) > 1) {
        const idx = (seen.get(d.filename) ?? 0) + 1;
        seen.set(d.filename, idx);
        map.set(d.sourceDocumentId, `${d.filename} (#${idx})`);
      } else {
        map.set(d.sourceDocumentId, d.filename);
      }
    }
    return map;
  }, [docs]);

  const startPage = batchIndex * 12 + 1;
  const endPage = activeDoc ? Math.min(startPage + 11, activeDoc.numPages) : 0;

  const visibleRows: Array<Extract<ImportRowItem, { kind: 'pdf_page' }>> = useMemo(() => {
    if (!activeDoc) return [];
    const displayName = docDisplayNames.get(activeDoc.sourceDocumentId) || activeDoc.filename;
    return Array.from({ length: endPage - startPage + 1 }, (_, i) => {
      const pageNumber = startPage + i;
      return {
        kind: 'pdf_page' as const,
        key: `${activeDoc.sourceDocumentId}:${pageNumber}`,
        sourceDocumentId: activeDoc.sourceDocumentId,
        pageNumber,
        filename: displayName,
      };
    });
  }, [activeDoc, docDisplayNames, startPage, endPage]);

  // Lazy sequential thumbnail + metadata loading for active document batch
  useEffect(() => {
    if (!activeDoc || committing) return;
    let stopped = false;
    void (async () => {
      const { inspectBlueprintPageMetadata, renderBlueprintPage } = await import('../utils/pdfUnderlayImporter');
      for (let n = startPage; n <= endPage && !stopped; n++) {
        const key = `${activeDoc.sourceDocumentId}:${n}`;
        if (!pageMeta[key]) {
          try {
            const meta = await inspectBlueprintPageMetadata(activeDoc.pdf, n);
            if (!stopped) {
              setPageMeta((prev) => ({ ...prev, [key]: meta }));
            }
          } catch {
            // Non-fatal metadata preview error; full render will surface if page is unreadable
          }
        }
        if (previews[key] === undefined) {
          try {
            const thumb = await renderBlueprintPage(activeDoc.pdf, n, 360, 140_000, () => !stopped);
            if (!stopped) {
              setPreviews((prev) => ({ ...prev, [key]: thumb.src }));
            }
          } catch {
            if (!stopped) {
              setPreviews((prev) => ({ ...prev, [key]: '' }));
            }
          }
        }
      }
    })();
    return () => {
      stopped = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc?.sourceDocumentId, startPage, endPage, committing]);

  const openLightbox = async (docId: string, pageNumber: number) => {
    const key = `${docId}:${pageNumber}`;
    setLightboxKey(key);
    if (zoomPreviews[key]) return;
    const docEntry = docsRef.current.get(docId);
    if (!docEntry) return;
    setLightboxLoading(true);
    try {
      const { renderBlueprintPage } = await import('../utils/pdfUnderlayImporter');
      const hiRes = await renderBlueprintPage(docEntry.pdf, pageNumber, 1400, 450_000);
      setZoomPreviews((prev) => ({ ...prev, [key]: hiRes.src }));
    } catch {
      // Fallback to standard thumbnail in lightbox
    } finally {
      setLightboxLoading(false);
    }
  };

  const allWorkspaces = useMemo(() => {
    const existing = originDocument.workspaces.map((w) => ({
      id: w.id,
      name: w.name,
      type: w.type,
      mode: 'existing' as const,
      hasUnderlay: !!w.geometry.underlay,
      hasGeometry: workspaceHasCommittedGeometry(w),
    }));
    const created = stagedWorkspaces.map((w) => ({
      id: w.id,
      name: w.name,
      type: w.type,
      mode: 'create' as const,
      hasUnderlay: false,
      hasGeometry: false,
    }));
    return [...existing, ...created];
  }, [originDocument.workspaces, stagedWorkspaces]);

  const existingTypeNames = useMemo(
    () => new Set(allWorkspaces.map((w) => `${w.type}::${w.name.trim().toLowerCase()}`)),
    [allWorkspaces]
  );

  // Map workspaceId -> assignment for duplicate-workspace protection
  const assignmentByWorkspaceId = useMemo(() => {
    const map = new Map<string, StagedAssignment>();
    for (const a of assignments) {
      map.set(a.targetWorkspaceId, a);
    }
    return map;
  }, [assignments]);

  const handleRemoveDoc = (sourceDocumentId: string) => {
    const entry = docsRef.current.get(sourceDocumentId);
    if (entry) {
      void entry.pdf.destroy();
      docsRef.current.delete(sourceDocumentId);
    }
    const nextDocs: SessionPdfDoc[] = Array.from(docsRef.current.values());
    setDocs(nextDocs);
    const removedWsIds = new Set(
      assignments
        .filter((a) => a.sourceDocumentId === sourceDocumentId && a.targetMode === 'create')
        .map((a) => a.targetWorkspaceId)
    );
    setAssignments((prev) => prev.filter((a) => a.sourceDocumentId !== sourceDocumentId));
    if (removedWsIds.size > 0) {
      setStagedWorkspaces((prev) => prev.filter((w) => !removedWsIds.has(w.id)));
    }
    if (activeDocId === sourceDocumentId) {
      setActiveDocId(nextDocs[0]?.sourceDocumentId ?? '');
      setBatchIndex(0);
    }
    setError('');
  };

  const handleRemoveAssignment = (workspaceId: string) => {
    setAssignments((prev) => prev.filter((a) => a.targetWorkspaceId !== workspaceId));
    setStagedWorkspaces((prev) => prev.filter((w) => w.id !== workspaceId));
    setReplacementConfirmed(false);
    setFailedWorkspaceId(null);
  };

  const assignPageToTarget = (
    targetWorkspaceId: string,
    targetMode: 'existing' | 'create',
    docId: string,
    pageNum: number,
    replaceWorkspaceId?: string
  ) => {
    setError('');
    setFailedWorkspaceId(null);
    setReplacementConfirmed(false);
    setAssignments((prev) => {
      const prior = replaceWorkspaceId
        ? prev.find((a) => a.targetWorkspaceId === replaceWorkspaceId)
        : undefined;
      const filtered = replaceWorkspaceId
        ? prev.filter((a) => a.targetWorkspaceId !== replaceWorkspaceId)
        : prev;
      const existingIdx = filtered.findIndex((a) => a.targetWorkspaceId === targetWorkspaceId);
      const nextEntry: StagedAssignment = {
        targetWorkspaceId,
        targetMode,
        sourceDocumentId: docId,
        pageNumber: pageNum,
        edge: prior?.edge ?? (existingIdx >= 0 ? filtered[existingIdx].edge : 5000),
        scale: prior?.scale ?? (existingIdx >= 0 ? filtered[existingIdx].scale : { kind: 'uncalibrated' }),
        mixedScaleAdvisory:
          prior?.mixedScaleAdvisory ??
          (existingIdx >= 0 ? filtered[existingIdx].mixedScaleAdvisory : false),
      };
      if (existingIdx >= 0) {
        const copy = [...filtered];
        copy[existingIdx] = nextEntry;
        return copy;
      }
      return [...filtered, nextEntry];
    });
    if (replaceWorkspaceId && replaceWorkspaceId !== targetWorkspaceId) {
      setStagedWorkspaces((prev) => prev.filter((w) => w.id !== replaceWorkspaceId));
    }
  };

  /**
   * Dropdown 1 (Workspace Type) handler with smart auto-default:
   * - 'skip': removes assignment & cleans up any staged workspace created for it.
   * - WorkspaceType: picks first unassigned existing workspace of that type, else
   *   first unused residential preset for that type, else opens inline custom-name input.
   */
  const handleRowTypeChange = (
    docId: string,
    pageNumber: number,
    value: string,
    replaceWorkspaceId?: string
  ) => {
    const pageKey = `${docId}:${pageNumber}`;
    setError('');
    if (!value || value === 'skip') {
      if (replaceWorkspaceId) {
        handleRemoveAssignment(replaceWorkspaceId);
      }
      setAddingSecondForPage(null);
      if (inlineCustom?.pageKey === pageKey && inlineCustom.replaceWorkspaceId === replaceWorkspaceId) {
        setInlineCustom(null);
      }
      return;
    }

    const wsType = value as WorkspaceType;
    // If replacing an existing assignment that already has the same type, keep it
    if (replaceWorkspaceId) {
      const currentWs = allWorkspaces.find((w) => w.id === replaceWorkspaceId);
      if (currentWs && currentWs.type === wsType) {
        if (inlineCustom?.pageKey === pageKey) setInlineCustom(null);
        return;
      }
    }

    // 1. Prefer first unassigned existing workspace of this type
    const availableExisting = originDocument.workspaces.find((w) => {
      if (w.type !== wsType) return false;
      const claim = assignmentByWorkspaceId.get(w.id);
      return !claim || claim.targetWorkspaceId === replaceWorkspaceId;
    });
    if (availableExisting) {
      assignPageToTarget(availableExisting.id, 'existing', docId, pageNumber, replaceWorkspaceId);
      setAddingSecondForPage(null);
      if (inlineCustom?.pageKey === pageKey) setInlineCustom(null);
      return;
    }

    // 2. Otherwise pick first unused residential preset for this type
    // Exclude any staged workspace being replaced so switching away & back doesn't falsely collide
    const activeTypeNames = new Set(
      allWorkspaces
        .filter((w) => w.id !== replaceWorkspaceId)
        .map((w) => `${w.type}::${w.name.trim().toLowerCase()}`)
    );
    const availablePreset = getOrderedPresetsForType(wsType).find(
      (presetName) => !activeTypeNames.has(`${wsType}::${presetName.toLowerCase()}`)
    );
    if (availablePreset) {
      const newId = uuidv4();
      setStagedWorkspaces((prev) => [
        ...prev.filter((w) => w.id !== replaceWorkspaceId),
        { id: newId, name: availablePreset, type: wsType },
      ]);
      assignPageToTarget(newId, 'create', docId, pageNumber, replaceWorkspaceId);
      setAddingSecondForPage(null);
      if (inlineCustom?.pageKey === pageKey) setInlineCustom(null);
      return;
    }

    // 3. Fallback: all existing workspaces & presets of this type are taken -> open inline custom input
    setInlineCustom({
      pageKey,
      sourceDocumentId: docId,
      pageNumber,
      replaceWorkspaceId,
      wsType,
      label: '',
    });
    setAddingSecondForPage(null);
  };

  /**
   * Dropdown 2 (Workspace Name / Target) handler, scoped to the already-chosen WorkspaceType.
   */
  const handleRowTargetChange = (
    docId: string,
    pageNumber: number,
    wsType: WorkspaceType,
    value: string,
    replaceWorkspaceId: string
  ) => {
    const pageKey = `${docId}:${pageNumber}`;
    setError('');
    if (value === 'custom') {
      setInlineCustom({
        pageKey,
        sourceDocumentId: docId,
        pageNumber,
        replaceWorkspaceId,
        wsType,
        label: '',
      });
      return;
    }

    if (value.startsWith('existing:')) {
      const wsId = value.slice('existing:'.length);
      if (wsId === replaceWorkspaceId) {
        if (inlineCustom?.pageKey === pageKey) setInlineCustom(null);
        return;
      }
      const ws = allWorkspaces.find((w) => w.id === wsId);
      if (ws) {
        assignPageToTarget(ws.id, ws.mode, docId, pageNumber, replaceWorkspaceId);
      }
      if (inlineCustom?.pageKey === pageKey) setInlineCustom(null);
      return;
    }

    if (value.startsWith('preset:')) {
      const presetName = value.slice('preset:'.length);
      const newId = uuidv4();
      setStagedWorkspaces((prev) => [
        ...prev.filter((w) => w.id !== replaceWorkspaceId),
        { id: newId, name: presetName, type: wsType },
      ]);
      assignPageToTarget(newId, 'create', docId, pageNumber, replaceWorkspaceId);
      if (inlineCustom?.pageKey === pageKey) setInlineCustom(null);
    }
  };

  const handleConfirmInlineCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineCustom) return;
    const trimmed = inlineCustom.label.trim();
    if (!trimmed) {
      setError('Enter a workspace label.');
      return;
    }
    const key = `${inlineCustom.wsType}::${trimmed.toLowerCase()}`;
    const duplicate = allWorkspaces.some(
      (w) =>
        w.id !== inlineCustom.replaceWorkspaceId &&
        `${w.type}::${w.name.trim().toLowerCase()}` === key
    );
    if (duplicate) {
      setError(
        `A ${WORKSPACE_TYPE_LABELS[inlineCustom.wsType]} workspace named "${trimmed}" already exists. Select it from Existing Workspaces or choose a distinct name.`
      );
      return;
    }
    const newId = uuidv4();
    setStagedWorkspaces((prev) => [
      ...prev.filter((w) => w.id !== inlineCustom.replaceWorkspaceId),
      { id: newId, name: trimmed, type: inlineCustom.wsType },
    ]);
    assignPageToTarget(
      newId,
      'create',
      inlineCustom.sourceDocumentId,
      inlineCustom.pageNumber,
      inlineCustom.replaceWorkspaceId
    );
    setInlineCustom(null);
    setError('');
  };

  const updateAssignment = (
    workspaceId: string,
    updater: (prev: StagedAssignment) => StagedAssignment
  ) => {
    setAssignments((prev) =>
      prev.map((a) => (a.targetWorkspaceId === workspaceId ? updater(a) : a))
    );
    setFailedWorkspaceId(null);
  };

  const totalAssignedCount = assignments.length + photoAssignments.length;

  const photoClaimByWorkspaceId = useMemo(() => {
    const map = new Map<string, StagedPhotoAssignment>();
    for (const pa of photoAssignments) {
      map.set(pa.targetWorkspaceId, pa);
    }
    return map;
  }, [photoAssignments]);

  const handleRemovePhoto = (photoId: string) => {
    const entry = photosRef.current.get(photoId);
    if (entry) {
      entry.canvas.width = 0;
      entry.canvas.height = 0;
      photosRef.current.delete(photoId);
    }
    setPhotos(Array.from(photosRef.current.values()));
    const existing = photoAssignments.find((p) => p.photoId === photoId);
    setPhotoAssignments((prev) => prev.filter((p) => p.photoId !== photoId));
    if (existing?.targetMode === 'create') {
      setStagedWorkspaces((prev) => prev.filter((w) => w.id !== existing.targetWorkspaceId));
    }
    if (photoInlineCustom?.photoId === photoId) setPhotoInlineCustom(null);
    setReplacementConfirmed(false);
  };

  const assignPhotoToElevation = (
    photoId: string,
    targetWorkspaceId: string,
    targetMode: 'existing' | 'create',
    replaceWorkspaceId?: string
  ) => {
    setError('');
    setFailedWorkspaceId(null);
    setReplacementConfirmed(false);
    setPhotoAssignments((prev) => {
      const prior = prev.find((p) => p.photoId === photoId);
      const filtered = prev.filter((p) => p.photoId !== photoId);
      return [
        ...filtered,
        {
          photoId,
          targetWorkspaceId,
          targetMode,
          rectification: prior?.rectification,
        },
      ];
    });
    if (replaceWorkspaceId && replaceWorkspaceId !== targetWorkspaceId) {
      setStagedWorkspaces((prev) => prev.filter((w) => w.id !== replaceWorkspaceId));
    }
  };

  const handlePhotoTypeChange = (photoId: string, value: string, replaceWorkspaceId?: string) => {
    setError('');
    if (!value || value === 'skip') {
      setPhotoAssignments((prev) => prev.filter((p) => p.photoId !== photoId));
      if (replaceWorkspaceId) {
        setStagedWorkspaces((prev) => prev.filter((w) => w.id !== replaceWorkspaceId));
      }
      if (photoInlineCustom?.photoId === photoId) setPhotoInlineCustom(null);
      setReplacementConfirmed(false);
      return;
    }

    // Photo targets are strictly restricted to Elevation workspaces
    if (replaceWorkspaceId) return;

    // 1. Prefer first unassigned existing Elevation workspace
    const availExisting = originDocument.workspaces.find((w) => {
      if (w.type !== 'elevation') return false;
      return !assignmentByWorkspaceId.has(w.id) && !photoClaimByWorkspaceId.has(w.id);
    });
    if (availExisting) {
      assignPhotoToElevation(photoId, availExisting.id, 'existing');
      if (photoInlineCustom?.photoId === photoId) setPhotoInlineCustom(null);
      return;
    }

    // 2. Otherwise pick first unused directional Elevation preset
    const availPreset = PHOTO_ELEVATION_PRESET_ORDER.find(
      (name) => !existingTypeNames.has(`elevation::${name.toLowerCase()}`)
    );
    if (availPreset) {
      const newId = uuidv4();
      setStagedWorkspaces((prev) => [...prev, { id: newId, name: availPreset, type: 'elevation' }]);
      assignPhotoToElevation(photoId, newId, 'create');
      if (photoInlineCustom?.photoId === photoId) setPhotoInlineCustom(null);
      return;
    }

    // 3. Fallback to inline custom Elevation name
    setPhotoInlineCustom({ photoId, label: '' });
  };

  const handlePhotoTargetChange = (
    photoId: string,
    value: string,
    replaceWorkspaceId: string
  ) => {
    setError('');
    if (value === 'custom') {
      setPhotoInlineCustom({ photoId, replaceWorkspaceId, label: '' });
      return;
    }
    if (value.startsWith('existing:')) {
      const wsId = value.slice('existing:'.length);
      if (wsId === replaceWorkspaceId) {
        if (photoInlineCustom?.photoId === photoId) setPhotoInlineCustom(null);
        return;
      }
      const ws = allWorkspaces.find((w) => w.id === wsId && w.type === 'elevation');
      if (ws) {
        assignPhotoToElevation(photoId, ws.id, ws.mode, replaceWorkspaceId);
      }
      if (photoInlineCustom?.photoId === photoId) setPhotoInlineCustom(null);
      return;
    }
    if (value.startsWith('preset:')) {
      const presetName = value.slice('preset:'.length);
      const newId = uuidv4();
      setStagedWorkspaces((prev) => [
        ...prev.filter((w) => w.id !== replaceWorkspaceId),
        { id: newId, name: presetName, type: 'elevation' },
      ]);
      assignPhotoToElevation(photoId, newId, 'create', replaceWorkspaceId);
      if (photoInlineCustom?.photoId === photoId) setPhotoInlineCustom(null);
    }
  };

  const handleConfirmPhotoInlineCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoInlineCustom) return;
    const trimmed = photoInlineCustom.label.trim();
    if (!trimmed) {
      setError('Enter an Elevation workspace label.');
      return;
    }
    const key = `elevation::${trimmed.toLowerCase()}`;
    const duplicate = allWorkspaces.some(
      (w) =>
        w.id !== photoInlineCustom.replaceWorkspaceId &&
        `${w.type}::${w.name.trim().toLowerCase()}` === key
    );
    if (duplicate) {
      setError(
        `An Elevation workspace named "${trimmed}" already exists. Choose a distinct name.`
      );
      return;
    }
    const newId = uuidv4();
    setStagedWorkspaces((prev) => [
      ...prev.filter((w) => w.id !== photoInlineCustom.replaceWorkspaceId),
      { id: newId, name: trimmed, type: 'elevation' },
    ]);
    assignPhotoToElevation(
      photoInlineCustom.photoId,
      newId,
      'create',
      photoInlineCustom.replaceWorkspaceId
    );
    setPhotoInlineCustom(null);
    setError('');
  };

  const replacedWorkspaces = useMemo(() => {
    const allIds = [
      ...assignments.map((a) => a.targetWorkspaceId),
      ...photoAssignments.map((p) => p.targetWorkspaceId),
    ];
    return allIds
      .map((id) => originDocument.workspaces.find((w) => w.id === id))
      .filter((w): w is NonNullable<typeof w> => !!w && !!w.geometry.underlay);
  }, [assignments, photoAssignments, originDocument.workspaces]);

  const replacedWorkspaceIdSet = useMemo(
    () => new Set(replacedWorkspaces.map((w) => w.id)),
    [replacedWorkspaces]
  );

  const [storageProfile, setStorageProfile] = useState<PdfStorageProfile>('balanced');

  const budgetPlan = useMemo(
    () =>
      computeAdaptiveBatchBudgets(
        originDocument,
        replacedWorkspaceIdSet,
        totalAssignedCount,
        storageProfile
      ),
    [originDocument, replacedWorkspaceIdSet, totalAssignedCount, storageProfile]
  );

  const handleCancel = () => {
    sessionTokenRef.current++;
    destroyAllDocs();
    onCancel();
  };

  const handleCommit = async () => {
    if (!totalAssignedCount) {
      setError('Assign at least one drawing page or site photo to a workspace before importing.');
      return;
    }
    if (!budgetPlan.ok) {
      setError(budgetPlan.error || 'Project storage budget exceeded.');
      return;
    }
    if (replacedWorkspaces.length > 0 && !replacementConfirmed) {
      setError('Confirm underlay replacement before proceeding.');
      return;
    }

    // Validate custom scale inputs before rendering
    for (const a of assignments) {
      if (a.scale.kind === 'custom') {
        const res = computeCustomScaleFeetPerPaperInch(a.scale.custom);
        if ('error' in res) {
          setFailedWorkspaceId(a.targetWorkspaceId);
          setError(res.error);
          setStep('assign');
          return;
        }
      }
    }

    setCommitting(true);
    setError('');
    setFailedWorkspaceId(null);
    const token = ++sessionTokenRef.current;

    try {
      const { renderBlueprintPage } = await import('../utils/pdfUnderlayImporter');
      const renderCache = new Map<string, RenderedBlueprintPage>();
      const targets: ProjectDrawingTarget[] = [];
      const details: string[] = [];
      let unverifiedPresetCount = 0;
      let downsampledCount = 0;

      for (let i = 0; i < assignments.length; i++) {
        if (token !== sessionTokenRef.current) return;
        const a = assignments[i];
        const ws = allWorkspaces.find((w) => w.id === a.targetWorkspaceId);
        const docEntry = docsRef.current.get(a.sourceDocumentId);
        if (!ws || !docEntry) {
          throw new Error('Selected source document or target workspace is no longer available.');
        }

        const cacheKey = `${a.sourceDocumentId}:${a.pageNumber}:${a.edge}:${budgetPlan.perUnderlayBudget}`;
        let rendered = renderCache.get(cacheKey);
        if (!rendered) {
          setCommitProgress(
            `Rendering ${docEntry.filename} · Page ${a.pageNumber} (${i + 1} of ${assignments.length})…`
          );
          try {
            rendered = await renderBlueprintPage(
              docEntry.pdf,
              a.pageNumber,
              a.edge,
              budgetPlan.perUnderlayBudget,
              () => token === sessionTokenRef.current
            );
          } catch (err) {
            setFailedWorkspaceId(a.targetWorkspaceId);
            throw new Error(
              `${docEntry.filename} Page ${a.pageNumber} (${ws.name}): ${
                err instanceof Error ? err.message : 'Unable to render page.'
              }`
            );
          }
          if (token !== sessionTokenRef.current) return;
          renderCache.set(cacheKey, rendered);
        }

        if (rendered.downsampleRatio < 0.999) {
          downsampledCount++;
        }

        let feetPerPixel = 50 / rendered.width;
        let calibration: NonNullable<UnderlayImage['calibration']> = {
          status: 'uncalibrated',
          method: 'none',
          ...(a.mixedScaleAdvisory ? { mixedScaleAdvisory: true } : {}),
        };

        if (a.scale.kind === 'preset') {
          const preset = getScalePresetById(a.scale.presetId);
          if (!preset) throw new Error(`Unknown scale preset for "${ws.name}".`);
          const calc = computePdfScaleCalibration({
            pageWidthPoints: rendered.pageWidthPoints,
            pageHeightPoints: rendered.pageHeightPoints,
            rasterWidth: rendered.width,
            rasterHeight: rendered.height,
            worldFeetPerPaperInch: preset.worldFeetPerPaperInch,
            renderScale: rendered.renderScale,
            downsampleRatio: rendered.downsampleRatio,
          });
          if ('error' in calc) {
            setFailedWorkspaceId(a.targetWorkspaceId);
            throw new Error(`${ws.name}: ${calc.error}`);
          }
          feetPerPixel = calc.feetPerPixel;
          unverifiedPresetCount++;
          calibration = {
            status: 'preset_unverified',
            method: 'preset',
            presetId: preset.id,
            scaleLabel: preset.label,
            worldFeetPerPaperInch: preset.worldFeetPerPaperInch,
            ...(a.mixedScaleAdvisory ? { mixedScaleAdvisory: true } : {}),
          };
        } else if (a.scale.kind === 'custom') {
          const customRes = computeCustomScaleFeetPerPaperInch(a.scale.custom);
          if ('error' in customRes) {
            setFailedWorkspaceId(a.targetWorkspaceId);
            throw new Error(`${ws.name}: ${customRes.error}`);
          }
          const calc = computePdfScaleCalibration({
            pageWidthPoints: rendered.pageWidthPoints,
            pageHeightPoints: rendered.pageHeightPoints,
            rasterWidth: rendered.width,
            rasterHeight: rendered.height,
            worldFeetPerPaperInch: customRes.worldFeetPerPaperInch,
            renderScale: rendered.renderScale,
            downsampleRatio: rendered.downsampleRatio,
          });
          if ('error' in calc) {
            setFailedWorkspaceId(a.targetWorkspaceId);
            throw new Error(`${ws.name}: ${calc.error}`);
          }
          feetPerPixel = calc.feetPerPixel;
          unverifiedPresetCount++;
          calibration = {
            status: 'preset_unverified',
            method: 'custom_scale',
            scaleLabel: customRes.scaleLabel,
            worldFeetPerPaperInch: customRes.worldFeetPerPaperInch,
            ...(a.mixedScaleAdvisory ? { mixedScaleAdvisory: true } : {}),
          };
        }

        const underlay: UnderlayImage = {
          src: rendered.src,
          worldX: 0,
          worldY: 0,
          feetPerPixel,
          opacity: 0.5,
          isVisible: true,
          isLocked: true,
          pdfSource: {
            filename: docEntry.filename,
            sourceDocumentId: docEntry.sourceDocumentId,
            page: a.pageNumber,
            width: rendered.width,
            height: rendered.height,
            pageWidthPoints: rendered.pageWidthPoints,
            pageHeightPoints: rendered.pageHeightPoints,
            rotation: rendered.rotation,
            userUnit: rendered.userUnit,
            renderScale: rendered.renderScale,
            downsampleRatio: rendered.downsampleRatio,
            pdfTransform: rendered.pdfTransform,
          },
          calibration,
        };

        if (a.targetMode === 'existing') {
          const existingWs = originDocument.workspaces.find((w) => w.id === a.targetWorkspaceId);
          targets.push({
            mode: 'existing',
            workspaceId: a.targetWorkspaceId,
            expectedExistingUnderlaySrc: existingWs?.geometry.underlay?.src,
            expectedExistingFeetPerPixel: existingWs?.geometry.underlay?.feetPerPixel,
            replacementApproved: replacementConfirmed,
            underlay,
          });
        } else {
          targets.push({
            mode: 'create',
            workspaceId: ws.id,
            name: ws.name,
            type: ws.type,
            underlay,
          });
        }

        details.push(
          `${ws.name}: ${docEntry.filename} p.${a.pageNumber} (${rendered.width}×${rendered.height} px)`
        );
      }

      // Process assigned Elevation site photos into the same atomic batch
      for (let i = 0; i < photoAssignments.length; i++) {
        if (token !== sessionTokenRef.current) return;
        const pa = photoAssignments[i];
        const ws = allWorkspaces.find((w) => w.id === pa.targetWorkspaceId);
        const photoEntry = photosRef.current.get(pa.photoId);
        if (!ws || !photoEntry) {
          throw new Error('Selected site photo or target Elevation workspace is no longer available.');
        }
        setCommitProgress(
          `Encoding site photo ${photoEntry.filename} (${i + 1} of ${photoAssignments.length})…`
        );
        let workingCanvas = photoEntry.canvas;
        let rectifiedCanvas: HTMLCanvasElement | null = null;
        try {
          if (pa.rectification?.mode === 'rectified' && pa.rectification.rectification) {
            const r = pa.rectification.rectification;
            rectifiedCanvas = rectifyPhotoCanvas(
              photoEntry.canvas,
              r.projection.inverseHomography,
              r.projection.dstWidth,
              r.projection.dstHeight,
              r.cropRect
            );
            workingCanvas = rectifiedCanvas;
          }
          const encoded = await encodeCanvasToPhotoUnderlay(
            workingCanvas,
            budgetPlan.perUnderlayBudget,
            () => token === sessionTokenRef.current
          );
          if (token !== sessionTokenRef.current) return;
          if (encoded.downsampleRatio < 0.999) {
            downsampledCount++;
          }
          const isRectified =
            pa.rectification?.mode === 'rectified' && Boolean(pa.rectification.rectification);
          if (isRectified) {
            unverifiedPresetCount++;
          }
          const underlay = buildPhotoUnderlayImage({
            filename: photoEntry.filename,
            originalWidth: photoEntry.originalWidth,
            originalHeight: photoEntry.originalHeight,
            encoded,
            rectification:
              isRectified && pa.rectification?.rectification
                ? {
                    feetPerPixelBeforeDownsample:
                      pa.rectification.rectification.projection.feetPerPixel,
                    metadata: {
                      referenceWidthFeet: pa.rectification.rectification.referenceWidthFeet,
                      referenceHeightFeet: pa.rectification.rectification.referenceHeightFeet,
                      referencePresetLabel: pa.rectification.rectification.referencePresetLabel,
                      cropped: pa.rectification.rectification.cropped,
                    },
                  }
                : undefined,
          });
          if (pa.targetMode === 'existing') {
            const existingWs = originDocument.workspaces.find((w) => w.id === pa.targetWorkspaceId);
            targets.push({
              mode: 'existing',
              workspaceId: pa.targetWorkspaceId,
              expectedExistingUnderlaySrc: existingWs?.geometry.underlay?.src,
              expectedExistingFeetPerPixel: existingWs?.geometry.underlay?.feetPerPixel,
              replacementApproved: replacementConfirmed,
              underlay,
            });
          } else {
            targets.push({
              mode: 'create',
              workspaceId: ws.id,
              name: ws.name,
              type: 'elevation',
              underlay,
            });
          }
          details.push(
            `${ws.name}: ${photoEntry.filename} (${encoded.width}×${encoded.height} px, ${
              isRectified ? 'Rectified' : 'Flat'
            })`
          );
        } finally {
          if (rectifiedCanvas) {
            rectifiedCanvas.width = 0;
            rectifiedCanvas.height = 0;
          }
        }
      }

      if (token !== sessionTokenRef.current) return;
      let nextAuthorityPolicy: ExteriorEnvelopeAuthorityPolicy | undefined;
      if (showImportAuthoritySetup) {
        const cleanedLayers: Partial<
          Record<ExteriorEnvelopeAuthorityLayer, ExteriorEnvelopeLayerPolicy>
        > = {};
        for (const layer of EXTERIOR_ENVELOPE_AUTHORITY_LAYERS) {
          const entry = importAuthorityLayers[layer];
          if (!entry) continue;
          if (entry.source === 'excluded') {
            const trimmed = (entry.exclusionReason ?? '').trim();
            if (!trimmed) {
              throw new Error(
                `Provide an exclusion reason for ${EXTERIOR_ENVELOPE_LAYER_LABELS[layer]}.`
              );
            }
            cleanedLayers[layer] = { source: 'excluded', exclusionReason: trimmed };
          } else {
            cleanedLayers[layer] = { source: entry.source };
          }
        }
        nextAuthorityPolicy = {
          mode: 'explicit',
          layers: cleanedLayers,
          ...(existingAuthority?.note ? { note: existingAuthority.note } : {}),
        };
      }
      setCommitProgress('Validating complete project document and storage budget…');
      const result = onCommitBatch(targets, originDocument, nextAuthorityPolicy);

      destroyAllDocs();
      onComplete({
        assignedCount: targets.length,
        createdCount: targets.filter((t) => t.mode === 'create').length,
        replacedCount: replacedWorkspaces.length,
        unverifiedPresetCount,
        downsampledCount,
        serializedChars: result.serializedChars,
        details,
      });
    } catch (err) {
      if (token === sessionTokenRef.current) {
        setError(err instanceof Error ? err.message : 'Unable to complete drawing import.');
      }
    } finally {
      if (token === sessionTokenRef.current) {
        setCommitting(false);
        setCommitProgress('');
      }
    }
  };

  const assignmentsForPage = (docId: string, pageNum: number) =>
    assignments.filter((a) => a.sourceDocumentId === docId && a.pageNumber === pageNum);

  /** Renders options for Dropdown 2 (Workspace Name / Target), strictly scoped to `wsType`. */
  const renderScopedTargetOptions = (wsType: WorkspaceType, currentWorkspaceId: string) => {
    const existingOfType = allWorkspaces.filter((w) => w.type === wsType);
    const availablePresets = getOrderedPresetsForType(wsType).filter(
      (presetName) => !existingTypeNames.has(`${wsType}::${presetName.toLowerCase()}`)
    );

    return (
      <>
        {existingOfType.length > 0 && (
          <optgroup label={`Existing ${WORKSPACE_TYPE_LABELS[wsType]} Workspaces`}>
            {existingOfType.map((w) => {
              const existingClaim = assignmentByWorkspaceId.get(w.id);
              const isClaimedElsewhere =
                !!existingClaim && existingClaim.targetWorkspaceId !== currentWorkspaceId;
              return (
                <option
                  key={w.id}
                  value={`existing:${w.id}`}
                  disabled={isClaimedElsewhere}
                >
                  {w.name}
                  {isClaimedElsewhere
                    ? ` (Assigned to Page ${existingClaim.pageNumber})`
                    : w.mode === 'create'
                    ? ' (New)'
                    : w.hasUnderlay
                    ? ' (Replaces underlay)'
                    : ''}
                </option>
              );
            })}
          </optgroup>
        )}
        {availablePresets.length > 0 && (
          <optgroup label={`${WORKSPACE_TYPE_LABELS[wsType]} Presets`}>
            {availablePresets.map((presetName) => (
              <option key={presetName} value={`preset:${presetName}`}>
                + {presetName}
              </option>
            ))}
          </optgroup>
        )}
        <option value="custom">+ Custom name…</option>
      </>
    );
  };

  const renderScaleSelect = (a: StagedAssignment, wsName: string) => {
    const scaleValue =
      a.scale.kind === 'uncalibrated'
        ? 'uncalibrated'
        : a.scale.kind === 'preset'
        ? `preset:${a.scale.presetId}`
        : 'custom';

    return (
      <div className="space-y-1.5">
        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-slate-300 block">
            Architectural scale
          </span>
          <select
            aria-label={`Scale preset for ${wsName}`}
            disabled={committing}
            value={scaleValue}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'uncalibrated') {
                updateAssignment(a.targetWorkspaceId, (prev) => ({
                  ...prev,
                  scale: { kind: 'uncalibrated' },
                }));
              } else if (val === 'custom') {
                updateAssignment(a.targetWorkspaceId, (prev) => ({
                  ...prev,
                  scale: { kind: 'custom', custom: { mode: 'ratio', denominator: 48 } },
                }));
              } else if (val.startsWith('preset:')) {
                updateAssignment(a.targetWorkspaceId, (prev) => ({
                  ...prev,
                  scale: { kind: 'preset', presetId: val.slice('preset:'.length) },
                }));
              }
            }}
            className="w-full bg-slate-900 border border-slate-700 hover:border-slate-500 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
          >
            <option value="uncalibrated">Manual calibration</option>
            <optgroup label="Common Residential Scales">
              {COMMON_SCALE_PRESETS.map((p) => (
                <option key={p.id} value={`preset:${p.id}`}>
                  {p.label}
                  {p.category !== 'metric_architectural' ? ` (${p.ratioLabel})` : ''}
                </option>
              ))}
            </optgroup>
            <option value="custom">Custom scale…</option>
            <optgroup label="More Architectural, Metric &amp; Site Scales">
              {OTHER_SCALE_PRESETS.map((p) => (
                <option key={p.id} value={`preset:${p.id}`}>
                  {p.label}
                  {p.category !== 'metric_architectural' ? ` (${p.ratioLabel})` : ''}
                </option>
              ))}
            </optgroup>
          </select>
        </label>

        {a.scale.kind === 'custom' && (
          <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Custom scale mode"
                value={a.scale.custom.mode}
                onChange={(e) => {
                  const m = e.target.value as CustomScaleInput['mode'];
                  const nextCustom: CustomScaleInput =
                    m === 'ratio'
                      ? { mode: 'ratio', denominator: 48 }
                      : m === 'imperial'
                      ? { mode: 'imperial', paperInches: 0.25, worldFeet: 1 }
                      : { mode: 'metric', paperMm: 10, worldMeters: 1 };
                  updateAssignment(a.targetWorkspaceId, (prev) => ({
                    ...prev,
                    scale: { kind: 'custom', custom: nextCustom },
                  }));
                }}
                className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
              >
                <option value="ratio">Ratio (1 : N)</option>
                <option value="imperial">Imperial (in = ft)</option>
                <option value="metric">Metric (mm = m)</option>
              </select>
              {a.scale.custom.mode === 'ratio' && (
                <label className="flex items-center gap-1 text-xs text-slate-200">
                  1 :
                  <input
                    type="number"
                    min="0.1"
                    step="any"
                    value={a.scale.custom.denominator}
                    onChange={(e) =>
                      updateAssignment(a.targetWorkspaceId, (prev) => ({
                        ...prev,
                        scale: {
                          kind: 'custom',
                          custom: { mode: 'ratio', denominator: Number(e.target.value) },
                        },
                      }))
                    }
                    className="w-20 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-xs text-white"
                  />
                </label>
              )}
              {a.scale.custom.mode === 'imperial' && (
                <div className="flex items-center gap-1 text-xs text-slate-200">
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    aria-label="Sheet inches"
                    value={a.scale.custom.paperInches}
                    onChange={(e) =>
                      updateAssignment(a.targetWorkspaceId, (prev) => ({
                        ...prev,
                        scale: {
                          kind: 'custom',
                          custom: {
                            mode: 'imperial',
                            paperInches: Number(e.target.value),
                            worldFeet:
                              prev.scale.kind === 'custom' &&
                              prev.scale.custom.mode === 'imperial'
                                ? prev.scale.custom.worldFeet
                                : 1,
                          },
                        },
                      }))
                    }
                    className="w-16 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-xs text-white"
                  />
                  <span>in =</span>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    aria-label="World feet"
                    value={a.scale.custom.worldFeet}
                    onChange={(e) =>
                      updateAssignment(a.targetWorkspaceId, (prev) => ({
                        ...prev,
                        scale: {
                          kind: 'custom',
                          custom: {
                            mode: 'imperial',
                            paperInches:
                              prev.scale.kind === 'custom' &&
                              prev.scale.custom.mode === 'imperial'
                                ? prev.scale.custom.paperInches
                                : 0.25,
                            worldFeet: Number(e.target.value),
                          },
                        },
                      }))
                    }
                    className="w-16 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-xs text-white"
                  />
                  <span>ft</span>
                </div>
              )}
              {a.scale.custom.mode === 'metric' && (
                <div className="flex items-center gap-1 text-xs text-slate-200">
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    aria-label="Sheet millimetres"
                    value={a.scale.custom.paperMm}
                    onChange={(e) =>
                      updateAssignment(a.targetWorkspaceId, (prev) => ({
                        ...prev,
                        scale: {
                          kind: 'custom',
                          custom: {
                            mode: 'metric',
                            paperMm: Number(e.target.value),
                            worldMeters:
                              prev.scale.kind === 'custom' &&
                              prev.scale.custom.mode === 'metric'
                                ? prev.scale.custom.worldMeters
                                : 1,
                          },
                        },
                      }))
                    }
                    className="w-16 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-xs text-white"
                  />
                  <span>mm =</span>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    aria-label="World metres"
                    value={a.scale.custom.worldMeters}
                    onChange={(e) =>
                      updateAssignment(a.targetWorkspaceId, (prev) => ({
                        ...prev,
                        scale: {
                          kind: 'custom',
                          custom: {
                            mode: 'metric',
                            paperMm:
                              prev.scale.kind === 'custom' &&
                              prev.scale.custom.mode === 'metric'
                                ? prev.scale.custom.paperMm
                                : 10,
                            worldMeters: Number(e.target.value),
                          },
                        },
                      }))
                    }
                    className="w-16 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-xs text-white"
                  />
                  <span>m</span>
                </div>
              )}
            </div>
          </div>
        )}

        <p className="text-[11px] text-slate-400">
          {a.scale.kind === 'uncalibrated'
            ? 'Calibrate with Tape Measure after import'
            : 'Calibration verification required'}
        </p>
      </div>
    );
  };

  const lightboxInfo = useMemo(() => {
    if (!lightboxKey) return null;
    const sep = lightboxKey.lastIndexOf(':');
    const docId = lightboxKey.slice(0, sep);
    const pageNum = Number(lightboxKey.slice(sep + 1));
    const docEntry = docs.find((d) => d.sourceDocumentId === docId);
    const src = zoomPreviews[lightboxKey] || previews[lightboxKey] || '';
    const meta = pageMeta[lightboxKey];
    return {
      docName: docEntry ? docDisplayNames.get(docEntry.sourceDocumentId) || docEntry.filename : 'PDF',
      pageNum,
      src,
      meta,
    };
  }, [lightboxKey, docs, docDisplayNames, zoomPreviews, previews, pageMeta]);

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-black/75 flex items-center justify-center p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Project Drawing Import & Workspace Assignment"
        className="bg-slate-900 text-slate-100 rounded-xl border border-slate-700 w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-white">Project Drawing Import &amp; Assignment</h2>
            <p className="text-xs text-slate-400">
              Choose a workspace type and target for each drawing page, plus an optional architectural scale. Unassigned pages are skipped.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                committing || docs.length >= MAX_SESSION_PDF_DOCUMENTS
                  ? 'bg-slate-800/50 border-slate-800 text-slate-500 cursor-not-allowed'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-sky-300 cursor-pointer'
              }`}
            >
              + Add PDF / Photo ({docs.length}/{MAX_SESSION_PDF_DOCUMENTS})
              <input
                type="file"
                accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                multiple
                disabled={committing || loadingFiles || docs.length >= MAX_SESSION_PDF_DOCUMENTS}
                onChange={(e) => {
                  const list: File[] = e.target.files ? Array.from<File>(e.target.files) : [];
                  e.target.value = '';
                  void addPdfFiles(list, false);
                }}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={handleCancel}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>

        {/* Document Tabs */}
        {docs.length > 0 && (
          <div className="px-5 py-2 bg-slate-950/60 border-b border-slate-800 flex items-center justify-between gap-3 overflow-x-auto shrink-0">
            <div className="flex items-center gap-2 overflow-x-auto">
              {docs.map((d) => {
                const count = assignments.filter((a) => a.sourceDocumentId === d.sourceDocumentId).length;
                const active = activeDoc?.sourceDocumentId === d.sourceDocumentId;
                return (
                  <div
                    key={d.sourceDocumentId}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs shrink-0 ${
                      active
                        ? 'bg-sky-950/70 border-sky-500 text-sky-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={committing}
                      onClick={() => {
                        setActiveDocId(d.sourceDocumentId);
                        setBatchIndex(0);
                        setStep('assign');
                      }}
                      className="font-medium cursor-pointer"
                    >
                      {docDisplayNames.get(d.sourceDocumentId) || d.filename} · {d.numPages}p
                    </button>
                    {count > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-600/30 text-sky-300 text-[10px] font-bold">
                        {count} assigned
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={committing}
                      aria-label={`Remove ${d.filename}`}
                      onClick={() => handleRemoveDoc(d.sourceDocumentId)}
                      className="ml-1 text-slate-400 hover:text-red-300 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
            {totalAssignedCount > 0 && (
              <div
                className={`text-[11px] shrink-0 font-medium ${
                  !budgetPlan.ok ? 'text-red-300' : 'text-slate-400'
                }`}
              >
                Budget: {(budgetPlan.projectedMaxProjectChars / 1_000_000).toFixed(2)}M / 4.00M
              </div>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-auto p-5">
          {loadingFiles && docs.length === 0 && photos.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-300">Opening files…</div>
          ) : docs.length === 0 && photos.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-slate-300">No PDF documents or Elevation site photos loaded in this import session.</p>
              <p className="text-xs text-slate-400">
                Use “+ Add PDF / Photo” above to select architectural PDFs or JPG/PNG/WebP facade photos.
              </p>
            </div>
          ) : step === 'assign' ? (
            <div className="space-y-4">
              {photos.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <div>
                      <strong className="text-white">Exterior Elevation Site Photos</strong>{' '}
                      <span className="text-slate-400">
                        · {photos.length} photo{photos.length === 1 ? '' : 's'} (Elevation workspaces only)
                      </span>
                    </div>
                  </div>
                  <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/45">
                    {photos.map((photo, photoIdx) => {
                      const pa = photoAssignments.find((x) => x.photoId === photo.photoId);
                      const ws = pa
                        ? allWorkspaces.find((w) => w.id === pa.targetWorkspaceId)
                        : undefined;
                      const isRectified =
                        pa?.rectification?.mode === 'rectified' &&
                        Boolean(pa.rectification.rectification);
                      const isCustomOpen = photoInlineCustom?.photoId === photo.photoId;
                      const displayThumb =
                        isRectified && pa?.rectification?.rectification?.previewDataUrl
                          ? pa.rectification.rectification.previewDataUrl
                          : photo.thumbSrc;

                      return (
                        <div
                          key={photo.photoId}
                          data-testid={`import-photo-row-${photoIdx + 1}`}
                          className={`p-4 flex flex-col sm:flex-row gap-4 transition-colors ${
                            pa ? 'bg-slate-900/40' : ''
                          }`}
                        >
                          {/* Left: Photo Thumbnail */}
                          <div className="sm:w-36 shrink-0 flex flex-col items-center">
                            <div className="w-32 sm:w-36 rounded-lg border border-slate-700 bg-slate-900 overflow-hidden shadow-sm">
                              <div className="h-24 sm:h-28 flex items-center justify-center bg-slate-950 p-1">
                                {displayThumb ? (
                                  <img
                                    src={displayThumb}
                                    alt={`Preview of ${photo.filename}`}
                                    className="max-h-full max-w-full object-contain"
                                  />
                                ) : (
                                  <span className="text-[11px] text-slate-500">Photo</span>
                                )}
                              </div>
                              <div className="px-2 py-1 bg-slate-800 border-t border-slate-700 flex items-center justify-between text-[11px] font-semibold text-slate-200">
                                <span className="truncate">Photo {photoIdx + 1}</span>
                                <button
                                  type="button"
                                  disabled={committing}
                                  aria-label={`Remove ${photo.filename}`}
                                  onClick={() => handleRemovePhoto(photo.photoId)}
                                  className="text-slate-400 hover:text-red-300 cursor-pointer ml-1"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                            <span className="mt-1 text-[10px] text-slate-400 truncate max-w-[144px]" title={photo.filename}>
                              {photo.filename}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {photo.originalWidth}×{photo.originalHeight} px
                            </span>
                          </div>

                          {/* Right: Elevation-Only Dependent Selector + Deskew / Crop */}
                          <div className="flex-1 min-w-0 space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                              <label className="sm:col-span-5 block space-y-1">
                                <span className="text-[11px] font-medium text-slate-300 block">
                                  Workspace type
                                </span>
                                <select
                                  aria-label={`Workspace type for Photo ${photoIdx + 1}`}
                                  disabled={committing}
                                  value={pa || isCustomOpen ? 'elevation' : 'skip'}
                                  onChange={(e) =>
                                    handlePhotoTypeChange(
                                      photo.photoId,
                                      e.target.value,
                                      pa?.targetWorkspaceId
                                    )
                                  }
                                  className="w-full bg-slate-900 border border-slate-700 hover:border-slate-500 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                                >
                                  <option value="skip">Skip photo</option>
                                  <option value="elevation">Elevation</option>
                                </select>
                              </label>

                              {pa && (
                                <div className="sm:col-span-7 space-y-1">
                                  <span className="text-[11px] font-medium text-slate-300 flex items-center gap-1.5 flex-wrap">
                                    <span>Workspace name</span>
                                    {pa.targetMode === 'create' && (
                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-900/60 text-emerald-300 font-semibold">
                                        New
                                      </span>
                                    )}
                                    {ws?.hasUnderlay && (
                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-900/70 text-amber-200 font-semibold">
                                        Replaces Underlay
                                      </span>
                                    )}
                                  </span>
                                  <select
                                    aria-label={`Workspace name for Photo ${photoIdx + 1}`}
                                    disabled={committing}
                                    value={isCustomOpen ? 'custom' : `existing:${pa.targetWorkspaceId}`}
                                    onChange={(e) =>
                                      handlePhotoTargetChange(
                                        photo.photoId,
                                        e.target.value,
                                        pa.targetWorkspaceId
                                      )
                                    }
                                    className="w-full bg-slate-900 border border-slate-700 hover:border-slate-500 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                                  >
                                    {renderScopedTargetOptions('elevation', pa.targetWorkspaceId)}
                                  </select>
                                </div>
                              )}
                            </div>

                            {isCustomOpen && photoInlineCustom && (
                              <form
                                onSubmit={handleConfirmPhotoInlineCustom}
                                className="rounded-lg border border-sky-600/50 bg-slate-900/90 p-2.5 flex flex-wrap items-center gap-2"
                              >
                                <span className="text-[11px] font-semibold text-sky-300 shrink-0">
                                  New Elevation:
                                </span>
                                <input
                                  type="text"
                                  aria-label="Custom elevation label"
                                  value={photoInlineCustom.label}
                                  onChange={(e) =>
                                    setPhotoInlineCustom((prev) =>
                                      prev ? { ...prev, label: e.target.value } : null
                                    )
                                  }
                                  placeholder="e.g. Garage Elevation"
                                  autoFocus
                                  className="flex-1 min-w-[160px] bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                />
                                <button
                                  type="submit"
                                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Add &amp; Assign
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPhotoInlineCustom(null)}
                                  className="px-2 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </form>
                            )}

                            {pa ? (
                              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-medium text-slate-300">
                                      Perspective &amp; Calibration:
                                    </span>
                                    <span
                                      className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                                        isRectified
                                          ? 'bg-sky-900/70 text-sky-200 border border-sky-600/40'
                                          : 'bg-slate-800 text-slate-300'
                                      }`}
                                    >
                                      {isRectified
                                        ? 'Rectified · Proposed Scale'
                                        : 'Flat · Uncalibrated'}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-400">
                                    {isRectified
                                      ? 'Calibration verification required (Tape Measure)'
                                      : 'Calibrate with Tape Measure after import'}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={committing}
                                  onClick={() => setRectifyingPhotoId(photo.photoId)}
                                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Deskew / Crop…
                                </button>
                              </div>
                            ) : (
                              <p className="text-[11px] text-slate-500">
                                Select Elevation to assign this site photo (site photos are supported in Elevation workspaces only).
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {activeDoc && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                    <div>
                      <strong className="text-white">
                        {docDisplayNames.get(activeDoc.sourceDocumentId)}
                      </strong>{' '}
                      <span className="text-slate-400">
                        · {activeDoc.numPages} page{activeDoc.numPages === 1 ? '' : 's'}
                        {activeDoc.numPages > 12 ? ` (showing ${startPage}–${endPage})` : ''}
                      </span>
                    </div>
                    {activeDoc.numPages > 12 && (
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          disabled={committing || batchIndex === 0}
                          onClick={() => setBatchIndex((b) => b - 1)}
                          className="text-sky-300 hover:text-white disabled:text-slate-600 cursor-pointer"
                        >
                          Previous pages
                        </button>
                        <button
                          type="button"
                          disabled={committing || endPage >= activeDoc.numPages}
                          onClick={() => setBatchIndex((b) => b + 1)}
                          className="text-sky-300 hover:text-white disabled:text-slate-600 cursor-pointer"
                        >
                          Next pages
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Vertical Row-Per-Sheet List */}
                  <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/45">
                    {visibleRows.map((row) => {
                      const meta = pageMeta[row.key];
                      const claimed = assignmentsForPage(row.sourceDocumentId, row.pageNumber);
                      const isRowFailed = claimed.some((c) => c.targetWorkspaceId === failedWorkspaceId);
                      const isCustomOpenUnassigned =
                        inlineCustom?.pageKey === row.key && !inlineCustom.replaceWorkspaceId;
                      const isAddingSecond = addingSecondForPage === row.key;

                      return (
                        <div
                          key={row.key}
                          data-testid={`import-page-row-${row.pageNumber}`}
                          className={`p-4 flex flex-col sm:flex-row gap-4 transition-colors ${
                            isRowFailed
                              ? 'bg-red-950/25'
                              : claimed.length > 0
                              ? 'bg-slate-900/40'
                              : ''
                          }`}
                        >
                          {/* Left: Clickable Page Thumbnail */}
                          <div className="sm:w-36 shrink-0 flex flex-col items-center">
                            <button
                              type="button"
                              disabled={committing}
                              aria-label={`Preview Page ${row.pageNumber} full size`}
                              onClick={() => void openLightbox(row.sourceDocumentId, row.pageNumber)}
                              className="group w-32 sm:w-36 rounded-lg border border-slate-700 hover:border-sky-400 bg-white overflow-hidden shadow-sm transition-colors cursor-pointer"
                            >
                              <div className="h-24 sm:h-28 flex items-center justify-center bg-slate-100 p-1 relative">
                                {previews[row.key] ? (
                                  <img
                                    src={previews[row.key]}
                                    alt={`Preview of page ${row.pageNumber}`}
                                    className="max-h-full max-w-full object-contain"
                                  />
                                ) : (
                                  <span className="text-[11px] text-slate-500">
                                    {previews[row.key] === '' ? 'No preview' : 'Loading…'}
                                  </span>
                                )}
                                <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-[10px] text-slate-200 opacity-0 group-hover:opacity-100 transition-opacity">
                                  Zoom
                                </span>
                              </div>
                              <div className="px-2 py-1 bg-slate-100 border-t border-slate-200 text-center text-[11px] font-semibold text-slate-700">
                                Page {row.pageNumber}
                              </div>
                            </button>
                            {meta && (
                              <span className="mt-1.5 text-[10px] text-slate-400 text-center">
                                {formatPdfSheetDimensions(
                                  meta.pageWidthPoints,
                                  meta.pageHeightPoints,
                                  unitSystem
                                )}
                                {meta.rotation !== 0 ? ` · ${meta.rotation}°` : ''}
                              </span>
                            )}
                          </div>

                          {/* Right: 2-Part Dependent Selector (Workspace Type -> Workspace Name) + Scale */}
                          <div className="flex-1 min-w-0 space-y-3">
                            {claimed.length === 0 ? (
                              <div className="space-y-2">
                                <label className="block space-y-1">
                                  <span className="text-[11px] font-medium text-slate-300 block">
                                    Workspace type
                                  </span>
                                  <select
                                    aria-label={`Workspace type for Page ${row.pageNumber}`}
                                    disabled={committing}
                                    value={isCustomOpenUnassigned ? inlineCustom.wsType : 'skip'}
                                    onChange={(e) =>
                                      handleRowTypeChange(
                                        row.sourceDocumentId,
                                        row.pageNumber,
                                        e.target.value
                                      )
                                    }
                                    className="w-full sm:w-64 bg-slate-900 border border-slate-700 hover:border-slate-500 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                                  >
                                    <option value="skip">Skip page</option>
                                    {WORKSPACE_TYPES.map((t) => (
                                      <option key={t} value={t}>
                                        {WORKSPACE_TYPE_LABELS[t]}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                {!isCustomOpenUnassigned && (
                                  <p className="text-[11px] text-slate-500">
                                    Page will be skipped unless a workspace type is selected.
                                  </p>
                                )}
                                {isCustomOpenUnassigned && inlineCustom && (
                                  <form
                                    onSubmit={handleConfirmInlineCustom}
                                    className="rounded-lg border border-sky-600/50 bg-slate-900/90 p-2.5 flex flex-wrap items-center gap-2"
                                  >
                                    <span className="text-[11px] font-semibold text-sky-300 shrink-0">
                                      New {WORKSPACE_TYPE_LABELS[inlineCustom.wsType]}:
                                    </span>
                                    <input
                                      type="text"
                                      aria-label="Custom workspace label"
                                      value={inlineCustom.label}
                                      onChange={(e) =>
                                        setInlineCustom((prev) =>
                                          prev ? { ...prev, label: e.target.value } : null
                                        )
                                      }
                                      placeholder={`e.g. ${
                                        inlineCustom.wsType === 'floor'
                                          ? 'Walkout Basement'
                                          : inlineCustom.wsType === 'roof'
                                          ? 'Detached Shop Roof'
                                          : inlineCustom.wsType === 'elevation'
                                          ? 'Garage Elevations'
                                          : 'Custom label'
                                      }`}
                                      autoFocus
                                      className="flex-1 min-w-[160px] bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                    />
                                    <button
                                      type="submit"
                                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                                    >
                                      Add &amp; Assign
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setInlineCustom(null)}
                                      className="px-2 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </form>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-3">
                                {claimed.map((a, idx) => {
                                  const ws = allWorkspaces.find((w) => w.id === a.targetWorkspaceId);
                                  const wsType: WorkspaceType = ws?.type ?? 'floor';
                                  const wsName = ws?.name || 'workspace';
                                  const optsOpen = !!expandedOptions[a.targetWorkspaceId];
                                  const isCustomForThisSlot =
                                    inlineCustom?.pageKey === row.key &&
                                    inlineCustom.replaceWorkspaceId === a.targetWorkspaceId;

                                  return (
                                    <div
                                      key={a.targetWorkspaceId}
                                      className={`space-y-2.5 ${
                                        idx > 0 ? 'pt-3 border-t border-slate-800/90' : ''
                                      }`}
                                    >
                                      {/* Side-by-side Dropdown 1 (Workspace Type) + Dropdown 2 (Workspace Name / Target) */}
                                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                                        <label className="sm:col-span-5 block space-y-1">
                                          <span className="text-[11px] font-medium text-slate-300 block">
                                            Workspace type
                                          </span>
                                          <select
                                            aria-label={
                                              idx === 0
                                                ? `Workspace type for Page ${row.pageNumber}`
                                                : `Workspace type for Page ${row.pageNumber} (${idx + 1})`
                                            }
                                            disabled={committing}
                                            value={wsType}
                                            onChange={(e) =>
                                              handleRowTypeChange(
                                                row.sourceDocumentId,
                                                row.pageNumber,
                                                e.target.value,
                                                a.targetWorkspaceId
                                              )
                                            }
                                            className="w-full bg-slate-900 border border-slate-700 hover:border-slate-500 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                                          >
                                            <option value="skip">Skip page</option>
                                            {WORKSPACE_TYPES.map((t) => (
                                              <option key={t} value={t}>
                                                {WORKSPACE_TYPE_LABELS[t]}
                                              </option>
                                            ))}
                                          </select>
                                        </label>

                                        <div className="sm:col-span-7 space-y-1">
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="text-[11px] font-medium text-slate-300 flex items-center gap-1.5 flex-wrap">
                                              <span>Workspace name</span>
                                              {a.targetMode === 'create' && (
                                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-900/60 text-emerald-300 font-semibold">
                                                  New
                                                </span>
                                              )}
                                              {ws?.hasUnderlay && (
                                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-900/70 text-amber-200 font-semibold">
                                                  Replaces Underlay
                                                </span>
                                              )}
                                            </span>
                                            {claimed.length > 1 && (
                                              <button
                                                type="button"
                                                disabled={committing}
                                                onClick={() => handleRemoveAssignment(a.targetWorkspaceId)}
                                                className="text-[11px] text-slate-400 hover:text-red-300 cursor-pointer"
                                              >
                                                Remove
                                              </button>
                                            )}
                                          </div>
                                          <select
                                            aria-label={
                                              idx === 0
                                                ? `Workspace name for Page ${row.pageNumber}`
                                                : `Workspace name for Page ${row.pageNumber} (${idx + 1})`
                                            }
                                            disabled={committing}
                                            value={
                                              isCustomForThisSlot
                                                ? 'custom'
                                                : `existing:${a.targetWorkspaceId}`
                                            }
                                            onChange={(e) =>
                                              handleRowTargetChange(
                                                row.sourceDocumentId,
                                                row.pageNumber,
                                                wsType,
                                                e.target.value,
                                                a.targetWorkspaceId
                                              )
                                            }
                                            className="w-full bg-slate-900 border border-slate-700 hover:border-slate-500 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                                          >
                                            {renderScopedTargetOptions(wsType, a.targetWorkspaceId)}
                                          </select>
                                        </div>
                                      </div>

                                      {/* Inline Custom Name Input (no redundant type dropdown) */}
                                      {isCustomForThisSlot && inlineCustom && (
                                        <form
                                          onSubmit={handleConfirmInlineCustom}
                                          className="rounded-lg border border-sky-600/50 bg-slate-900/90 p-2.5 flex flex-wrap items-center gap-2"
                                        >
                                          <span className="text-[11px] font-semibold text-sky-300 shrink-0">
                                            New {WORKSPACE_TYPE_LABELS[inlineCustom.wsType]}:
                                          </span>
                                          <input
                                            type="text"
                                            aria-label="Custom workspace label"
                                            value={inlineCustom.label}
                                            onChange={(e) =>
                                              setInlineCustom((prev) =>
                                                prev ? { ...prev, label: e.target.value } : null
                                              )
                                            }
                                            placeholder={`e.g. ${
                                              inlineCustom.wsType === 'floor'
                                                ? 'Walkout Basement'
                                                : inlineCustom.wsType === 'roof'
                                                ? 'Detached Shop Roof'
                                                : inlineCustom.wsType === 'elevation'
                                                ? 'Garage Elevations'
                                                : 'Custom label'
                                            }`}
                                            autoFocus
                                            className="flex-1 min-w-[160px] bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                          />
                                          <button
                                            type="submit"
                                            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                                          >
                                            Add &amp; Assign
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setInlineCustom(null)}
                                            className="px-2 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                                          >
                                            Cancel
                                          </button>
                                        </form>
                                      )}

                                      {renderScaleSelect(a, wsName)}

                                      {/* Progressive Disclosure: Resolution & Mixed-Scale Options */}
                                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                        <button
                                          type="button"
                                          disabled={committing}
                                          onClick={() =>
                                            setExpandedOptions((prev) => ({
                                              ...prev,
                                              [a.targetWorkspaceId]: !prev[a.targetWorkspaceId],
                                            }))
                                          }
                                          className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
                                        >
                                          {optsOpen
                                            ? '▾ Hide options'
                                            : `▸ Options (${a.edge} px${a.mixedScaleAdvisory ? ' · Mixed scale' : ''})`}
                                        </button>
                                        {idx === claimed.length - 1 &&
                                          !isAddingSecond &&
                                          !isCustomForThisSlot && (
                                            <button
                                              type="button"
                                              disabled={committing}
                                              onClick={() => setAddingSecondForPage(row.key)}
                                              className="text-[11px] text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
                                            >
                                              + Assign to another workspace
                                            </button>
                                          )}
                                      </div>

                                      {optsOpen && (
                                        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 space-y-2 text-xs">
                                          <label className="flex items-center justify-between gap-3">
                                            <span className="text-[11px] text-slate-300">
                                              Target resolution
                                            </span>
                                            <select
                                              aria-label={`Resolution for ${wsName}`}
                                              disabled={committing}
                                              value={a.edge}
                                              onChange={(e) =>
                                                updateAssignment(a.targetWorkspaceId, (prev) => ({
                                                  ...prev,
                                                  edge: Number(e.target.value),
                                                }))
                                              }
                                              className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                                            >
                                              <option value={3400}>Standard — 3400 px</option>
                                              <option value={5000}>High — 5000 px</option>
                                              <option value={6000}>Maximum — 6000 px</option>
                                            </select>
                                          </label>
                                          <label className="flex items-center gap-2 text-[11px] text-slate-400 cursor-pointer">
                                            <input
                                              type="checkbox"
                                              checked={a.mixedScaleAdvisory}
                                              onChange={(e) =>
                                                updateAssignment(a.targetWorkspaceId, (prev) => ({
                                                  ...prev,
                                                  mixedScaleAdvisory: e.target.checked,
                                                }))
                                              }
                                            />
                                            <span>
                                              Sheet contains mixed scales or scanned details (verify chosen region)
                                            </span>
                                          </label>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}

                                {/* Inline "+ Assign to another workspace" compact Type picker */}
                                {isAddingSecond && (
                                  <div className="pt-2.5 border-t border-slate-800/90 space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[11px] font-medium text-sky-300">
                                        Add another workspace for Page {row.pageNumber}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setAddingSecondForPage(null)}
                                        className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                    <select
                                      aria-label={`Add workspace type for Page ${row.pageNumber}`}
                                      disabled={committing}
                                      value="skip"
                                      onChange={(e) =>
                                        handleRowTypeChange(
                                          row.sourceDocumentId,
                                          row.pageNumber,
                                          e.target.value
                                        )
                                      }
                                      className="w-full sm:w-64 bg-slate-900 border border-sky-500/60 rounded-lg px-3 py-2 text-xs text-slate-100"
                                    >
                                      <option value="skip">Select workspace type…</option>
                                      {WORKSPACE_TYPES.map((t) => (
                                        <option key={t} value={t}>
                                          {WORKSPACE_TYPE_LABELS[t]}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}

                                {/* Inline custom creator triggered from "+ Assign to another workspace" fallback */}
                                {isCustomOpenUnassigned && inlineCustom && (
                                  <form
                                    onSubmit={handleConfirmInlineCustom}
                                    className="rounded-lg border border-sky-600/50 bg-slate-900/90 p-2.5 flex flex-wrap items-center gap-2"
                                  >
                                    <span className="text-[11px] font-semibold text-sky-300 shrink-0">
                                      New {WORKSPACE_TYPE_LABELS[inlineCustom.wsType]}:
                                    </span>
                                    <input
                                      type="text"
                                      aria-label="Custom workspace label"
                                      value={inlineCustom.label}
                                      onChange={(e) =>
                                        setInlineCustom((prev) =>
                                          prev ? { ...prev, label: e.target.value } : null
                                        )
                                      }
                                      placeholder={`e.g. ${
                                        inlineCustom.wsType === 'floor'
                                          ? 'Walkout Basement'
                                          : inlineCustom.wsType === 'roof'
                                          ? 'Detached Shop Roof'
                                          : inlineCustom.wsType === 'elevation'
                                          ? 'Garage Elevations'
                                          : 'Custom label'
                                      }`}
                                      autoFocus
                                      className="flex-1 min-w-[160px] bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                    />
                                    <button
                                      type="submit"
                                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                                    >
                                      Add &amp; Assign
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setInlineCustom(null)}
                                      className="px-2 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </form>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          ) : (
            /* Step 2: Reviewed Assignment Summary & Preflight Gate */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">Review Drawing Assignments</h3>
                <button
                  type="button"
                  disabled={committing}
                  onClick={() => setStep('assign')}
                  className="text-xs text-sky-300 hover:text-white cursor-pointer"
                >
                  ← Back to Page Assignment
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-700">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="px-3 py-2">Target Workspace</th>
                      <th className="px-3 py-2">Action</th>
                      <th className="px-3 py-2">Source Sheet</th>
                      <th className="px-3 py-2">Proposed Scale</th>
                      <th className="px-3 py-2">Target Res</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {assignments.map((a) => {
                      const ws = allWorkspaces.find((w) => w.id === a.targetWorkspaceId);
                      const docName = docDisplayNames.get(a.sourceDocumentId) || 'PDF';
                      const scaleDesc =
                        a.scale.kind === 'uncalibrated'
                          ? 'Uncalibrated (Manual Tape Measure)'
                          : a.scale.kind === 'preset'
                          ? `Proposed: ${getScalePresetById(a.scale.presetId)?.label || a.scale.presetId} (Unverified)`
                          : (() => {
                              const r = computeCustomScaleFeetPerPaperInch(a.scale.custom);
                              return r.ok ? `Proposed Custom: ${r.scaleLabel} (Unverified)` : 'Invalid custom scale';
                            })();
                      return (
                        <tr key={a.targetWorkspaceId} className="bg-slate-900/50">
                          <td className="px-3 py-2 font-semibold text-white">
                            {ws?.name}{' '}
                            <span className="text-slate-400 font-normal">
                              · {ws ? WORKSPACE_TYPE_LABELS[ws.type] : ''}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            {a.targetMode === 'create' ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-900/60 text-emerald-300 font-semibold">
                                Create Workspace + Assign
                              </span>
                            ) : ws?.hasUnderlay ? (
                              <span className="px-2 py-0.5 rounded bg-amber-900/70 text-amber-200 font-semibold">
                                Replace Underlay{ws.hasGeometry ? ' (Geometry Preserved)' : ''}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-sky-900/60 text-sky-200 font-semibold">
                                Assign Underlay
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-slate-300">
                            {docName} · Page {a.pageNumber}
                          </td>
                          <td className="px-3 py-2 text-slate-200">{scaleDesc}</td>
                          <td className="px-3 py-2 text-slate-300">{a.edge} px</td>
                        </tr>
                      );
                    })}
                    {photoAssignments.map((pa) => {
                      const ws = allWorkspaces.find((w) => w.id === pa.targetWorkspaceId);
                      const photoEntry = photos.find((p) => p.photoId === pa.photoId);
                      const isRectified =
                        pa.rectification?.mode === 'rectified' &&
                        Boolean(pa.rectification.rectification);
                      return (
                        <tr key={pa.targetWorkspaceId} className="bg-slate-900/50">
                          <td className="px-3 py-2 font-semibold text-white">
                            {ws?.name}{' '}
                            <span className="text-slate-400 font-normal">· Elevation</span>
                          </td>
                          <td className="px-3 py-2">
                            {pa.targetMode === 'create' ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-900/60 text-emerald-300 font-semibold">
                                Create Workspace + Assign
                              </span>
                            ) : ws?.hasUnderlay ? (
                              <span className="px-2 py-0.5 rounded bg-amber-900/70 text-amber-200 font-semibold">
                                Replace Underlay{ws.hasGeometry ? ' (Geometry Preserved)' : ''}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-sky-900/60 text-sky-200 font-semibold">
                                Assign Site Photo
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-slate-300">
                            {photoEntry?.filename || 'Site Photo'} (Site Photo)
                          </td>
                          <td className="px-3 py-2 text-slate-200">
                            {isRectified
                              ? 'Proposed: Photo Deskew (Unverified)'
                              : 'Uncalibrated (Manual Tape Measure)'}
                          </td>
                          <td className="px-3 py-2 text-slate-300">Adaptive</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Storage Budget Preflight */}
              <div
                className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                  !budgetPlan.ok
                    ? 'border-red-500/60 bg-red-950/30 text-red-200'
                    : budgetPlan.isReducedBudget
                    ? 'border-amber-600/60 bg-amber-950/25 text-amber-200'
                    : 'border-slate-700 bg-slate-950/60 text-slate-300'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold">
                    Project Storage Budget Preflight ({totalAssignedCount} persisted sheet
                    {totalAssignedCount === 1 ? '' : 's'})
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                    <span className="font-semibold text-slate-400">Storage Target:</span>
                    <select
                      aria-label="PDF storage target"
                      value={storageProfile}
                      onChange={(e) => setStorageProfile(e.target.value as PdfStorageProfile)}
                      className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-[11px] text-slate-100"
                    >
                      <option value="balanced">Balanced — Multi-Sheet (Recommended, ≤480k/sheet)</option>
                      <option value="high_detail">High Detail — Fewer Sheets (≤850k/sheet)</option>
                    </select>
                  </label>
                </div>
                {budgetPlan.ok ? (
                  <div>
                    Adaptive per-sheet budget:{' '}
                    <strong>{budgetPlan.perUnderlayBudget.toLocaleString()} chars</strong> · Max
                    projected project size:{' '}
                    <strong>{(budgetPlan.projectedMaxProjectChars / 1_000_000).toFixed(2)}M / 4.00M chars</strong>.
                    {budgetPlan.isReducedBudget && (
                      <span>
                        {' '}
                        Sheets will be adaptively compressed/downsampled to stay within the 4.0M
                        project limit while preserving readability.
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div>{budgetPlan.error}</div>
                    <div className="text-[11px] text-red-300/90">
                      Tip: Use <strong>Balanced — Multi-Sheet</strong> for multi-sheet projects,
                      replace an existing workspace sheet, or remove an unused underlay to free
                      space.
                    </div>
                  </div>
                )}
                {budgetPlan.existingUnderlays.length > 0 && (
                  <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
                    Existing retained underlays:{' '}
                    {budgetPlan.existingUnderlays
                      .map((u) => `${u.workspaceName} (${(u.chars / 1_000_000).toFixed(2)}M)`)
                      .join(', ')}
                  </div>
                )}
              </div>

              {/* Conditional Project-Level Exterior Envelope Authority Setup (PR #58) */}
              {showImportAuthoritySetup && (
                <div
                  aria-label="Exterior Envelope Authority setup"
                  className="rounded-xl border border-sky-700/50 bg-slate-950/75 p-3.5 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-sky-200">Exterior Envelope Authority</div>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-950/80 text-sky-300 border border-sky-700/60">
                      {existingAuthority ? 'Existing Project Policy' : 'Suggested Defaults'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {existingAuthority
                      ? 'Existing project authority selections are preserved below for your review. Adjust any layer deliberately if these drawings change your measurement strategy.'
                      : 'Both Floor and Elevation workspaces are present. Confirm which workspace family governs each exterior envelope layer (non-authoritative quantities are automatically superseded in project totals).'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {EXTERIOR_ENVELOPE_AUTHORITY_LAYERS.map((layer) => {
                      const entry = importAuthorityLayers[layer];
                      const val: ExteriorEnvelopeAuthoritySource | 'auto' = entry?.source ?? 'auto';
                      return (
                        <div
                          key={layer}
                          className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 space-y-1.5"
                        >
                          <label className="block space-y-1">
                            <span className="text-[11px] font-semibold text-slate-200">
                              {EXTERIOR_ENVELOPE_LAYER_LABELS[layer]}
                            </span>
                            <select
                              aria-label={`Import ${EXTERIOR_ENVELOPE_LAYER_LABELS[layer]} authority`}
                              disabled={committing}
                              value={val}
                              onChange={(e) => {
                                const nextSrc = e.target.value as
                                  | ExteriorEnvelopeAuthoritySource
                                  | 'auto';
                                setImportAuthorityLayers((prev) => {
                                  const next = { ...prev };
                                  if (nextSrc === 'auto') {
                                    delete next[layer];
                                  } else if (nextSrc === 'excluded') {
                                    next[layer] = {
                                      source: 'excluded',
                                      exclusionReason:
                                        prev[layer]?.exclusionReason?.trim() ||
                                        'Excluded from project scope',
                                    };
                                  } else {
                                    next[layer] = { source: nextSrc };
                                  }
                                  return next;
                                });
                              }}
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                            >
                              <option value="auto">Automatic (Single Source Only)</option>
                              <option value="floor">Floor Workspaces</option>
                              <option value="elevation">Exterior Elevation Workspaces</option>
                              <option value="excluded">Excluded</option>
                            </select>
                          </label>
                          {entry?.source === 'excluded' && (
                            <input
                              type="text"
                              aria-label={`Import ${EXTERIOR_ENVELOPE_LAYER_LABELS[layer]} exclusion reason`}
                              disabled={committing}
                              value={entry.exclusionReason ?? ''}
                              onChange={(e) =>
                                setImportAuthorityLayers((prev) => ({
                                  ...prev,
                                  [layer]: {
                                    source: 'excluded',
                                    exclusionReason: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Required exclusion reason"
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-100"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Sets project measurement strategy. Scale verification (Tape Measure) remains
                    required before project totals are eligible.
                  </p>
                </div>
              )}

              {/* Replacement Safeguard Confirmation */}
              {replacedWorkspaces.length > 0 && (
                <div className="rounded-xl border border-amber-500/60 bg-amber-950/30 p-3.5 space-y-2 text-xs text-amber-100">
                  <div className="font-bold text-amber-300">
                    Confirm Existing Underlay Replacement ({replacedWorkspaces.length} workspace
                    {replacedWorkspaces.length === 1 ? '' : 's'})
                  </div>
                  <p>{COMMITTED_GEOMETRY_CALIBRATION_WARNING}</p>
                  <p className="text-amber-200/90">
                    Affected: {replacedWorkspaces.map((w) => w.name).join(', ')}.
                  </p>
                  <label className="flex items-center gap-2 font-semibold cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={replacementConfirmed}
                      disabled={committing}
                      onChange={(e) => setReplacementConfirmed(e.target.checked)}
                    />
                    <span>
                      I confirm replacing the existing underlay and calibration on the workspace(s)
                      above (existing drafted geometry will be preserved).
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-500/60 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200"
            >
              {error}
            </div>
          )}
          {commitProgress && (
            <div
              role="status"
              className="mt-4 rounded-lg border border-sky-500/50 bg-sky-950/40 px-3.5 py-2.5 text-xs text-sky-200"
            >
              {commitProgress}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between gap-4 shrink-0">
          <div className="text-xs text-slate-400">
            {totalAssignedCount === 0
              ? 'No pages or site photos assigned yet.'
              : `${totalAssignedCount} workspace assignment${totalAssignedCount === 1 ? '' : 's'} staged (all-or-nothing commit).`}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCancel}
              className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              {committing ? 'Cancel Import' : 'Close'}
            </button>
            {step === 'assign' ? (
              <button
                type="button"
                disabled={committing || totalAssignedCount === 0}
                onClick={() => {
                  setError('');
                  setStep('review');
                }}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:bg-slate-700 disabled:text-slate-400 text-white text-xs font-bold cursor-pointer"
              >
                Review Assignments ({totalAssignedCount})
              </button>
            ) : (
              <button
                type="button"
                disabled={
                  committing ||
                  totalAssignedCount === 0 ||
                  !budgetPlan.ok ||
                  (replacedWorkspaces.length > 0 && !replacementConfirmed)
                }
                onClick={() => void handleCommit()}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:bg-slate-700 disabled:text-slate-400 text-white text-xs font-bold cursor-pointer"
              >
                {committing
                  ? 'Importing…'
                  : `Import ${totalAssignedCount} Sheet${totalAssignedCount === 1 ? '' : 's'}`}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Nested 4-Point Perspective Rectification Modal for Batch Site Photos */}
      {rectifyingPhotoId && (() => {
        const photo = photos.find((p) => p.photoId === rectifyingPhotoId);
        const pa = photoAssignments.find((x) => x.photoId === rectifyingPhotoId);
        if (!photo) return null;
        return (
          <PhotoPerspectiveRectifyModal
            filename={photo.filename}
            sourceCanvas={photo.canvas}
            unitSystem={unitSystem}
            initialConfig={pa?.rectification}
            onConfirm={(res) => {
              setPhotoAssignments((prev) =>
                prev.map((x) =>
                  x.photoId === rectifyingPhotoId ? { ...x, rectification: res } : x
                )
              );
              setRectifyingPhotoId(null);
            }}
            onCancel={() => setRectifyingPhotoId(null)}
          />
        );
      })()}

      {/* Click-to-Enlarge Thumbnail Lightbox Preview */}
      {lightboxKey && lightboxInfo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Full-size preview of Page ${lightboxInfo.pageNum}`}
          onClick={() => setLightboxKey(null)}
          className="fixed inset-0 z-[110] bg-black/85 flex items-center justify-center p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-700 rounded-xl max-w-5xl max-h-[90vh] w-full flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between gap-4">
              <div className="text-xs text-slate-200 font-semibold">
                {lightboxInfo.docName} · Page {lightboxInfo.pageNum}
                {lightboxInfo.meta && (
                  <span className="text-slate-400 font-normal ml-2">
                    (
                    {formatPdfSheetDimensions(
                      lightboxInfo.meta.pageWidthPoints,
                      lightboxInfo.meta.pageHeightPoints,
                      unitSystem
                    )}
                    {lightboxInfo.meta.rotation !== 0 ? `, ${lightboxInfo.meta.rotation}°` : ''})
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxKey(null)}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
              >
                Close Preview
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-slate-950 flex items-center justify-center min-h-[360px]">
              {lightboxInfo.src ? (
                <img
                  src={lightboxInfo.src}
                  alt={`Enlarged preview of page ${lightboxInfo.pageNum}`}
                  className="max-w-full max-h-[76vh] object-contain bg-white rounded shadow"
                />
              ) : (
                <span className="text-xs text-slate-400">
                  {lightboxLoading ? 'Rendering enlarged preview…' : 'Preview unavailable.'}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
