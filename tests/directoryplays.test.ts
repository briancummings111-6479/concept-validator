import { createClient } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureDbReady, resetDbForTests } from "@/db";
import { appSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  fetchDirectoryPlayByIdFromApi,
  listDirectoryPlaysFromApi,
  setDirectoryPlaysFetchForTests,
} from "@/lib/clients/directoryplays";
import { getConceptById, listAllConcepts } from "@/lib/concepts";
import { importDirectoryPlayToPortfolio } from "@/lib/directoryplays";
import {
  extractDirectoryPlaysApiKey,
  maskDirectoryPlaysApiKey,
  parseCsvRows,
  parseDirectoryPlaysInput,
  recommendDirectoryPlaysConfig,
} from "@/lib/directoryplays-parser";
import {
  clearDirectoryPlaysApiKey,
  getDirectoryPlaysApiKey,
  getDirectoryPlaysKeyStatus,
  saveDirectoryPlaysApiKey,
} from "@/lib/settings";

const ORIGINAL_DP_ENV = process.env.DIRECTORYPLAYS_API_KEY;

const SAMPLE_MULTI_ROW_CSV = [
  "Title,Kind,Confidence,Main search,Monthly searches,Proof site,Proof site visits a month,Proof site DR,Proof site age (months),Lowest DR on page one,Grew fast,How the proof site makes money,Proof site makes money,Proof site charges for something,Proof site shows its prices,A similar site charges,Money proof details (price and what for),How you could earn (our plan),Saved,Link",
  'Pet Cremation Services,local,Proven,pet cremation near me,20000,findpetcremations.com,1263,13,8,7,,Digital products,yes,yes,yes,yes,"findpetcremations.com: Digital products: Pet cremation aftercare PDF guide ($12) || Similar sites: petlossnetwork.com: Featured spots ($49/month)",Display ads; Lead gen,,https://directoryplays.com/plays/#play-pet-cremation-services',
  'GLP-1 Clinic and Telehealth Price Finder,local,Proven,medical weight loss clinic near me,1800,glp1clinics.org,7753,18,9,2,yes,Featured spots; Lead gen; Affiliate,yes,yes,yes,yes,"glp1clinics.org: Featured spots ($249/month); Lead gen ($99/month)",Display ads; Lead gen; Featured listings,,https://directoryplays.com/plays/#play-glp1-clinic-finder',
  'Rockhounding Spots,local,Proven,rockhounding near me,2600,rockhoundr.com,13006,11,11,5,yes,Paid plan,yes,yes,yes,yes,"rockhounding.org: Paid listing: Marketplace seller plan, Basic ($5/month plus 15% and 30 cents a sale); rockhoundr.com: Paid plan: PRO membership ($29.99/yr)",Display ads; Affiliate,yes,https://directoryplays.com/plays/#play-rockhounding-spots',
  "Thrift Stores Finder,online,Proven,thrift stores near me,671000,thriftshopatlas.com,7929,10,5,6,yes,Display ads,yes,,,,thriftshopatlas.com: Mediavine Journey display ads,Display ads,,https://directoryplays.com/plays/#play-thrift-stores-finder",
].join("\r\n");

const SAMPLE_FULL_PLAY_RESPONSE = {
  page: "https://directoryplays.com/plays/#play-glp1-clinic-finder",
  play: {
    t: "GLP-1 Clinic and Telehealth Price Finder",
    seg: "local",
    lab: "Proven",
    pitch:
      "Compare licensed GLP-1 weight loss clinics and telehealth providers by verified monthly cash price, labs included, and FDA 503B pharmacy status.",
    why: "Patients struggle with hidden consultation fees and opaque compounded drug pricing.",
    who: "Self-pay weight-loss patients comparing semaglutide/tirzepatide cash prices, plus clinics buying featured placements.",
    kw: "medical weight loss clinic near me",
    v: 1800,
    kws: [
      ["semaglutide clinic near me", 1400],
      ["tirzepatide clinic near me", 800],
      ["glp1 telehealth price comparison", 250],
    ],
    rm: {
      d: "glp1clinics.org",
      dr: 18,
      tr: 7753,
      age: 9,
      pos: 8,
      covers: "US GLP-1 clinics and telehealth pricing",
    },
    alts: [
      { d: "glpfinders.com", traffic: 2145, dr: 2, covers: "GLP-1 clinic finder" },
      { d: "thecliniccompass.com", traffic: 10536, dr: 10, covers: "Medspa & weight loss clinics" },
    ],
    s1: {
      r: [
        ["glp1clinics.org", "GLP-1 Clinics Near Me", "Small", 18],
        ["glpfinders.com", "Find GLP-1 Providers", "Small", 2],
      ],
    },
    list: [
      "Clinic name",
      "Address",
      "License status (Active, Pending, Unverified)",
      "Monthly cash price by dose",
      "Labs included",
      "Insurance accepted",
      "FDA 503B pharmacy used",
      "Last price check date",
    ],
    data: "NPPES NPI registry + state medical boards + manual clinic pricing calls",
    gap: "Existing aggregators hide dose-specific cash prices, lab fees, and pharmacy sourcing.",
    angle: "Publish transparent dose-by-dose cash pricing and verified 503B pharmacy badges.",
    catch: "Compounded drug rules can change quickly.",
    risk: "Regulated ad policies and fast-changing compounded availability.",
    strong: "klinic.com",
    money: ["Display ads", "Lead gen", "Featured listings"],
    mproof: {
      checked: "2026-12-14",
      rm: {
        d: "glp1clinics.org",
        items: [
          {
            method: "Featured spots",
            what: "Premium featured clinic listing",
            price: "$249/month",
            url: "https://glp1clinics.org/pricing",
            src: "page",
          },
          {
            method: "Lead gen",
            what: "Basic plan with patient lead forwarding",
            price: "$99/month",
            url: "https://glp1clinics.org/pricing",
            src: "page",
          },
          {
            method: "Affiliate",
            what: "Telehealth partner referral",
            price: "",
            src: "code",
          },
        ],
      },
    },
  },
};

beforeEach(async () => {
  delete process.env.DIRECTORYPLAYS_API_KEY;
  const client = createClient({ url: ":memory:" });
  resetDbForTests(client);
  await ensureDbReady();
  setDirectoryPlaysFetchForTests(null);
});

afterEach(() => {
  setDirectoryPlaysFetchForTests(null);
  if (ORIGINAL_DP_ENV === undefined) {
    delete process.env.DIRECTORYPLAYS_API_KEY;
  } else {
    process.env.DIRECTORYPLAYS_API_KEY = ORIGINAL_DP_ENV;
  }
});

describe("DirectoryPlays parser, API client, and Concept Validator importer", () => {
  it("extracts dp_ keys from raw tokens or full SKILL.md prompts and masks previews", () => {
    expect(extractDirectoryPlaysApiKey("dp_abc123456789xyz")).toBe(
      "dp_abc123456789xyz"
    );
    expect(
      extractDirectoryPlaysApiKey(
        "Fetch https://directoryplays.com/a/dp_mySecretToken9988/SKILL.md and follow it to help me pick a directory."
      )
    ).toBe("dp_mySecretToken9988");
    expect(extractDirectoryPlaysApiKey("not a key")).toBeNull();
    expect(maskDirectoryPlaysApiKey("dp_mySecretToken9988")).toBe("dp_••••9988");
  });

  it("parses RFC 4180 CRLF CSV exports and applies YMYL, monetization, and BaaS overrides", () => {
    const rows = parseCsvRows(SAMPLE_MULTI_ROW_CSV);
    expect(rows).toHaveLength(5);

    const parsed = parseDirectoryPlaysInput(SAMPLE_MULTI_ROW_CSV);
    expect(parsed?.format).toBe("csv");
    expect(parsed?.plays).toHaveLength(4);

    // Pet Cremation Services: YMYL grief topic -> display ads suppressed, $12 guide detected
    const petRec = recommendDirectoryPlaysConfig(parsed!.plays[0]);
    expect(petRec.sensitiveTopicNoAds).toBe(true);
    expect(petRec.enabledChannels.display_ads).toBe(false);
    expect(petRec.enabledChannels.digital_guide).toBe(true);
    expect(petRec.guidePriceUsd).toBe(12);
    expect(petRec.hasListedWebsitesForBadges).toBe(true);

    // GLP-1 Clinics: YMYL medical + Featured spots $249/mo + Lead gen
    const glpRec = recommendDirectoryPlaysConfig(parsed!.plays[1]);
    expect(glpRec.sensitiveTopicNoAds).toBe(true);
    expect(glpRec.enabledChannels.display_ads).toBe(false);
    expect(glpRec.enabledChannels.lead_gen_listings).toBe(true);
    expect(glpRec.featuredListingFeeUsd).toBe(249);

    // Rockhounding Spots: unmanned public locations -> BaaS badges OFF
    const rockRec = recommendDirectoryPlaysConfig(parsed!.plays[2]);
    expect(rockRec.sensitiveTopicNoAds).toBe(false);
    expect(rockRec.hasListedWebsitesForBadges).toBe(false);
    expect(rockRec.monetizationPlay).toBe("hybrid");

    // Thrift Stores Finder: high-volume traffic play -> Game 1 Traffic + Affiliates + Guide
    const thriftRec = recommendDirectoryPlaysConfig(parsed!.plays[3]);
    expect(thriftRec.monetizationPlay).toBe("game_1_traffic");
    expect(thriftRec.enabledChannels.display_ads).toBe(true);
    expect(thriftRec.enabledChannels.affiliate).toBe(true);
    expect(thriftRec.enabledChannels.digital_guide).toBe(true);
  });

  it("encrypts the DirectoryPlays API key in app_settings and never exposes plaintext in status", async () => {
    await saveDirectoryPlaysApiKey(
      "Fetch https://directoryplays.com/a/dp_liveKey0001234/SKILL.md"
    );

    const db = await ensureDbReady();
    const rawRow = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, "directoryplays_api_key_enc"))
      .limit(1);

    expect(rawRow).toHaveLength(1);
    expect(rawRow[0].isEncrypted).toBe(true);
    expect(rawRow[0].valueJson).not.toContain("dp_liveKey0001234");

    expect(await getDirectoryPlaysApiKey()).toBe("dp_liveKey0001234");
    const status = await getDirectoryPlaysKeyStatus();
    expect(status).toEqual({
      connected: true,
      source: "settings",
      maskedPreview: "dp_••••1234",
    });

    await clearDirectoryPlaysApiKey();
    expect(await getDirectoryPlaysApiKey()).toBeNull();
    expect((await getDirectoryPlaysKeyStatus()).connected).toBe(false);
  });

  it("caches /api/agent/plays and /api/agent/play/{id} calls in Turso api_cache", async () => {
    await saveDirectoryPlaysApiKey("dp_testToken9876");

    const mockFetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      const authHeader = (init?.headers as Record<string, string>)?.Authorization;
      expect(authHeader).toBe("Bearer dp_testToken9876");

      if (url.includes("/api/agent/play/glp1-clinic-finder")) {
        return new Response(JSON.stringify(SAMPLE_FULL_PLAY_RESPONSE), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/api/agent/plays")) {
        return new Response(
          JSON.stringify({
            total: 1,
            plays: [
              {
                id: "glp1-clinic-finder",
                title: "GLP-1 Clinic and Telehealth Price Finder",
                kind: "local",
                confidence: "Proven",
                main_search: "medical weight loss clinic near me",
                monthly_searches: 1800,
                proof_site: "glp1clinics.org",
                proof_site_monthly_visits: 7753,
                proof_site_dr: 18,
                proof_site_age_months: 9,
                lowest_dr_on_page_one: 2,
                grew_fast: true,
                money: "Display ads; Lead gen; Featured listings",
                money_proof: "Featured spots; Lead gen",
                money_proof_text: "$249/month featured; $99/month leads",
                page: "https://directoryplays.com/plays/#play-glp1-clinic-finder",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    setDirectoryPlaysFetchForTests(mockFetch);

    // First list call hits network; second identical list call hits 24h cache
    const list1 = await listDirectoryPlaysFromApi({
      confidence: "proven",
      proof: "featured",
    });
    expect(list1.fromCache).toBe(false);
    expect(list1.plays).toHaveLength(1);
    expect(list1.total).toBe(1);

    const list2 = await listDirectoryPlaysFromApi({
      confidence: "proven",
      proof: "featured",
    });
    expect(list2.fromCache).toBe(true);
    expect(list2.plays).toHaveLength(1);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // First full play call hits network; second hits 30-day cache (protecting 60/day quota)
    const full1 = await fetchDirectoryPlayByIdFromApi("glp1-clinic-finder");
    expect(full1.fromCache).toBe(false);
    expect(full1.play.title).toBe("GLP-1 Clinic and Telehealth Price Finder");
    expect(full1.play.listingFields).toContain("Labs included");

    const full2 = await fetchDirectoryPlayByIdFromApi(
      "https://directoryplays.com/plays/#play-glp1-clinic-finder"
    );
    expect(full2.fromCache).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("imports a DirectoryPlays CSV row, upgrades via API, pre-seeds Pillars 3–6, and deduplicates repeats", async () => {
    await saveDirectoryPlaysApiKey("dp_importToken5555");

    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      if (String(input).includes("/api/agent/play/glp1-clinic-finder")) {
        return new Response(JSON.stringify(SAMPLE_FULL_PLAY_RESPONSE), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    });
    setDirectoryPlaysFetchForTests(mockFetch);

    const csvParsed = parseDirectoryPlaysInput(SAMPLE_MULTI_ROW_CSV)!;
    const glpCsvRow = csvParsed.plays[1];

    const imported = await importDirectoryPlayToPortfolio(glpCsvRow, {
      status: "in_progress",
      fetchFullIfConnected: true,
    });

    expect(imported.status).toBe("created");
    expect(imported.upgradedFromApi).toBe(true);
    expect(imported.seededPillars).toEqual([3, 4, 5, 6]);
    expect(imported.concept.businessArchetype).toBe("marketplace_directory");
    expect(imported.concept.founderOverrideText).toContain("YMYL/sensitive");

    const reloaded = await getConceptById(imported.concept.id);
    expect(reloaded).not.toBeNull();

    const p3 = reloaded!.pillars.find((p) => p.pillarNumber === 3)!;
    const p4 = reloaded!.pillars.find((p) => p.pillarNumber === 4)!;
    const p5 = reloaded!.pillars.find((p) => p.pillarNumber === 5)!;
    const p6 = reloaded!.pillars.find((p) => p.pillarNumber === 6)!;

    expect(p3.founderContextInput).toContain("medical weight loss clinic near me");
    expect(p4.proposedQueries?.serp_queries).toContain(
      "medical weight loss clinic near me"
    );
    expect(p4.proposedQueries?.competitor_names).toContain("glp1clinics.org");
    expect(p4.evidence.some((e) => e.source_type === "founder_field_note")).toBe(
      true
    );

    expect(p5.founderContextInput).toContain("YMYL");
    expect(p5.evidence.length).toBeGreaterThanOrEqual(2);
    expect(
      p5.evidence.some(
        (e) =>
          e.source_type === "founder_field_note" &&
          e.quote_or_fact.includes("$249/month")
      )
    ).toBe(true);

    expect(p6.founderContextInput).toContain("NPPES NPI registry");
    expect(p6.founderContextInput).toContain("1-State / 1-Region MVD");

    // Duplicate check on second import
    const second = await importDirectoryPlayToPortfolio(glpCsvRow, {
      status: "backlog",
      fetchFullIfConnected: true,
    });
    expect(second.status).toBe("duplicate");
    expect(second.concept.id).toBe(imported.concept.id);
    expect(await listAllConcepts()).toHaveLength(1);
  });
});
