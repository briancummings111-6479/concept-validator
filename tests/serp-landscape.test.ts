import { createClient } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureDbReady, resetDbForTests } from "@/db";
import { getCachedPayload, setCachedPayload } from "@/lib/cache";
import {
  EST_KEYWORD_BATCH_COST_USD,
  EST_SERP_BUNDLE_COST_USD,
  SERP_LANDSCAPE_CACHE_ENDPOINT,
  estimateDataForSeoPlanCost,
  extractSerpLandscapeFromRaw,
  fetchKeywordMetrics,
  fetchSerpAndDomainStrength,
  isAggregatorAdDomain,
  isListOrDirectoryResult,
  isUgcDomain,
  type RawDataForSeoSerpItem,
  type SerpDomainRow,
} from "@/lib/clients/dataforseo";
import { readApiJson } from "@/lib/http";

beforeEach(async () => {
  const client = createClient({ url: ":memory:" });
  resetDbForTests(client);
  await ensureDbReady();
});

describe("extractSerpLandscapeFromRaw", () => {
  it("extracts AI Overviews, paid ads, forums, People Also Ask, Related Searches, and deterministic metrics", () => {
    const rawItems: RawDataForSeoSerpItem[] = [
      {
        type: "paid",
        domain: "www.infinx.com",
        url: "https://www.infinx.com/prior-auth",
        title: "Infinx Enterprise Prior Auth",
        description: "Automated prior authorization for health systems.",
      },
      {
        type: "paid",
        domain: "webpt.com",
        url: "https://webpt.com/billing",
        title: "WebPT Billing & Auth",
      },
      {
        type: "ai_overview",
        markdown:
          "**Small PT clinics** typically track visit limits using **spreadsheets** or full EHR suites like WebPT.",
        references: [
          {
            source: "WebPT",
            domain: "www.webpt.com",
            url: "https://www.webpt.com/blog/prior-auth",
            title: "Prior Auth Guide",
          },
        ],
        items: [
          {
            type: "ai_overview_element",
            title: "Manual Workarounds",
            text: "Many solo clinics export weekly schedules to Excel.",
            references: [
              {
                source: "Reddit",
                domain: "reddit.com",
                url: "https://www.reddit.com/r/physicaltherapy/comments/abc/",
                title: "PT Auth Spreadsheet Thread",
              },
            ],
          },
        ],
        related_searches: ["pt visit limit tracker template"],
      },
      {
        type: "discussions_and_forums",
        items: [
          {
            type: "discussions_and_forums_element",
            domain: "reddit.com",
            title: "Best way to track remaining authorized PT visits?",
            url: "https://www.reddit.com/r/physicaltherapy/comments/xyz/",
          },
        ],
      },
      {
        type: "people_also_ask",
        items: [
          {
            type: "people_also_ask_element",
            title: "Does WebPT alert when visits run out?",
          },
          {
            type: "people_also_ask_element",
            title: "How do clinics track Medicare therapy caps?",
          },
        ],
      },
      {
        type: "related_searches",
        items: [
          "physical therapy authorization tracker spreadsheet",
          { title: "pt prior auth add-on tool" },
          "how to track pt visit limits", // same as query — should be deduped out
        ],
      },
    ];

    const organicRows: SerpDomainRow[] = [
      {
        position: 1,
        domain: "reddit.com",
        url: "https://www.reddit.com/r/physicaltherapy/comments/123/",
        title: "Anyone using Google Sheets for prior auth tracking?",
        description: "Manual workaround discussion.",
        domainRank: 91,
        estimatedMonthlyVisits: 9000000,
      },
      {
        position: 2,
        domain: "webpt.com",
        url: "https://www.webpt.com/billing-software/",
        title: "WebPT Billing",
        description: "All-in-one rehab EHR.",
        domainRank: 72,
        estimatedMonthlyVisits: 215000,
      },
      {
        position: 3,
        domain: "tiny-auth-app.io",
        url: "https://tiny-auth-app.io/",
        title: "Tiny Auth Tracker",
        description: "Lightweight PT tracker.",
        domainRank: 18,
        estimatedMonthlyVisits: 4100,
      },
    ];

    const landscape = extractSerpLandscapeFromRaw(
      "how to track pt visit limits",
      rawItems,
      organicRows
    );

    expect(landscape.paidAds).toHaveLength(2);
    expect(landscape.paidAds[0].domain).toBe("infinx.com");

    expect(landscape.aiOverview.present).toBe(true);
    expect(landscape.aiOverview.summarySnippet).toContain("Small PT clinics");
    expect(landscape.aiOverview.citedDomains).toEqual(["webpt.com", "reddit.com"]);

    // 1 from discussions_and_forums + 1 organic reddit.com result
    expect(landscape.forumsAndDiscussions).toHaveLength(2);
    expect(landscape.peopleAlsoAsk).toEqual([
      "Does WebPT alert when visits run out?",
      "How do clinics track Medicare therapy caps?",
    ]);
    expect(landscape.relatedSearches).toEqual([
      "pt visit limit tracker template",
      "physical therapy authorization tracker spreadsheet",
      "pt prior auth add-on tool",
    ]);

    expect(landscape.metrics).toEqual({
      paidAdCount: 2,
      hasAiOverview: true,
      hasLocalPack: false,
      forumResultCount: 2,
      highAuthorityCount: 2, // reddit (91) + webpt (72)
      nicheSiteCount: 1, // tiny-auth-app (18)
      momAndPopCount: 1, // tiny-auth-app (DR 18 <= 25)
      uniqueOrganicDomains: 3,
      strongLowDrCount: 0,
      listDirectoryResultCount: 0,
      nonAggregatorPaidAdvertisers: ["infinx.com", "webpt.com"],
    });
  });

  it("detects Google Maps Local Pack and counts DR <= 25 'Mom & Pop' Page 1 sites", () => {
    const rawItems: RawDataForSeoSerpItem[] = [
      { type: "local_pack" },
      { type: "organic" },
    ];
    const organicRows: SerpDomainRow[] = [
      {
        position: 1,
        domain: "old-local-directory.org",
        url: "https://old-local-directory.org/",
        title: "Old Local Directory",
        description: "Curated local listings.",
        domainRank: 25,
        estimatedMonthlyVisits: 1800,
      },
      {
        position: 2,
        domain: "midsize-guide.com",
        url: "https://midsize-guide.com/",
        title: "Midsize Guide",
        description: "Niche blog.",
        domainRank: 26,
        estimatedMonthlyVisits: 6500,
      },
    ];

    const landscape = extractSerpLandscapeFromRaw(
      "oregon hot springs map",
      rawItems,
      organicRows
    );
    expect(landscape.metrics.hasLocalPack).toBe(true);
    expect(landscape.metrics.momAndPopCount).toBe(1);
    expect(landscape.metrics.nicheSiteCount).toBe(2);
  });

  it("handles sparse SERPs with no AI Overview, no paid ads, and no optional blocks gracefully", () => {
    const landscape = extractSerpLandscapeFromRaw("obscure query", [], []);
    expect(landscape.aiOverview.present).toBe(false);
    expect(landscape.aiOverview.summarySnippet).toBe("");
    expect(landscape.paidAds).toEqual([]);
    expect(landscape.forumsAndDiscussions).toEqual([]);
    expect(landscape.peopleAlsoAsk).toEqual([]);
    expect(landscape.relatedSearches).toEqual([]);
    expect(landscape.metrics).toEqual({
      paidAdCount: 0,
      hasAiOverview: false,
      hasLocalPack: false,
      forumResultCount: 0,
      highAuthorityCount: 0,
      nicheSiteCount: 0,
      momAndPopCount: 0,
      uniqueOrganicDomains: 0,
      strongLowDrCount: 0,
      listDirectoryResultCount: 0,
      nonAggregatorPaidAdvertisers: [],
    });
  });

  it("scores directory search intent (>= 3 list/directory results), strict DR <= 15 top-5 proof, and excludes UGC", () => {
    const organicRows: SerpDomainRow[] = [
      {
        position: 1,
        domain: "reddit.com",
        url: "https://www.reddit.com/r/nursing/comments/jobs/",
        title: "Remote nurse jobs directory discussion",
        description: "Community thread.",
        domainRank: 12,
        estimatedMonthlyVisits: 9000000,
      },
      {
        position: 2,
        domain: "nurseremotely.com",
        url: "https://nurseremotely.com/jobs/texas",
        title: "145 Remote Nurse Jobs in Texas",
        description: "Updated remote nursing job board.",
        domainRank: 6,
        estimatedMonthlyVisits: 4400,
      },
      {
        position: 3,
        domain: "nursefern.com",
        url: "https://nursefern.com/directory/remote-rn",
        title: "Remote RN Job Directory",
        description: "Curated remote RN openings.",
        domainRank: 15,
        estimatedMonthlyVisits: 31000,
      },
      {
        position: 4,
        domain: "indeed.com",
        url: "https://www.indeed.com/q-remote-nurse-jobs.html",
        title: "1,240 Remote Nurse Jobs, Employment",
        description: "Apply to remote nurse jobs.",
        domainRank: 91,
        estimatedMonthlyVisits: 50000000,
      },
      {
        position: 5,
        domain: "nicheboard.org",
        url: "https://nicheboard.org/listings",
        title: "Telehealth Nursing Listings",
        description: "Niche listings.",
        domainRank: 18, // > 15 so not strongLowDrCount
        estimatedMonthlyVisits: 2200,
      },
      {
        position: 6,
        domain: "freshsite.io",
        url: "https://freshsite.io/blog/tips",
        title: "How to get a remote RN role",
        description: "Informational guide.",
        domainRank: 8, // position 6 > 5 so not strongLowDrCount
        estimatedMonthlyVisits: 500,
      },
    ];

    expect(isUgcDomain("www.reddit.com")).toBe(true);
    expect(isUgcDomain("nurseremotely.com")).toBe(false);
    expect(isListOrDirectoryResult(organicRows[0])).toBe(false); // UGC excluded
    expect(isListOrDirectoryResult(organicRows[1])).toBe(true);
    expect(isListOrDirectoryResult(organicRows[5])).toBe(false);

    const landscape = extractSerpLandscapeFromRaw("remote nurse jobs texas", [], organicRows);
    expect(landscape.metrics.strongLowDrCount).toBe(2); // pos 2 (DR 6) & pos 3 (DR 15)
    expect(landscape.metrics.listDirectoryResultCount).toBe(4); // pos 2, 3, 4, 5
  });

  it("filters major aggregators from paid ads while preserving direct sponsor prospects", () => {
    const rawItems: RawDataForSeoSerpItem[] = [
      { type: "paid", domain: "www.indeed.com", url: "https://www.indeed.com/", title: "Indeed" },
      { type: "paid", domain: "yelp.com", url: "https://yelp.com/", title: "Yelp" },
      { type: "paid", domain: "g2.com", url: "https://g2.com/", title: "G2" },
      { type: "paid", domain: "tripadvisor.com", url: "https://tripadvisor.com/", title: "TripAdvisor" },
      { type: "paid", domain: "www.hcahealthcare.com", url: "https://www.hcahealthcare.com/", title: "HCA Careers" },
      { type: "paid", domain: "infinx.com", url: "https://infinx.com/", title: "Infinx" },
      { type: "paid", domain: "infinx.com", url: "https://infinx.com/alt", title: "Infinx 2" },
    ];

    expect(isAggregatorAdDomain("www.indeed.com")).toBe(true);
    expect(isAggregatorAdDomain("hcahealthcare.com")).toBe(false);

    const landscape = extractSerpLandscapeFromRaw("remote nurse jobs", rawItems, []);
    expect(landscape.metrics.paidAdCount).toBe(7);
    expect(landscape.metrics.nonAggregatorPaidAdvertisers).toEqual([
      "hcahealthcare.com",
      "infinx.com",
    ]);
  });

  it("returns legacy cached SerpLandscapeBundle rows missing new optional fields cleanly", async () => {
    const legacyBundle = {
      query: "legacy cached niche",
      organic: [
        {
          position: 1,
          domain: "old-directory.org",
          url: "https://old-directory.org/listings",
          title: "Old Directory",
          description: "Legacy cached row.",
          domainRank: 19,
          estimatedMonthlyVisits: 1200,
        },
      ],
      paidAds: [],
      aiOverview: { present: false, summarySnippet: "", citedDomains: [], citedSources: [] },
      forumsAndDiscussions: [],
      peopleAlsoAsk: [],
      relatedSearches: [],
      serpFeatureTypes: ["organic"],
      metrics: {
        paidAdCount: 0,
        hasAiOverview: false,
        hasLocalPack: false,
        forumResultCount: 0,
        highAuthorityCount: 0,
        nicheSiteCount: 1,
        momAndPopCount: 1,
        uniqueOrganicDomains: 1,
      },
    };

    await setCachedPayload({
      provider: "dataforseo",
      endpoint: SERP_LANDSCAPE_CACHE_ENDPOINT,
      payload: { keyword: "legacy cached niche", location_code: 2840 },
      requestSummary: "legacy bundle without new optional fields",
      responseData: legacyBundle,
      costUsd: 0.02,
    });

    const res = await fetchSerpAndDomainStrength({
      query: "legacy cached niche",
      offline: false,
    });
    expect(res.fromCache).toBe(true);
    expect(res.costUsd).toBe(0);
    expect(res.items).toHaveLength(1);
    expect(res.landscape.metrics.momAndPopCount).toBe(1);
    expect(res.landscape.metrics.strongLowDrCount).toBeUndefined();
  });
});

describe("Pillar 4 SERP + keyword cost estimation & versioned cache hits", () => {
  it("estimates 3 SERPs + keyword batch accurately and drops cost to $0 when cached", async () => {
    const serpQueries = [
      "how to track pt visit limits",
      "physical therapy prior auth software",
      "webpt alternative small clinic",
    ];
    const keywordSeeds = [...serpQueries];

    const uncached = await estimateDataForSeoPlanCost({
      serpQueries,
      keywordSeeds,
      offline: false,
    });
    expect(uncached.liveCallsCount).toBe(4);
    expect(uncached.cachedCallsCount).toBe(0);
    expect(uncached.estimatedCostUsd).toBeCloseTo(
      EST_KEYWORD_BATCH_COST_USD + 3 * EST_SERP_BUNDLE_COST_USD,
      4
    );

    // Seed versioned SERP cache + keyword batch cache
    for (const q of serpQueries) {
      await setCachedPayload({
        provider: "dataforseo",
        endpoint: SERP_LANDSCAPE_CACHE_ENDPOINT,
        payload: { keyword: q, location_code: 2840 },
        requestSummary: `Cached SERP: ${q}`,
        responseData: extractSerpLandscapeFromRaw(q, [], []),
        costUsd: 0.02,
      });
    }
    await setCachedPayload({
      provider: "dataforseo",
      endpoint: "keywords_volume_batch",
      payload: { keywords: keywordSeeds, location_code: 2840 },
      requestSummary: "Cached keywords",
      responseData: [],
      costUsd: 0.05,
    });

    const cached = await estimateDataForSeoPlanCost({
      serpQueries,
      keywordSeeds,
      offline: false,
    });
    expect(cached.liveCallsCount).toBe(0);
    expect(cached.cachedCallsCount).toBe(4);
    expect(cached.estimatedCostUsd).toBe(0);
  });
});

describe("DataForSEO task-error handling & non-JSON client safety", () => {
  const originalLogin = process.env.DATAFORSEO_LOGIN;
  const originalPassword = process.env.DATAFORSEO_PASSWORD;

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalLogin === undefined) delete process.env.DATAFORSEO_LOGIN;
    else process.env.DATAFORSEO_LOGIN = originalLogin;
    if (originalPassword === undefined) delete process.env.DATAFORSEO_PASSWORD;
    else process.env.DATAFORSEO_PASSWORD = originalPassword;
  });

  it("surfaces task-level DataForSEO 40207 IP whitelist errors without caching empty results", async () => {
    process.env.DATAFORSEO_LOGIN = "test-login";
    process.env.DATAFORSEO_PASSWORD = "test-password";

    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          status_code: 20000,
          status_message: "Ok.",
          cost: 0,
          tasks: [
            {
              status_code: 40207,
              status_message:
                "Access denied. Your IP is not whitelisted. You can modify your IP whitelist in the user panel.",
              result: null,
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const kwRes = await fetchKeywordMetrics({
      keywords: ["cottage food laws by state"],
      offline: false,
    });
    expect(kwRes.metrics).toEqual([]);
    expect(kwRes.costUsd).toBe(0);
    expect(kwRes.warning).toContain("40207");
    expect(
      await getCachedPayload("dataforseo", "keywords_volume_batch", {
        keywords: ["cottage food laws by state"],
        location_code: 2840,
      })
    ).toBeNull();

    const serpRes = await fetchSerpAndDomainStrength({
      query: "cottage food laws by state",
      offline: false,
    });
    expect(serpRes.items).toEqual([]);
    expect(serpRes.costUsd).toBe(0);
    expect(serpRes.warning).toContain("40207");
    expect(
      await getCachedPayload("dataforseo", SERP_LANDSCAPE_CACHE_ENDPOINT, {
        keyword: "cottage food laws by state",
        location_code: 2840,
      })
    ).toBeNull();
  });

  it("bypasses previously poisoned all-empty SERP cache rows automatically", async () => {
    process.env.DATAFORSEO_LOGIN = "test-login";
    process.env.DATAFORSEO_PASSWORD = "test-password";

    await setCachedPayload({
      provider: "dataforseo",
      endpoint: SERP_LANDSCAPE_CACHE_ENDPOINT,
      payload: { keyword: "cottage food laws by state", location_code: 2840 },
      requestSummary: "poisoned empty row",
      responseData: extractSerpLandscapeFromRaw("cottage food laws by state", [], []),
      costUsd: 0,
    });

    const fetchMock = vi.fn(async (url: string | URL) => {
      const target = String(url);
      if (target.includes("serp/google/organic/live/advanced")) {
        return new Response(
          JSON.stringify({
            status_code: 20000,
            cost: 0.004,
            tasks: [
              {
                status_code: 20000,
                result: [
                  {
                    items: [
                      {
                        type: "organic",
                        rank_group: 1,
                        domain: "forrager.com",
                        url: "https://forrager.com/laws/",
                        title: "Cottage Food Laws By State",
                        description: "State-by-state rules.",
                      },
                    ],
                  },
                ],
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({ status_code: 20000, cost: 0.001, tasks: [{ status_code: 20000, result: [{ items: [] }] }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const serpRes = await fetchSerpAndDomainStrength({
      query: "cottage food laws by state",
      offline: false,
    });
    expect(serpRes.fromCache).toBe(false);
    expect(serpRes.items).toHaveLength(1);
    expect(serpRes.items[0].domain).toBe("forrager.com");
  });

  it("turns plain-text Vercel 504 timeout responses into readable errors via readApiJson", async () => {
    const res504 = new Response(
      "An error occurred with your deployment\n\nFUNCTION_INVOCATION_TIMEOUT",
      { status: 504, headers: { "Content-Type": "text/plain" } }
    );
    await expect(readApiJson(res504, "Pillar run failed.")).rejects.toThrow(
      /timed out on the server \(HTTP 504\)/i
    );

    const res402 = new Response(
      JSON.stringify({ error: "DataForSEO monthly spend cap exceeded." }),
      { status: 402, headers: { "Content-Type": "application/json" } }
    );
    await expect(readApiJson(res402, "Pillar run failed.")).rejects.toThrow(
      "DataForSEO monthly spend cap exceeded."
    );

    const res200 = new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
    await expect(readApiJson<{ ok: boolean }>(res200)).resolves.toEqual({
      ok: true,
    });
  });
});
