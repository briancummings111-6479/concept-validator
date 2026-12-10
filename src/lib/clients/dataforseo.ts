import {
  assertWithinSpendCap,
  getCachedPayload,
  hasValidCache,
  setCachedPayload,
} from "@/lib/cache";
import { getMonthlySpendCapUsd } from "@/lib/settings";
import {
  getOfflineDataForSeoKeywords,
  getOfflineDataForSeoSerp,
  type OfflineKeywordMetric,
  type OfflineSerpItem,
} from "./fixtures";

const DATAFORSEO_BASE = "https://api.dataforseo.com/v3";
const US_LOCATION_CODE = 2840;

// Conservative per-call cost estimates (USD) for pre-run previews and spend guardrails
export const EST_KEYWORD_BATCH_COST_USD = 0.05;
export const EST_SERP_BUNDLE_COST_USD = 0.025; // SERP + bulk_ranks + bulk_traffic

export type KeywordMetricRow = OfflineKeywordMetric;
export type SerpDomainRow = OfflineSerpItem;

export function normalizeDomain(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  try {
    const withProto = trimmed.includes("://") ? trimmed : `https://${trimmed}`;
    const host = new URL(withProto).hostname.toLowerCase();
    return host.startsWith("www.") ? host.slice(4) : host;
  } catch {
    return trimmed.replace(/^www\./, "").split("/")[0];
  }
}

export function isDataForSeoConfigured(): boolean {
  return Boolean(process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD);
}

function getAuthHeader(): string {
  const login = process.env.DATAFORSEO_LOGIN || "";
  const password = process.env.DATAFORSEO_PASSWORD || "";
  if (!login || !password) {
    throw new Error(
      "Missing DATAFORSEO_LOGIN or DATAFORSEO_PASSWORD in environment. Configure credentials or enable Offline Demo Mode in Settings."
    );
  }
  const encoded = Buffer.from(`${login}:${password}`).toString("base64");
  return `Basic ${encoded}`;
}

async function postDataForSeo<T>(
  path: string,
  body: unknown[]
): Promise<{ data: T; costUsd: number }> {
  const res = await fetch(`${DATAFORSEO_BASE}/${path.replace(/^\//, "")}`, {
    method: "POST",
    headers: {
      Authorization: getAuthHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(35_000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `DataForSEO HTTP ${res.status} on ${path}: ${text.slice(0, 220)}`
    );
  }

  const json = (await res.json()) as {
    cost?: number;
    status_code?: number;
    status_message?: string;
    tasks?: unknown[];
  };

  if (json.status_code && json.status_code >= 40000) {
    throw new Error(
      `DataForSEO API error ${json.status_code} on ${path}: ${json.status_message || "Unknown error"}`
    );
  }

  const costUsd =
    typeof json.cost === "number" && json.cost >= 0 ? json.cost : 0;
  return { data: json as T, costUsd };
}

export async function estimateDataForSeoPlanCost(params: {
  keywordSeeds?: string[];
  serpQueries?: string[];
  offline?: boolean;
}): Promise<{
  estimatedCostUsd: number;
  cachedCallsCount: number;
  liveCallsCount: number;
}> {
  if (params.offline) {
    return { estimatedCostUsd: 0, cachedCallsCount: 0, liveCallsCount: 0 };
  }

  let estimatedCostUsd = 0;
  let cachedCallsCount = 0;
  let liveCallsCount = 0;

  const cleanKeywords = (params.keywordSeeds ?? [])
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 12);

  if (cleanKeywords.length > 0) {
    const cached = await hasValidCache(
      "dataforseo",
      "keywords_volume_batch",
      { keywords: cleanKeywords, location_code: US_LOCATION_CODE }
    );
    if (cached) {
      cachedCallsCount += 1;
    } else {
      liveCallsCount += 1;
      estimatedCostUsd += EST_KEYWORD_BATCH_COST_USD;
    }
  }

  const cleanSerps = (params.serpQueries ?? [])
    .map((q) => q.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 3);

  for (const q of cleanSerps) {
    const cached = await hasValidCache("dataforseo", "serp_domain_bundle", {
      keyword: q,
      location_code: US_LOCATION_CODE,
    });
    if (cached) {
      cachedCallsCount += 1;
    } else {
      liveCallsCount += 1;
      estimatedCostUsd += EST_SERP_BUNDLE_COST_USD;
    }
  }

  return {
    estimatedCostUsd: Number(estimatedCostUsd.toFixed(4)),
    cachedCallsCount,
    liveCallsCount,
  };
}

export async function fetchKeywordMetrics(params: {
  keywords: string[];
  offline?: boolean;
  forceRefresh?: boolean;
}): Promise<{
  metrics: KeywordMetricRow[];
  fromCache: boolean;
  costUsd: number;
  warning?: string;
}> {
  const cleaned = Array.from(
    new Set(params.keywords.map((k) => k.trim().toLowerCase()).filter(Boolean))
  ).slice(0, 12);

  if (cleaned.length === 0) {
    return { metrics: [], fromCache: true, costUsd: 0 };
  }

  if (params.offline) {
    return {
      metrics: getOfflineDataForSeoKeywords(cleaned),
      fromCache: false,
      costUsd: 0,
    };
  }

  const cachePayload = {
    keywords: cleaned,
    location_code: US_LOCATION_CODE,
  };

  const cached = await getCachedPayload<KeywordMetricRow[]>(
    "dataforseo",
    "keywords_volume_batch",
    cachePayload,
    params.forceRefresh
  );
  if (cached) {
    return { metrics: cached, fromCache: true, costUsd: 0 };
  }

  if (!isDataForSeoConfigured()) {
    return {
      metrics: [],
      fromCache: false,
      costUsd: 0,
      warning:
        "DataForSEO credentials are not configured; skipped live search volume & CPC lookup.",
    };
  }

  const cap = await getMonthlySpendCapUsd();
  await assertWithinSpendCap(EST_KEYWORD_BATCH_COST_USD, cap);

  const { data, costUsd } = await postDataForSeo<{
    tasks?: {
      result?: {
        keyword?: string;
        search_volume?: number;
        cpc?: number;
      }[];
    }[];
  }>("keywords_data/google_ads/search_volume/live", [
    {
      keywords: cleaned,
      location_code: US_LOCATION_CODE,
      language_code: "en",
    },
  ]);

  const rawRows = data.tasks?.[0]?.result ?? [];
  const byKw = new Map<string, KeywordMetricRow>();
  for (const row of rawRows) {
    const k = String(row.keyword || "").trim().toLowerCase();
    if (!k) continue;
    byKw.set(k, {
      keyword: k,
      searchVolume: Number(row.search_volume ?? 0),
      cpc: Number((row.cpc ?? 0).toFixed(2)),
    });
  }

  const metrics: KeywordMetricRow[] = cleaned.map(
    (k) => byKw.get(k) ?? { keyword: k, searchVolume: 0, cpc: 0 }
  );

  await setCachedPayload({
    provider: "dataforseo",
    endpoint: "keywords_volume_batch",
    payload: cachePayload,
    requestSummary: `Keywords (${cleaned.length}): ${cleaned.slice(0, 3).join(", ")}`,
    responseData: metrics,
    costUsd,
  });

  return { metrics, fromCache: false, costUsd };
}

export async function fetchSerpAndDomainStrength(params: {
  query: string;
  offline?: boolean;
  forceRefresh?: boolean;
}): Promise<{
  items: SerpDomainRow[];
  fromCache: boolean;
  costUsd: number;
  warning?: string;
}> {
  const cleanQuery = params.query.trim().toLowerCase();
  if (!cleanQuery) {
    return { items: [], fromCache: true, costUsd: 0 };
  }

  if (params.offline) {
    return {
      items: getOfflineDataForSeoSerp(cleanQuery),
      fromCache: false,
      costUsd: 0,
    };
  }

  const cachePayload = {
    keyword: cleanQuery,
    location_code: US_LOCATION_CODE,
  };

  const cached = await getCachedPayload<SerpDomainRow[]>(
    "dataforseo",
    "serp_domain_bundle",
    cachePayload,
    params.forceRefresh
  );
  if (cached) {
    return { items: cached, fromCache: true, costUsd: 0 };
  }

  if (!isDataForSeoConfigured()) {
    return {
      items: [],
      fromCache: false,
      costUsd: 0,
      warning:
        "DataForSEO credentials are not configured; skipped live SERP & Domain Rank lookup.",
    };
  }

  const cap = await getMonthlySpendCapUsd();
  await assertWithinSpendCap(EST_SERP_BUNDLE_COST_USD, cap);

  let totalCost = 0;

  // 1. Top 10 Organic SERP
  const serpResp = await postDataForSeo<{
    tasks?: {
      result?: {
        items?: {
          type?: string;
          rank_group?: number;
          domain?: string;
          url?: string;
          title?: string;
          description?: string;
        }[];
      }[];
    }[];
  }>("serp/google/organic/live/advanced", [
    {
      keyword: cleanQuery,
      location_code: US_LOCATION_CODE,
      language_code: "en",
      depth: 10,
    },
  ]);
  totalCost += serpResp.costUsd;

  const organicItems = (serpResp.data.tasks?.[0]?.result?.[0]?.items ?? [])
    .filter((i) => i.type === "organic")
    .slice(0, 10);

  const uniqueDomains = Array.from(
    new Set(
      organicItems
        .map((i) => normalizeDomain(i.domain || i.url || ""))
        .filter(Boolean)
    )
  );

  const ranksByDomain = new Map<string, number>();
  const trafficByDomain = new Map<string, number>();

  if (uniqueDomains.length > 0) {
    try {
      const rankResp = await postDataForSeo<{
        tasks?: {
          result?: {
            items?: { target?: string; rank?: number }[];
          }[];
        }[];
      }>("backlinks/bulk_ranks/live", [{ targets: uniqueDomains }]);
      totalCost += rankResp.costUsd;

      for (const item of rankResp.data.tasks?.[0]?.result?.[0]?.items ?? []) {
        const dom = normalizeDomain(item.target || "");
        const raw = Number(item.rank ?? 0);
        // Normalize DataForSEO 0-1000 scale to 0-100 DR-like scale
        const normalized = raw > 100 ? Math.min(100, Math.round(raw / 10)) : raw;
        ranksByDomain.set(dom, normalized);
      }
    } catch {
      // Backlinks endpoint may be disabled on some accounts; fail gracefully
    }

    try {
      const trafficResp = await postDataForSeo<{
        tasks?: {
          result?: {
            items?: {
              target?: string;
              metrics?: { organic?: { etv?: number } };
            }[];
          }[];
        }[];
      }>("dataforseo_labs/google/bulk_traffic_estimation/live", [
        {
          targets: uniqueDomains,
          location_code: US_LOCATION_CODE,
          language_code: "en",
        },
      ]);
      totalCost += trafficResp.costUsd;

      for (const item of trafficResp.data.tasks?.[0]?.result?.[0]?.items ?? []) {
        const dom = normalizeDomain(item.target || "");
        const etv = Number(item.metrics?.organic?.etv ?? 0);
        trafficByDomain.set(dom, Math.round(etv));
      }
    } catch {
      // Traffic estimation endpoint optional; fail gracefully
    }
  }

  const items: SerpDomainRow[] = organicItems.map((raw, idx) => {
    const dom = normalizeDomain(raw.domain || raw.url || `result-${idx + 1}`);
    return {
      position: Number(raw.rank_group ?? idx + 1),
      domain: dom,
      url: raw.url || `https://${dom}/`,
      title: raw.title || dom,
      description: raw.description || "",
      domainRank: ranksByDomain.get(dom) ?? 0,
      estimatedMonthlyVisits: trafficByDomain.get(dom) ?? 0,
    };
  });

  await setCachedPayload({
    provider: "dataforseo",
    endpoint: "serp_domain_bundle",
    payload: cachePayload,
    requestSummary: `SERP + DR: "${cleanQuery}" (${items.length} results)`,
    responseData: items,
    costUsd: Number(totalCost.toFixed(5)),
  });

  return {
    items,
    fromCache: false,
    costUsd: Number(totalCost.toFixed(5)),
  };
}
