import React from 'react';
import {
  ClipboardList,
  Compass,
  HelpCircle,
  Keyboard,
  Layers,
  Ruler,
  X,
} from 'lucide-react';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUTS: ReadonlyArray<{ key: string; action: string }> = [
  { key: 'V', action: 'Select & Move tool (click-drag entities, Shift+click multi-select)' },
  { key: 'M', action: 'Unified Tape Measure & Scale Verification (UTM-R1)' },
  { key: 'Hold S', action: 'Temporarily bypass optional endpoint, edge, grid & tracking snaps' },
  { key: 'Esc', action: 'Cancel active draw / deselect selection' },
  { key: 'Del / Backspace', action: 'Delete selected entity or assembly' },
  { key: 'Ctrl+Z / Ctrl+Y', action: 'Undo / Redo (workspace history in Drafting; reporting history in Report)' },
  { key: 'Middle Mouse / Shift+Drag', action: 'Pan canvas viewport' },
  { key: 'Mouse Wheel', action: 'Zoom canvas in / out toward cursor' },
];

export const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="PlanarMTO Quick Reference & Shortcuts"
      data-testid="help-quick-reference-modal"
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="w-4 h-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-bold text-white">PlanarMTO Quick Reference & Shortcuts</h2>
              <p className="text-[11px] text-slate-400">
                Multi-workspace drafting, calibration, exterior authority, and C.2 Takeoff Reporting.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Close Quick Reference"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* 1. Multi-Workspace Model */}
          <section className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 space-y-2">
            <h3 className="font-bold text-sky-300 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
              <Layers className="w-3.5 h-3.5" />
              <span>1. Multi-Workspace Measurement Model</span>
            </h3>
            <p className="text-slate-300 leading-relaxed">
              PlanarMTO uses independent typed workspaces — <strong>Floor (C.1E)</strong>,{' '}
              <strong>Roof (C.1S-B1)</strong>, <strong>Foundation (R5.12)</strong>, and{' '}
              <strong>Exterior Elevation (ELEV-R1)</strong> — each with its own calibrated drawing,
              geometry, and specialist measurement authority. Roof and Foundation quantities are
              never inferred from Floor gross footprint area.
            </p>
            <p className="text-slate-400 leading-relaxed">
              When Floor and Exterior Elevation workspaces coexist,{' '}
              <strong className="text-slate-200">EXT-AUTH-R1-A</strong> governs project-level
              exterior envelope authority (cladding, sheathing, WRB, opening trim) so no exterior
              layer is ever double-counted.
            </p>
          </section>

          {/* 2. Drafting & Calibration Workflow */}
          <section className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 space-y-2">
            <h3 className="font-bold text-emerald-300 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
              <Ruler className="w-3.5 h-3.5" />
              <span>2. Drawing Import, Scale Calibration & Snapping</span>
            </h3>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>
                <strong>Multi-Page PDF Import:</strong> Import multi-page architectural sets and
                assign sheets to typed workspaces with proposed architectural scale presets. Newly
                imported blueprints default to locked.
              </li>
              <li>
                <strong>Scale Verification (UTM-R1):</strong> Use the Tape Measure (<code>M</code>)
                to verify blueprint scale against a known dimension. Unverified scales keep measured
                subtotals visible while withholding authoritative purchasing totals.
              </li>
              <li>
                <strong>Object Snap Tracking & Override:</strong> Hover an endpoint briefly to
                acquire alignment guides; hold <code>S</code> to temporarily bypass optional snaps.
              </li>
            </ul>
          </section>

          {/* 3. Takeoff Reporting (C.2) */}
          <section className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 space-y-2">
            <h3 className="font-bold text-amber-300 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
              <ClipboardList className="w-3.5 h-3.5" />
              <span>3. Consolidated Takeoff Reporting & Optional Pricing (C.2)</span>
            </h3>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>
                Switch between <strong>Drafting</strong> and <strong>Takeoff Report</strong> in the
                top header bar without losing active canvas zoom, pan, or selection.
              </li>
              <li>
                <strong>4-Stage Purchasing Pipeline:</strong> Net Measured → Editable Trade/Row
                Waste % → Adjusted Qty → Final Purchase Qty (16' plate sticks, 4'×8' wall drywall,
                4'×10' ceiling drywall, WRB rolls, roofing squares/bundles).
              </li>
              <li>
                <strong>Trade & Row-Level Exports:</strong> Filter by trade package or uncheck
                individual rows to export clean, branded CSV or PDF/Print schedules, with optional
                CAD <em>Estimated Material Value</em> from the dedicated{' '}
                <strong>Material Catalogue & Pricing</strong> modal.
              </li>
            </ul>
          </section>

          {/* 4. Essential Shortcuts */}
          <section className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 space-y-2.5">
            <h3 className="font-bold text-indigo-300 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
              <Keyboard className="w-3.5 h-3.5" />
              <span>4. Essential Keyboard & Canvas Shortcuts</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SHORTCUTS.map((s) => (
                <div
                  key={s.key}
                  className="flex items-start gap-2.5 rounded-lg bg-slate-900 border border-slate-800 px-3 py-2"
                >
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-sky-300 font-mono text-[10px] font-bold shrink-0">
                    {s.key}
                  </kbd>
                  <span className="text-slate-300 text-[11px]">{s.action}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between shrink-0 text-xs">
          <span className="text-slate-400 flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-sky-400" />
            <span>Trace once · Build in layers · Quantify continuously</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
