export const ENDPOINT_CAPTURE_PX = 15;
export const ENDPOINT_RELEASE_PX = 30;
export const TRACKING_DWELL_MS = 250;
export const TRACKING_CAPTURE_PX = 12;
export const TRACKING_RELEASE_PX = 18;

type Point = Readonly<{x: number; y: number}>;
export type TrackingAxis = 'x' | 'y';
export type TrackingReference = Readonly<{id: string; point: Point}>;

function sameReference(a: TrackingReference | null, b: TrackingReference | null) {
  return a?.id === b?.id && a?.point.x === b?.point.x && a?.point.y === b?.point.y;
}

/** One transient acquisition per placement context. Time and pointer events are supplied by the caller. */
export class ObjectSnapTracking<Reference extends TrackingReference = TrackingReference> {
  private pending: {reference: Reference; readyAt: number} | null = null;
  private reference: Reference | null = null;
  private axis: TrackingAxis | null = null;
  private bypass = false;

  get acquired() { return this.bypass ? null : this.reference; }
  get overridden() { return this.bypass; }

  reset() {
    this.reference = null;
    this.bypass = false;
    this.clearHover();
  }

  clearHover() {
    this.pending = null;
    this.axis = null;
  }

  setOverride(active: boolean) {
    if (active === this.bypass) return false;
    this.bypass = active;
    this.clearHover();
    return true;
  }

  retainEligible(references: readonly Reference[]) {
    if (this.reference && !references.some(reference => sameReference(reference, this.reference))) {
      this.reference = null;
      this.axis = null;
    }
    const pending = this.pending;
    if (pending && !references.some(reference => sameReference(reference, pending.reference))) {
      this.pending = null;
    }
  }

  /** Returns the remaining dwell for a stationary pointer, or null when no timer is needed. */
  hover(point: Point, scale: number, references: readonly Reference[], now: number): number | null {
    this.retainEligible(references);
    if (this.bypass) return null;
    let nearest: Reference | null = null;
    let distance = ENDPOINT_CAPTURE_PX;
    for (const reference of references) {
      const pixels = Math.hypot(point.x - reference.point.x, point.y - reference.point.y) * scale;
      if (pixels < distance || pixels === distance && (!nearest || reference.id < nearest.id)) {
        distance = pixels;
        nearest = reference;
      }
    }
    if (!nearest || sameReference(nearest, this.reference)) {
      this.pending = null;
      return null;
    }
    if (!this.pending || !sameReference(nearest, this.pending.reference)) {
      this.pending = {reference: nearest, readyAt: now + TRACKING_DWELL_MS};
    }
    if (now < this.pending.readyAt) return this.pending.readyAt - now;
    this.reference = nearest;
    this.clearHover();
    return null;
  }

  releaseGuide() { this.axis = null; }

  project(raw: Point, scale: number, travel?: {axis: TrackingAxis; start: Point}) {
    const reference = this.acquired;
    if (!reference) return null;
    const distance = (axis: TrackingAxis) => Math.abs(raw[axis] - reference.point[axis]) * scale;
    const eligible = (axis: TrackingAxis) => !travel ||
      travel.axis === axis && travel.start[axis] !== reference.point[axis];
    let axis = this.axis;
    if (!axis || !eligible(axis) || distance(axis) > TRACKING_RELEASE_PX) {
      const x = eligible('x') ? distance('x') : Infinity;
      const y = eligible('y') ? distance('y') : Infinity;
      axis = x <= y ? 'x' : 'y';
      if (distance(axis) > TRACKING_CAPTURE_PX || !eligible(axis)) axis = null;
    }
    this.axis = axis;
    if (!axis) return null;
    return {
      axis, reference,
      point: {...(travel?.start ?? raw), [axis]: reference.point[axis]},
    };
  }
}
