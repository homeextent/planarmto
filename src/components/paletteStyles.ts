export interface ToolGroupAccent {
  borderLeft: string;
  headerBg: string;
  headerHoverBg: string;
  titleText: string;
  chevronText: string;
}

export const PALETTE_SHELL_CLASS =
  'w-64 bg-slate-900 border-r border-slate-800 flex flex-col h-full overflow-y-auto select-none shrink-0 scrollbar-thin scrollbar-thumb-slate-800';

export const PALETTE_HEADER_WRAPPER_CLASS =
  'p-3 border-b border-slate-800 bg-slate-950/60 sticky top-0 z-10';

export const PALETTE_HEADER_TITLE_CLASS =
  'text-[11px] font-bold tracking-wider text-slate-400 uppercase';

export const PALETTE_BODY_CLASS = 'p-2 space-y-2.5';

export const PALETTE_DIVIDER_CLASS = 'border-t border-slate-800/80 my-1';

export const PALETTE_ACCENTS = {
  sky: {
    borderLeft: 'border-l-sky-400',
    headerBg: 'bg-sky-950/35',
    headerHoverBg: 'hover:bg-sky-950/55',
    titleText: 'text-sky-200',
    chevronText: 'text-sky-400',
  },
  cyan: {
    borderLeft: 'border-l-cyan-400',
    headerBg: 'bg-cyan-950/35',
    headerHoverBg: 'hover:bg-cyan-950/55',
    titleText: 'text-cyan-200',
    chevronText: 'text-cyan-400',
  },
  emerald: {
    borderLeft: 'border-l-emerald-400',
    headerBg: 'bg-emerald-950/35',
    headerHoverBg: 'hover:bg-emerald-950/55',
    titleText: 'text-emerald-200',
    chevronText: 'text-emerald-400',
  },
  amber: {
    borderLeft: 'border-l-amber-400',
    headerBg: 'bg-amber-950/35',
    headerHoverBg: 'hover:bg-amber-950/55',
    titleText: 'text-amber-200',
    chevronText: 'text-amber-400',
  },
  yellow: {
    borderLeft: 'border-l-yellow-400',
    headerBg: 'bg-yellow-950/35',
    headerHoverBg: 'hover:bg-yellow-950/55',
    titleText: 'text-yellow-200',
    chevronText: 'text-yellow-400',
  },
  blue: {
    borderLeft: 'border-l-blue-400',
    headerBg: 'bg-blue-950/35',
    headerHoverBg: 'hover:bg-blue-950/55',
    titleText: 'text-blue-200',
    chevronText: 'text-blue-400',
  },
  orange: {
    borderLeft: 'border-l-orange-400',
    headerBg: 'bg-orange-950/35',
    headerHoverBg: 'hover:bg-orange-950/55',
    titleText: 'text-orange-200',
    chevronText: 'text-orange-400',
  },
  violet: {
    borderLeft: 'border-l-violet-400',
    headerBg: 'bg-violet-950/35',
    headerHoverBg: 'hover:bg-violet-950/55',
    titleText: 'text-violet-200',
    chevronText: 'text-violet-400',
  },
} as const satisfies Record<string, ToolGroupAccent>;

export function paletteGroupHeaderClass(accent: ToolGroupAccent): string {
  return `w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border border-slate-800/80 border-l-4 ${accent.borderLeft} ${accent.headerBg} ${accent.headerHoverBg} text-[10px] font-bold uppercase tracking-wider ${accent.titleText} transition-colors cursor-pointer`;
}

export function paletteToolButtonClass(isActive: boolean): string {
  return `w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all text-left cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-300 ${
    isActive
      ? 'bg-sky-600 text-white font-semibold shadow-md shadow-sky-900/30 ring-1 ring-sky-400'
      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
  }`;
}

export function paletteKbdClass(isActive: boolean): string {
  return `shrink-0 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border ${
    isActive
      ? 'bg-sky-500/40 border-sky-300/60 text-white'
      : 'bg-slate-950/70 border-slate-700/80 text-slate-400'
  }`;
}
