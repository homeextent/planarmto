import type { Point } from '../measurementTypes';
import type { PolygonRoofPoint } from './index';

export function realizePolygonRoofVertices(
  localPoints: readonly PolygonRoofPoint[],
  origin: PolygonRoofPoint,
  boundFt: number,
  confirmedPerimeter: readonly PolygonRoofPoint[] = [],
  verifiedSupports?: readonly ReadonlyMap<number,number>[],
): ReadonlyMap<PolygonRoofPoint, Point> {
  const realized = new Map<PolygonRoofPoint, Point>();
  const occupied = new Set<string>();
  const supports=[new Map<number,number>(),new Map<number,number>()];
  if(!verifiedSupports)for(const point of confirmedPerimeter)for(const dim of [0,1]){
    const local=point[dim]-origin[dim], previous=supports[dim].get(local);
    if(previous!==undefined&&previous!==point[dim])throw Error('Distinct world supports collide in local coordinates.');
    supports[dim].set(local,point[dim]);
  }
  for (const local of localPoints) {
    const [u, v] = local;
    const x = (verifiedSupports??supports)[0].get(u) ?? origin[0] + u;
    const y = (verifiedSupports??supports)[1].get(v) ?? origin[1] + v;
    const key = JSON.stringify([x, y]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw Error('Polygon Roof world coordinates are not finite.');
    if (occupied.has(key)) throw Error('Distinct Polygon Roof vertices collide in world coordinates.');
    occupied.add(key);
    realized.set(local, Object.freeze({ x, y }));
  }
  for (const [local, point] of realized) {
    if (Math.abs(point.x - origin[0] - local[0]) > boundFt
      || Math.abs(point.y - origin[1] - local[1]) > boundFt) {
      throw Error('Polygon Roof world coordinates lose required precision.');
    }
  }
  return realized;
}
