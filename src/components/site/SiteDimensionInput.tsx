import React, { useEffect, useId, useState } from 'react';

interface SiteDimensionInputProps {
  label: string;
  ariaLabel: string;
  valueFt: number | null;
  /** True for shallow section thicknesses (`in` in Imperial, `mm` in Metric); false for deep earthwork (`ft` / `m`). */
  shallowSection: boolean;
  metric: boolean;
  placeholder?: string;
  labelAccessory?: React.ReactNode;
  onChangeFt: (nextFt: number | null) => void;
}

function ftToDisplay(valueFt: number | null, shallowSection: boolean, metric: boolean): string {
  if (valueFt === null || !Number.isFinite(valueFt)) return '';
  if (shallowSection) {
    return metric
      ? String(Math.round(valueFt * 304.8))
      : String(Number((valueFt * 12).toFixed(2)));
  }
  return metric
    ? String(Number((valueFt * 0.3048).toFixed(2)))
    : String(Number(valueFt.toFixed(2)));
}

function displayToFt(raw: number, shallowSection: boolean, metric: boolean): number {
  if (shallowSection) {
    return metric ? raw / 304.8 : raw / 12;
  }
  return metric ? raw / 0.3048 : raw;
}

/**
 * Clearable dimension input enforcing `UWS-DRF-02` units:
 * - Shallow section thicknesses: `in` (Imperial) / `mm` (Metric)
 * - Deep earthworks: `ft` (Imperial) / `m` (Metric)
 * Clearing the field sets `null` (unquantified, never silent zero).
 */
export const SiteDimensionInput: React.FC<SiteDimensionInputProps> = ({
  label,
  ariaLabel,
  valueFt,
  shallowSection,
  metric,
  placeholder,
  labelAccessory,
  onChangeFt,
}) => {
  const inputId = useId();
  const [text, setText] = useState(() => ftToDisplay(valueFt, shallowSection, metric));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(ftToDisplay(valueFt, shallowSection, metric));
    }
  }, [valueFt, shallowSection, metric, focused]);

  const unitSuffix = shallowSection
    ? metric
      ? 'mm'
      : 'in'
    : metric
      ? 'm'
      : 'ft';

  const step = shallowSection
    ? metric
      ? 25
      : 1
    : metric
      ? 0.1
      : 0.5;

  return (
    <div className="block space-y-0.5">
      <div className="flex items-center justify-between gap-1">
        <label htmlFor={inputId} className="text-[10px] text-slate-400">
          {label} ({unitSuffix})
        </label>
        {labelAccessory && <div className="shrink-0">{labelAccessory}</div>}
      </div>
      <input
        id={inputId}
        type="number"
        aria-label={ariaLabel}
        min={0}
        step={step}
        placeholder={placeholder ?? 'Unspecified'}
        value={text}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setText(ftToDisplay(valueFt, shallowSection, metric));
        }}
        onChange={(e) => {
          const nextText = e.target.value;
          setText(nextText);
          if (nextText.trim() === '') {
            onChangeFt(null);
            return;
          }
          const parsed = Number(nextText);
          if (Number.isFinite(parsed) && parsed > 0) {
            onChangeFt(displayToFt(parsed, shallowSection, metric));
          }
        }}
        className="w-full rounded bg-slate-800 border border-slate-600 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500"
      />
    </div>
  );
};
