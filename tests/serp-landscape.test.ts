import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it } from "vitest";
import { ensureDbReady, resetDbForTests } from "@/db";
import { setCachedPayload } from "@/lib/cache";
import {
  EST_KEYWORD_BATCH_COST_USD,
  EST_SERP_BUNDLE_COST_USD,
  SERP_LANDSCAPE_CACHE_ENDPOINT,
  estimateDataForSeoPlanCost,
  extractSerpLandscapeFromRaw,
  type RawDataForSeoSerpItem,
  type SerpDomainRow,
} from "@/lib/clients/dataforseo";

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
    });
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
