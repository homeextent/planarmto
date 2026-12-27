/**
 * Stage 1 Shared 2D CAD Drafting Core — Modifier Controller.
 *
 * Single source of truth for Ortho 90°, Shift, Hold-S freeform override,
 * grid snap, and HUD badge synchronization so pointer behavior and HUD
 * indicators never contradict each other.
 */

export interface ToolConstraintSpec {
  /** True only when a tool strictly requires orthogonal segments (default: false). */
  requiresOrtho?: boolean;
  /** True for opposite-corner rectangle tools where Ortho axis-lock does not apply to the diagonal. */
  isRectangleDiagonal?: boolean;
}

export interface ModifierInputState {
  /** Workspace HUD `Ortho 90°` toggle (`state.settings.orthoMode`). */
  orthoToggle: boolean;
  /** Live keyboard `Shift` state. */
  shiftHeld: boolean;
  /** Live keyboard `Hold-S` freeform override state. */
  holdSActive: boolean;
  /** Workspace `gridSnap` toggle. */
  gridSnap: boolean;
  /** Grid spacing in canonical decimal feet. */
  gridSnapSize: number;
  /** Optional angle snap increment in degrees (0 or undefined = off). */
  angleSnapIncrement?: number;
}

export type DraftHudBadge =
  | 'freeform_hold_s'
  | 'ortho_locked'
  | 'ortho_active'
  | 'none';

export interface ResolvedDraftModifiers {
  /** Effective orthogonal constraint applied to the current segment. */
  effectiveOrtho: boolean;
  /** True when `Hold-S` actively bypasses optional snaps, OST, and optional Ortho. */
  freeformOverride: boolean;
  /** True when optional snaps (OSNAP, edge, OST, grid) are enabled. */
  snapsEnabled: boolean;
  /** True when grid snapping is permitted after Hold-S resolution. */
  gridSnapEnabled: boolean;
  /** Grid spacing in canonical feet. */
  gridSnapSize: number;
  /** Optional angle snap increment in degrees (0 when bypassed or Ortho active). */
  angleSnapIncrement: number;
  /** Consistent HUD badge state so HUD never contradicts pointer behavior. */
  hudBadge: DraftHudBadge;
}

/**
 * Pure deterministic modifier resolution.
 *
 * Invariants:
 * - `Hold-S` always disables optional snaps (`snapsEnabled = false`, `gridSnapEnabled = false`).
 * - `Hold-S` releases `Ortho 90°` unless the active tool declares `requiresOrtho: true`,
 *   in which case `hudBadge` reports `'ortho_locked'` instead of claiming freeform.
 * - Opposite-corner rectangle tools (`isRectangleDiagonal: true`) never lock the diagonal to 90°.
 */
export function resolveDraftModifiers(
  input: ModifierInputState,
  constraint: ToolConstraintSpec = {}
): ResolvedDraftModifiers {
  const requiresOrtho = Boolean(constraint.requiresOrtho);
  const isRectangleDiagonal = Boolean(constraint.isRectangleDiagonal);
  const holdS = Boolean(input.holdSActive);

  if (holdS) {
    const effectiveOrtho = !isRectangleDiagonal && requiresOrtho;
    return {
      effectiveOrtho,
      freeformOverride: true,
      snapsEnabled: false,
      gridSnapEnabled: false,
      gridSnapSize: input.gridSnapSize,
      angleSnapIncrement: 0,
      hudBadge: effectiveOrtho ? 'ortho_locked' : 'freeform_hold_s',
    };
  }

  const effectiveOrtho =
    !isRectangleDiagonal && (requiresOrtho || input.orthoToggle || input.shiftHeld);

  const hudBadge: DraftHudBadge = requiresOrtho && !isRectangleDiagonal
    ? 'ortho_locked'
    : effectiveOrtho
      ? 'ortho_active'
      : 'none';

  const angleSnapIncrement =
    effectiveOrtho || isRectangleDiagonal
      ? 0
      : Math.max(0, input.angleSnapIncrement ?? 0);

  return {
    effectiveOrtho,
    freeformOverride: false,
    snapsEnabled: true,
    gridSnapEnabled: Boolean(input.gridSnap) && input.gridSnapSize > 0,
    gridSnapSize: input.gridSnapSize,
    angleSnapIncrement,
    hudBadge,
  };
}

/** Human-readable label for the top-center HUD override badge (null when none). */
export function getHudOverrideLabel(resolved: ResolvedDraftModifiers): string | null {
  switch (resolved.hudBadge) {
    case 'freeform_hold_s':
      return 'Freeform override (Hold S) — snaps & Ortho paused';
    case 'ortho_locked':
      return resolved.freeformOverride
        ? 'Snaps paused (Hold S) — tool requires Ortho 90°'
        : 'Ortho 90° locked by tool';
    case 'ortho_active':
      return null;
    case 'none':
      return null;
  }
}

/**
 * Stateful keyboard modifier tracker for transient `Shift` and `Hold-S` keys.
 * Call `resetTransient()` on window blur or tool switch to avoid stuck keys.
 */
export class DraftingModifierController {
  private shiftHeld = false;
  private holdSActive = false;

  get isShiftHeld(): boolean {
    return this.shiftHeld;
  }

  get isHoldSActive(): boolean {
    return this.holdSActive;
  }

  setShiftHeld(active: boolean): boolean {
    if (this.shiftHeld === active) return false;
    this.shiftHeld = active;
    return true;
  }

  setHoldSActive(active: boolean): boolean {
    if (this.holdSActive === active) return false;
    this.holdSActive = active;
    return true;
  }

  resetTransient(): boolean {
    if (!this.shiftHeld && !this.holdSActive) return false;
    this.shiftHeld = false;
    this.holdSActive = false;
    return true;
  }

  resolve(
    settings: Pick<
      ModifierInputState,
      'orthoToggle' | 'gridSnap' | 'gridSnapSize' | 'angleSnapIncrement'
    >,
    constraint: ToolConstraintSpec = {}
  ): ResolvedDraftModifiers {
    return resolveDraftModifiers(
      {
        ...settings,
        shiftHeld: this.shiftHeld,
        holdSActive: this.holdSActive,
      },
      constraint
    );
  }
}
