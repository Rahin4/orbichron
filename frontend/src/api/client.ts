// Types and fetch helpers for the Orbichron API (/api/v1).

export type Topic = 'gdp' | 'inflation' | 'trade' | 'energy' | 'context' | 'health' | 'poverty' | 'jobs_education';

export interface SourceRef {
  id: string;
  name: string;
  homepage: string | null;
  license: string;
  terms_url: string | null;
  attribution_text: string;
  data_url: string | null;
  code?: string | null;
}

export interface IndicatorSummary {
  id: string;
  name: string;
  short_name: string | null;
  topic: Topic;
  unit: string;
  value_type: string;
  decimals: number;
  description: string;
  coverage_note: string | null;
  higher_is_better: boolean | null;
  derived: boolean;
}

export interface IndicatorMeta extends IndicatorSummary {
  source: SourceRef;
  observations: number;
  countries: number;
  first_year: number | null;
  latest_year: number | null;
  latest_year_countries: number | null;
  default_year: number | null;
  years: number[];
}

export interface CatalogResponse {
  indicators: IndicatorMeta[];
  topics: { id: Topic; name: string; count: number }[];
}

export interface Country {
  iso3: string;
  iso2: string | null;
  name: string;
  region: string | null;
  income_level: string | null;
  capital?: string | null;
  lat?: number | null;
  lon?: number | null;
  metadata_source?: string;
}

export interface MapValue {
  iso3: string;
  value: number;
  rank: number;
}

export interface MapStats {
  min: number | null;
  max: number | null;
  median: number | null;
  count: number;
}

export interface MapResponse extends IndicatorMeta {
  year: number;
  scale: 'linear' | 'log';
  stats: MapStats;
  values: MapValue[];
}

export interface SeriesResponse extends IndicatorMeta {
  series: { iso3: string; name: string; points: [number, number][] }[];
}

export interface MedianResponse {
  indicator_id: string;
  name: string;
  unit: string;
  decimals: number;
  points: [number, number][];
}

export interface LatestValue {
  year: number;
  value: number;
  rank_desc: number;
  rank_asc: number;
  peers: number;
  previous_year?: number;
  change?: number;
  change_pct?: number | null;
}

export interface CountryIndicator extends IndicatorSummary {
  source: SourceRef;
  latest: LatestValue | null;
  points: [number, number][];
}

export interface CountryProfile {
  country: Country;
  indicators: CountryIndicator[];
}

export interface CompareRow {
  iso3: string;
  name: string;
  indicator_id: string;
  year: number;
  value: number;
  rank_desc: number;
  rank_asc: number;
  peers: number;
}

export interface CompareResponse {
  year: number | null;
  indicators: (IndicatorSummary & { source: SourceRef; target_year: number | null })[];
  countries: { iso3: string; name: string }[];
  rows: CompareRow[];
  series: { indicator_id: string; iso3: string; name: string; points: [number, number][] }[];
}

export interface GroupSeries {
  group: string;
  count: number;
  value: number | null;
  points: [number, number][];
}

export interface GroupCompareResponse extends IndicatorSummary {
  source: SourceRef;
  year: number;
  default_year: number | null;
  latest_year: number | null;
  group_by: 'region' | 'income';
  groups: GroupSeries[];
}

export interface SearchResponse {
  query: string;
  indicators: IndicatorSummary[];
  countries: { iso3: string; iso2: string | null; name: string; region: string | null }[];
}

export interface HealthResponse {
  status: string;
  counts: { observations: number; economies: number; indicators: number; catalogue_indicators: number };
  last_ingest: {
    run_id: number;
    source_id: string;
    items: number;
    ok_items: number;
    started_at: string | null;
    finished_at: string | null;
  }[];
  validation: {
    ok: boolean;
    generated_at: string | null;
    current_year: number | null;
    summary: { passed: number; warnings: number; failures: number };
  } | null;
  warehouse: { path: string; size_mb: number; updated_at: number };
}

export interface SourcesResponse {
  sources: SourceRef[];
}

export type QueryParams = Record<string, string | number | undefined | null>;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** API bases in priority order. In production these come from site.config.json
 *  via vite.config.ts (the Cloudflare edge cache Worker in front of the Render
 *  API). If the primary host fails to respond (wrong/renamed host, cold start),
 *  the direct API origin is tried next so a rename can't strand the site. In
 *  dev the list is just the same-origin Vite proxy to the local FastAPI server. */
const LOCALHOST_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const IS_LOCALHOST = LOCALHOST_RE.test(window.location.origin);

export const API_BASES: string[] = import.meta.env.DEV || IS_LOCALHOST
  ? // Localhost (dev or vite preview): same-origin /api via Vite's proxy to the
    // local backend — the live API's CORS allow-list blocks localhost origins.
    [(import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')]
  : [__API_BASE__, __API_ORIGIN__]
      .map((u) => String(u || '').replace(/\/$/, ''))
      .filter(Boolean);

export const API_BASE = API_BASES[0] ?? '';

export function apiUrl(path: string, params?: QueryParams, base: string = API_BASE): string {
  const search = new URLSearchParams();
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === '') continue;
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  return `${base}/api/v1${path}${query ? `?${query}` : ''}`;
}

/** Turn a raw TypeError from fetch() ("Failed to fetch" / network down /
 *  server asleep) into a message a person can act on. */
export function friendlyError(error: unknown): string {
  if (error instanceof TypeError) {
    return 'Could not reach the data server. Check your connection, then try again — if you just woke the site up, wait a few seconds for it to start.';
  }
  return error instanceof Error ? error.message : 'Unknown error';
}

async function fetchWithFallback(path: string, params: QueryParams | undefined, signal?: AbortSignal): Promise<Response> {
  let lastError: unknown;
  for (const base of API_BASES) {
    try {
      const response = await fetch(apiUrl(path, params, base), { signal, headers: { Accept: 'application/json' } });
      // A live-but-wrong host answers 404 for everything; treat that (and any
      // 5xx) as "try the next base" instead of surfacing a dead-end error.
      if (response.ok || (response.status >= 400 && response.status < 500 && response.status !== 404)) return response;
      lastError = new ApiError(response.status, `${response.status} ${response.statusText}`);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
      lastError = error;
    }
  }
  throw lastError ?? new TypeError('Failed to fetch');
}

export async function apiGet<T>(path: string, params?: QueryParams, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetchWithFallback(path, params, signal);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    if (error instanceof ApiError) throw error;
    throw new TypeError(friendlyError(error));
  }
  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`;
    try {
      const body = (await response.json()) as { detail?: unknown };
      if (body?.detail !== undefined) {
        detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      // Keep the status text when the body is not JSON.
    }
    throw new ApiError(response.status, detail);
  }
  return (await response.json()) as T;
}
