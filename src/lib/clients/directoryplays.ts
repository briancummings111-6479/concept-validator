import { getCachedPayload, setCachedPayload } from "@/lib/cache";
import {
  extractDirectoryPlaysSlug,
  parseDirectoryPlaysJson,
  type DirectoryPlaysPlay,
} from "@/lib/directoryplays-parser";
import { getDirectoryPlaysApiKey } from "@/lib/settings";

const DIRECTORYPLAYS_API_BASE = "https://directoryplays.com";

export interface DirectoryPlaysListQuery {
  q?: string;
  kind?: string;
  confidence?: string;
  money?: string;
  proof?: string;
  min_visits?: number;
  min_searches?: number;
  max_dr?: number;
  limit?: number;
  offset?: number;
  forceRefresh?: boolean;
}

export interface DirectoryPlaysListResponse {
  plays: DirectoryPlaysPlay[];
  total: number | null;
  limit: number;
  offset: number;
  fromCache: boolean;
}

type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>;

let customFetchForTests: FetchLike | null = null;

export function setDirectoryPlaysFetchForTests(fn: FetchLike | null): void {
  customFetchForTests = fn;
}

function getFetchImpl(): FetchLike {
  return customFetchForTests ?? fetch;
}

async function resolveApiKey(overrideKey?: string): Promise<string> {
  const key = overrideKey?.trim() || (await getDirectoryPlaysApiKey());
  if (!key) {
    throw new Error(
      "DirectoryPlays API key is not configured. Add your dp_... key in Settings → 6. DirectoryPlays Agent API."
    );
  }
  return key;
}

async function fetchDirectoryPlaysJson<T>(
  pathWithQuery: string,
  apiKey: string
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await getFetchImpl()(`${DIRECTORYPLAYS_API_BASE}${pathWithQuery}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      signal: controller.signal,
    });

    const text = await res.text();
    let parsed: unknown = null;
    if (text.trim()) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const apiErr =
        parsed &&
        typeof parsed === "object" &&
        typeof (parsed as { error?: unknown }).error === "string"
          ? String((parsed as { error?: string }).error)
          : null;

      if (res.status === 401 || res.status === 403) {
        throw new Error(
          apiErr ||
            "DirectoryPlays rejected the API key (HTTP 401/403). Check your dp_... key in Settings."
        );
      }
      if (res.status === 429) {
        throw new Error(
          apiErr ||
            "DirectoryPlays API rate limit reached (120 req/hr or 60 full plays/day). Cached plays still load at zero quota."
        );
      }
      if (res.status === 404) {
        throw new Error(apiErr || "DirectoryPlays play was not found (HTTP 404).");
      }
      throw new Error(
        apiErr || `DirectoryPlays API request failed (HTTP ${res.status}).`
      );
    }

    if (parsed === null) {
      throw new Error(
        "DirectoryPlays API returned a non-JSON response. Please retry in a moment."
      );
    }
    return parsed as T;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("DirectoryPlays API request timed out after 20s.");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export async function listDirectoryPlaysFromApi(
  query: DirectoryPlaysListQuery = {},
  options?: { apiKeyOverride?: string }
): Promise<DirectoryPlaysListResponse> {
  const apiKey = await resolveApiKey(options?.apiKeyOverride);

  const limit = Math.max(1, Math.min(50, Math.round(query.limit ?? 25)));
  const offset = Math.max(0, Math.round(query.offset ?? 0));

  const searchParams = new URLSearchParams();
  if (query.q?.trim()) searchParams.set("q", query.q.trim());
  if (query.kind?.trim()) searchParams.set("kind", query.kind.trim());
  if (query.confidence?.trim()) {
    searchParams.set("confidence", query.confidence.trim());
  }
  if (query.money?.trim()) searchParams.set("money", query.money.trim());
  if (query.proof?.trim()) searchParams.set("proof", query.proof.trim());
  if (typeof query.min_visits === "number" && query.min_visits > 0) {
    searchParams.set("min_visits", String(Math.round(query.min_visits)));
  }
  if (typeof query.min_searches === "number" && query.min_searches > 0) {
    searchParams.set("min_searches", String(Math.round(query.min_searches)));
  }
  if (typeof query.max_dr === "number" && query.max_dr >= 0) {
    searchParams.set("max_dr", String(Math.round(query.max_dr)));
  }
  searchParams.set("limit", String(limit));
  if (offset > 0) searchParams.set("offset", String(offset));

  const cachePayload = Object.fromEntries(searchParams.entries());
  const cached = await getCachedPayload<{
    plays: DirectoryPlaysPlay[];
    total: number | null;
  }>("directoryplays", "agent/plays", cachePayload, Boolean(query.forceRefresh));

  if (cached) {
    return {
      plays: cached.plays,
      total: cached.total,
      limit,
      offset,
      fromCache: true,
    };
  }

  const qs = searchParams.toString();
  const raw = await fetchDirectoryPlaysJson<unknown>(
    `/api/agent/plays${qs ? `?${qs}` : ""}`,
    apiKey
  );

  const parsed = parseDirectoryPlaysJson(raw);
  const plays = parsed?.plays ?? [];

  let total: number | null = null;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const rec = raw as Record<string, unknown>;
    const rawTotal = rec.total ?? rec.count ?? rec.total_count;
    if (typeof rawTotal === "number" && Number.isFinite(rawTotal)) {
      total = rawTotal;
    }
  }

  await setCachedPayload({
    provider: "directoryplays",
    endpoint: "agent/plays",
    payload: cachePayload,
    requestSummary: `DirectoryPlays list: ${qs || "default"}`,
    responseData: { plays, total },
    costUsd: 0,
    ttlDays: 1,
  });

  return {
    plays,
    total,
    limit,
    offset,
    fromCache: false,
  };
}

export async function fetchDirectoryPlayByIdFromApi(
  idOrUrl: string,
  options?: { forceRefresh?: boolean; apiKeyOverride?: string }
): Promise<{ play: DirectoryPlaysPlay; fromCache: boolean }> {
  const slug = extractDirectoryPlaysSlug(idOrUrl);
  if (!slug) {
    throw new Error("Invalid DirectoryPlays play ID or URL.");
  }

  const cached = await getCachedPayload<DirectoryPlaysPlay>(
    "directoryplays",
    "agent/play",
    { id: slug },
    Boolean(options?.forceRefresh)
  );
  if (cached) {
    return { play: cached, fromCache: true };
  }

  const apiKey = await resolveApiKey(options?.apiKeyOverride);
  const raw = await fetchDirectoryPlaysJson<unknown>(
    `/api/agent/play/${encodeURIComponent(slug)}`,
    apiKey
  );

  const parsed = parseDirectoryPlaysJson(raw);
  const play = parsed?.plays[0];
  if (!play) {
    throw new Error(
      `DirectoryPlays returned an unexpected payload for play "${slug}".`
    );
  }
  if (!play.id) {
    play.id = slug;
  }
  if (!play.link) {
    play.link = `https://directoryplays.com/plays/#play-${slug}`;
  }

  await setCachedPayload({
    provider: "directoryplays",
    endpoint: "agent/play",
    payload: { id: slug },
    requestSummary: `DirectoryPlays full play: ${slug}`,
    responseData: play,
    costUsd: 0,
    ttlDays: 30,
  });

  return { play, fromCache: false };
}

export async function testDirectoryPlaysConnection(
  apiKeyOverride?: string
): Promise<{
  ok: true;
  sampleTitle: string | null;
  totalCount: number | null;
}> {
  const apiKey = await resolveApiKey(apiKeyOverride);
  const raw = await fetchDirectoryPlaysJson<unknown>(
    "/api/agent/plays?limit=1",
    apiKey
  );
  const parsed = parseDirectoryPlaysJson(raw);
  const sampleTitle = parsed?.plays[0]?.title ?? null;

  let totalCount: number | null = null;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const rec = raw as Record<string, unknown>;
    const rawTotal = rec.total ?? rec.count ?? rec.total_count;
    if (typeof rawTotal === "number" && Number.isFinite(rawTotal)) {
      totalCount = rawTotal;
    }
  }

  return { ok: true, sampleTitle, totalCount };
}
