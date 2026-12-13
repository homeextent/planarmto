/**
 * RETAIL-SYNC-R1 — Frontend client for the allowlisted WordPress Retail Price Feed proxy.
 *
 * Calls `GET ${window.planarMTOConfig.restUrl}retail-feed` with `X-WP-Nonce` and
 * `credentials: 'same-origin'`. Never accesses external retail URLs directly from
 * the browser and never exposes the underlying Google Sheets URL.
 */

export interface RetailCatalogueFeedResponse {
  csv: string;
  fetchedAt: string;
  sourceLabel: string;
}

export function isRetailFeedSyncAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const cfg = window.planarMTOConfig;
  return Boolean(cfg && cfg.restUrl && cfg.retailFeedConfigured === true);
}

export async function fetchRetailCatalogueFeed(): Promise<RetailCatalogueFeedResponse> {
  if (typeof window === 'undefined' || !window.planarMTOConfig?.restUrl) {
    throw new Error('Retail price sync requires WordPress hosting. Use Import CSV for offline sync.');
  }
  const { restUrl, nonce, retailFeedConfigured } = window.planarMTOConfig;
  if (!retailFeedConfigured) {
    throw new Error('Retail price feed is not configured in WordPress Admin → PlanarMTO.');
  }

  const base = restUrl.endsWith('/') ? restUrl : `${restUrl}/`;
  const endpoint = `${base}retail-feed`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(nonce ? { 'X-WP-Nonce': nonce } : {}),
      },
    });
  } catch {
    throw new Error('Network error while contacting the retail price feed proxy. Check your connection or import a CSV manually.');
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const serverMsg =
      payload && typeof payload === 'object' && 'message' in payload && typeof (payload as { message?: unknown }).message === 'string'
        ? (payload as { message: string }).message
        : null;
    if (response.status === 401 || response.status === 403) {
      throw new Error(serverMsg || 'Access denied. Sign in to WordPress or re-enter your Beta Access Code to sync retail prices.');
    }
    throw new Error(serverMsg || `Retail price feed request failed (HTTP ${response.status}).`);
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof (payload as { csv?: unknown }).csv !== 'string' ||
    !(payload as { csv: string }).csv.trim()
  ) {
    throw new Error('Retail price feed returned an empty or malformed response.');
  }

  const typed = payload as { csv: string; fetchedAt?: unknown; sourceLabel?: unknown };
  return {
    csv: typed.csv,
    fetchedAt: typeof typed.fetchedAt === 'string' ? typed.fetchedAt : new Date().toISOString(),
    sourceLabel:
      typeof typed.sourceLabel === 'string' && typed.sourceLabel.trim()
        ? typed.sourceLabel.trim()
        : 'Published Retail Feed',
  };
}
