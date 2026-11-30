import { useId } from 'react';

const presets = [3, 4, 6, 8, 10, 12];
const maximumPitch = 48;

export function assemblyPitch(value: string, minimum: number): number | null {
  if (!value.trim()) return null;
  const pitch = Number(value);
  return Number.isFinite(pitch) && pitch > 0 && pitch >= minimum && pitch <= maximumPitch ? pitch : null;
}

export function RoofAssemblyPitch({value, minimum, onChange}: {
  value: string;
  minimum: number;
  onChange: (value: string) => void;
}) {
  const inputId = useId();
  const pitch = assemblyPitch(value, minimum);
  const lower = pitch === null ? null : Math.ceil(pitch) - 1;
  const upper = pitch === null ? null : Math.floor(pitch) + 1;
  const stepDown = lower !== null && lower >= 1 ? lower : null;
  const stepUp = upper !== null && upper <= maximumPitch ? upper : null;
  const stepClass = 'rounded bg-slate-800 px-2 py-1 disabled:opacity-40';
  return <div className="space-y-1">
    <label className="block" htmlFor={inputId}>Pitch rise per 12</label>
    <div className="flex gap-1">
      <input id={inputId} className="min-w-0 w-full rounded bg-slate-800 p-2 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" type="number"
        min={minimum} max={maximumPitch} step="any" value={value} aria-invalid={pitch === null}
        onChange={event => onChange(event.target.value)}
        onKeyDown={event => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          const next = event.key === 'ArrowDown' ? stepDown : stepUp;
          if (next !== null) onChange(String(next));
        }}/>
      <button type="button" className={stepClass} aria-label="Decrease pitch" disabled={stepDown === null}
        onClick={() => onChange(String(stepDown))}>−</button>
      <button type="button" className={stepClass} aria-label="Increase pitch" disabled={stepUp === null}
        onClick={() => onChange(String(stepUp))}>+</button>
    </div>
    <div className="flex flex-wrap gap-1">
      {presets.map(preset => <button key={preset} type="button" className={stepClass}
        aria-pressed={pitch === preset} onClick={() => onChange(String(preset))}>{preset}:12</button>)}
    </div>
  </div>;
}
