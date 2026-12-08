import React from 'react';
import { CadAnnotation } from '../types';
import { Type, X, RotateCw, Trash2 } from 'lucide-react';

export const ANNOTATION_FONT_SIZE_PRESETS = [
  { value: 11, label: '11px - Small Spec' },
  { value: 14, label: '14px - Standard Note' },
  { value: 18, label: '18px - Section Subhead' },
  { value: 24, label: '24px - Room/Zone Title' },
  { value: 32, label: '32px - Plan Title' },
] as const;

export const ANNOTATION_COLOR_OPTIONS = [
  { label: 'Cyan / Sky', val: '#38bdf8' },
  { label: 'Violet', val: '#a78bfa' },
  { label: 'Amber', val: '#fbbf24' },
  { label: 'Emerald', val: '#34d399' },
  { label: 'White', val: '#f8fafc' },
  { label: 'Rose', val: '#fb7185' },
] as const;

export const ANNOTATION_ROTATION_STEP_DEGREES = 45;

interface AnnotationPropertiesPopoverProps {
  annotation: CadAnnotation;
  onUpdate: (patch: Partial<CadAnnotation>) => void;
  onClose: () => void;
  onDelete: () => void;
}

export const AnnotationPropertiesPopover: React.FC<AnnotationPropertiesPopoverProps> = ({
  annotation,
  onUpdate,
  onClose,
  onDelete,
}) => {
  const currentRotation = annotation.rotation || 0;
  const activeColor = annotation.color || '#38bdf8';

  const handleRotate = () => {
    const nextRot = (currentRotation + ANNOTATION_ROTATION_STEP_DEGREES) % 360;
    onUpdate({ rotation: nextRot });
  };

  return (
    <div
      role="dialog"
      aria-label="Text annotation properties"
      className="absolute top-16 right-88 w-72 bg-slate-900/95 border border-slate-700/80 backdrop-blur-md rounded-2xl shadow-2xl p-4 text-slate-200 z-20 text-xs"
    >
      <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-800">
        <div className="flex items-center gap-2 font-bold text-violet-400">
          <Type className="w-4 h-4" />
          <span>Text Annotation Properties</span>
        </div>
        <button
          type="button"
          aria-label="Close text annotation properties"
          onClick={onClose}
          className="p-1 text-slate-400 hover:text-white rounded-md cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-3">
        <div>
          <label
            htmlFor="annotation-note-text"
            className="text-[10px] uppercase font-bold text-slate-400 block mb-1"
          >
            Note Text
          </label>
          <textarea
            id="annotation-note-text"
            rows={3}
            value={annotation.text}
            onChange={(e) => onUpdate({ text: e.target.value })}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-200 focus:outline-none focus:border-violet-500 font-sans resize-none"
            placeholder="Enter note or title..."
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="annotation-font-size"
              className="text-[10px] uppercase font-bold text-slate-400 block mb-1"
            >
              Font Size
            </label>
            <select
              id="annotation-font-size"
              value={annotation.fontSize || 14}
              onChange={(e) => onUpdate({ fontSize: parseInt(e.target.value, 10) || 14 })}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-violet-500"
            >
              {ANNOTATION_FONT_SIZE_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Orientation
            </span>
            <button
              type="button"
              aria-label="Rotate text 45 degrees"
              onClick={handleRotate}
              className="w-full px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-violet-300 font-semibold rounded-lg flex items-center justify-center gap-1 border border-slate-700 cursor-pointer"
            >
              <RotateCw className="w-3 h-3" />
              <span>{currentRotation}°</span>
            </button>
          </div>
        </div>

        <div>
          <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
            Text Accent Color
          </span>
          <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Text accent color">
            {ANNOTATION_COLOR_OPTIONS.map((opt) => {
              const isSelected = activeColor === opt.val;
              return (
                <button
                  key={opt.val}
                  type="button"
                  aria-label={opt.label}
                  aria-pressed={isSelected}
                  onClick={() => onUpdate({ color: opt.val })}
                  title={opt.label}
                  className={`w-6 h-6 rounded-full border flex items-center justify-center transition-transform cursor-pointer ${
                    isSelected
                      ? 'border-white scale-110 shadow-sm'
                      : 'border-transparent hover:scale-105'
                  }`}
                  style={{ backgroundColor: opt.val }}
                />
              );
            })}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onDelete}
            className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            Delete Text
          </button>
        </div>
      </div>
    </div>
  );
};
