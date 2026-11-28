import {verifyExactEvidence} from './exactVerification';
import {dimensionalInput} from './dimensional';
import {realize,reconstruct,type Draft} from '../../roofPolygonDraftCore';
import {snapshotConfirmed,hasDimensionalEvidence} from './confirmedSnapshot';
import { normalize, solve, type PhysicalEdge, type Point } from './solver';
import { verify } from './verify';

const verifiedGeometry = Symbol('verified polygon roof geometry');
const verifiedResults = new WeakSet<VerifiedPolygonRoof>();
export type PolygonRoofPoint = readonly [number, number];
type VerifiedSource = Readonly<{
  id: number;
  axis: 0 | 1;
  inwardNormal: -1 | 1;
  supportCoordinate: number;
  originalSegments: readonly number[];
}>;

export type VerifiedPolygonRoof = Readonly<{
  [verifiedGeometry]: true;
  coordinateOrigin: PolygonRoofPoint;
  confirmedPerimeter: readonly PolygonRoofPoint[];
  localRing: readonly PolygonRoofPoint[];
  pitchRise: number;
  relativeEaveElevationFt: 0;
  sources: readonly VerifiedSource[];
  vertices: readonly Readonly<{ point: PolygonRoofPoint; elevationFt: number }>[];
  faces: readonly Readonly<{ source: number; cycle: readonly PolygonRoofPoint[]; firstElevationFt: number }>[];
  edges: readonly Readonly<Omit<PhysicalEdge, 'a' | 'b' | 'owners'> & {
    a: PolygonRoofPoint; b: PolygonRoofPoint; owners: readonly number[];
  }>[];
}>;

export type PolygonRoofGeneration =
  | { ok: true; geometry: VerifiedPolygonRoof; evidence?: Draft }
  | { ok: false; diagnostic: { phase: 'generation' | 'verification'; message: string } };

const equalPoint = (a: PolygonRoofPoint, b: PolygonRoofPoint) => a[0] === b[0] && a[1] === b[1];
const equalRing = (a: readonly PolygonRoofPoint[], b: readonly PolygonRoofPoint[]) =>
  a.length === b.length && a.every((point, i) => equalPoint(point, b[i]));
const cloneRing = (ring: readonly PolygonRoofPoint[]): Point[] => ring.map(point => [...point]);

/** Derive adapter-facing metadata from the confirmed input and independently checked face geometry. */
export function verifyPolygonRoof(
  confirmedPerimeter: readonly PolygonRoofPoint[],
  pitchRise: number,
  candidate: ReturnType<typeof solve>,
  dimensional?: Draft,
): VerifiedPolygonRoof {
  const confirmed = cloneRing(confirmedPerimeter);
  const input=dimensional?dimensionalInput(snapshotConfirmed(dimensional),pitchRise,true):undefined;
  const normalized = input?.normalization??normalize(confirmed, pitchRise);
  if(input&&!equalRing(input.world,confirmed))throw Error('Dimensional input mismatch.');
  if (candidate.pitch !== pitchRise || !equalRing(candidate.original, confirmed)
    || !equalRing(candidate.ring, normalized.ring) || !equalPoint(candidate.origin, normalized.origin)) {
    throw Error('Polygon Roof candidate does not match the confirmed perimeter and pitch.');
  }

  if(input)verifyExactEvidence(candidate,input.normalization,input.verifyWorld);
  else if(candidate.exactEvidence)throw Error('Confirmed dimensional evidence required.');

  const finitePoint = (point: PolygonRoofPoint) => point.length === 2 && point.every(Number.isFinite);
  if (candidate.faces.some(face => face.cycle.some(point => !finitePoint(point)))
    || candidate.edges.some(edge => !finitePoint(edge.a) || !finitePoint(edge.b))) {
    throw Error('Polygon Roof candidate contains an invalid numeric vertex.');
  }

  // The independent verifier computes its supports from the confirmed ring.
  // Its error bound comes from input normalization, never from the candidate.
  verify({ ...candidate, ...normalized, pitch: pitchRise });
  const sources: readonly VerifiedSource[] = Object.freeze(normalized.sources.map((edge, id) => Object.freeze({
    id,
    axis: edge.dim as 0 | 1,
    inwardNormal: edge.normal as -1 | 1,
    supportCoordinate: edge.coord,
    originalSegments: Object.freeze([...edge.original]),
  })));

  const points = new Map<string, PolygonRoofPoint>();
  const canonical = ([x, y]: PolygonRoofPoint): PolygonRoofPoint => {
    const key = JSON.stringify([x, y]);
    const existing = points.get(key);
    if (existing) return existing;
    const point = Object.freeze([x, y] as const);
    points.set(key, point);
    return point;
  };
  const height = (point: PolygonRoofPoint, source: VerifiedSource) =>
    source.inwardNormal * (point[source.axis] - source.supportCoordinate) * pitchRise / 12;
  const vertices = new Map<PolygonRoofPoint, Readonly<{ point: PolygonRoofPoint; elevationFt: number }>>();
  const faces = Object.freeze(candidate.faces.map(face => {
    const source = sources[face.source];
    const cycle = Object.freeze(face.cycle.map(canonical));
    for (const point of cycle) {
      const elevationFt = height(point, source);
      const assigned = vertices.get(point);
      if (assigned && Math.abs(assigned.elevationFt - elevationFt) > normalized.error) {
        throw Error('Polygon Roof faces disagree at a shared vertex.');
      }
      if (!assigned) vertices.set(point, Object.freeze({ point, elevationFt }));
    }
    return Object.freeze({ source: source.id, cycle, firstElevationFt: height(cycle[0], source) });
  }));

  const geometry = Object.freeze({
    [verifiedGeometry]: true as const,
    coordinateOrigin: Object.freeze(normalized.origin),
    confirmedPerimeter: Object.freeze(confirmed.map(point => Object.freeze(point))),
    localRing: Object.freeze(normalized.ring.map(canonical)),
    pitchRise,
    relativeEaveElevationFt: 0 as const,
    sources,
    vertices: Object.freeze([...vertices.values()]),
    faces,
    edges: Object.freeze(candidate.edges.map(edge => {
      const a = canonical(edge.a);
      const b = canonical(edge.b);
      const source = sources[edge.owners[0]];
      return Object.freeze({
        a, b, kind: edge.kind, owners: Object.freeze([...edge.owners]),
        length: Math.hypot(b[0] - a[0], b[1] - a[1], height(b, source) - height(a, source)),
      });
    })),
  });
  if(input) verifiedSupportMaps.set(geometry,input.correspondence);
  verifiedResults.add(geometry);
  return geometry;
}

/** Runtime provenance is tied to the exact object issued by verification. */
export function isVerifiedPolygonRoof(value: unknown): value is VerifiedPolygonRoof {
  return typeof value === 'object' && value !== null && verifiedResults.has(value as VerifiedPolygonRoof);
}

export function generateVerifiedPolygonRoof(
  confirmedPerimeter: readonly PolygonRoofPoint[],
  pitchRise: number,
): PolygonRoofGeneration {
  let phase: 'generation' | 'verification' = 'generation';
  try {
    const candidate = solve(cloneRing(confirmedPerimeter), pitchRise);
    phase = 'verification';
    return { ok: true, geometry: verifyPolygonRoof(confirmedPerimeter, pitchRise, candidate) };
  } catch (error) {
    return { ok: false, diagnostic: { phase, message: error instanceof Error ? error.message : String(error) } };
  }
}

const verifiedSupportMaps=new WeakMap<VerifiedPolygonRoof,readonly ReadonlyMap<number,number>[]>();
export function getDimensionalSupports(geometry:VerifiedPolygonRoof){
 const supports=verifiedSupportMaps.get(geometry);
 return supports?.map(map=>new Map(map));
}
/** Admit the original closed evidence before dispatching. Invalid evidence never falls back. */
export function generateConfirmedRoof(
  ring: readonly PolygonRoofPoint[],
  pitch: number,
  evidence?: Draft,
): PolygonRoofGeneration {
  if (evidence === undefined) return generateVerifiedPolygonRoof(ring, pitch);

  let phase: 'generation' | 'verification' = 'generation';
  try {
    const snapshot = snapshotConfirmed(evidence);
    if (!hasDimensionalEvidence(snapshot)) {
      const world = realize(snapshot, reconstruct(snapshot)).world;
      if (!equalRing(world, ring)) throw Error('Confirmed perimeter evidence does not match the traced perimeter.');
      const result = generateVerifiedPolygonRoof(ring, pitch);
      return result.ok ? {...result, evidence: snapshot} : result;
    }
    const input = dimensionalInput(snapshot, pitch);
    if (!equalRing(input.world, ring)) throw Error('Confirmed perimeter evidence does not match the traced perimeter.');
    const candidate = solve(input.world, pitch, input.normalization);
    phase = 'verification';
    return {ok: true, geometry: verifyPolygonRoof(ring, pitch, candidate, snapshot), evidence: snapshot};
  } catch (error) {
    return {ok: false, diagnostic: {phase, message: error instanceof Error ? error.message : String(error)}};
  }
}
