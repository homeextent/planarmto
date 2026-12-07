import React, { useState, useEffect } from 'react';
import { X, Plus, Save, AlertTriangle } from 'lucide-react';
import type { QuantityUnit } from '../../engine/measurements/measurementTypes';
import {
  TAKEOFF_MANUAL_DOMAINS,
  TAKEOFF_TRADE_PACKAGE_IDS,
  TAKEOFF_TRADE_PACKAGE_LABELS,
  type ProjectTakeoffManualItem,
  type TakeoffManualItemDomain,
  type TakeoffTradePackageId,
} from '../../engine/models/takeoffReporting';

interface ManualTakeoffItemModalProps {
  isOpen: boolean;
  initialItem?: ProjectTakeoffManualItem | null;
  defaultTradePackageId?: TakeoffTradePackageId;
  onClose: () => void;
  onSave: (item: ProjectTakeoffManualItem) => void;
}

const UNITS: readonly QuantityUnit[] = ['SF', 'LF', 'CY', 'EA', 'SQ', 'BF'];

const DOMAIN_LABELS: Record<TakeoffManualItemDomain, string> = {
  site: 'Site (Non-Drafted)',
  floor: 'Floor',
  roof: 'Roof',
  foundation: 'Foundation',
  elevation: 'Exterior Elevation',
  general: 'General Project',
};

export const ManualTakeoffItemModal: React.FC<ManualTakeoffItemModalProps> = ({
  isOpen,
  initialItem,
  defaultTradePackageId = 'site_manual',
  onClose,
  onSave,
}) => {
  const [tradePackageId, setTradePackageId] = useState<TakeoffTradePackageId>(defaultTradePackageId);
  const [domain, setDomain] = useState<TakeoffManualItemDomain>('site');
  const [specification, setSpecification] = useState('');
  const [constructionUse, setConstructionUse] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState<QuantityUnit>('EA');
  const [sourceReference, setSourceReference] = useState('');
  const [note, setNote] = useState('');
  const [wasteOverride, setWasteOverride] = useState('');
  const [excluded, setExcluded] = useState(false);
  const [exclusionReason, setExclusionReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialItem) {
      setTradePackageId(initialItem.tradePackageId);
      setDomain(initialItem.domain);
      setSpecification(initialItem.specification);
      setConstructionUse(initialItem.constructionUse ?? '');
      setQuantity(String(initialItem.quantity));
      setUnit(initialItem.unit);
      setSourceReference(initialItem.sourceReference);
      setNote(initialItem.note ?? '');
      setWasteOverride(
        initialItem.wastePercentOverride !== undefined ? String(initialItem.wastePercentOverride) : ''
      );
      setExcluded(initialItem.excluded === true);
      setExclusionReason(initialItem.exclusionReason ?? '');
    } else {
      setTradePackageId(defaultTradePackageId);
      setDomain(defaultTradePackageId === 'site_manual' ? 'site' : 'general');
      setSpecification('');
      setConstructionUse('');
      setQuantity('');
      setUnit('EA');
      setSourceReference('');
      setNote('');
      setWasteOverride('');
      setExcluded(false);
      setExclusionReason('');
    }
    setError('');
  }, [isOpen, initialItem, defaultTradePackageId]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const specTrim = specification.trim();
    const srcTrim = sourceReference.trim();
    const qtyNum = Number(quantity);

    if (!specTrim) {
      setError('Material specification is required.');
      return;
    }
    if (!srcTrim) {
      setError('Source reference is required for provenance (e.g., "Site Plan A-01").');
      return;
    }
    if (excluded) {
      if (!exclusionReason.trim()) {
        setError('An exclusion reason is required when marking a manual item excluded.');
        return;
      }
      if (!Number.isFinite(qtyNum) || qtyNum < 0) {
        setError('Quantity must be a valid number (>= 0).');
        return;
      }
    } else {
      if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
        setError('Quantity must be greater than zero for an included manual item.');
        return;
      }
    }

    let parsedWaste: number | undefined;
    if (wasteOverride.trim() !== '') {
      const w = Number(wasteOverride);
      if (!Number.isFinite(w) || w < 0 || w > 100) {
        setError('Waste override must be between 0% and 100%.');
        return;
      }
      parsedWaste = w;
    }

    const item: ProjectTakeoffManualItem = {
      id: initialItem?.id ?? `manual_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      tradePackageId,
      domain,
      specification: specTrim,
      ...(constructionUse.trim() ? { constructionUse: constructionUse.trim() } : {}),
      quantity: qtyNum,
      unit,
      sourceReference: srcTrim,
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(parsedWaste !== undefined ? { wastePercentOverride: parsedWaste } : {}),
      ...(excluded ? { excluded: true, exclusionReason: exclusionReason.trim() } : {}),
    };

    onSave(item);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={initialItem ? 'Edit Sourced Manual Quantity' : 'Add Sourced Manual Quantity'}
    >
      <div className="w-full max-w-lg rounded-xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-950/60">
          <div>
            <h2 className="text-sm font-bold text-slate-100">
              {initialItem ? 'Edit Sourced Manual Quantity' : 'Add Sourced Manual Quantity'}
            </h2>
            <p className="text-[11px] text-slate-400">
              Tracked separately from measured geometry with required source provenance.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Close manual item modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg bg-rose-950/60 border border-rose-500/40 px-3 py-2 text-rose-200"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-300">Trade Package</span>
              <select
                value={tradePackageId}
                onChange={(e) => setTradePackageId(e.target.value as TakeoffTradePackageId)}
                className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                {TAKEOFF_TRADE_PACKAGE_IDS.map((id) => (
                  <option key={id} value={id}>
                    {TAKEOFF_TRADE_PACKAGE_LABELS[id]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-300">Scope Domain</span>
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value as TakeoffManualItemDomain)}
                className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                {TAKEOFF_MANUAL_DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {DOMAIN_LABELS[d]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-300">
              Material & Specification <span className="text-rose-400">*</span>
            </span>
            <input
              type="text"
              value={specification}
              onChange={(e) => setSpecification(e.target.value)}
              placeholder='e.g., 3/4" Clear Gravel Driveway Base or 14/2 NMD90 Wire'
              className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-3 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-300">
                Quantity <span className="text-rose-400">*</span>
              </span>
              <input
                type="number"
                step="any"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="0.00"
                className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-300">Unit</span>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as QuantityUnit)}
                className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-300">Waste % (Opt.)</span>
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={wasteOverride}
                onChange={(e) => setWasteOverride(e.target.value)}
                placeholder="0%"
                className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-300">
              Source Reference (Provenance) <span className="text-rose-400">*</span>
            </span>
            <input
              type="text"
              value={sourceReference}
              onChange={(e) => setSourceReference(e.target.value)}
              placeholder='e.g., Site Plan A-01, Electrical Spec E-2, Contractor Field Measure'
              className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-300">Construction Use (Opt.)</span>
              <input
                type="text"
                value={constructionUse}
                onChange={(e) => setConstructionUse(e.target.value)}
                placeholder="e.g., Driveway Granular Base"
                className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-300">Note (Opt.)</span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note"
                className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="pt-1 border-t border-slate-800 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={excluded}
                onChange={(e) => setExcluded(e.target.checked)}
                className="rounded border-slate-600 bg-slate-950 text-amber-500 focus:ring-amber-500"
              />
              <span className="text-[11px] font-semibold text-slate-300">
                Exclude from purchasing schedule (requires reason)
              </span>
            </label>

            {excluded && (
              <input
                type="text"
                value={exclusionReason}
                onChange={(e) => setExclusionReason(e.target.value)}
                placeholder="Reason for exclusion (e.g., Owner supplied, Deferred to Phase 2)"
                className="w-full rounded-lg bg-slate-950 border border-amber-500/50 px-2.5 py-1.5 text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {initialItem ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{initialItem ? 'Save Changes' : 'Add Manual Item'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
