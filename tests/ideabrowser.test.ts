import { createClient } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ensureDbReady, resetDbForTests } from "@/db";
import { setGeminiClientForTests } from "@/lib/clients/gemini";
import { getConceptById, listAllConcepts } from "@/lib/concepts";
import {
  extractIdeaBrowserSlug,
  formatIdeaBrowserRawIntake,
  importIdeaBrowserReport,
  type IdeaBrowserReportInput,
} from "@/lib/ideabrowser";
import {
  setOfflineDemoMode,
  upsertFounderProfilePreset,
} from "@/lib/settings";
import { DEFAULT_FOUNDER_PROFILE } from "@/lib/types";

const ORIGINAL_GEMINI_KEY = process.env.GEMINI_API_KEY;

const SAMPLE_REPORT: IdeaBrowserReportInput = {
  title:
    "Group-Buying Platform That Unlocks Collective Discounts for Apartment Residents",
  sourceUrl:
    "https://www.ideabrowser.com/idea/a-group-buying-platform-for-apartment-buildings-e8533aff",
  ideaDate: "Dec 12, 2026",
  badges: ["Perfect Timing", "Product Ready", "Clear Distribution"],
  overview:
    "Apartment residents share walls and hallways but still pay individual retail prices for household essentials and services. The platform gives every apartment building its own shared buying page where neighbors commit to supplier threshold offers and redeem individually once the building hits the threshold.",
  keywordTrend: {
    keyword: "Bulk buying",
    volume: "18.1K",
    growth: "+22%",
  },
  scores: {
    opportunity: "6/10 (Moderate)",
    problem: "5/10 (Noticeable Pain)",
    feasibility: "6/10 (Challenging)",
    whyNow: "6/10 (Neutral)",
  },
  businessFit: {
    revenuePotential: "$1M-$10M ARR potential",
    executionDifficulty: "5/10",
    goToMarket: "5/10",
    founderFit: "Best for marketplace builders with multifamily relationships",
  },
  offerLadder: [
    {
      tier: "Lead Magnet",
      name: "Building Buying-Power Estimator",
      price: "Free",
      description:
        "Self-serve calculator estimating threshold feasibility and net savings.",
    },
    {
      tier: "Core",
      name: "Building Pro",
      price: "$99-$199/building/month + 5%-10% fee",
      description:
        "Self-serve software for recurring offers, reminders, and individual redemption.",
    },
  ],
  sections: {
    whyNow:
      "Large U.S. multifamily audience (~22.4M rental households) with existing resident apps.",
    proofAndSignals:
      "Operators invest in resident perks; international group-buying models prove mechanics.",
    marketGap:
      "Transactional commitment layer bundling building demand into pre-qualified supplier threshold orders.",
    executionPlan:
      "Start with a pilot in 3-5 apartment buildings across one high-frequency category.",
  },
  categorization: {
    type: "SaaS",
    market: "B2B2C",
    target: "Apartment residents",
    mainCompetitor: "Amenify",
    communitySignals: "7 subreddits, 8 Facebook groups, 20 YouTube channels",
    topKeywords: ["bulk order (8.1K)", "group buying (9.9K)"],
  },
};

beforeEach(async () => {
  const client = createClient({ url: ":memory:" });
  resetDbForTests(client);
  await ensureDbReady();
  setGeminiClientForTests(null);
});

afterEach(() => {
  setGeminiClientForTests(null);
  if (ORIGINAL_GEMINI_KEY === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = ORIGINAL_GEMINI_KEY;
  }
});

describe("IdeaBrowser report helpers & importer", () => {
  it("extracts canonical IdeaBrowser slugs and formats structured markdown", () => {
    expect(extractIdeaBrowserSlug(SAMPLE_REPORT.sourceUrl)).toBe(
      "a-group-buying-platform-for-apartment-buildings-e8533aff"
    );
    expect(
      extractIdeaBrowserSlug("https://www.ideabrowser.com/idea-of-the-day")
    ).toBeNull();

    const md = formatIdeaBrowserRawIntake(SAMPLE_REPORT);
    expect(md).toContain("Original IdeaBrowser Title:");
    expect(md).toContain(SAMPLE_REPORT.sourceUrl);
    expect(md).toContain("Building Buying-Power Estimator");
    expect(md).toContain("Amenify");
  });

  it("imports a report into backlog using Gemini Smart Intake and active Founder Profile, then deduplicates repeats", async () => {
    await setOfflineDemoMode(false);
    process.env.GEMINI_API_KEY = "test-key";

    const { saved: profile } = await upsertFounderProfilePreset({
      label: "Brian — Automation",
      profile: {
        ...DEFAULT_FOUNDER_PROFILE,
        name: "Brian Cummings",
        skills_summary: "Full-stack TypeScript, workflow automation, B2B ops",
      },
      setAsActive: true,
    });

    setGeminiClientForTests({
      interactions: {
        create: async () => ({
          status: "completed",
          output_text: JSON.stringify({
            status: "ready",
            assistant_reply: "Structured concept brief extracted cleanly.",
            follow_up_questions: [],
            detected_archetype: "marketplace_directory",
            suggested_title: "Apartment Collective Group-Buying Platform",
            draft_brief: {
              target_customer:
                "Multifamily apartment property managers and urban renters in 100+ unit buildings",
              core_problem_hypothesis:
                "Residents pay solo retail prices for recurring household services despite living in dense clusters.",
              delivery_mechanism:
                "Building-specific threshold group-buying web app with individual checkout and self-serve manager dashboard",
              monetization_model:
                "$99-$499/mo building SaaS fee plus 5-15% commission on completed supplier threshold orders",
              founder_background:
                "Full-stack TypeScript, workflow automation, B2B ops",
            },
          }),
        }),
      },
    });

    const first = await importIdeaBrowserReport(SAMPLE_REPORT, {
      status: "backlog",
      appBaseUrl: "https://concept-validator.vercel.app",
    });

    expect(first.status).toBe("created");
    expect(first.usedSmartIntake).toBe(true);
    expect(first.concept.status).toBe("backlog");
    expect(first.concept.title).toBe("Apartment Collective Group-Buying Platform");
    expect(first.concept.businessArchetype).toBe("marketplace_directory");
    expect(first.concept.brief?.founder_profile_id).toBe(profile.id);
    expect(first.conceptUrl).toBe(
      `https://concept-validator.vercel.app/concepts/${first.concept.id}`
    );

    const stored = await getConceptById(first.concept.id);
    expect(stored).not.toBeNull();
    expect(stored?.pillars).toHaveLength(7);

    // Re-importing the same canonical URL should deduplicate cleanly
    const secondBySlug = await importIdeaBrowserReport(
      {
        ...SAMPLE_REPORT,
        title: "Slightly Renamed Apartment Group Buying Idea",
      },
      { status: "backlog" }
    );
    expect(secondBySlug.status).toBe("duplicate");
    expect(secondBySlug.concept.id).toBe(first.concept.id);

    // Re-importing with generic /idea-of-the-day URL but same original title should also deduplicate
    const thirdByOriginalTitle = await importIdeaBrowserReport(
      {
        ...SAMPLE_REPORT,
        sourceUrl: "https://www.ideabrowser.com/idea-of-the-day",
      },
      { status: "backlog" }
    );
    expect(thirdByOriginalTitle.status).toBe("duplicate");
    expect(thirdByOriginalTitle.concept.id).toBe(first.concept.id);

    expect(await listAllConcepts()).toHaveLength(1);
  });

  it("falls back cleanly to structured report mapping when Offline Demo Mode is enabled without inserting demo fixtures", async () => {
    await setOfflineDemoMode(true);

    const result = await importIdeaBrowserReport(SAMPLE_REPORT, {
      status: "backlog",
    });

    expect(result.status).toBe("created");
    expect(result.usedSmartIntake).toBe(false);
    expect(result.warning).toContain("Offline Demo Mode");
    expect(result.concept.title).toBe(SAMPLE_REPORT.title);
    expect(result.concept.title).not.toContain("PT Clinic");
    expect(result.concept.brief?.target_customer).toBe("Apartment residents");
    expect(result.concept.businessArchetype).toBe("marketplace_directory");
  });
});
