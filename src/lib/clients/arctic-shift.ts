import crypto from "node:crypto";
import { getCachedPayload, setCachedPayload } from "@/lib/cache";
import type { EvidenceItem } from "@/lib/types";
import { getOfflineArcticShiftEvidence } from "./fixtures";

const ARCTIC_SHIFT_BASE = "https://arctic-shift.photon-reddit.com/api";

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
  body?: string;
  score?: number;
  created_utc?: number;
  permalink?: string;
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
}

function cleanSubreddit(raw: string): string {
  return raw.trim().replace(/^\/?r\//i, "").replace(/[^a-zA-Z0-9_]/g, "");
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

export async function searchArcticShiftReddit(
  params: ArcticShiftSearchParams
): Promise<ArcticShiftSearchResult> {
  const subreddits = params.subreddits
    .map(cleanSubreddit)
    .filter(Boolean)
    .slice(0, 5);
  const queries = params.queries
    .map((q) => q.trim())
    .filter(Boolean)
    .slice(0, 5);
  const lookback = params.lookback ?? "2y";

  if (params.offline) {
    return {
      evidence: getOfflineArcticShiftEvidence(subreddits, queries),
      fromCacheCount: 0,
      liveFetchCount: 0,
      warnings: [],
    };
  }

  if (queries.length === 0) {
    return {
      evidence: [],
      fromCacheCount: 0,
      liveFetchCount: 0,
      warnings: ["No Reddit search queries provided for Arctic Shift."],
    };
  }

  const afterEpoch = lookbackToAfterEpoch(lookback);
  const evidence: EvidenceItem[] = [];
  const seenUrls = new Set<string>();
  const warnings: string[] = [];
  let fromCacheCount = 0;
  let liveFetchCount = 0;

  // Build bounded query pairs: at most 6 requests total to keep execution brisk
  const pairs: { subreddit?: string; query: string }[] = [];
  if (subreddits.length === 0) {
    for (const q of queries.slice(0, 4)) {
      pairs.push({ query: q });
    }
  } else {
    for (const sub of subreddits.slice(0, 3)) {
      for (const q of queries.slice(0, 2)) {
        pairs.push({ subreddit: sub, query: q });
      }
    }
  }

  for (const pair of pairs) {
    const cachePayload = {
      subreddit: pair.subreddit ?? "",
      query: pair.query.toLowerCase(),
      lookback,
    };

    const cached = await getCachedPayload<{
      posts: ArcticShiftPost[];
      comments: ArcticShiftComment[];
    }>("arctic_shift", "posts_and_comments", cachePayload, params.forceRefresh);

    let posts: ArcticShiftPost[] = [];
    let comments: ArcticShiftComment[] = [];

    if (cached) {
      fromCacheCount += 1;
      posts = cached.posts ?? [];
      comments = cached.comments ?? [];
    } else {
      liveFetchCount += 1;
      try {
        const postUrl = new URL(`${ARCTIC_SHIFT_BASE}/posts/search`);
        postUrl.searchParams.set("query", pair.query);
        postUrl.searchParams.set("limit", "10");
        postUrl.searchParams.set("sort", "desc");
        if (pair.subreddit) postUrl.searchParams.set("subreddit", pair.subreddit);
        if (afterEpoch) postUrl.searchParams.set("after", String(afterEpoch));

        const commentUrl = new URL(`${ARCTIC_SHIFT_BASE}/comments/search`);
        commentUrl.searchParams.set("body", pair.query);
        commentUrl.searchParams.set("limit", "10");
        commentUrl.searchParams.set("sort", "desc");
        if (pair.subreddit)
          commentUrl.searchParams.set("subreddit", pair.subreddit);
        if (afterEpoch) commentUrl.searchParams.set("after", String(afterEpoch));

        const [postRes, commentRes] = await Promise.all([
          fetch(postUrl.toString(), {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(15_000),
          }),
          fetch(commentUrl.toString(), {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(15_000),
          }),
        ]);

        if (postRes.ok) {
          const json = (await postRes.json()) as { data?: ArcticShiftPost[] };
          posts = Array.isArray(json.data) ? json.data : [];
        } else {
          warnings.push(
            `Arctic Shift posts search HTTP ${postRes.status} for "${pair.query}"${
              pair.subreddit ? ` in r/${pair.subreddit}` : ""
            }`
          );
        }

        if (commentRes.ok) {
          const json = (await commentRes.json()) as { data?: ArcticShiftComment[] };
          comments = Array.isArray(json.data) ? json.data : [];
        }

        await setCachedPayload({
          provider: "arctic_shift",
          endpoint: "posts_and_comments",
          payload: cachePayload,
          requestSummary: `${pair.subreddit ? `r/${pair.subreddit} ` : ""}"${pair.query}" (${lookback})`,
          responseData: { posts, comments },
          costUsd: 0,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unknown network error";
        warnings.push(
          `Arctic Shift request failed for "${pair.query}": ${msg}`
        );
      }
    }

    const nowIso = new Date().toISOString();

    for (const p of posts) {
      const text = [p.title, p.selftext]
        .filter((s) => s && s.trim() && s !== "[removed]" && s !== "[deleted]")
        .join(" — ")
        .replace(/\s+/g, " ")
        .trim();
      if (text.length < 25) continue;
      const url = p.permalink
        ? `https://www.reddit.com${p.permalink}`
        : `https://www.reddit.com/r/${p.subreddit || pair.subreddit || "all"}/comments/${p.id || ""}/`;
      if (seenUrls.has(url)) continue;
      seenUrls.add(url);

      evidence.push({
        id: `as-post-${p.id || crypto.randomUUID().slice(0, 8)}`,
        quote_or_fact: text.slice(0, 520),
        source_type: "arctic_shift_reddit",
        source_url: url,
        source_label: `r/${p.subreddit || pair.subreddit || "reddit"} · Post (${formatUtcDate(
          p.created_utc
        )}, score ${p.score ?? 0})`,
        metadata: {
          subreddit: p.subreddit || pair.subreddit || "",
          score: p.score ?? 0,
          num_comments: p.num_comments ?? 0,
          date: formatUtcDate(p.created_utc),
          kind: "post",
        },
        created_at: nowIso,
      });
    }

    for (const c of comments) {
      const body = (c.body || "").replace(/\s+/g, " ").trim();
      if (
        body.length < 35 ||
        body === "[removed]" ||
        body === "[deleted]"
      ) {
        continue;
      }
      const url = c.permalink
        ? `https://www.reddit.com${c.permalink}`
        : `https://www.reddit.com/r/${c.subreddit || pair.subreddit || "all"}/`;
      if (seenUrls.has(url)) continue;
      seenUrls.add(url);

      evidence.push({
        id: `as-cmt-${c.id || crypto.randomUUID().slice(0, 8)}`,
        quote_or_fact: body.slice(0, 520),
        source_type: "arctic_shift_reddit",
        source_url: url,
        source_label: `r/${c.subreddit || pair.subreddit || "reddit"} · Comment (${formatUtcDate(
          c.created_utc
        )}, score ${c.score ?? 0})`,
        metadata: {
          subreddit: c.subreddit || pair.subreddit || "",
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
  };
}
