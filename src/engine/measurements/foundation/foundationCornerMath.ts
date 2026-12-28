/**
 * Stage 2 Foundation Option B — Deterministic 2D Corner & Junction Deduction Math.
 *
 * Computes exact net 2D concrete volumes for connected Foundation walls and
 * derived strip footings at any angle (90°, 45°, 135°, T-junctions, X-crossings,
 * and unequal-height stepped corners) without a 3D boolean prism solver.
 *
 * Also adds owner-confirmed stepped footing riser concrete volume:
 *   V_step = w_footing * d_footing * stepDropFt  (in CF; / 27 for CY)
 */

import type { FoundationWallGraph, GraphEdge, GraphNode } from './foundationWallGraph';

export interface SegmentVolumeResult {
  entityId: string;
  grossLengthFt: number;
  /** Positive reduces length (overlap deduction); negative extends into an outer corner. */
  startAdjustmentFt: number;
  endAdjustmentFt: number;
  netLengthFt: number;
  grossPlanAreaSF: number;
  netPlanAreaSF: number;
  netVolumeCF: number;
  stepDropCF: number;
  totalVolumeCF: number;
}

const COLLINEAR_DOT_THRESHOLD = -0.996; // ~175°–180° considered a through-wall splice
const MIN_SIN_ANGLE = 0.25; // Clamp extreme acute miter spikes (< ~14.5°)

/**
 * Outgoing unit vector from `node` along `edge`.
 */
function outgoingUnit(node: GraphNode, edge: GraphEdge): { ux: number; uy: number } {
  const isStart = edge.startNodeId === node.id;
  const dx = isStart ? edge.end.x - edge.start.x : edge.start.x - edge.end.x;
  const dy = isStart ? edge.end.y - edge.start.y : edge.start.y - edge.end.y;
  const len = Math.hypot(dx, dy) || 1;
  return { ux: dx / len, uy: dy / len };
}

/**
 * Deterministic priority comparison: taller height wins, then thicker width, then lexical ID.
 */
function comparePriority(a: GraphEdge, b: GraphEdge): number {
  if (Math.abs(a.heightFt - b.heightFt) > 1e-6) return b.heightFt - a.heightFt;
  if (Math.abs(a.widthFt - b.widthFt) > 1e-6) return b.widthFt - a.widthFt;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Solve 2D corner / junction length adjustments and concrete volumes for every edge
 * in a linear foundation graph (`foundationWall` or `stripFooting`).
 */
export function solveLinearGraphVolumes(
  graph: FoundationWallGraph
): Map<string, SegmentVolumeResult> {
  const startAdj = new Map<string, number>();
  const endAdj = new Map<string, number>();
  for (const edge of graph.edges) {
    startAdj.set(edge.id, 0);
    endAdj.set(edge.id, 0);
  }

  const addAdjustment = (node: GraphNode, edge: GraphEdge, deltaFt: number) => {
    if (edge.startNodeId === node.id) {
      startAdj.set(edge.id, (startAdj.get(edge.id) ?? 0) + deltaFt);
    } else {
      endAdj.set(edge.id, (endAdj.get(edge.id) ?? 0) + deltaFt);
    }
  };

  for (const node of graph.nodes) {
    const incident = node.edgeIds
      .map((id) => graph.edgeById.get(id))
      .filter((e): e is GraphEdge => Boolean(e));

    if (incident.length <= 1) continue;

    if (incident.length === 2) {
      const [e1, e2] = incident;
      const u1 = outgoingUnit(node, e1);
      const u2 = outgoingUnit(node, e2);
      const dot = Math.max(-1, Math.min(1, u1.ux * u2.ux + u1.uy * u2.uy));
      const sinTheta = Math.abs(u1.ux * u2.uy - u1.uy * u2.ux);

      // Nearly collinear 180° splice: zero overlap deduction
      if (dot <= COLLINEAR_DOT_THRESHOLD || sinTheta <= 1e-4) continue;

      // Equal height and equal width: symmetric mitered corner has exact net area = L * w
      if (
        Math.abs(e1.heightFt - e2.heightFt) <= 1e-6 &&
        Math.abs(e1.widthFt - e2.widthFt) <= 1e-6
      ) {
        continue;
      }

      // Unequal height (stepped wall) or unequal width:
      // Primary (taller/thicker) wall claims the corner box (+w_secondary / (2 sin θ))
      // while the abutting wall trims back to primary's face (-w_primary / (2 sin θ)).
      const [primary, secondary] =
        comparePriority(e1, e2) <= 0 ? [e1, e2] : [e2, e1];
      const clampedSin = Math.max(sinTheta, MIN_SIN_ANGLE);
      const primaryExtension = Math.min(
        secondary.widthFt,
        secondary.widthFt / (2 * clampedSin)
      );
      const secondaryDeduction = Math.min(
        secondary.lengthFt,
        primary.widthFt / (2 * clampedSin)
      );
      // Negative adjustment extends primary into outer corner; positive trims secondary
      addAdjustment(node, primary, -primaryExtension);
      addAdjustment(node, secondary, secondaryDeduction);
      continue;
    }

    // Degree >= 3 (T-junction, Y-junction, or X-crossing):
    // Find best collinear through-wall pair (highest priority) if one exists.
    let throughPair: [GraphEdge, GraphEdge] | null = null;
    for (let i = 0; i < incident.length; i++) {
      for (let j = i + 1; j < incident.length; j++) {
        const a = incident[i];
        const b = incident[j];
        const ua = outgoingUnit(node, a);
        const ub = outgoingUnit(node, b);
        const dot = ua.ux * ub.ux + ua.uy * ub.uy;
        if (dot <= COLLINEAR_DOT_THRESHOLD) {
          if (
            !throughPair ||
            comparePriority(a, throughPair[0]) < 0
          ) {
            throughPair = [a, b];
          }
        }
      }
    }

    if (throughPair) {
      const [mainA, mainB] = throughPair;
      const uMain = outgoingUnit(node, mainA);
      const mainWidth = Math.max(mainA.widthFt, mainB.widthFt);
      for (const edge of incident) {
        if (edge.id === mainA.id || edge.id === mainB.id) continue;
        const uBranch = outgoingUnit(node, edge);
        const sinPhi = Math.max(
          Math.abs(uMain.ux * uBranch.uy - uMain.uy * uBranch.ux),
          MIN_SIN_ANGLE
        );
        const deduction = Math.min(edge.lengthFt, mainWidth / (2 * sinPhi));
        addAdjustment(node, edge, deduction);
      }
    } else {
      // Non-collinear 3+ way junction (e.g. Y-junction): dominant edge runs full;
      // others trim back to dominant edge's half-width.
      const sorted = [...incident].sort(comparePriority);
      const dominant = sorted[0];
      const uDom = outgoingUnit(node, dominant);
      for (const edge of sorted.slice(1)) {
        const uBranch = outgoingUnit(node, edge);
        const sinPhi = Math.max(
          Math.abs(uDom.ux * uBranch.uy - uDom.uy * uBranch.ux),
          MIN_SIN_ANGLE
        );
        const deduction = Math.min(edge.lengthFt, dominant.widthFt / (2 * sinPhi));
        addAdjustment(node, edge, deduction);
      }
    }
  }

  const results = new Map<string, SegmentVolumeResult>();
  for (const edge of graph.edges) {
    const sAdj = startAdj.get(edge.id) ?? 0;
    const eAdj = endAdj.get(edge.id) ?? 0;
    const netLengthFt = Math.max(0, edge.lengthFt - sAdj - eAdj);
    const grossPlanAreaSF = edge.lengthFt * edge.widthFt;
    const netPlanAreaSF = netLengthFt * edge.widthFt;
    const netVolumeCF = netPlanAreaSF * edge.heightFt;

    // Owner-confirmed stepped footing riser volume: w_footing * d_footing * stepDropFt
    const stepDropFt =
      edge.entity.kind === 'stripFooting' &&
      typeof edge.entity.foundation?.stepDropFt === 'number' &&
      edge.entity.foundation.stepDropFt > 0
        ? edge.entity.foundation.stepDropFt
        : 0;
    const stepDropCF =
      stepDropFt > 0 ? edge.widthFt * edge.heightFt * stepDropFt : 0;

    results.set(edge.id, {
      entityId: edge.id,
      grossLengthFt: edge.lengthFt,
      startAdjustmentFt: sAdj,
      endAdjustmentFt: eAdj,
      netLengthFt,
      grossPlanAreaSF,
      netPlanAreaSF,
      netVolumeCF,
      stepDropCF,
      totalVolumeCF: netVolumeCF + stepDropCF,
    });
  }

  return results;
}
