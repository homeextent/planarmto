import type { CadNode, CadWall } from '../../types';
import { getWallGeometry } from '../../engine/cadMath';
import { isExteriorEnvelopeWall } from '../../engine/measurements/floor/exteriorEnvelope';

const COLLINEAR_DOT_THRESHOLD = 0.99;

/**
 * Computes per-endpoint 2D canvas stroke offsets (in canonical feet) for non-exterior
 * Floor partition walls, strictly decoupled from FLR-05B framing setbacks in wallMeasurements.ts.
 *
 * Sign convention (rendered with ctx.lineCap = 'butt'):
 * - Positive offset: extend outward past the endpoint node.
 * - Negative offset: retract inward from the endpoint node toward the opposite endpoint.
 * - Zero offset: terminate flush at the exact node coordinate.
 */
export function computePartitionVisualEndpointOffsets(
  wall: CadWall,
  allWalls: CadWall[],
  nodeMap: Map<string, CadNode>,
  isExterior: boolean
): { startOffset: number; endOffset: number } {
  if (isExterior || wall.wallType === 'foundation_wall') {
    return { startOffset: 0, endOffset: 0 };
  }
  const geom = getWallGeometry(wall, nodeMap);
  if (!geom || geom.length <= 1e-9) {
    return { startOffset: 0, endOffset: 0 };
  }

  const offsetAt = (nodeId: string): number => {
    const neighbors: Array<{
      wall: CadWall;
      dir: { x: number; y: number };
      absDot: number;
      isExt: boolean;
    }> = [];

    for (const other of allWalls) {
      if (other.id === wall.id || other.wallType === 'foundation_wall') continue;
      if (other.startNodeId !== nodeId && other.endNodeId !== nodeId) continue;
      const og = getWallGeometry(other, nodeMap);
      if (!og || og.length <= 1e-9) continue;
      const absDot = Math.abs(geom.dir.x * og.dir.x + geom.dir.y * og.dir.y);
      neighbors.push({
        wall: other,
        dir: og.dir,
        absDot,
        isExt: isExteriorEnvelopeWall(other),
      });
    }

    // 1. Free endpoint (degree 1): terminate flush at node
    if (neighbors.length === 0) return 0;

    // 2. Continuous through-wall (T-junction host, inline split, or 4-way cross): meet flush at node
    if (neighbors.some((n) => n.absDot >= COLLINEAR_DOT_THRESHOLD)) {
      return 0;
    }

    // 3. Branch terminating at a T-junction host:
    //    meets an exterior wall OR meets a pair of collinear interior walls at nodeId
    let hostMaxHalfT = 0;
    let hasHost = false;

    for (const n of neighbors) {
      if (n.isExt) {
        hasHost = true;
        hostMaxHalfT = Math.max(hostMaxHalfT, n.wall.thickness / 2);
      }
    }

    for (let i = 0; i < neighbors.length; i++) {
      for (let j = i + 1; j < neighbors.length; j++) {
        const pairDot = Math.abs(
          neighbors[i].dir.x * neighbors[j].dir.x + neighbors[i].dir.y * neighbors[j].dir.y
        );
        if (pairDot >= COLLINEAR_DOT_THRESHOLD) {
          hasHost = true;
          hostMaxHalfT = Math.max(
            hostMaxHalfT,
            neighbors[i].wall.thickness / 2,
            neighbors[j].wall.thickness / 2
          );
        }
      }
    }

    if (hasHost) {
      return -hostMaxHalfT;
    }

    // 4. Interior-to-Interior L-corner: extend by +other.thickness / 2 so equal and mixed-thickness
    //    corners (e.g. 2x4 meeting 2x6 plumbing wall) terminate flush at both outer faces
    let cornerMaxHalfT = 0;
    for (const n of neighbors) {
      cornerMaxHalfT = Math.max(cornerMaxHalfT, n.wall.thickness / 2);
    }
    return cornerMaxHalfT;
  };

  return {
    startOffset: offsetAt(wall.startNodeId),
    endOffset: offsetAt(wall.endNodeId),
  };
}
