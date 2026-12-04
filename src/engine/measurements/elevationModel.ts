/**
 * ELEV-R1-A bounded elevation assembly identity contract.
 * Display names are never persistent physical identities; future ELEV-R1-B
 * traced surfaces, material regions, and openings associate via `id`.
 */
export interface ElevationAssemblyRecord {
  id: string;
  name: string;
  note?: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isNonEmptyString = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0;

function requireElevationValue(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error('Invalid elevation assembly: ' + message);
  }
}

export function validateElevationAssemblies(
  value: unknown
): asserts value is ElevationAssemblyRecord[] {
  requireElevationValue(Array.isArray(value), 'assemblies list missing');
  const seenIds = new Set<string>();
  for (const item of value) {
    requireElevationValue(isRecord(item), 'assembly must be an object');
    requireElevationValue(isNonEmptyString(item.id), 'assembly ID missing');
    requireElevationValue(!seenIds.has(item.id), 'duplicate assembly ID');
    seenIds.add(item.id);
    requireElevationValue(isNonEmptyString(item.name), 'assembly name missing');
    if (item.note !== undefined) {
      requireElevationValue(typeof item.note === 'string', 'assembly note must be a string');
    }
  }
}
