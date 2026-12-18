import { createClient } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureDbReady, resetDbForTests } from "@/db";
import { getCachedPayload, setCachedPayload } from "@/lib/cache";
import {
  ARCTIC_SHIFT_CACHE_ENDPOINT,
  scorePostMatch,
  searchArcticShiftReddit,
  setArcticShiftOptionsForTests,
} from "@/lib/clients/arctic-shift";
import { setGeminiClientForTests } from "@/lib/clients/gemini";
import { createConceptRecord } from "@/lib/concepts";
import { planPillarQueries, runPillarEvaluation } from "@/lib/pillars/runner";
import { setOfflineDemoMode } from "@/lib/settings";

const ORIGINAL_GEMINI_KEY = process.env.GEMINI_API_KEY;

beforeEach(async () => {
  const client = createClient({ url: ":memory:" });
  resetDbForTests(client);
  await ensureDbReady();
  await setOfflineDemoMode(false);
  setArcticShiftOptionsForTests({
    requestDelayMs: 0,
    requestTimeoutMs: 5_000,
    overallBudgetMs: 30_000,
  });
  setGeminiClientForTests(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
  setArcticShiftOptionsForTests(null);
  setGeminiClientForTests(null);
  if (ORIGINAL_GEMINI_KEY === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = ORIGINAL_GEMINI_KEY;
  }
});

describe("scorePostMatch", () => {
  it("matches 1-2 word queries only when all non-stop tokens appear with word-start boundaries", () => {
    expect(scorePostMatch("CDL school tuition fees are insane", ["cdl school"])).toBeGreaterThan(0);
    expect(scorePostMatch("Need a school to get my CDL license", ["cdl school"])).toBeGreaterThan(0);
    expect(scorePostMatch("First CDL job pays well", ["cdl school"])).toBe(0);

    // Word-start precision: "car" must match "car" / "cars", never "scared"
    expect(scorePostMatch("My car broke down on the highway", ["car"])).toBeGreaterThan(0);
    expect(scorePostMatch("I am scared to start driving", ["car"])).toBe(0);
  });

  it("handles 3+ word queries with partial thresholds and strips stop words", () => {
    const exactScore = scorePostMatch(
      "CDL school hidden fees caught me off guard",
      ["cdl school hidden fees"]
    );
    const partialScore = scorePostMatch(
      "CDL school tuition has hidden extra charges",
      ["cdl school hidden fees"]
    );
    const weakScore = scorePostMatch(
      "CDL job experience after 1 year",
      ["cdl school hidden fees"]
    );

    expect(exactScore).toBeGreaterThan(partialScore);
    expect(partialScore).toBeGreaterThan(0);
    expect(weakScore).toBe(0);

    // Stop words ("how", "to", "for") are dropped when domain tokens remain
    expect(
      scorePostMatch("Trying to pay for CDL school upfront", ["how to pay for cdl school"])
    ).toBeGreaterThan(0);
  });
});

describe("Arctic Shift client resilience", () => {
  it("fetches matching posts and indexed link_id comments without calling /comments/search?body=", async () => {
    const calledUrls: string[] = [];
    const nowSec = Math.floor(Date.now() / 1000);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        calledUrls.push(url);

        if (url.includes("/posts/search") && url.includes("query=cdl+school")) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: "post1",
                  subreddit: "Truckers",
                  title: "CDL school contracts feel like a trap",
                  selftext: "Signed a 12-month contract and tuition jumped to $8,500.",
                  score: 42,
                  num_comments: 15,
                  created_utc: nowSec - 86400,
                  permalink: "/r/Truckers/comments/post1/cdl_school_contracts/",
                },
                {
                  id: "post2",
                  subreddit: "Truckers",
                  title: "Best private CDL school vs mega carrier?",
                  selftext: "Trying to compare community college tuition vs Swift academy.",
                  score: 28,
                  num_comments: 9,
                  created_utc: nowSec - 172800,
                  permalink: "/r/Truckers/comments/post2/best_private_cdl_school/",
                },
                {
                  id: "post3",
                  subreddit: "Truckers",
                  title: "Anyone regret paying out of pocket for CDL school?",
                  selftext: "Curious whether WIOA grants are worth the extra wait.",
                  score: 19,
                  num_comments: 6,
                  created_utc: nowSec - 259200,
                  permalink: "/r/Truckers/comments/post3/regret_cdl_school/",
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }

        if (url.includes("/comments/search") && url.includes("link_id=post1")) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: "cmt_bot",
                  subreddit: "Truckers",
                  author: "AutoModerator",
                  body: "Please read the subreddit sidebar rules before posting about CDL schools.",
                  score: 1,
                  created_utc: nowSec - 86000,
                  permalink: "/r/Truckers/comments/post1/cdl_school_contracts/cmt_bot/",
                  link_id: "t3_post1",
                },
                {
                  id: "cmt_good",
                  subreddit: "Truckers",
                  author: "veteran_driver",
                  body: "Go to a community college CDL program with WIOA funding instead of a carrier contract.",
                  score: 55,
                  created_utc: nowSec - 85000,
                  permalink: "/r/Truckers/comments/post1/cdl_school_contracts/cmt_good/",
                  link_id: "t3_post1",
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }

        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      })
    );

    const res = await searchArcticShiftReddit({
      subreddits: ["r/Truckers"],
      queries: ["cdl school"],
      lookback: "1y",
    });

    expect(calledUrls.some((u) => u.includes("body="))).toBe(false);
    expect(calledUrls.some((u) => u.includes("link_id=post1"))).toBe(true);
    expect(res.usedFallbackScan).toBe(false);
    expect(res.warnings).toEqual([]);
    expect(res.evidence).toHaveLength(4); // 3 posts + 1 non-bot comment
    expect(res.evidence[0].quote_or_fact).toContain("community college CDL program");
    expect(res.evidence.some((e) => e.quote_or_fact.includes("AutoModerator"))).toBe(
      false
    );
  });

  it("falls back to paginated recent-post scan when keyword search returns HTTP 422 timeout", async () => {
    const calledUrls: string[] = [];
    const nowSec = Math.floor(Date.now() / 1000);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        calledUrls.push(url);

        if (url.includes("query=")) {
          return new Response(
            JSON.stringify({
              data: null,
              error: "Timeout. Maybe slow down a bit",
            }),
            { status: 422, headers: { "Content-Type": "application/json" } }
          );
        }

        if (url.includes("/posts/search") && url.includes("limit=100")) {
          if (!url.includes("before=")) {
            const page1 = Array.from({ length: 100 }, (_, i) => ({
              id: `p1_${i}`,
              subreddit: "Truckers",
              title:
                i === 12
                  ? "CDL training school called me today — worth $6,500?"
                  : `Random highway hauling post #${i}`,
              selftext:
                i === 12
                  ? "They want upfront tuition and won't list pass rates."
                  : "Routine truck maintenance update and fuel log.",
              score: i === 12 ? 33 : 2,
              num_comments: i === 12 ? 4 : 0,
              created_utc: nowSec - (i + 1) * 3600,
              permalink: `/r/Truckers/comments/p1_${i}/post/`,
            }));
            return new Response(JSON.stringify({ data: page1 }), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
          }

          return new Response(
            JSON.stringify({
              data: [
                {
                  id: "p2_hit",
                  subreddit: "Truckers",
                  title: "Anyone compare local CDL school pass rates before paying?",
                  selftext: "Every recruiter promises job placement but hides drop rates.",
                  score: 48,
                  num_comments: 0,
                  created_utc: nowSec - 200 * 3600,
                  permalink: "/r/Truckers/comments/p2_hit/compare_cdl_school/",
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }

        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      })
    );

    const res = await searchArcticShiftReddit({
      subreddits: ["Truckers"],
      queries: ["cdl school"],
      lookback: "1y",
    });

    expect(calledUrls.some((u) => u.includes("limit=100") && !u.includes("before="))).toBe(
      true
    );
    expect(calledUrls.some((u) => u.includes("before="))).toBe(true);
    expect(res.usedFallbackScan).toBe(true);
    expect(res.warnings).toEqual([]);
    expect(res.evidence).toHaveLength(2);
    expect(res.evidence.map((e) => e.id)).toEqual(["as-post-p2_hit", "as-post-p1_12"]);
  });

  it("never caches failed responses when both Path A and Path B error out", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("query=")) {
          return new Response(
            JSON.stringify({ data: null, error: "Timeout. Maybe slow down a bit" }),
            { status: 422, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({ data: null, error: "Server busy during scan" }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        );
      })
    );

    const res = await searchArcticShiftReddit({
      subreddits: ["Truckers"],
      queries: ["cdl school"],
      lookback: "1y",
    });

    expect(res.evidence).toEqual([]);
    expect(res.warnings).toHaveLength(1);
    expect(res.warnings[0]).toContain("HTTP 500");
    expect(res.warnings[0]).toContain("Server busy during scan");

    const cached = await getCachedPayload("arctic_shift", ARCTIC_SHIFT_CACHE_ENDPOINT, {
      subreddit: "truckers",
      queries: ["cdl school"],
      lookback: "1y",
    });
    expect(cached).toBeNull();
  });

  it("ignores poisoned legacy empty cache and unverified empty v2 cache rows", async () => {
    const nowSec = Math.floor(Date.now() / 1000);

    // Seed old unversioned poisoned cache entry
    await setCachedPayload({
      provider: "arctic_shift",
      endpoint: "posts_and_comments",
      payload: { subreddit: "Truckers", query: "cdl school", lookback: "1y" },
      requestSummary: "legacy poisoned",
      responseData: { posts: [], comments: [] },
      costUsd: 0,
    });

    // Seed unverified empty v2 row (without verifiedEmpty: true)
    await setCachedPayload({
      provider: "arctic_shift",
      endpoint: ARCTIC_SHIFT_CACHE_ENDPOINT,
      payload: { subreddit: "truckers", queries: ["cdl school"], lookback: "1y" },
      requestSummary: "unverified empty v2",
      responseData: { posts: [], comments: [] },
      costUsd: 0,
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("query=cdl+school")) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: "fresh_1",
                  subreddit: "Truckers",
                  title: "Fresh CDL school tuition breakdown after bypass",
                  selftext: "Paid $4,800 at technical college and passed first try.",
                  score: 14,
                  num_comments: 0,
                  created_utc: nowSec - 3600,
                  permalink: "/r/Truckers/comments/fresh_1/fresh_cdl_school/",
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      })
    );

    const res = await searchArcticShiftReddit({
      subreddits: ["Truckers"],
      queries: ["cdl school"],
      lookback: "1y",
    });

    expect(res.fromCacheCount).toBe(0);
    expect(res.liveFetchCount).toBeGreaterThan(0);
    expect(res.evidence).toHaveLength(1);
    expect(res.evidence[0].id).toBe("as-post-fresh_1");
  });

  it("returns an explicit warning immediately without calling fetch when subreddits is empty", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await searchArcticShiftReddit({
      subreddits: [],
      queries: ["cdl school"],
      lookback: "1y",
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.evidence).toEqual([]);
    expect(res.warnings[0]).toContain("requires a subreddit filter");
  });
});

describe("Pillar 3 Gemini Web Grounding fallback & Pillar 4 carry-forward", () => {
  it("enables google_search fallback when Arctic Shift yields < 3 items and carries quotes to Pillar 4", async () => {
    process.env.GEMINI_API_KEY = "test-key";

    const concept = await createConceptRecord({
      title: "CDL School Quality & Job Placement Directory",
      status: "in_progress",
      businessArchetype: "marketplace_directory",
      brief: {
        target_customer: "Prospective truck drivers choosing a CDL school",
        core_problem_hypothesis: "CDL schools hide pass rates and real tuition costs",
        delivery_mechanism: "Verified CDL school directory with real graduate outcomes",
        monetization_model: "Lead-gen + digital school comparison guide",
        founder_background: "Operations and data engineering",
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({ data: null, error: "Timeout. Maybe slow down a bit" }),
          { status: 422, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    const recordedCalls: Array<{ system: string; tools: unknown; input: string }> = [];
    setGeminiClientForTests({
      interactions: {
        create: async (params) => {
          const system = String(params.system_instruction ?? "");
          const tools = params.tools;
          const input = String(params.input ?? "");
          recordedCalls.push({ system, tools, input });

          if (system.includes("research query planner for Pillar 3")) {
            return {
              status: "completed",
              output_text: JSON.stringify({
                subreddits: ["Truckers"],
                reddit_queries: ["cdl school"],
                reddit_lookback: "1y",
              }),
            };
          }

          if (input.includes("CUSTOMER LANGUAGE DISCOVERED IN PILLAR 3")) {
            return {
              status: "completed",
              output_text: JSON.stringify({
                serp_queries: [
                  "cdl school hidden fees",
                  "best cdl training school reviews",
                  "mega carrier cdl contract alternative",
                ],
                keyword_seeds: ["cdl school reviews", "cdl training cost"],
                competitor_names: ["TruckingTruth"],
                web_grounding_angles: ["1-star CDL school complaints"],
              }),
            };
          }

          return {
            status: "completed",
            output_text: JSON.stringify({
              ai_score: 79,
              synthesis: {
                headline: "Drivers strongly distrust CDL school marketing and hidden contracts.",
                summary: "Reddit web threads confirm widespread complaints about hidden fees.",
                key_findings: [
                  {
                    heading: "Verbatim Complaints",
                    bullets: ["Graduates report surprise tuition balances and weak job placement."],
                    external_vs_founder: "external_evidence",
                  },
                ],
                ai_score_rationale: "Verified pain via Reddit web threads.",
              },
              red_flags: [],
              data_gaps: [],
              web_evidence_items: [
                {
                  quote_or_fact:
                    "I paid $7,500 for CDL school and spent two weeks sitting in a simulator instead of backing a trailer.",
                  source_url: "https://www.reddit.com/r/Truckers/comments/abc123/cdl_school/",
                  source_label: "r/Truckers · CDL School Review",
                },
              ],
            }),
          };
        },
      },
    });

    const p3Res = await runPillarEvaluation({
      conceptId: concept.id,
      pillarNumber: 3,
      queryPlanOverride: {
        subreddits: ["Truckers"],
        reddit_queries: ["cdl school"],
        reddit_lookback: "1y",
      },
    });

    expect(recordedCalls).toHaveLength(2);
    expect(recordedCalls[0].tools).toBeUndefined();
    expect(recordedCalls[1].tools).toEqual([{ type: "google_search" }]);
    expect(recordedCalls[1].input).toContain("site:reddit.com/r/Truckers");
    expect(recordedCalls[1].input).toContain('\\"cdl school\\"');

    const p3 = p3Res.concept?.pillars.find((p) => p.pillarNumber === 3);
    expect(
      p3?.evidence.some(
        (e) =>
          e.source_type === "gemini_web_grounding" &&
          e.quote_or_fact.includes("$7,500 for CDL school")
      )
    ).toBe(true);
    expect(
      p3?.dataGaps.some(
        (dg) =>
          dg.topic === "External Research Source Notice" &&
          dg.suggested_manual_check.includes("Bypass 30-day API cache") &&
          !dg.suggested_manual_check.includes("DataForSEO")
      )
    ).toBe(true);

    // Pillar 4 planner must inherit Pillar 3 web-grounded Reddit voice
    const plan4 = await planPillarQueries({
      concept: p3Res.concept!,
      pillarNumber: 4,
    });
    expect(plan4.buyer_language_grounded).toBe(true);
    expect(recordedCalls[2].input).toContain("$7,500 for CDL school");
  });

  it("does NOT enable google_search on Pillar 3 when Arctic Shift returns 3+ items", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const nowSec = Math.floor(Date.now() / 1000);

    const concept = await createConceptRecord({
      title: "CDL School Finder",
      status: "in_progress",
      businessArchetype: "marketplace_directory",
      brief: {
        target_customer: "Student truck drivers",
        core_problem_hypothesis: "Hard to compare local CDL schools",
        delivery_mechanism: "Directory",
        monetization_model: "Lead gen",
        founder_background: "SEO",
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("/posts/search") && url.includes("query=")) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: "ok1",
                  subreddit: "Truckers",
                  title: "CDL school tuition comparison in Texas",
                  selftext: "Community college cost $2,200 vs $7,000 private school.",
                  score: 30,
                  num_comments: 0,
                  created_utc: nowSec - 86400,
                  permalink: "/r/Truckers/comments/ok1/cdl_school/",
                },
                {
                  id: "ok2",
                  subreddit: "Truckers",
                  title: "Avoid contract CDL school traps if possible",
                  selftext: "Pay out of pocket or get WIOA grant before signing.",
                  score: 25,
                  num_comments: 0,
                  created_utc: nowSec - 172800,
                  permalink: "/r/Truckers/comments/ok2/cdl_school_contract/",
                },
                {
                  id: "ok3",
                  subreddit: "Truckers",
                  title: "Does any CDL school publish real pass rates?",
                  selftext: "Every brochure claims 95% placement without proof.",
                  score: 18,
                  num_comments: 0,
                  created_utc: nowSec - 259200,
                  permalink: "/r/Truckers/comments/ok3/cdl_school_rates/",
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      })
    );

    let capturedTools: unknown = "unset";
    setGeminiClientForTests({
      interactions: {
        create: async (params) => {
          capturedTools = params.tools;
          return {
            status: "completed",
            output_text: JSON.stringify({
              ai_score: 82,
              synthesis: {
                headline: "Strong Reddit pain verified directly via Arctic Shift.",
                summary: "Three real threads highlight tuition and pass-rate opacity.",
                key_findings: [
                  {
                    heading: "Complaints",
                    bullets: ["Opaque tuition and pass rates."],
                    external_vs_founder: "external_evidence",
                  },
                ],
                ai_score_rationale: "Solid primary Reddit evidence.",
              },
              red_flags: [],
              data_gaps: [],
            }),
          };
        },
      },
    });

    await runPillarEvaluation({
      conceptId: concept.id,
      pillarNumber: 3,
      queryPlanOverride: {
        subreddits: ["Truckers"],
        reddit_queries: ["cdl school"],
        reddit_lookback: "1y",
      },
    });

    expect(capturedTools).toBeUndefined();
  });
});
