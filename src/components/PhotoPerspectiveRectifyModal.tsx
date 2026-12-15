import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { UnitSystem } from '../types';
import {
  RESIDENTIAL_PHOTO_REFERENCE_PRESETS,
  computeRectifiedProjection,
  validatePerspectiveQuad,
  type Point2D,
  type Rect2D,
  type RectifiedProjectionResult,
} from '../engine/imagePerspectiveTransform';
import { rectifyPhotoCanvas } from '../utils/photoUnderlayImporter';

const FEET_PER_METER = 1 / 0.3048;
const LOUPE_SIZE = 168;
const STAGE_MAX_W = 680;
const STAGE_MAX_H = 420;
const PIN_LABELS = ['TL', 'TR', 'BR', 'BL'] as const;

type DimUnit = 'ft' | 'in' | 'm' | 'mm';

export interface PhotoRectificationResultPayload {
  mode: 'rectified' | 'flat';
  rectification?: {
    srcQuad: [Point2D, Point2D, Point2D, Point2D];
    referenceWidthFeet: number;
    referenceHeightFeet: number;
    referencePresetLabel?: string;
    cropped: boolean;
    cropRect?: Rect2D;
    projection: Extract<RectifiedProjectionResult, { ok: true }>;
    previewDataUrl: string;
  };
}

interface Props {
  filename: string;
  sourceCanvas: HTMLCanvasElement;
  unitSystem: UnitSystem;
  initialConfig?: PhotoRectificationResultPayload;
  onConfirm: (result: PhotoRectificationResultPayload) => void;
  onCancel: () => void;
}

function makeDefaultPins(w: number, h: number): [Point2D, Point2D, Point2D, Point2D] {
  return [
    { x: Math.round(w * 0.25), y: Math.round(h * 0.25) },
    { x: Math.round(w * 0.75), y: Math.round(h * 0.25) },
    { x: Math.round(w * 0.75), y: Math.round(h * 0.75) },
    { x: Math.round(w * 0.25), y: Math.round(h * 0.75) },
  ];
}

/**
 * Parses a contractor dimension string into canonical feet.
 * Accepts feet-and-inches (`6' 8"`, `6'-8"`, `16'`, `28"`), explicit metric suffixes (`710mm`, `1.2m`),
 * or plain numeric values interpreted in `defaultUnit`.
 */
function parseReferenceDimensionToFeet(raw: string, defaultUnit: DimUnit): number {
  const s = raw.trim();
  if (!s) return NaN;

  // Feet + optional inches: e.g. 6' 8", 6'-8", 6'8.5", 16'
  const ftInMatch = s.match(/^(\d+(?:\.\d+)?)\s*'\s*(?:[-\s]*(\d+(?:\.\d+)?)\s*"?)?$/);
  if (ftInMatch) {
    const ft = Number(ftInMatch[1]);
    const inches = ftInMatch[2] !== undefined ? Number(ftInMatch[2]) : 0;
    const total = ft + inches / 12;
    return Number.isFinite(total) && total > 0 ? total : NaN;
  }

  // Explicit inches: e.g. 28", 50.5 in
  const inMatch = s.match(/^(\d+(?:\.\d+)?)\s*(?:"|in)$/i);
  if (inMatch) {
    const inches = Number(inMatch[1]);
    return Number.isFinite(inches) && inches > 0 ? inches / 12 : NaN;
  }

  // Explicit millimetres or metres
  const mmMatch = s.match(/^(\d+(?:\.\d+)?)\s*mm$/i);
  if (mmMatch) {
    const mm = Number(mmMatch[1]);
    return Number.isFinite(mm) && mm > 0 ? (mm / 1000) * FEET_PER_METER : NaN;
  }
  const mMatch = s.match(/^(\d+(?:\.\d+)?)\s*m$/i);
  if (mMatch) {
    const m = Number(mMatch[1]);
    return Number.isFinite(m) && m > 0 ? m * FEET_PER_METER : NaN;
  }

  // Plain numeric in selected unit
  const num = Number(s);
  if (!Number.isFinite(num) || num <= 0) return NaN;
  if (defaultUnit === 'ft') return num;
  if (defaultUnit === 'in') return num / 12;
  if (defaultUnit === 'm') return num * FEET_PER_METER;
  return (num / 1000) * FEET_PER_METER;
}

function formatFeetInUnit(feet: number, unit: DimUnit): string {
  if (!Number.isFinite(feet) || feet <= 0) return '';
  if (unit === 'ft') return Number(feet.toFixed(3)).toString();
  if (unit === 'in') return Number((feet * 12).toFixed(2)).toString();
  if (unit === 'm') return (feet * 0.3048).toFixed(2);
  return Math.round(feet * 304.8).toString();
}

function formatFeetInchesReadout(feet: number): string {
  const totalInches = feet * 12;
  const wholeFt = Math.floor(totalInches / 12);
  const remIn = totalInches - wholeFt * 12;
  const roundedIn = Number(remIn.toFixed(1));
  if (roundedIn >= 12) return `${wholeFt + 1}'-0"`;
  return `${wholeFt}'-${roundedIn}"`;
}

export function PhotoPerspectiveRectifyModal({
  filename,
  sourceCanvas,
  unitSystem,
  initialConfig,
  onConfirm,
  onCancel,
}: Props) {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const metric = unitSystem === 'metric';

  const baseStageScale = useMemo(
    () => Math.min(STAGE_MAX_W / Math.max(1, srcW), STAGE_MAX_H / Math.max(1, srcH), 1),
    [srcW, srcH]
  );
  const stageW = Math.max(1, Math.round(srcW * baseStageScale));
  const stageH = Math.max(1, Math.round(srcH * baseStageScale));

  const [skipDeskew, setSkipDeskew] = useState(initialConfig?.mode === 'flat');
  const [step, setStep] = useState<'pins' | 'preview'>('pins');
  const [pins, setPins] = useState<[Point2D, Point2D, Point2D, Point2D]>(() =>
    initialConfig?.rectification?.srcQuad
      ? ([...initialConfig.rectification.srcQuad] as [Point2D, Point2D, Point2D, Point2D])
      : makeDefaultPins(srcW, srcH)
  );
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

  // Stage zoom (1x / 2x / 3x) and pan offset in viewport pixels
  const [stageZoom, setStageZoom] = useState<1 | 2 | 3>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const panDragRef = useRef<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const effectiveStageScale = baseStageScale * stageZoom;
  const zoomedW = stageW * stageZoom;
  const zoomedH = stageH * stageZoom;

  const clampPan = (x: number, y: number, zoom: number) => {
    const minX = Math.min(0, stageW - stageW * zoom);
    const minY = Math.min(0, stageH - stageH * zoom);
    return {
      x: Math.max(minX, Math.min(0, x)),
      y: Math.max(minY, Math.min(0, y)),
    };
  };

  const handleSetZoom = (nextZoom: 1 | 2 | 3) => {
    if (nextZoom === 1) {
      setStageZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    // Keep current viewport center anchored when zooming
    const centerSrcX = (stageW / 2 - pan.x) / effectiveStageScale;
    const centerSrcY = (stageH / 2 - pan.y) / effectiveStageScale;
    const nextScale = baseStageScale * nextZoom;
    const nextPanX = stageW / 2 - centerSrcX * nextScale;
    const nextPanY = stageH / 2 - centerSrcY * nextScale;
    setStageZoom(nextZoom);
    setPan(clampPan(nextPanX, nextPanY, nextZoom));
  };

  // Reference rectangle dimensions (preset or custom) + selectable unit
  const [dimUnit, setDimUnit] = useState<DimUnit>(metric ? 'm' : 'ft');
  const initialPreset = useMemo(() => {
    if (initialConfig?.rectification?.referencePresetLabel) {
      return (
        RESIDENTIAL_PHOTO_REFERENCE_PRESETS.find(
          (p) => p.label === initialConfig.rectification?.referencePresetLabel
        )?.id ?? 'custom'
      );
    }
    return RESIDENTIAL_PHOTO_REFERENCE_PRESETS[0].id;
  }, [initialConfig]);

  const [presetId, setPresetId] = useState<string>(initialPreset);
  const [widthInput, setWidthInput] = useState<string>(() => {
    const ft =
      initialConfig?.rectification?.referenceWidthFeet ??
      RESIDENTIAL_PHOTO_REFERENCE_PRESETS[0].widthFeet;
    return formatFeetInUnit(ft, metric ? 'm' : 'ft');
  });
  const [heightInput, setHeightInput] = useState<string>(() => {
    const ft =
      initialConfig?.rectification?.referenceHeightFeet ??
      RESIDENTIAL_PHOTO_REFERENCE_PRESETS[0].heightFeet;
    return formatFeetInUnit(ft, metric ? 'm' : 'ft');
  });

  // Preview & optional crop state (percentages 0..100)
  const [cropEnabled, setCropEnabled] = useState(
    Boolean(initialConfig?.rectification?.cropped)
  );
  const [cropLeftPct, setCropLeftPct] = useState(0);
  const [cropRightPct, setCropRightPct] = useState(100);
  const [cropTopPct, setCropTopPct] = useState(0);
  const [cropBottomPct, setCropBottomPct] = useState(100);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>(
    initialConfig?.rectification?.previewDataUrl ?? ''
  );

  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  // Draw source photo onto stage canvas
  useEffect(() => {
    const canvas = stageCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
  }, [sourceCanvas, stageW, stageH, step, skipDeskew]);

  // Draw stage-relative 3x corner magnifier loupe (168x168) while dragging a pin
  useEffect(() => {
    if (draggingIdx === null) return;
    const loupe = loupeCanvasRef.current;
    if (!loupe) return;
    const ctx = loupe.getContext('2d');
    if (!ctx) return;
    const pin = pins[draggingIdx];
    const size = loupe.width;
    // Sample relative to effective displayed stage scale so magnification is consistently ~3x on-screen
    const rawPatch = size / (effectiveStageScale * 3);
    const srcPatch = Math.max(24, Math.min(Math.min(srcW, srcH), rawPatch));

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(
      sourceCanvas,
      pin.x - srcPatch / 2,
      pin.y - srcPatch / 2,
      srcPatch,
      srcPatch,
      0,
      0,
      size,
      size
    );
    // Crisp crosshair
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();
  }, [draggingIdx, pins, sourceCanvas, effectiveStageScale, srcW, srcH]);

  const parsedWidthFeet = useMemo(
    () => parseReferenceDimensionToFeet(widthInput, dimUnit),
    [widthInput, dimUnit]
  );

  const parsedHeightFeet = useMemo(
    () => parseReferenceDimensionToFeet(heightInput, dimUnit),
    [heightInput, dimUnit]
  );

  const quadValidation = useMemo(() => validatePerspectiveQuad(pins), [pins]);

  const projectionResult = useMemo(() => {
    if (skipDeskew) return null;
    if (!Number.isFinite(parsedWidthFeet) || !Number.isFinite(parsedHeightFeet)) {
      return { ok: false as const, error: 'Enter positive reference Width and Height dimensions.' };
    }
    return computeRectifiedProjection(srcW, srcH, pins, parsedWidthFeet, parsedHeightFeet);
  }, [skipDeskew, srcW, srcH, pins, parsedWidthFeet, parsedHeightFeet]);

  const activeCropRect = useMemo<Rect2D | undefined>(() => {
    if (!cropEnabled || !projectionResult || !projectionResult.ok) return undefined;
    const left = Math.min(cropLeftPct, cropRightPct - 10);
    const right = Math.max(cropRightPct, left + 10);
    const top = Math.min(cropTopPct, cropBottomPct - 10);
    const bottom = Math.max(cropBottomPct, top + 10);
    return {
      x: Math.round((left / 100) * projectionResult.dstWidth),
      y: Math.round((top / 100) * projectionResult.dstHeight),
      width: Math.max(10, Math.round(((right - left) / 100) * projectionResult.dstWidth)),
      height: Math.max(10, Math.round(((bottom - top) / 100) * projectionResult.dstHeight)),
    };
  }, [cropEnabled, projectionResult, cropLeftPct, cropRightPct, cropTopPct, cropBottomPct]);

  const handlePresetChange = (nextId: string) => {
    setPresetId(nextId);
    const found = RESIDENTIAL_PHOTO_REFERENCE_PRESETS.find((p) => p.id === nextId);
    if (found) {
      setWidthInput(formatFeetInUnit(found.widthFeet, dimUnit));
      setHeightInput(formatFeetInUnit(found.heightFeet, dimUnit));
    }
  };

  const handleUnitChange = (nextUnit: DimUnit) => {
    const wFt = parseReferenceDimensionToFeet(widthInput, dimUnit);
    const hFt = parseReferenceDimensionToFeet(heightInput, dimUnit);
    setDimUnit(nextUnit);
    if (Number.isFinite(wFt)) setWidthInput(formatFeetInUnit(wFt, nextUnit));
    if (Number.isFinite(hFt)) setHeightInput(formatFeetInUnit(hFt, nextUnit));
  };

  const updatePinFromPointer = (clientX: number, clientY: number, index: number) => {
    const el = stageContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(srcW, (clientX - rect.left - pan.x) / effectiveStageScale));
    const py = Math.max(0, Math.min(srcH, (clientY - rect.top - pan.y) / effectiveStageScale));
    setPins((prev) => {
      const next = [...prev] as [Point2D, Point2D, Point2D, Point2D];
      next[index] = { x: Math.round(px), y: Math.round(py) };
      return next;
    });
  };

  const renderRectifiedPreview = () => {
    if (!projectionResult || !projectionResult.ok) return '';
    const scale = Math.min(1, 900 / Math.max(projectionResult.dstWidth, projectionResult.dstHeight));
    const previewProj =
      scale < 1
        ? computeRectifiedProjection(srcW, srcH, pins, parsedWidthFeet, parsedHeightFeet, {
            maxEdgePx: 900,
          })
        : projectionResult;
    if (!previewProj || !previewProj.ok) return '';
    const canvas = rectifyPhotoCanvas(
      sourceCanvas,
      previewProj.inverseHomography,
      previewProj.dstWidth,
      previewProj.dstHeight
    );
    try {
      return canvas.toDataURL('image/jpeg', 0.85);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  };

  const handleOpenPreview = () => {
    if (!projectionResult || !projectionResult.ok) return;
    setPreviewDataUrl(renderRectifiedPreview());
    setStep('preview');
  };

  const handleConfirm = () => {
    if (skipDeskew) {
      onConfirm({ mode: 'flat' });
      return;
    }
    if (!projectionResult || !projectionResult.ok) return;
    const presetLabel =
      presetId !== 'custom'
        ? RESIDENTIAL_PHOTO_REFERENCE_PRESETS.find((p) => p.id === presetId)?.label
        : undefined;
    const finalPreview = previewDataUrl || renderRectifiedPreview();
    onConfirm({
      mode: 'rectified',
      rectification: {
        srcQuad: projectionResult.canonicalSrcQuad,
        referenceWidthFeet: parsedWidthFeet,
        referenceHeightFeet: parsedHeightFeet,
        referencePresetLabel: presetLabel,
        cropped: Boolean(activeCropRect),
        cropRect: activeCropRect,
        projection: projectionResult,
        previewDataUrl: finalPreview,
      },
    });
  };

  const canRectify = Boolean(projectionResult && projectionResult.ok);

  return createPortal(
    <div className="fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Perspective Rectification & Photo Calibration"
        className="bg-slate-900 text-slate-100 rounded-xl border border-slate-700 w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-bold text-white">
              Site Photo Perspective Rectification — <span className="text-sky-300">{filename}</span>
            </h2>
            <p className="text-xs text-slate-400">
              Place 4 corner pins on a known rectangular facade feature (garage door, entry door, or window) to remove keystoning with exact proportions.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
          >
            Cancel
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-5 space-y-4">
          {/* Bypass Toggle */}
          <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-800 bg-slate-950/60 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={skipDeskew}
              onChange={(e) => {
                setSkipDeskew(e.target.checked);
                if (e.target.checked) setStep('pins');
              }}
            />
            <div>
              <span className="font-semibold text-slate-200">
                Skip Deskew (Photo is Already Flat / Orthographic)
              </span>
              <p className="text-[11px] text-slate-400">
                Imports the photo as-is without perspective warping. You will calibrate scale with Tape Measure on the Elevation canvas.
              </p>
            </div>
          </label>

          {!skipDeskew && (
            <>
              {/* Step Switcher */}
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => setStep('pins')}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    step === 'pins'
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  1. Align 4 Corner Pins &amp; Reference Size
                </button>
                <button
                  type="button"
                  disabled={!canRectify}
                  onClick={handleOpenPreview}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    step === 'preview'
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  2. Live Rectified Preview &amp; Crop
                </button>
              </div>

              {step === 'pins' ? (
                <div className="space-y-3.5">
                  {/* Reference Rectangle Dimensions */}
                  <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3.5 space-y-2 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <label className="sm:col-span-5 space-y-1">
                        <span className="text-[11px] font-medium text-slate-300 block">
                          Reference feature preset
                        </span>
                        <select
                          aria-label="Reference feature preset"
                          value={presetId}
                          onChange={(e) => handlePresetChange(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-100"
                        >
                          {RESIDENTIAL_PHOTO_REFERENCE_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                          <option value="custom">Custom reference dimensions</option>
                        </select>
                      </label>
                      <label className="sm:col-span-2 space-y-1">
                        <span className="text-[11px] font-medium text-slate-300 block">
                          Unit
                        </span>
                        <select
                          aria-label="Reference dimension unit"
                          value={dimUnit}
                          onChange={(e) => handleUnitChange(e.target.value as DimUnit)}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-2 text-xs text-slate-100"
                        >
                          {metric ? (
                            <>
                              <option value="m">m</option>
                              <option value="mm">mm</option>
                            </>
                          ) : (
                            <>
                              <option value="ft">ft</option>
                              <option value="in">in</option>
                            </>
                          )}
                        </select>
                      </label>
                      <label className="sm:col-span-2.5 sm:col-span-2 space-y-1">
                        <span className="text-[11px] font-medium text-slate-300 block">
                          Width ({dimUnit})
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label="Reference rectangle width"
                          value={widthInput}
                          placeholder={dimUnit === 'in' ? 'e.g. 28' : "e.g. 16 or 3' 0\""}
                          onChange={(e) => {
                            setPresetId('custom');
                            setWidthInput(e.target.value);
                          }}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
                        />
                      </label>
                      <label className="sm:col-span-3 space-y-1">
                        <span className="text-[11px] font-medium text-slate-300 block">
                          Height ({dimUnit})
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label="Reference rectangle height"
                          value={heightInput}
                          placeholder={dimUnit === 'in' ? 'e.g. 50' : "e.g. 7 or 6' 8\""}
                          onChange={(e) => {
                            setPresetId('custom');
                            setHeightInput(e.target.value);
                          }}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white"
                        />
                      </label>
                    </div>
                    {Number.isFinite(parsedWidthFeet) && Number.isFinite(parsedHeightFeet) && (
                      <div
                        data-testid="reference-dimension-readout"
                        className="text-[11px] text-slate-400"
                      >
                        Parsed reference:{' '}
                        <strong className="text-slate-200">
                          {metric
                            ? `${(parsedWidthFeet * 0.3048).toFixed(2)} m × ${(parsedHeightFeet * 0.3048).toFixed(2)} m`
                            : `${formatFeetInchesReadout(parsedWidthFeet)} × ${formatFeetInchesReadout(parsedHeightFeet)} (${parsedWidthFeet.toFixed(2)} ft × ${parsedHeightFeet.toFixed(2)} ft)`}
                        </strong>
                      </div>
                    )}
                  </div>

                  {/* Stage Zoom Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 w-full max-w-[680px] mx-auto text-[11px]">
                    <div className="flex items-center gap-1.5" role="group" aria-label="Photo stage zoom">
                      <span className="text-slate-400 mr-1">Zoom:</span>
                      {([1, 2, 3] as const).map((z) => (
                        <button
                          key={z}
                          type="button"
                          aria-pressed={stageZoom === z}
                          onClick={() => handleSetZoom(z)}
                          className={`px-2.5 py-1 rounded font-semibold cursor-pointer border ${
                            stageZoom === z
                              ? 'bg-sky-600 border-sky-500 text-white'
                              : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                          }`}
                        >
                          {z}×
                        </button>
                      ))}
                      {stageZoom > 1 && (
                        <button
                          type="button"
                          onClick={() => handleSetZoom(1)}
                          className="ml-1.5 text-sky-400 hover:text-sky-300 cursor-pointer"
                        >
                          Reset view
                        </button>
                      )}
                    </div>
                    <span className="text-slate-400">
                      {stageZoom > 1
                        ? 'Drag photo background to pan · Drag pins onto corners'
                        : 'Drag the 4 pins onto the corners of your reference feature'}
                    </span>
                  </div>

                  {/* Interactive 4-Pin Stage + Zoom/Pan + Stage-Relative 168x168 Magnifier Loupe */}
                  <div className="flex flex-col items-center gap-2">
                    <div
                      ref={stageContainerRef}
                      style={{ width: stageW, height: stageH }}
                      onPointerDown={(e) => {
                        if (stageZoom > 1 && e.target === stageCanvasRef.current) {
                          e.currentTarget.setPointerCapture(e.pointerId);
                          panDragRef.current = {
                            startX: e.clientX,
                            startY: e.clientY,
                            origPanX: pan.x,
                            origPanY: pan.y,
                          };
                        }
                      }}
                      onPointerMove={(e) => {
                        if (draggingIdx !== null) {
                          updatePinFromPointer(e.clientX, e.clientY, draggingIdx);
                        } else if (panDragRef.current) {
                          const dx = e.clientX - panDragRef.current.startX;
                          const dy = e.clientY - panDragRef.current.startY;
                          setPan(
                            clampPan(
                              panDragRef.current.origPanX + dx,
                              panDragRef.current.origPanY + dy,
                              stageZoom
                            )
                          );
                        }
                      }}
                      onPointerUp={() => {
                        setDraggingIdx(null);
                        panDragRef.current = null;
                      }}
                      onPointerLeave={() => {
                        setDraggingIdx(null);
                        panDragRef.current = null;
                      }}
                      className={`relative rounded-lg border border-slate-700 bg-slate-950 overflow-hidden select-none touch-none shadow-lg ${
                        stageZoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''
                      }`}
                    >
                      {/* Transformed Photo + Quad Layer */}
                      <div
                        style={{
                          width: zoomedW,
                          height: zoomedH,
                          transform: `translate(${pan.x}px, ${pan.y}px)`,
                        }}
                        className="relative"
                      >
                        <canvas
                          ref={stageCanvasRef}
                          width={stageW}
                          height={stageH}
                          style={{ width: zoomedW, height: zoomedH }}
                          className="block"
                        />
                        <svg
                          width={zoomedW}
                          height={zoomedH}
                          className="absolute inset-0 pointer-events-none"
                        >
                          <polygon
                            points={pins
                              .map(
                                (p) =>
                                  `${p.x * effectiveStageScale},${p.y * effectiveStageScale}`
                              )
                              .join(' ')}
                            fill={
                              quadValidation.ok
                                ? 'rgba(56, 189, 248, 0.16)'
                                : 'rgba(239, 68, 68, 0.22)'
                            }
                            stroke={quadValidation.ok ? '#38bdf8' : '#ef4444'}
                            strokeWidth={2}
                          />
                        </svg>
                        {pins.map((p, idx) => (
                          <button
                            key={PIN_LABELS[idx]}
                            type="button"
                            aria-label={`Corner pin ${PIN_LABELS[idx]}`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              e.currentTarget.setPointerCapture(e.pointerId);
                              setDraggingIdx(idx);
                            }}
                            style={{
                              left: p.x * effectiveStageScale,
                              top: p.y * effectiveStageScale,
                            }}
                            className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-sky-500/90 hover:bg-sky-400 border-2 border-white text-[10px] font-bold text-slate-950 shadow-md flex items-center justify-center cursor-grab active:cursor-grabbing"
                          >
                            {PIN_LABELS[idx]}
                          </button>
                        ))}
                      </div>

                      {/* Real-time Stage-Relative 3x Corner Magnifier Loupe (168x168) */}
                      {draggingIdx !== null && (
                        <div className="absolute top-3 right-3 pointer-events-none rounded-lg border-2 border-sky-400 bg-slate-950 shadow-2xl overflow-hidden">
                          <canvas
                            ref={loupeCanvasRef}
                            width={LOUPE_SIZE}
                            height={LOUPE_SIZE}
                            className="block"
                          />
                          <div className="bg-slate-900/90 text-[10px] text-sky-300 text-center py-0.5 font-semibold">
                            {PIN_LABELS[draggingIdx]} ({pins[draggingIdx].x}, {pins[draggingIdx].y}) · 3×
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between w-full max-w-[680px] text-[11px] text-slate-400">
                      <span>Tip: Accepts feet (`16'`), feet-inches (`6' 8"`), or inches (`28"`).</span>
                      <button
                        type="button"
                        onClick={() => setPins(makeDefaultPins(srcW, srcH))}
                        className="text-sky-400 hover:text-sky-300 cursor-pointer"
                      >
                        Reset pins
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* Step 2: Live Rectified Preview & Optional Crop */
                <div className="space-y-3">
                  {projectionResult && projectionResult.ok && projectionResult.horizonClamped && (
                    <div className="rounded-lg border border-amber-500/50 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                      Steep camera angle detected — outer sky/ground margins were clamped to preserve facade resolution.
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cropEnabled}
                        onChange={(e) => setCropEnabled(e.target.checked)}
                      />
                      <span className="font-semibold text-slate-200">
                        Crop to Facade (trim sky/driveway to maximize resolution)
                      </span>
                    </label>
                    {cropEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setCropLeftPct(0);
                          setCropRightPct(100);
                          setCropTopPct(0);
                          setCropBottomPct(100);
                        }}
                        className="text-sky-400 hover:text-sky-300 cursor-pointer"
                      >
                        Reset crop
                      </button>
                    )}
                  </div>

                  {cropEnabled && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-[11px]">
                      <label className="space-y-1">
                        <span className="text-slate-300 block">Left ({cropLeftPct}%)</span>
                        <input
                          type="range"
                          aria-label="Crop left percent"
                          min={0}
                          max={80}
                          value={cropLeftPct}
                          onChange={(e) => setCropLeftPct(Number(e.target.value))}
                          className="w-full"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-300 block">Right ({cropRightPct}%)</span>
                        <input
                          type="range"
                          aria-label="Crop right percent"
                          min={20}
                          max={100}
                          value={cropRightPct}
                          onChange={(e) => setCropRightPct(Number(e.target.value))}
                          className="w-full"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-300 block">Top ({cropTopPct}%)</span>
                        <input
                          type="range"
                          aria-label="Crop top percent"
                          min={0}
                          max={80}
                          value={cropTopPct}
                          onChange={(e) => setCropTopPct(Number(e.target.value))}
                          className="w-full"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-300 block">Bottom ({cropBottomPct}%)</span>
                        <input
                          type="range"
                          aria-label="Crop bottom percent"
                          min={20}
                          max={100}
                          value={cropBottomPct}
                          onChange={(e) => setCropBottomPct(Number(e.target.value))}
                          className="w-full"
                        />
                      </label>
                    </div>
                  )}

                  <div className="flex justify-center">
                    <div className="relative inline-block rounded-lg border border-slate-700 bg-slate-950 overflow-hidden max-h-[380px]">
                      {previewDataUrl ? (
                        <img
                          src={previewDataUrl}
                          alt="Rectified elevation preview"
                          className="block max-h-[380px] max-w-full object-contain"
                        />
                      ) : (
                        <div className="p-12 text-xs text-slate-400">Preview unavailable.</div>
                      )}
                      {cropEnabled && (
                        <div
                          style={{
                            left: `${Math.min(cropLeftPct, cropRightPct - 10)}%`,
                            top: `${Math.min(cropTopPct, cropBottomPct - 10)}%`,
                            width: `${Math.max(10, cropRightPct - Math.min(cropLeftPct, cropRightPct - 10))}%`,
                            height: `${Math.max(10, cropBottomPct - Math.min(cropTopPct, cropBottomPct - 10))}%`,
                          }}
                          className="absolute border-2 border-emerald-400 bg-emerald-400/10 pointer-events-none shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]"
                        />
                      )}
                    </div>
                  </div>
                </div>
              )}

              {projectionResult && !projectionResult.ok && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-500/60 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200"
                >
                  {projectionResult.error}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between gap-4 shrink-0">
          <div className="text-[11px] text-slate-400">
            {skipDeskew
              ? 'Flat photo imports uncalibrated (verify scale with Tape Measure).'
              : 'Proposed scale will require Tape Measure verification (UWS-PRJ-08).'}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            {!skipDeskew && step === 'pins' && (
              <button
                type="button"
                disabled={!canRectify}
                onClick={handleOpenPreview}
                className="px-3.5 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
              >
                Preview Rectified
              </button>
            )}
            <button
              type="button"
              disabled={!skipDeskew && !canRectify}
              onClick={handleConfirm}
              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:bg-slate-700 disabled:text-slate-400 text-white text-xs font-bold cursor-pointer"
            >
              {skipDeskew ? 'Confirm Flat Photo' : 'Apply Rectified Photo'}
            </button>
          </div>
        </div>
      </section>
    </div>,
    document.body
  );
}
