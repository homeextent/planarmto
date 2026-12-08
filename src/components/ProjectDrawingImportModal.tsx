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
  workspaceHasCommittedGeometry,
} from '../engine/workspaceController';
import { COMMITTED_GEOMETRY_CALIBRATION_WARNING } from '../engine/tapeMeasure';
import type {
  BlueprintPageMetadata,
  BlueprintPdf,
  RenderedBlueprintPage,
} from '../utils/pdfUnderlayImporter';

const MAX_PDF_BYTES = 80 * 1024 * 1024;

interface SessionPdfDoc {
  sourceDocumentId: string;
  filename: string;
  fileSize: number;
  numPages: number;
  pdf: BlueprintPdf;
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

const WORKSPACE_TYPE_LABELS: Record<WorkspaceType, string> = {
  floor: 'Floor',
  foundation: 'Foundation',
  roof: 'Roof',
  elevation: 'Elevation',
  site: 'Site',
};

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

  const [docs, setDocs] = useState<SessionPdfDoc[]>([]);
  const [activeDocId, setActiveDocId] = useState<string>('');
  const [batchIndex, setBatchIndex] = useState(0);
  const [selectedPage, setSelectedPage] = useState<number>(1);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [pageMeta, setPageMeta] = useState<Record<string, BlueprintPageMetadata>>({});

  const [stagedWorkspaces, setStagedWorkspaces] = useState<StagedWorkspace[]>([]);
  const [assignments, setAssignments] = useState<StagedAssignment[]>([]);

  // Workspace assignment dropdown state
  const [assignChoice, setAssignChoice] = useState<string>('');
  const [customWsType, setCustomWsType] = useState<WorkspaceType | null>(null);
  const [customWsLabel, setCustomWsLabel] = useState('');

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
    const types = new Set<WorkspaceType>();
    for (const w of originDocument.workspaces) {
      workspaceTypeById.set(w.id, w.type);
      types.add(w.type);
    }
    const assignedIds = new Set(assignments.map((a) => a.targetWorkspaceId));
    for (const sw of stagedWorkspaces) {
      workspaceTypeById.set(sw.id, sw.type);
      if (assignedIds.has(sw.id)) types.add(sw.type);
    }
    if (!types.has('floor') || !types.has('elevation')) return false;
    if (!originDocument.exteriorEnvelopeAuthority) return true;
    return assignments.some((a) => {
      const targetType = workspaceTypeById.get(a.targetWorkspaceId);
      return targetType === 'floor' || targetType === 'elevation';
    });
  }, [
    originDocument.workspaces,
    originDocument.exteriorEnvelopeAuthority,
    stagedWorkspaces,
    assignments,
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
  };

  useEffect(() => {
    return () => {
      sessionTokenRef.current++;
      destroyAllDocs();
    };
  }, []);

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

    for (const file of files) {
      if (token !== sessionTokenRef.current) break;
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
        setSelectedPage(1);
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
            const thumb = await renderBlueprintPage(activeDoc.pdf, n, 320, 120_000, () => !stopped);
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

  const handleRemoveDoc = (sourceDocumentId: string) => {
    const entry = docsRef.current.get(sourceDocumentId);
    if (entry) {
      void entry.pdf.destroy();
      docsRef.current.delete(sourceDocumentId);
    }
    const nextDocs: SessionPdfDoc[] = Array.from(docsRef.current.values());
    setDocs(nextDocs);
    setAssignments((prev) => prev.filter((a) => a.sourceDocumentId !== sourceDocumentId));
    if (activeDocId === sourceDocumentId) {
      setActiveDocId(nextDocs[0]?.sourceDocumentId ?? '');
      setBatchIndex(0);
      setSelectedPage(1);
    }
    setError('');
  };

  const assignPageToTarget = (
    targetWorkspaceId: string,
    targetMode: 'existing' | 'create',
    docId: string,
    pageNum: number
  ) => {
    setError('');
    setFailedWorkspaceId(null);
    setReplacementConfirmed(false);
    setAssignments((prev) => {
      const existingIdx = prev.findIndex((a) => a.targetWorkspaceId === targetWorkspaceId);
      const nextEntry: StagedAssignment = {
        targetWorkspaceId,
        targetMode,
        sourceDocumentId: docId,
        pageNumber: pageNum,
        edge: existingIdx >= 0 ? prev[existingIdx].edge : 5000,
        scale: existingIdx >= 0 ? prev[existingIdx].scale : { kind: 'uncalibrated' },
        mixedScaleAdvisory: existingIdx >= 0 ? prev[existingIdx].mixedScaleAdvisory : false,
      };
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = nextEntry;
        return copy;
      }
      return [...prev, nextEntry];
    });
  };

  const handleDropdownAssign = (value: string) => {
    setAssignChoice(value);
    if (!activeDoc || !value) return;

    if (value.startsWith('existing:')) {
      const wsId = value.slice('existing:'.length);
      const ws = allWorkspaces.find((w) => w.id === wsId);
      if (ws) {
        assignPageToTarget(ws.id, ws.mode, activeDoc.sourceDocumentId, selectedPage);
      }
      setAssignChoice('');
      setCustomWsType(null);
      return;
    }

    if (value.startsWith('preset:')) {
      const [, wsType, presetName] = value.split(':') as [string, WorkspaceType, string];
      const newId = uuidv4();
      setStagedWorkspaces((prev) => [...prev, { id: newId, name: presetName, type: wsType }]);
      assignPageToTarget(newId, 'create', activeDoc.sourceDocumentId, selectedPage);
      setAssignChoice('');
      setCustomWsType(null);
      return;
    }

    if (value.startsWith('custom:')) {
      const wsType = value.slice('custom:'.length) as WorkspaceType;
      setCustomWsType(wsType);
      setCustomWsLabel('');
    }
  };

  const handleConfirmCustomWorkspace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoc || !customWsType) return;
    const trimmed = customWsLabel.trim();
    if (!trimmed) {
      setError('Enter a workspace label.');
      return;
    }
    const key = `${customWsType}::${trimmed.toLowerCase()}`;
    if (existingTypeNames.has(key)) {
      setError(`A ${WORKSPACE_TYPE_LABELS[customWsType]} workspace named "${trimmed}" already exists. Select it from Existing Workspaces or choose a distinct name.`);
      return;
    }
    const newId = uuidv4();
    setStagedWorkspaces((prev) => [...prev, { id: newId, name: trimmed, type: customWsType }]);
    assignPageToTarget(newId, 'create', activeDoc.sourceDocumentId, selectedPage);
    setCustomWsType(null);
    setCustomWsLabel('');
    setAssignChoice('');
    setError('');
  };

  const handleRemoveAssignment = (workspaceId: string) => {
    setAssignments((prev) => prev.filter((a) => a.targetWorkspaceId !== workspaceId));
    setStagedWorkspaces((prev) => prev.filter((w) => w.id !== workspaceId));
    setReplacementConfirmed(false);
    setFailedWorkspaceId(null);
  };

  const updateAssignment = (workspaceId: string, updater: (prev: StagedAssignment) => StagedAssignment) => {
    setAssignments((prev) =>
      prev.map((a) => (a.targetWorkspaceId === workspaceId ? updater(a) : a))
    );
    setFailedWorkspaceId(null);
  };

  const replacedWorkspaces = useMemo(() => {
    return assignments
      .map((a) => originDocument.workspaces.find((w) => w.id === a.targetWorkspaceId))
      .filter((w): w is NonNullable<typeof w> => !!w && !!w.geometry.underlay);
  }, [assignments, originDocument.workspaces]);

  const replacedWorkspaceIdSet = useMemo(
    () => new Set(replacedWorkspaces.map((w) => w.id)),
    [replacedWorkspaces]
  );

  const [storageProfile, setStorageProfile] = useState<PdfStorageProfile>('balanced');

  const budgetPlan = useMemo(
    () => computeAdaptiveBatchBudgets(originDocument, replacedWorkspaceIdSet, assignments.length, storageProfile),
    [originDocument, replacedWorkspaceIdSet, assignments.length, storageProfile]
  );

  const handleCancel = () => {
    sessionTokenRef.current++;
    destroyAllDocs();
    onCancel();
  };

  const handleCommit = async () => {
    if (!assignments.length) {
      setError('Assign at least one PDF page to a workspace before importing.');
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
      // Ephemeral in-memory render cache: reuse ONLY for identical (docId, page, edge, maxChars)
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
          setCommitProgress(`Rendering ${docEntry.filename} · Page ${a.pageNumber} (${i + 1} of ${assignments.length})…`);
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
              `${docEntry.filename} Page ${a.pageNumber} (${ws.name}): ${err instanceof Error ? err.message : 'Unable to render page.'}`
            );
          }
          if (token !== sessionTokenRef.current) return;
          renderCache.set(cacheKey, rendered);
        }

        if (rendered.downsampleRatio < 0.999) {
          downsampledCount++;
        }

        // Compute world feetPerPixel and calibration metadata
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
          elevationCoverage: existingAuthority?.elevationCoverage ?? 'partial_unresolved',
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

  const selectedMetaKey = activeDoc ? `${activeDoc.sourceDocumentId}:${selectedPage}` : '';
  const selectedMeta = selectedMetaKey ? pageMeta[selectedMetaKey] : undefined;

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-black/75 flex items-center justify-center p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Project Drawing Import & Workspace Assignment"
        className="bg-slate-900 text-slate-100 rounded-xl border border-slate-700 w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-white">Project Drawing Import &amp; Assignment</h2>
            <p className="text-xs text-slate-400">
              Upload one or more PDF drawing packages once, assign pages to existing or new typed workspaces, and set optional proposed architectural scales.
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
              + Add PDF ({docs.length}/{MAX_SESSION_PDF_DOCUMENTS})
              <input
                type="file"
                accept=".pdf,application/pdf"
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
          <div className="px-5 py-2 bg-slate-950/60 border-b border-slate-800 flex items-center gap-2 overflow-x-auto shrink-0">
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
                      setSelectedPage(1);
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
        )}

        {/* Body */}
        <div className="flex-1 overflow-auto p-5">
          {loadingFiles && docs.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-300">Opening PDF document…</div>
          ) : docs.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-slate-300">No PDF documents loaded in this import session.</p>
              <p className="text-xs text-slate-400">Use “+ Add PDF” above to select one or more architectural PDF files.</p>
            </div>
          ) : step === 'assign' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Page Thumbnails & Assignment Action */}
              <div className="lg:col-span-7 space-y-4">
                {activeDoc && (
                  <>
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span>
                        <strong>{docDisplayNames.get(activeDoc.sourceDocumentId)}</strong> · Showing pages {startPage}–{endPage} of {activeDoc.numPages}
                      </span>
                      {activeDoc.numPages > 12 && (
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            disabled={committing || batchIndex === 0}
                            onClick={() => {
                              setBatchIndex((b) => b - 1);
                              setSelectedPage((batchIndex - 1) * 12 + 1);
                            }}
                            className="text-sky-300 hover:text-white disabled:text-slate-600 cursor-pointer"
                          >
                            Previous pages
                          </button>
                          <button
                            type="button"
                            disabled={committing || endPage >= activeDoc.numPages}
                            onClick={() => {
                              setBatchIndex((b) => b + 1);
                              setSelectedPage((batchIndex + 1) * 12 + 1);
                            }}
                            className="text-sky-300 hover:text-white disabled:text-slate-600 cursor-pointer"
                          >
                            Next pages
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {Array.from({ length: endPage - startPage + 1 }, (_, i) => startPage + i).map((n) => {
                        const key = `${activeDoc.sourceDocumentId}:${n}`;
                        const meta = pageMeta[key];
                        const claimed = assignmentsForPage(activeDoc.sourceDocumentId, n);
                        const isSelected = selectedPage === n;
                        return (
                          <button
                            key={key}
                            type="button"
                            disabled={committing}
                            aria-pressed={isSelected}
                            onClick={() => setSelectedPage(n)}
                            className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-sky-400 bg-sky-950/60'
                                : 'border-slate-700 bg-slate-950/40 hover:border-slate-500'
                            }`}
                          >
                            <div className="h-28 flex items-center justify-center bg-slate-800 rounded mb-1.5 overflow-hidden">
                              {previews[key] ? (
                                <img
                                  src={previews[key]}
                                  alt={`Preview of page ${n}`}
                                  className="max-h-full max-w-full object-contain"
                                />
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  {previews[key] === '' ? 'Preview unavailable' : 'Loading preview…'}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between text-xs font-semibold">
                              <span>Page {n}</span>
                              {meta && (
                                <span className="text-[10px] font-normal text-slate-400">
                                  {formatPdfSheetDimensions(meta.pageWidthPoints, meta.pageHeightPoints, unitSystem)}
                                  {meta.rotation !== 0 ? ` · ${meta.rotation}°` : ''}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1">
                              {claimed.length === 0 ? (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                                  Excluded
                                </span>
                              ) : (
                                claimed.map((c) => {
                                  const ws = allWorkspaces.find((w) => w.id === c.targetWorkspaceId);
                                  return (
                                    <span
                                      key={c.targetWorkspaceId}
                                      className="text-[10px] px-1.5 py-0.5 rounded bg-sky-600/30 border border-sky-500/40 text-sky-200 truncate max-w-full"
                                    >
                                      {ws?.name || 'Workspace'}
                                    </span>
                                  );
                                })
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Assign Selected Page Control */}
                    <div className="rounded-xl border border-slate-700 bg-slate-950/60 p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs">
                          <span className="font-semibold text-sky-300">Selected: Page {selectedPage}</span>
                          {selectedMeta && (
                            <span className="text-slate-400 ml-2">
                              ({formatPdfSheetDimensions(selectedMeta.pageWidthPoints, selectedMeta.pageHeightPoints, unitSystem)}
                              {selectedMeta.rotation !== 0 ? `, rotated ${selectedMeta.rotation}°` : ''})
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          Same page can be assigned to multiple workspaces independently.
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-xs text-slate-300 flex-1 min-w-[220px]">
                          <span className="sr-only">Assign page to workspace</span>
                          <select
                            aria-label="Assign page to workspace"
                            disabled={committing}
                            value={assignChoice}
                            onChange={(e) => handleDropdownAssign(e.target.value)}
                            className="w-full bg-slate-800 border border-slate-600 rounded-lg px-2.5 py-2 text-xs text-slate-100"
                          >
                            <option value="">Assign Page {selectedPage} to workspace…</option>
                            <optgroup label="Existing &amp; Staged Workspaces">
                              {allWorkspaces.map((w) => (
                                <option key={w.id} value={`existing:${w.id}`}>
                                  {w.name} · {WORKSPACE_TYPE_LABELS[w.type]}
                                  {w.mode === 'create' ? ' (New)' : w.hasUnderlay ? ' (Replaces underlay)' : ''}
                                </option>
                              ))}
                            </optgroup>
                            {(['floor', 'foundation', 'roof', 'elevation', 'site'] as WorkspaceType[]).map((wsType) => (
                              <optgroup key={wsType} label={`New ${WORKSPACE_TYPE_LABELS[wsType]} Workspace`}>
                                {RESIDENTIAL_WORKSPACE_PRESETS[wsType]
                                  .filter((preset) => !existingTypeNames.has(`${wsType}::${preset.toLowerCase()}`))
                                  .map((preset) => (
                                    <option key={`${wsType}:${preset}`} value={`preset:${wsType}:${preset}`}>
                                      + {preset} ({WORKSPACE_TYPE_LABELS[wsType]})
                                    </option>
                                  ))}
                                <option value={`custom:${wsType}`}>
                                  + Custom {WORKSPACE_TYPE_LABELS[wsType]} label…
                                </option>
                              </optgroup>
                            ))}
                          </select>
                        </label>
                      </div>

                      {customWsType && (
                        <form onSubmit={handleConfirmCustomWorkspace} className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-xs text-sky-300 font-semibold">
                            New {WORKSPACE_TYPE_LABELS[customWsType]}:
                          </span>
                          <input
                            type="text"
                            aria-label="Custom workspace label"
                            value={customWsLabel}
                            onChange={(e) => setCustomWsLabel(e.target.value)}
                            placeholder={`e.g. ${customWsType === 'floor' ? 'Walkout Basement' : customWsType === 'roof' ? 'Detached Shop Roof' : customWsType === 'elevation' ? 'Elevation Page 1' : 'Custom label'}`}
                            autoFocus
                            className="flex-1 min-w-[160px] bg-slate-800 border border-slate-600 rounded px-2.5 py-1.5 text-xs text-white"
                          />
                          <button
                            type="submit"
                            className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            Add &amp; Assign
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCustomWsType(null);
                              setAssignChoice('');
                            }}
                            className="px-2 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </form>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Right: Assigned Workspaces & Independent Scale Controls */}
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-100">
                    Workspace Assignments ({assignments.length})
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Independent scale &amp; resolution per workspace
                  </span>
                </div>

                {assignments.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">
                    Select any page thumbnail on the left and choose an existing or new workspace from the dropdown. Unassigned pages are excluded.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[54vh] overflow-y-auto pr-1">
                    {assignments.map((a) => {
                      const ws = allWorkspaces.find((w) => w.id === a.targetWorkspaceId);
                      const docName = docDisplayNames.get(a.sourceDocumentId) || 'PDF';
                      const isFailed = failedWorkspaceId === a.targetWorkspaceId;
                      const scaleValue =
                        a.scale.kind === 'uncalibrated'
                          ? 'uncalibrated'
                          : a.scale.kind === 'preset'
                          ? `preset:${a.scale.presetId}`
                          : 'custom';

                      return (
                        <div
                          key={a.targetWorkspaceId}
                          className={`rounded-xl border p-3 space-y-2 text-xs ${
                            isFailed
                              ? 'border-red-500 bg-red-950/30'
                              : ws?.hasUnderlay
                              ? 'border-amber-600/60 bg-amber-950/15'
                              : 'border-slate-700 bg-slate-950/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-semibold text-white flex items-center gap-1.5 flex-wrap">
                                <span>{ws?.name}</span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                                  {ws ? WORKSPACE_TYPE_LABELS[ws.type] : ''}
                                </span>
                                {a.targetMode === 'create' && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-900/60 text-emerald-300">
                                    New
                                  </span>
                                )}
                                {ws?.hasUnderlay && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-900/70 text-amber-200">
                                    Replaces Underlay
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                Source: {docName} · Page {a.pageNumber}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={committing}
                              onClick={() => handleRemoveAssignment(a.targetWorkspaceId)}
                              className="text-slate-400 hover:text-red-300 text-xs cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <label className="space-y-1">
                              <span className="text-[10px] uppercase text-slate-400 font-semibold block">
                                Scale Preset (Proposed)
                              </span>
                              <select
                                aria-label={`Scale preset for ${ws?.name || 'workspace'}`}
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
                                className="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1.5 text-xs text-slate-100"
                              >
                                <option value="uncalibrated">Unscaled — Calibrate Manually</option>
                                <optgroup label="Imperial Architectural">
                                  {ARCHITECTURAL_SCALE_PRESETS.filter((p) => p.category === 'imperial_architectural').map((p) => (
                                    <option key={p.id} value={`preset:${p.id}`}>
                                      {p.label} ({p.ratioLabel})
                                    </option>
                                  ))}
                                </optgroup>
                                <optgroup label="Metric Architectural">
                                  {ARCHITECTURAL_SCALE_PRESETS.filter((p) => p.category === 'metric_architectural').map((p) => (
                                    <option key={p.id} value={`preset:${p.id}`}>
                                      {p.label}
                                    </option>
                                  ))}
                                </optgroup>
                                <optgroup label="Engineering / Site">
                                  {ARCHITECTURAL_SCALE_PRESETS.filter((p) => p.category === 'engineering_site').map((p) => (
                                    <option key={p.id} value={`preset:${p.id}`}>
                                      {p.label} ({p.ratioLabel})
                                    </option>
                                  ))}
                                </optgroup>
                                <option value="custom">Custom Scale…</option>
                              </select>
                            </label>

                            <label className="space-y-1">
                              <span className="text-[10px] uppercase text-slate-400 font-semibold block">
                                Target Resolution
                              </span>
                              <select
                                aria-label={`Resolution for ${ws?.name || 'workspace'}`}
                                disabled={committing}
                                value={a.edge}
                                onChange={(e) =>
                                  updateAssignment(a.targetWorkspaceId, (prev) => ({
                                    ...prev,
                                    edge: Number(e.target.value),
                                  }))
                                }
                                className="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1.5 text-xs text-slate-100"
                              >
                                <option value={3400}>Standard — 3400 px</option>
                                <option value={5000}>High — 5000 px</option>
                                <option value={6000}>Maximum — 6000 px</option>
                              </select>
                            </label>
                          </div>

                          {a.scale.kind === 'custom' && (
                            <div className="p-2 rounded bg-slate-900 border border-slate-700 space-y-2">
                              <div className="flex items-center gap-2">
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
                                  className="bg-slate-800 border border-slate-600 rounded px-2 py-1 text-xs"
                                >
                                  <option value="ratio">Ratio (1 : N)</option>
                                  <option value="imperial">Imperial (in = ft)</option>
                                  <option value="metric">Metric (mm = m)</option>
                                </select>
                                {a.scale.custom.mode === 'ratio' && (
                                  <label className="flex items-center gap-1 text-xs">
                                    1 :
                                    <input
                                      type="number"
                                      min="0.1"
                                      step="any"
                                      value={a.scale.custom.denominator}
                                      onChange={(e) =>
                                        updateAssignment(a.targetWorkspaceId, (prev) => ({
                                          ...prev,
                                          scale: { kind: 'custom', custom: { mode: 'ratio', denominator: Number(e.target.value) } },
                                        }))
                                      }
                                      className="w-20 bg-slate-800 border border-slate-600 rounded px-1.5 py-1 text-xs"
                                    />
                                  </label>
                                )}
                                {a.scale.custom.mode === 'imperial' && (
                                  <div className="flex items-center gap-1 text-xs">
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
                                              worldFeet: prev.scale.kind === 'custom' && prev.scale.custom.mode === 'imperial' ? prev.scale.custom.worldFeet : 1,
                                            },
                                          },
                                        }))
                                      }
                                      className="w-16 bg-slate-800 border border-slate-600 rounded px-1.5 py-1 text-xs"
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
                                              paperInches: prev.scale.kind === 'custom' && prev.scale.custom.mode === 'imperial' ? prev.scale.custom.paperInches : 0.25,
                                              worldFeet: Number(e.target.value),
                                            },
                                          },
                                        }))
                                      }
                                      className="w-16 bg-slate-800 border border-slate-600 rounded px-1.5 py-1 text-xs"
                                    />
                                    <span>ft</span>
                                  </div>
                                )}
                                {a.scale.custom.mode === 'metric' && (
                                  <div className="flex items-center gap-1 text-xs">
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
                                              worldMeters: prev.scale.kind === 'custom' && prev.scale.custom.mode === 'metric' ? prev.scale.custom.worldMeters : 1,
                                            },
                                          },
                                        }))
                                      }
                                      className="w-16 bg-slate-800 border border-slate-600 rounded px-1.5 py-1 text-xs"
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
                                              paperMm: prev.scale.kind === 'custom' && prev.scale.custom.mode === 'metric' ? prev.scale.custom.paperMm : 10,
                                              worldMeters: Number(e.target.value),
                                            },
                                          },
                                        }))
                                      }
                                      className="w-16 bg-slate-800 border border-slate-600 rounded px-1.5 py-1 text-xs"
                                    />
                                    <span>m</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}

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
                            <span>Sheet contains mixed scales or scanned details (verify chosen region)</span>
                          </label>
                        </div>
                      );
                    })}
                  </div>
                )}

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Architectural scale presets establish a <strong>proposed</strong> scale only — always verify against a known dimension or scale bar using Tape Measure.
                </p>
              </div>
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
                    Project Storage Budget Preflight ({assignments.length} persisted sheet{assignments.length === 1 ? '' : 's'})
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
                    Adaptive per-sheet budget: <strong>{budgetPlan.perUnderlayBudget.toLocaleString()} chars</strong> · Max projected project size:{' '}
                    <strong>{(budgetPlan.projectedMaxProjectChars / 1_000_000).toFixed(2)}M / 4.00M chars</strong>.
                    {budgetPlan.isReducedBudget && (
                      <span> Sheets will be adaptively compressed/downsampled to stay within the 4.0M project limit while preserving readability.</span>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div>{budgetPlan.error}</div>
                    <div className="text-[11px] text-red-300/90">
                      Tip: Use <strong>Balanced — Multi-Sheet</strong> for multi-sheet projects, replace an existing workspace sheet, or remove an unused underlay to free space.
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

              {/* Conditional Project-Level Exterior Envelope Authority Setup (EXT-AUTH-R1-A) */}
              {showImportAuthoritySetup && (
                <div
                  aria-label="Exterior Envelope Authority setup"
                  className="rounded-xl border border-sky-700/50 bg-slate-950/75 p-3.5 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-sky-200">
                      Exterior Envelope Measurement Authority
                    </div>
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
                    Sets project measurement strategy only. Scale verification (Tape Measure) and Elevation coverage completeness remain explicitly checked before project totals are eligible.
                  </p>
                </div>
              )}

              {/* Replacement Safeguard Confirmation */}
              {replacedWorkspaces.length > 0 && (
                <div className="rounded-xl border border-amber-500/60 bg-amber-950/30 p-3.5 space-y-2 text-xs text-amber-100">
                  <div className="font-bold text-amber-300">
                    Confirm Existing Underlay Replacement ({replacedWorkspaces.length} workspace{replacedWorkspaces.length === 1 ? '' : 's'})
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
                      I confirm replacing the existing underlay and calibration on the workspace(s) above (existing drafted geometry will be preserved).
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}

          {error && (
            <div role="alert" className="mt-4 rounded-lg border border-red-500/60 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
              {error}
            </div>
          )}
          {commitProgress && (
            <div role="status" className="mt-4 rounded-lg border border-sky-500/50 bg-sky-950/40 px-3.5 py-2.5 text-xs text-sky-200">
              {commitProgress}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between gap-4 shrink-0">
          <div className="text-xs text-slate-400">
            {assignments.length === 0
              ? 'No pages assigned yet.'
              : `${assignments.length} workspace assignment${assignments.length === 1 ? '' : 's'} staged (all-or-nothing commit).`}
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
                disabled={committing || assignments.length === 0}
                onClick={() => {
                  setError('');
                  setStep('review');
                }}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:bg-slate-700 disabled:text-slate-400 text-white text-xs font-bold cursor-pointer"
              >
                Review Assignments ({assignments.length})
              </button>
            ) : (
              <button
                type="button"
                disabled={
                  committing ||
                  assignments.length === 0 ||
                  !budgetPlan.ok ||
                  (replacedWorkspaces.length > 0 && !replacementConfirmed)
                }
                onClick={() => void handleCommit()}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:bg-slate-700 disabled:text-slate-400 text-white text-xs font-bold cursor-pointer"
              >
                {committing ? 'Importing…' : `Import ${assignments.length} Sheet${assignments.length === 1 ? '' : 's'}`}
              </button>
            )}
          </div>
        </div>
      </section>
    </div>,
    document.body
  );
}
