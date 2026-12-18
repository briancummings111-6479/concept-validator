import {
  assertWithinSpendCap,
  getCachedPayload,
  hasValidCache,
  setCachedPayload,
} from "@/lib/cache";
import { getMonthlySpendCapUsd } from "@/lib/settings";
import {
  getOfflineDataForSeoKeywords,
  getOfflineDataForSeoSerpLandscape,
  type OfflineKeywordMetric,
  type OfflineSerpAiOverview,
  type OfflineSerpForumResult,
  type OfflineSerpItem,
  type OfflineSerpLandscape,
  type OfflineSerpLandscapeMetrics,
  type OfflineSerpPaidAd,
} from "./fixtures";

const DATAFORSEO_BASE = "https://api.dataforseo.com/v3";
const US_LOCATION_CODE = 2840;
export const SERP_LANDSCAPE_CACHE_ENDPOINT = "serp_landscape_bundle_v2";

// Conservative per-call cost estimates (USD) for pre-run previews and spend guardrails
export const EST_KEYWORD_BATCH_COST_USD = 0.05;
export const EST_SERP_BUNDLE_COST_USD = 0.027; // SERP (+$0.002 max async AI overview, refunded if absent) + bulk_ranks + bulk_traffic

export type KeywordMetricRow = OfflineKeywordMetric;
export type SerpDomainRow = OfflineSerpItem;
export type SerpPaidAdRow = OfflineSerpPaidAd;
export type SerpAiOverviewSummary = OfflineSerpAiOverview;
export type SerpForumRow = OfflineSerpForumResult;
export type SerpLandscapeMetrics = OfflineSerpLandscapeMetrics;
export type SerpLandscapeBundle = OfflineSerpLandscape;

export interface RawDataForSeoSerpItem {
  type?: string;
  rank_group?: number;
  domain?: string;
  url?: string;
  title?: string;
  description?: string;
  markdown?: string;
  text?: string;
  references?: {
    source?: string;
    domain?: string;
    url?: string;
    title?: string;
    text?: string;
  }[];
  related_searches?: (string | { title?: string; query?: string })[];
  items?: (
    | string
    | {
        type?: string;
        title?: string;
        query?: string;
        text?: string;
        markdown?: string;
        domain?: string;
        url?: string;
        source?: string;
        references?: {
          source?: string;
          domain?: string;
          url?: string;
          title?: string;
          text?: string;
        }[];
      }
  )[];
}

const KNOWN_FORUM_DOMAINS = [
  "reddit.com",
  "quora.com",
  "news.ycombinator.com",
  "stackexchange.com",
  "stackoverflow.com",
  "community.",
  "forum.",
];

function isForumDomainOrUrl(domain: string, url?: string): boolean {
  const d = domain.toLowerCase();
  const u = (url || "").toLowerCase();
  if (
    KNOWN_FORUM_DOMAINS.some(
      (f) => d === f || d.endsWith(`.${f}`) || d.startsWith(f)
    )
  ) {
    return true;
  }
  return (
    u.includes("facebook.com/groups/") ||
    u.includes("/forums/") ||
    u.includes("/community/")
  );
}

const UGC_DOMAINS = [
  "reddit.com",
  "quora.com",
  "facebook.com",
  "youtube.com",
  "tiktok.com",
  "instagram.com",
  "pinterest.com",
];

const AGGREGATOR_AD_DOMAINS = [
  "indeed.com",
  "ziprecruiter.com",
  "glassdoor.com",
  "jooble.org",
  "flexjobs.com",
  "monster.com",
  "careerbuilder.com",
  "simplyhired.com",
  "yelp.com",
  "tripadvisor.com",
  "amazon.com",
  "ebay.com",
  "walmart.com",
  "angi.com",
  "thumbtack.com",
  "yellowpages.com",
  "bbb.org",
  "nextdoor.com",
  "linkedin.com",
  "facebook.com",
  "instagram.com",
  "tiktok.com",
  "youtube.com",
  "google.com",
  "g2.com",
  "capterra.com",
  "trustpilot.com",
  "expedia.com",
  "booking.com",
  "airbnb.com",
  "vrbo.com",
  "zillow.com",
  "realtor.com",
  "apartments.com",
];

function matchesDomainList(domain: string, list: string[]): boolean {
  const clean = normalizeDomain(domain);
  if (!clean) return false;
  return list.some((entry) => clean === entry || clean.endsWith(`.${entry}`));
}

export function isUgcDomain(domain: string): boolean {
  return matchesDomainList(domain, UGC_DOMAINS);
}

export function isAggregatorAdDomain(domain: string): boolean {
  return matchesDomainList(domain, AGGREGATOR_AD_DOMAINS);
}

const LIST_DIRECTORY_URL_RE =
  /\/(jobs|search|directory|near-me|listings?|companies|browse|find|locations?|providers?|state|city)\b|(?:^|\/\/)(?:careers|jobs)\.|indeed\.|ziprecruiter\.|linkedin\.com\/jobs|glassdoor\.|yelp\.|tripadvisor\.|bringfido\.|hipcamp\.|alltrails\.|zocdoc\.|psychologytoday\.|healthgrades\./i;

const LIST_DIRECTORY_TITLE_RE =
  /\b\d[\d,]*\s+.{0,30}(?:jobs?|listings?|results|places|providers|cabins|clinics|vets|shops|sites|companies)\b|\b(?:jobs?|best .+|top \d+.+)\s+(?:in|near)\b|\b(?:directory|finder|locator|hiring now)\b/i;

export function isListOrDirectoryResult(
  item: Pick<SerpDomainRow, "domain" | "url" | "title">
): boolean {
  if (isUgcDomain(item.domain)) return false;
  const url = (item.url || "").toLowerCase();
  const title = (item.title || "").toLowerCase();
  return LIST_DIRECTORY_URL_RE.test(url) || LIST_DIRECTORY_TITLE_RE.test(title);
}

function cleanSnippet(raw: string, maxLen = 520): string {
  const normalized = raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#*_`>]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

export function extractSerpLandscapeFromRaw(
  query: string,
  rawItems: RawDataForSeoSerpItem[],
  organicRows: SerpDomainRow[]
): SerpLandscapeBundle {
  const paidAds: SerpPaidAdRow[] = [];
  const forumsAndDiscussions: SerpForumRow[] = [];
  const seenForumKeys = new Set<string>();
  const peopleAlsoAsk: string[] = [];
  const seenPaa = new Set<string>();
  const relatedSearches: string[] = [];
  const seenRelated = new Set<string>();
  const serpFeatureTypesSet = new Set<string>();

  const aiSnippetParts: string[] = [];
  const aiCitedSources: { title: string; domain: string; url?: string }[] = [];
  const seenAiRefKeys = new Set<string>();
  let aiPresent = false;

  const pushRelated = (val: unknown) => {
    const str =
      typeof val === "string"
        ? val.trim()
        : val && typeof val === "object"
          ? String(
              (val as { title?: string; query?: string }).title ||
                (val as { title?: string; query?: string }).query ||
                ""
            ).trim()
          : "";
    if (!str) return;
    const key = str.toLowerCase();
    if (seenRelated.has(key) || key === query.trim().toLowerCase()) return;
    seenRelated.add(key);
    relatedSearches.push(str);
  };

  const pushAiRef = (ref: {
    source?: string;
    domain?: string;
    url?: string;
    title?: string;
  }) => {
    const dom = normalizeDomain(ref.domain || ref.url || ref.source || "");
    if (!dom) return;
    const key = `${dom}|${ref.url || ref.title || ""}`.toLowerCase();
    if (seenAiRefKeys.has(key)) return;
    seenAiRefKeys.add(key);
    aiCitedSources.push({
      title: (ref.title || ref.source || dom).trim(),
      domain: dom,
      url: ref.url?.startsWith("http") ? ref.url : undefined,
    });
  };

  const pushForum = (row: SerpForumRow) => {
    const key = `${row.domain}|${row.url || row.title}`.toLowerCase();
    if (seenForumKeys.has(key)) return;
    seenForumKeys.add(key);
    forumsAndDiscussions.push(row);
  };

  for (const item of rawItems) {
    const itemType = String(item.type || "").trim().toLowerCase();
    if (itemType) serpFeatureTypesSet.add(itemType);

    if (itemType === "paid") {
      const dom = normalizeDomain(item.domain || item.url || "");
      if (dom || item.title) {
        paidAds.push({
          domain: dom || "unknown",
          title: (item.title || dom || "Sponsored Ad").trim(),
          url: item.url?.startsWith("http") ? item.url : undefined,
          description: item.description?.trim() || undefined,
        });
      }
      continue;
    }

    if (itemType === "ai_overview") {
      aiPresent = true;
      if (typeof item.markdown === "string" && item.markdown.trim()) {
        aiSnippetParts.push(item.markdown.trim());
      } else if (typeof item.text === "string" && item.text.trim()) {
        aiSnippetParts.push(item.text.trim());
      }

      if (Array.isArray(item.references)) {
        for (const ref of item.references) pushAiRef(ref);
      }

      if (Array.isArray(item.items)) {
        for (const sub of item.items) {
          if (typeof sub === "string") continue;
          const subText = (sub.markdown || sub.text || "").trim();
          if (subText && aiSnippetParts.length < 4) {
            aiSnippetParts.push(
              sub.title ? `${sub.title}: ${subText}` : subText
            );
          }
          if (Array.isArray(sub.references)) {
            for (const ref of sub.references) pushAiRef(ref);
          }
        }
      }

      if (Array.isArray(item.related_searches)) {
        for (const rel of item.related_searches) pushRelated(rel);
      }
      continue;
    }

    if (itemType === "discussions_and_forums") {
      if (Array.isArray(item.items)) {
        for (const sub of item.items) {
          if (typeof sub === "string") continue;
          const dom = normalizeDomain(sub.domain || sub.url || sub.source || "");
          const title = (sub.title || dom).trim();
          if (!title) continue;
          pushForum({
            domain: dom || "forum",
            title,
            url: sub.url?.startsWith("http") ? sub.url : undefined,
            source: "serp_feature",
          });
        }
      }
      continue;
    }

    if (itemType === "people_also_ask") {
      if (Array.isArray(item.items)) {
        for (const sub of item.items) {
          const q =
            typeof sub === "string"
              ? sub.trim()
              : String(sub.title || sub.query || "").trim();
          if (!q) continue;
          const key = q.toLowerCase();
          if (!seenPaa.has(key)) {
            seenPaa.add(key);
            peopleAlsoAsk.push(q);
          }
        }
      }
      continue;
    }

    if (itemType === "related_searches") {
      if (Array.isArray(item.items)) {
        for (const rel of item.items) pushRelated(rel);
      }
      if (Array.isArray(item.related_searches)) {
        for (const rel of item.related_searches) pushRelated(rel);
      }
    }
  }

  // Also capture Reddit / Quora / community forums ranking directly in Organic results
  for (const org of organicRows) {
    if (isForumDomainOrUrl(org.domain, org.url)) {
      pushForum({
        domain: org.domain,
        title: org.title,
        url: org.url,
        source: "organic_forum",
      });
    }
  }

  const aiCitedDomains = Array.from(
    new Set(aiCitedSources.map((s) => s.domain).filter(Boolean))
  ).slice(0, 8);

  const uniqueOrganicDomains = new Set(
    organicRows.map((o) => o.domain).filter(Boolean)
  ).size;
  const highAuthorityCount = organicRows.filter((o) => o.domainRank >= 50).length;
  const nicheSiteCount = organicRows.filter(
    (o) => o.domainRank > 0 && o.domainRank < 35
  ).length;
  const momAndPopCount = organicRows.filter(
    (o) => o.domainRank > 0 && o.domainRank <= 25
  ).length;
  const strongLowDrCount = organicRows.filter(
    (o) =>
      o.position <= 5 &&
      o.domainRank > 0 &&
      o.domainRank <= 15 &&
      !isUgcDomain(o.domain)
  ).length;
  const listDirectoryResultCount = organicRows.filter((o) =>
    isListOrDirectoryResult(o)
  ).length;
  const nonAggregatorPaidAdvertisers = Array.from(
    new Set(
      paidAds
        .map((a) => a.domain)
        .filter((d) => Boolean(d) && d !== "unknown" && !isAggregatorAdDomain(d))
    )
  ).slice(0, 8);
  const hasLocalPack =
    serpFeatureTypesSet.has("local_pack") ||
    serpFeatureTypesSet.has("maps") ||
    serpFeatureTypesSet.has("google_hotels");

  return {
    query,
    organic: organicRows,
    paidAds: paidAds.slice(0, 6),
    aiOverview: {
      present: aiPresent,
      summarySnippet: cleanSnippet(aiSnippetParts.join(" "), 520),
      citedDomains: aiCitedDomains,
      citedSources: aiCitedSources.slice(0, 6),
    },
    forumsAndDiscussions: forumsAndDiscussions.slice(0, 8),
    peopleAlsoAsk: peopleAlsoAsk.slice(0, 5),
    relatedSearches: relatedSearches.slice(0, 6),
    serpFeatureTypes: Array.from(serpFeatureTypesSet),
    metrics: {
      paidAdCount: paidAds.length,
      hasAiOverview: aiPresent,
      hasLocalPack,
      forumResultCount: forumsAndDiscussions.length,
      highAuthorityCount,
      nicheSiteCount,
      momAndPopCount,
      uniqueOrganicDomains,
      strongLowDrCount,
      listDirectoryResultCount,
      nonAggregatorPaidAdvertisers,
    },
  };
}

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
    tasks?: {
      status_code?: number;
      status_message?: string;
      result?: unknown;
    }[];
  };

  if (json.status_code && json.status_code >= 40000) {
    throw new Error(
      `DataForSEO API error ${json.status_code} on ${path}: ${json.status_message || "Unknown error"}`
    );
  }

  const firstTask = json.tasks?.[0];
  if (firstTask?.status_code && firstTask.status_code >= 40000) {
    throw new Error(
      `DataForSEO task error ${firstTask.status_code} on ${path}: ${firstTask.status_message || "Unknown task error"}`
    );
  }

  const costUsd =
    typeof json.cost === "number" && json.cost >= 0 ? json.cost : 0;
  return { data: json as T, costUsd };
}

function formatDataForSeoWarning(err: unknown, fallbackLabel: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("40207") || /ip is not whitelisted/i.test(raw)) {
    return "DataForSEO blocked this server IP (error 40207: IP whitelist enabled). Disable the IP whitelist in your DataForSEO API Access settings (https://app.dataforseo.com/api-access) so Vercel serverless requests can fetch live search volume and SERP data.";
  }
  if (raw.includes("40200") || /payment required|insufficient/i.test(raw)) {
    return "DataForSEO returned error 40200 (Payment Required / insufficient balance). Add credit at https://app.dataforseo.com/ to resume live search volume and SERP lookups.";
  }
  return `${fallbackLabel}: ${raw}`;
}

function isEmptySerpLandscape(bundle: SerpLandscapeBundle): boolean {
  return (
    bundle.organic.length === 0 &&
    bundle.paidAds.length === 0 &&
    !bundle.aiOverview.present &&
    bundle.serpFeatureTypes.length === 0
  );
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
    const cached = await hasValidCache(
      "dataforseo",
      SERP_LANDSCAPE_CACHE_ENDPOINT,
      {
        keyword: q,
        location_code: US_LOCATION_CODE,
      }
    );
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
        "DataForSEO credentials are not configured; skipped live search volume & Cost Per Click (CPC) lookup.",
    };
  }

  const cap = await getMonthlySpendCapUsd();
  await assertWithinSpendCap(EST_KEYWORD_BATCH_COST_USD, cap);

  let data: {
    tasks?: {
      result?: {
        keyword?: string;
        search_volume?: number;
        cpc?: number;
      }[];
    }[];
  };
  let costUsd = 0;

  try {
    const resp = await postDataForSeo<typeof data>(
      "keywords_data/google_ads/search_volume/live",
      [
        {
          keywords: cleaned,
          location_code: US_LOCATION_CODE,
          language_code: "en",
        },
      ]
    );
    data = resp.data;
    costUsd = resp.costUsd;
  } catch (err) {
    console.warn("DataForSEO keyword metrics lookup failed:", err);
    return {
      metrics: [],
      fromCache: false,
      costUsd: 0,
      warning: formatDataForSeoWarning(
        err,
        "DataForSEO search volume & CPC lookup failed"
      ),
    };
  }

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
  landscape: SerpLandscapeBundle;
  fromCache: boolean;
  costUsd: number;
  warning?: string;
}> {
  const cleanQuery = params.query.trim().toLowerCase();
  const emptyLandscape = extractSerpLandscapeFromRaw(cleanQuery, [], []);

  if (!cleanQuery) {
    return { items: [], landscape: emptyLandscape, fromCache: true, costUsd: 0 };
  }

  if (params.offline) {
    const landscape = getOfflineDataForSeoSerpLandscape(cleanQuery);
    return {
      items: landscape.organic,
      landscape,
      fromCache: false,
      costUsd: 0,
    };
  }

  const cachePayload = {
    keyword: cleanQuery,
    location_code: US_LOCATION_CODE,
  };

  const cached = await getCachedPayload<SerpLandscapeBundle>(
    "dataforseo",
    SERP_LANDSCAPE_CACHE_ENDPOINT,
    cachePayload,
    params.forceRefresh
  );
  if (cached && Array.isArray(cached.organic) && !isEmptySerpLandscape(cached)) {
    return {
      items: cached.organic,
      landscape: cached,
      fromCache: true,
      costUsd: 0,
    };
  }

  if (!isDataForSeoConfigured()) {
    return {
      items: [],
      landscape: emptyLandscape,
      fromCache: false,
      costUsd: 0,
      warning:
        "DataForSEO credentials are not configured; skipped live Google Search Results & Domain Authority lookup.",
    };
  }

  const cap = await getMonthlySpendCapUsd();
  await assertWithinSpendCap(EST_SERP_BUNDLE_COST_USD, cap);

  let totalCost = 0;

  // 1. Full Google Organic Advanced SERP (Organic + AI Overview + Paid Ads + Forums + PAA + Related Searches)
  let serpResp: {
    data: {
      tasks?: {
        result?: {
          items?: RawDataForSeoSerpItem[];
        }[];
      }[];
    };
    costUsd: number;
  };
  try {
    serpResp = await postDataForSeo<{
      tasks?: {
        result?: {
          items?: RawDataForSeoSerpItem[];
        }[];
      }[];
    }>("serp/google/organic/live/advanced", [
      {
        keyword: cleanQuery,
        location_code: US_LOCATION_CODE,
        language_code: "en",
        depth: 10,
        load_async_ai_overview: true,
        expand_ai_overview: true,
      },
    ]);
  } catch (err) {
    console.warn("DataForSEO SERP lookup failed:", err);
    return {
      items: [],
      landscape: emptyLandscape,
      fromCache: false,
      costUsd: 0,
      warning: formatDataForSeoWarning(
        err,
        `DataForSEO Google SERP lookup failed for "${cleanQuery}"`
      ),
    };
  }
  totalCost += serpResp.costUsd;

  const rawItems = serpResp.data.tasks?.[0]?.result?.[0]?.items ?? [];
  const organicItems = rawItems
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
    const [rankOutcome, trafficOutcome] = await Promise.all([
      postDataForSeo<{
        tasks?: {
          result?: {
            items?: { target?: string; rank?: number }[];
          }[];
        }[];
      }>("backlinks/bulk_ranks/live", [{ targets: uniqueDomains }]).catch(
        () => null
      ),
      postDataForSeo<{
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
      ]).catch(() => null),
    ]);

    if (rankOutcome) {
      totalCost += rankOutcome.costUsd;
      for (const item of rankOutcome.data.tasks?.[0]?.result?.[0]?.items ?? []) {
        const dom = normalizeDomain(item.target || "");
        const raw = Number(item.rank ?? 0);
        // Normalize DataForSEO 0-1000 scale to 0-100 DR-like scale
        const normalized = raw > 100 ? Math.min(100, Math.round(raw / 10)) : raw;
        ranksByDomain.set(dom, normalized);
      }
    }

    if (trafficOutcome) {
      totalCost += trafficOutcome.costUsd;
      for (const item of trafficOutcome.data.tasks?.[0]?.result?.[0]?.items ??
        []) {
        const dom = normalizeDomain(item.target || "");
        const etv = Number(item.metrics?.organic?.etv ?? 0);
        trafficByDomain.set(dom, Math.round(etv));
      }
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

  const landscape = extractSerpLandscapeFromRaw(cleanQuery, rawItems, items);

  await setCachedPayload({
    provider: "dataforseo",
    endpoint: SERP_LANDSCAPE_CACHE_ENDPOINT,
    payload: cachePayload,
    requestSummary: `SERP + AI Overview: "${cleanQuery}" (${items.length} organic, ${landscape.metrics.paidAdCount} ads, AIO=${landscape.metrics.hasAiOverview ? "yes" : "no"})`,
    responseData: landscape,
    costUsd: Number(totalCost.toFixed(5)),
  });

  return {
    items,
    landscape,
    fromCache: false,
    costUsd: Number(totalCost.toFixed(5)),
  };
}
