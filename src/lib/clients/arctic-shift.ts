import crypto from "node:crypto";
import { getCachedPayload, setCachedPayload } from "@/lib/cache";
import {
  MAX_ARCTIC_SHIFT_QUERIES,
  MAX_ARCTIC_SHIFT_SUBREDDITS,
} from "@/lib/pillars/definitions";
import type { EvidenceItem } from "@/lib/types";
import { getOfflineArcticShiftEvidence } from "./fixtures";

export { MAX_ARCTIC_SHIFT_QUERIES, MAX_ARCTIC_SHIFT_SUBREDDITS };

const ARCTIC_SHIFT_BASE = "https://arctic-shift.photon-reddit.com/api";
export const ARCTIC_SHIFT_CACHE_ENDPOINT = "posts_and_comments_v2";

const DEFAULT_REQUEST_DELAY_MS = 450;
const DEFAULT_REQUEST_TIMEOUT_MS = 20_000;
const DEFAULT_OVERALL_BUDGET_MS = 42_000;
const MAX_FALLBACK_PAGES = 3;
const MAX_TOTAL_COMMENT_FETCHES = 3;

let _requestDelayMs = DEFAULT_REQUEST_DELAY_MS;
let _requestTimeoutMs = DEFAULT_REQUEST_TIMEOUT_MS;
let _overallBudgetMs = DEFAULT_OVERALL_BUDGET_MS;

export function setArcticShiftOptionsForTests(
  opts: {
    requestDelayMs?: number;
    requestTimeoutMs?: number;
    overallBudgetMs?: number;
  } | null
): void {
  if (opts === null) {
    _requestDelayMs = DEFAULT_REQUEST_DELAY_MS;
    _requestTimeoutMs = DEFAULT_REQUEST_TIMEOUT_MS;
    _overallBudgetMs = DEFAULT_OVERALL_BUDGET_MS;
    return;
  }
  _requestDelayMs = opts.requestDelayMs ?? DEFAULT_REQUEST_DELAY_MS;
  _requestTimeoutMs = opts.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  _overallBudgetMs = opts.overallBudgetMs ?? DEFAULT_OVERALL_BUDGET_MS;
}

interface ArcticShiftPost {
  id?: string;
  subreddit?: string;
  title?: string;
  selftext?: string;
  score?: number;
  created_utc?: number;
  permalink?: string;
  num_comments?: number;
}

interface ArcticShiftComment {
  id?: string;
  subreddit?: string;
  author?: string;
  body?: string;
  score?: number;
  created_utc?: number;
  permalink?: string;
  link_id?: string;
}

interface CachedSubredditPayload {
  posts: ArcticShiftPost[];
  comments: ArcticShiftComment[];
  verifiedEmpty?: boolean;
  usedFallbackScan?: boolean;
}

interface ArcticShiftFetchResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  errorMessage?: string;
  rateLimitResetSec?: number;
  timedOut?: boolean;
}

export interface ArcticShiftSearchParams {
  subreddits: string[];
  queries: string[];
  lookback?: "1y" | "2y" | "all";
  offline?: boolean;
  forceRefresh?: boolean;
}

export interface ArcticShiftSearchResult {
  evidence: EvidenceItem[];
  fromCacheCount: number;
  liveFetchCount: number;
  warnings: string[];
  usedFallbackScan?: boolean;
}

const STOP_WORDS = new Set([
  "the",
  "a",
  "an",
  "to",
  "for",
  "of",
  "in",
  "on",
  "is",
  "are",
  "my",
  "with",
  "and",
  "or",
  "how",
  "why",
  "what",
  "best",
  "about",
  "from",
  "this",
  "that",
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cleanSubreddit(raw: string): string {
  return raw.trim().replace(/^\/?r\//i, "").replace(/[^a-zA-Z0-9_]/g, "");
}

function dedupeCaseInsensitive(items: string[], maxCount: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= maxCount) break;
  }
  return out;
}

function lookbackToAfterEpoch(lookback: "1y" | "2y" | "all"): number | null {
  const nowSec = Math.floor(Date.now() / 1000);
  if (lookback === "1y") return nowSec - 365 * 24 * 60 * 60;
  if (lookback === "2y") return nowSec - 730 * 24 * 60 * 60;
  return null;
}

function formatUtcDate(epochSec?: number): string {
  if (!epochSec || !Number.isFinite(epochSec)) return "unknown date";
  return new Date(epochSec * 1000).toISOString().slice(0, 10);
}

function extractValidPostText(p: ArcticShiftPost): string {
  return [p.title, p.selftext]
    .filter((s) => s && s.trim() && s !== "[removed]" && s !== "[deleted]")
    .join(" — ")
    .replace(/\s+/g, " ")
    .trim();
}

function getPostDedupeKey(p: ArcticShiftPost): string {
  if (p.id) return `id:${p.id}`;
  if (p.permalink) return `perm:${p.permalink}`;
  return `${p.title ?? ""}::${p.created_utc ?? ""}`;
}

/**
 * Score how strongly a Reddit post's text matches at least one search phrase.
 * Enforces word-start boundaries so short tokens like "car" never match "scared".
 */
export function scorePostMatch(text: string, queries: string[]): number {
  const normalizedText = text.toLowerCase().replace(/\s+/g, " ").trim();
  if (!normalizedText) return 0;

  let bestScore = 0;

  for (const rawQuery of queries) {
    const normalizedQuery = rawQuery.trim().toLowerCase().replace(/\s+/g, " ");
    if (!normalizedQuery) continue;

    const rawTokens = Array.from(
      new Set(normalizedQuery.split(/[^a-z0-9]+/).filter(Boolean))
    );
    if (rawTokens.length === 0) continue;

    const nonStopTokens = rawTokens.filter((t) => !STOP_WORDS.has(t));
    const tokens = nonStopTokens.length > 0 ? nonStopTokens : rawTokens;

    let matchedCount = 0;
    for (const tok of tokens) {
      const tokenRe = new RegExp(`(?<![a-z0-9])${escapeRegex(tok)}`);
      if (tokenRe.test(normalizedText)) {
        matchedCount += 1;
      }
    }

    let tokenScore = 0;
    if (tokens.length <= 2) {
      if (matchedCount === tokens.length) {
        tokenScore = 6;
      }
    } else {
      const minRequired = Math.max(2, Math.ceil(tokens.length * 0.6));
      if (matchedCount === tokens.length) {
        tokenScore = 8;
      } else if (matchedCount >= minRequired) {
        tokenScore = 3;
      }
    }

    if (tokenScore === 0) continue;

    const phraseRe = new RegExp(`(?<![a-z0-9])${escapeRegex(normalizedQuery)}`);
    const phraseBonus = phraseRe.test(normalizedText) ? 10 : 0;
    bestScore = Math.max(bestScore, tokenScore + phraseBonus);
  }

  return bestScore;
}

async function fetchArcticShiftJson<T>(
  url: URL,
  timeoutMs: number
): Promise<ArcticShiftFetchResult<T>> {
  try {
    const res = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "User-Agent": "concept-validator/1.0",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    const resetHeader = res.headers.get("x-ratelimit-reset");
    const parsedReset = resetHeader ? Number.parseInt(resetHeader, 10) : NaN;
    const rateLimitResetSec =
      Number.isFinite(parsedReset) && parsedReset > 0 ? parsedReset : undefined;

    const rawText = await res.text();
    let parsed: { data?: T; error?: string } | null = null;
    try {
      parsed = rawText
        ? (JSON.parse(rawText) as { data?: T; error?: string })
        : null;
    } catch {
      parsed = null;
    }

    if (res.ok) {
      return {
        ok: true,
        status: res.status,
        data: parsed?.data,
        rateLimitResetSec,
      };
    }

    const errorMessage =
      parsed?.error?.trim() || rawText.trim().slice(0, 160) || `HTTP ${res.status}`;
    return {
      ok: false,
      status: res.status,
      errorMessage,
      rateLimitResetSec,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown network error";
    const timedOut =
      err instanceof Error &&
      (err.name === "TimeoutError" ||
        err.name === "AbortError" ||
        /timeout|aborted/i.test(msg));
    return {
      ok: false,
      status: 0,
      errorMessage: msg,
      timedOut,
    };
  }
}

export async function searchArcticShiftReddit(
  params: ArcticShiftSearchParams
): Promise<ArcticShiftSearchResult> {
  const subreddits = dedupeCaseInsensitive(
    params.subreddits.map(cleanSubreddit),
    MAX_ARCTIC_SHIFT_SUBREDDITS
  );
  const queries = dedupeCaseInsensitive(
    params.queries,
    MAX_ARCTIC_SHIFT_QUERIES
  );
  const lookback = params.lookback ?? "2y";

  if (params.offline) {
    return {
      evidence: getOfflineArcticShiftEvidence(subreddits, queries),
      fromCacheCount: 0,
      liveFetchCount: 0,
      warnings: [],
      usedFallbackScan: false,
    };
  }

  if (queries.length === 0) {
    return {
      evidence: [],
      fromCacheCount: 0,
      liveFetchCount: 0,
      warnings: ["No Reddit search queries provided for Arctic Shift."],
      usedFallbackScan: false,
    };
  }

  if (subreddits.length === 0) {
    return {
      evidence: [],
      fromCacheCount: 0,
      liveFetchCount: 0,
      warnings: [
        "No target subreddits provided for Arctic Shift. Add at least one subreddit (e.g., Truckers) because Arctic Shift requires a subreddit filter for keyword searches.",
      ],
      usedFallbackScan: false,
    };
  }

  const startedAt = Date.now();
  const hasBudgetRemaining = (minMs = 1500) =>
    Date.now() - startedAt + minMs < _overallBudgetMs;

  let hasMadeLiveHttpCall = false;
  const paceBeforeLiveRequest = async () => {
    if (hasMadeLiveHttpCall && _requestDelayMs > 0) {
      await sleep(_requestDelayMs);
    }
    hasMadeLiveHttpCall = true;
  };

  const afterEpoch = lookbackToAfterEpoch(lookback);
  const evidence: EvidenceItem[] = [];
  const seenUrls = new Set<string>();
  const warnings: string[] = [];
  let fromCacheCount = 0;
  let liveFetchCount = 0;
  let totalCommentFetches = 0;
  let keywordSearchThrottled = false;
  let usedFallbackScan = false;
  let warnedTimeBudget = false;

  const normalizedQueriesLower = queries.map((q) => q.toLowerCase()).sort();

  for (const sub of subreddits) {
    const cachePayload = {
      subreddit: sub.toLowerCase(),
      queries: normalizedQueriesLower,
      lookback,
    };

    const cached = await getCachedPayload<CachedSubredditPayload>(
      "arctic_shift",
      ARCTIC_SHIFT_CACHE_ENDPOINT,
      cachePayload,
      params.forceRefresh
    );

    const hasUsableCache =
      cached !== null &&
      ((cached.posts?.length ?? 0) > 0 ||
        (cached.comments?.length ?? 0) > 0 ||
        cached.verifiedEmpty === true);

    let subPosts: ArcticShiftPost[] = [];
    let subComments: ArcticShiftComment[] = [];

    if (hasUsableCache && cached) {
      fromCacheCount += 1;
      subPosts = cached.posts ?? [];
      subComments = cached.comments ?? [];
      if (cached.usedFallbackScan) {
        usedFallbackScan = true;
      }
    } else {
      const subPostKeys = new Set<string>();
      const addSubPost = (p: ArcticShiftPost): boolean => {
        if (extractValidPostText(p).length < 25) return false;
        const key = getPostDedupeKey(p);
        if (subPostKeys.has(key)) return false;
        subPostKeys.add(key);
        subPosts.push(p);
        return true;
      };

      let pathAHadError = false;
      let pathAErrorDetail = "";
      let pathBHadError = false;
      let pathBErrorDetail = "";
      let usedFallbackForSub = false;

      // Path A: Sequential post keyword searches (skip remaining subs once throttled)
      if (!keywordSearchThrottled) {
        for (const q of queries) {
          if (!hasBudgetRemaining()) break;

          await paceBeforeLiveRequest();
          const postUrl = new URL(`${ARCTIC_SHIFT_BASE}/posts/search`);
          postUrl.searchParams.set("subreddit", sub);
          postUrl.searchParams.set("query", q);
          postUrl.searchParams.set("limit", "15");
          postUrl.searchParams.set("sort", "desc");
          if (afterEpoch) postUrl.searchParams.set("after", String(afterEpoch));

          liveFetchCount += 1;
          let postRes = await fetchArcticShiftJson<ArcticShiftPost[]>(
            postUrl,
            _requestTimeoutMs
          );

          if (
            !postRes.ok &&
            postRes.status === 429 &&
            postRes.rateLimitResetSec !== undefined &&
            postRes.rateLimitResetSec <= 5 &&
            hasBudgetRemaining(postRes.rateLimitResetSec * 1000 + 2000)
          ) {
            const waitMs =
              _requestDelayMs === 0
                ? 0
                : Math.min(postRes.rateLimitResetSec * 1000, 5000);
            await sleep(waitMs);
            if (hasBudgetRemaining()) {
              liveFetchCount += 1;
              postRes = await fetchArcticShiftJson<ArcticShiftPost[]>(
                postUrl,
                _requestTimeoutMs
              );
            }
          }

          if (postRes.ok) {
            const rows = Array.isArray(postRes.data) ? postRes.data : [];
            for (const p of rows) {
              addSubPost(p);
            }
          } else {
            pathAHadError = true;
            pathAErrorDetail =
              postRes.status > 0
                ? `HTTP ${postRes.status} ("${postRes.errorMessage || "Error"}")`
                : postRes.errorMessage || "Network timeout";
            if (
              postRes.status === 422 ||
              postRes.status === 429 ||
              postRes.timedOut
            ) {
              keywordSearchThrottled = true;
            }
            break;
          }
        }
      }

      // Path B: Fast non-keyword recent-post scan + local matching when Path A fails or is sparse
      const shouldRunPathB =
        (pathAHadError || keywordSearchThrottled || subPosts.length < 3) &&
        hasBudgetRemaining();

      if (shouldRunPathB) {
        let beforeCursor: number | undefined;
        const fallbackMatches: { post: ArcticShiftPost; matchScore: number }[] =
          [];
        const seenFallbackKeys = new Set<string>();

        for (let page = 0; page < MAX_FALLBACK_PAGES; page++) {
          if (!hasBudgetRemaining()) break;

          await paceBeforeLiveRequest();
          const scanUrl = new URL(`${ARCTIC_SHIFT_BASE}/posts/search`);
          scanUrl.searchParams.set("subreddit", sub);
          scanUrl.searchParams.set("limit", "100");
          scanUrl.searchParams.set("sort", "desc");
          if (beforeCursor !== undefined) {
            scanUrl.searchParams.set("before", String(beforeCursor));
          }

          usedFallbackForSub = true;
          usedFallbackScan = true;
          liveFetchCount += 1;
          let scanRes = await fetchArcticShiftJson<ArcticShiftPost[]>(
            scanUrl,
            _requestTimeoutMs
          );

          if (
            !scanRes.ok &&
            scanRes.status === 429 &&
            scanRes.rateLimitResetSec !== undefined &&
            scanRes.rateLimitResetSec <= 5 &&
            hasBudgetRemaining(scanRes.rateLimitResetSec * 1000 + 2000)
          ) {
            const waitMs =
              _requestDelayMs === 0
                ? 0
                : Math.min(scanRes.rateLimitResetSec * 1000, 5000);
            await sleep(waitMs);
            if (hasBudgetRemaining()) {
              liveFetchCount += 1;
              scanRes = await fetchArcticShiftJson<ArcticShiftPost[]>(
                scanUrl,
                _requestTimeoutMs
              );
            }
          }

          if (!scanRes.ok) {
            pathBHadError = true;
            pathBErrorDetail =
              scanRes.status > 0
                ? `HTTP ${scanRes.status} ("${scanRes.errorMessage || "Error"}")`
                : scanRes.errorMessage || "Network timeout";
            break;
          }

          const pagePosts = Array.isArray(scanRes.data) ? scanRes.data : [];
          if (pagePosts.length === 0) break;

          let oldestCreatedUtc = Number.POSITIVE_INFINITY;

          for (const p of pagePosts) {
            if (
              typeof p.created_utc === "number" &&
              Number.isFinite(p.created_utc)
            ) {
              if (p.created_utc < oldestCreatedUtc) {
                oldestCreatedUtc = p.created_utc;
              }
              if (afterEpoch && p.created_utc < afterEpoch) {
                continue;
              }
            }

            const validText = extractValidPostText(p);
            if (validText.length < 25) continue;

            const key = getPostDedupeKey(p);
            if (subPostKeys.has(key) || seenFallbackKeys.has(key)) continue;

            const matchScore = scorePostMatch(validText, queries);
            if (matchScore > 0) {
              seenFallbackKeys.add(key);
              fallbackMatches.push({ post: p, matchScore });
            }
          }

          if (pagePosts.length < 100) break;
          if (afterEpoch && oldestCreatedUtc < afterEpoch) break;
          if (fallbackMatches.length >= 12) break;
          if (!Number.isFinite(oldestCreatedUtc)) break;

          const nextBefore = Math.floor(oldestCreatedUtc) - 1;
          if (beforeCursor !== undefined && nextBefore >= beforeCursor) break;
          beforeCursor = nextBefore;
        }

        fallbackMatches.sort(
          (a, b) =>
            b.matchScore - a.matchScore ||
            (b.post.score ?? 0) - (a.post.score ?? 0)
        );
        for (const match of fallbackMatches) {
          addSubPost(match.post);
        }
      }

      // Path C: Indexed thread comment enrichment via link_id (never /comments/search?body=)
      if (
        subPosts.length > 0 &&
        totalCommentFetches < MAX_TOTAL_COMMENT_FETCHES &&
        hasBudgetRemaining()
      ) {
        const commentCandidates = [...subPosts]
          .filter((p) => Boolean(p.id) && (p.num_comments ?? 0) > 0)
          .sort(
            (a, b) =>
              (b.num_comments ?? 0) * 2 +
              (b.score ?? 0) -
              ((a.num_comments ?? 0) * 2 + (a.score ?? 0))
          )
          .slice(0, 2);

        for (const cand of commentCandidates) {
          if (
            totalCommentFetches >= MAX_TOTAL_COMMENT_FETCHES ||
            !hasBudgetRemaining()
          ) {
            break;
          }

          await paceBeforeLiveRequest();
          totalCommentFetches += 1;
          liveFetchCount += 1;

          const commentUrl = new URL(`${ARCTIC_SHIFT_BASE}/comments/search`);
          commentUrl.searchParams.set("link_id", String(cand.id));
          commentUrl.searchParams.set("limit", "15");
          commentUrl.searchParams.set("sort", "desc");

          const cRes = await fetchArcticShiftJson<ArcticShiftComment[]>(
            commentUrl,
            _requestTimeoutMs
          );
          if (cRes.ok && Array.isArray(cRes.data)) {
            for (const c of cRes.data) {
              if (c.author?.toLowerCase() === "automoderator") continue;
              const body = (c.body || "").replace(/\s+/g, " ").trim();
              if (
                body.length < 35 ||
                body === "[removed]" ||
                body === "[deleted]"
              ) {
                continue;
              }
              subComments.push(c);
            }
          }
        }
      }

      const anyUpstreamError = pathAHadError || pathBHadError;
      const hadUnrecoveredError = anyUpstreamError && subPosts.length === 0;
      const ranCompleteCheck =
        (!keywordSearchThrottled && !pathAHadError) ||
        (usedFallbackForSub && !pathBHadError);

      if (hadUnrecoveredError) {
        const errDetail =
          pathBErrorDetail || pathAErrorDetail || "Upstream search timed out";
        warnings.push(`Arctic Shift search failed for r/${sub}: ${errDetail}`);
      } else if (subPosts.length > 0 || subComments.length > 0) {
        await setCachedPayload({
          provider: "arctic_shift",
          endpoint: ARCTIC_SHIFT_CACHE_ENDPOINT,
          payload: cachePayload,
          requestSummary: `r/${sub} [${queries.join(", ")}] (${lookback})${
            usedFallbackForSub ? " [fallback-scan]" : ""
          }`,
          responseData: {
            posts: subPosts,
            comments: subComments,
            verifiedEmpty: false,
            usedFallbackScan: usedFallbackForSub,
          } satisfies CachedSubredditPayload,
          costUsd: 0,
        });
      } else if (!anyUpstreamError && ranCompleteCheck) {
        await setCachedPayload({
          provider: "arctic_shift",
          endpoint: ARCTIC_SHIFT_CACHE_ENDPOINT,
          payload: cachePayload,
          requestSummary: `r/${sub} [${queries.join(", ")}] (${lookback}) [empty]`,
          responseData: {
            posts: [],
            comments: [],
            verifiedEmpty: true,
            usedFallbackScan: usedFallbackForSub,
          } satisfies CachedSubredditPayload,
          costUsd: 0,
          ttlDays: 1,
        });
      } else if (!ranCompleteCheck && !warnedTimeBudget) {
        warnedTimeBudget = true;
        warnings.push(
          "Arctic Shift search reached its time budget before checking all subreddits."
        );
      }
    }

    const nowIso = new Date().toISOString();

    for (const p of subPosts) {
      const text = extractValidPostText(p);
      if (text.length < 25) continue;
      const url = p.permalink
        ? `https://www.reddit.com${p.permalink}`
        : `https://www.reddit.com/r/${p.subreddit || sub || "all"}/comments/${
            p.id || ""
          }/`;
      if (seenUrls.has(url)) continue;
      seenUrls.add(url);

      evidence.push({
        id: `as-post-${p.id || crypto.randomUUID().slice(0, 8)}`,
        quote_or_fact: text.slice(0, 520),
        source_type: "arctic_shift_reddit",
        source_url: url,
        source_label: `r/${p.subreddit || sub || "reddit"} · Post (${formatUtcDate(
          p.created_utc
        )}, score ${p.score ?? 0})`,
        metadata: {
          subreddit: p.subreddit || sub || "",
          score: p.score ?? 0,
          num_comments: p.num_comments ?? 0,
          date: formatUtcDate(p.created_utc),
          kind: "post",
        },
        created_at: nowIso,
      });
    }

    for (const c of subComments) {
      if (c.author?.toLowerCase() === "automoderator") continue;
      const body = (c.body || "").replace(/\s+/g, " ").trim();
      if (
        body.length < 35 ||
        body === "[removed]" ||
        body === "[deleted]"
      ) {
        continue;
      }
      const cleanLinkId = c.link_id ? c.link_id.replace(/^t3_/i, "") : "";
      const url = c.permalink
        ? `https://www.reddit.com${c.permalink}`
        : cleanLinkId
          ? `https://www.reddit.com/r/${c.subreddit || sub || "all"}/comments/${cleanLinkId}/`
          : `https://www.reddit.com/r/${c.subreddit || sub || "all"}/`;
      if (seenUrls.has(url)) continue;
      seenUrls.add(url);

      evidence.push({
        id: `as-cmt-${c.id || crypto.randomUUID().slice(0, 8)}`,
        quote_or_fact: body.slice(0, 520),
        source_type: "arctic_shift_reddit",
        source_url: url,
        source_label: `r/${
          c.subreddit || sub || "reddit"
        } · Comment (${formatUtcDate(c.created_utc)}, score ${c.score ?? 0})`,
        metadata: {
          subreddit: c.subreddit || sub || "",
          score: c.score ?? 0,
          date: formatUtcDate(c.created_utc),
          kind: "comment",
        },
        created_at: nowIso,
      });
    }
  }

  // Rank higher-signal items first (by Reddit score) and cap at 28 items per pillar run
  evidence.sort(
    (a, b) => Number(b.metadata?.score ?? 0) - Number(a.metadata?.score ?? 0)
  );

  return {
    evidence: evidence.slice(0, 28),
    fromCacheCount,
    liveFetchCount,
    warnings,
    usedFallbackScan,
  };
}
