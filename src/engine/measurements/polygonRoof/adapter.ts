import type { RoofEntity } from '../measurementTypes';
import { measureRoof, verticalChange } from '../roofMeasurements';
import { getDimensionalSupports,isVerifiedPolygonRoof, type PolygonRoofPoint, type VerifiedPolygonRoof } from './index';
import { realizePolygonRoofVertices } from './world';

type Plane = Extract<RoofEntity, {kind:'roofPlane'}>;
type Edge = Extract<RoofEntity, {kind:'roofEdge'}>;

export function buildPolygonRoofCandidate(
  geometry: VerifiedPolygonRoof,
  options: {
    workspaceId: string;
    existingEntities: readonly RoofEntity[];
    allocateId: () => string;
  },
): { entities: readonly RoofEntity[]; ledger: ReturnType<typeof measureRoof> } {
  if (!isVerifiedPolygonRoof(geometry)) throw Error('Polygon Roof adapter requires an issued verified geometry result.');

  // Roof entities use canonical world feet, with +X right and +Y down.
  const span = Math.max(...geometry.localRing.flat());
  const boundFt = Math.max(64 * Number.EPSILON * span, 1e-10);
  const realized = realizePolygonRoofVertices(geometry.vertices.map(vertex => vertex.point), geometry.coordinateOrigin, boundFt, geometry.confirmedPerimeter,getDimensionalSupports(geometry));
  const world = (point: PolygonRoofPoint) => {
    const result = realized.get(point);
    if (!result) throw Error('Polygon Roof geometry is missing a canonical vertex.');
    return result;
  };

  const ring = geometry.confirmedPerimeter;
  const last = ring[ring.length - 1];
  const count = last[0] === ring[0][0] && last[1] === ring[0][1] ? ring.length - 1 : ring.length;
  const covered = new Set<number>();
  for (const source of geometry.sources) {
    const a = world(geometry.localRing[source.id]);
    const b = world(geometry.localRing[(source.id + 1) % geometry.localRing.length]);
    const coord = source.axis === 0 ? a.x : a.y;
    const [u, v] = source.axis === 0 ? [a.y, b.y] : [a.x, b.x];
    const onSupport = (point: PolygonRoofPoint) => point[source.axis] === coord
      && point[1 - source.axis] >= Math.min(u, v) && point[1 - source.axis] <= Math.max(u, v);
    let low = Infinity, high = -Infinity;
    for (const index of source.originalSegments) {
      if (index < 0 || index >= count || covered.has(index)
        || !onSupport(ring[index]) || !onSupport(ring[(index + 1) % count])) {
        throw Error('Realized Polygon Roof perimeter differs from the confirmed trace.');
      }
      const start = ring[index][1 - source.axis], end = ring[(index + 1) % count][1 - source.axis];
      low = Math.min(low, start, end);
      high = Math.max(high, start, end);
      covered.add(index);
    }
    if (low !== Math.min(u, v) || high !== Math.max(u, v)) {
      throw Error('Realized Polygon Roof support endpoints differ from the confirmed trace.');
    }
  }
  if (covered.size !== count) throw Error('Realized Polygon Roof perimeter omits a confirmed segment.');

  const reserved = new Set(options.existingEntities.flatMap(entity => [
    entity.id, entity.physicalId, entity.assemblyId,
    entity.kind === 'roofPlane' || entity.kind === 'roofEdge' ? entity.roofGroupId : undefined,
    entity.kind === 'roofSurface' ? entity.derivation?.groupId : undefined,
  ]));
  const claim = (id: string) => {
    if (typeof id !== 'string' || !id.trim() || reserved.has(id)) throw Error('Polygon Roof identity allocation collision or invalid identity.');
    reserved.add(id);
    return id;
  };
  const groupKey = claim(options.allocateId());
  const roofGroupId = claim('roof-group:' + groupKey);
  const identity = () => {
    const id = claim(options.allocateId());
    return { id, physicalId: id, assemblyId: id, roofGroupId, source: Object.freeze({
      reference: 'Generated polygon hip roof',
      note: 'User-confirmed eave perimeter; relative elevation datum',
    }) };
  };
  const planes: Plane[] = geometry.faces.map(face => {
    const source = geometry.sources[face.source];
    const slopeDegrees = source.axis === 0 ? (source.inwardNormal > 0 ? 180 : 0) : (source.inwardNormal > 0 ? 270 : 90);
    const polygon = face.cycle.map(world);
    Object.freeze(polygon);
    return Object.freeze({ ...identity(), kind: 'roofPlane', polygon, slopeDegrees,
      pitchRise: geometry.pitchRise, elevationFt: face.firstElevationFt });
  });
  const elevationBound = 2 * boundFt * Math.max(1, geometry.pitchRise / 12);
  const elevations = new Map(geometry.vertices.map(vertex => [vertex.point, vertex.elevationFt]));
  const edges: Edge[] = geometry.edges.map(edge => {
    const start = world(edge.a), end = world(edge.b);
    const parents = edge.owners.map(owner => planes[owner]);
    for (const [local, endpoint] of [[edge.a, start], [edge.b, end]] as const) {
      const expected = elevations.get(local)!;
      for (const plane of parents) {
        const dz = verticalChange(plane.polygon[0], endpoint, plane.pitchRise, plane.slopeDegrees);
        if (dz === null || Math.abs(plane.elevationFt! + dz - expected) > elevationBound) {
          throw Error('Realized Polygon Roof edge does not preserve the verified relative elevations.');
        }
      }
    }
    const planeIds = parents.map(plane => plane.id);
    Object.freeze(planeIds);
    return Object.freeze({ ...identity(), kind: 'roofEdge', edgeType: edge.kind, start, end, planeIds,
      applicability: Object.freeze({ fascia: 'unspecified', gutter: 'unspecified', soffit: 'unspecified' }) });
  });

  const entities = Object.freeze([...planes, ...edges]);
  // measureRoof owns topology validation and quantity generation for the combined workspace.
  const ledger = measureRoof(options.workspaceId, [...options.existingEntities, ...entities]);
  return { entities, ledger };
}
