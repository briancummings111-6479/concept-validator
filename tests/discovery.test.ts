import { createClient } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ensureDbReady, resetDbForTests } from "@/db";
import { appSettings } from "@/db/schema";
import { setGeminiClientForTests } from "@/lib/clients/gemini";
import { createConceptRecord } from "@/lib/concepts";
import { runConceptDiscovery } from "@/lib/discovery";
import {
  computeDiscoveryReadiness,
  formatDiscoveryPreferencesForPrompt,
  sanitizeDiscoveryPreferences,
} from "@/lib/discovery-options";
import {
  deleteDiscoverySession,
  dismissDiscoveryIdea,
  findDiscoveryIdea,
  getDiscoveryStore,
  getFounderProfilesState,
  markDiscoveryIdeaSaved,
  restoreDismissedDiscoveryIdea,
  setOfflineDemoMode,
  upsertFounderProfilePreset,
} from "@/lib/settings";
import {
  DEFAULT_DISCOVERY_PREFERENCES,
  DEFAULT_FOUNDER_PROFILE,
} from "@/lib/types";

const ORIGINAL_GEMINI_KEY = process.env.GEMINI_API_KEY;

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

describe("DiscoveryPreferences persistence & backward compatibility", () => {
  it("hydrates legacy founder profiles cleanly with safe default discovery preferences", async () => {
    const db = await ensureDbReady();
    const legacyWithoutDiscovery = {
      name: "Legacy Founder",
      skills_summary: "TypeScript and SQL",
      domain_networks: "Local trades",
      time_budget_hours_wk: 12,
      capital_budget_usd: 500,
      sales_willingness: DEFAULT_FOUNDER_PROFILE.sales_willingness,
      hard_constraints: "Solo only",
    };

    await db.insert(appSettings).values({
      key: "founder_profile",
      valueJson: JSON.stringify(legacyWithoutDiscovery),
      isEncrypted: false,
      updatedAt: Date.now(),
    });

    const store = await getFounderProfilesState();
    expect(store.profiles).toHaveLength(1);
    expect(store.profiles[0].discovery_preferences).toEqual(
      DEFAULT_DISCOVERY_PREFERENCES
    );
  });

  it("persists customized discovery preferences and computes readiness accurately", async () => {
    const customPrefs = sanitizeDiscoveryPreferences({
      income_goal: "side_cashflow",
      payback_horizon: "fast_cash",
      preferred_billing_models: ["one_time_purchase", "recurring_subscription"],
      energized_domains: "RV travel tools and California trades automation",
      retired_or_avoid_domains: "Clinical bodywork coaching",
      day_job_off_limits: "California charter schools",
      urgency_tolerance: "async_only",
      compliance_tolerance: "avoid_regulated",
      preferred_product_shapes: ["data_monitoring", "platform_plugin"],
      network_usage_mode: "knowledge_only",
      preferred_buyer_types: ["smb_trades_ops", "prosumer_hobbyist"],
      geographic_scope: "california_edge",
      observed_pain_radar: "Manual CSLB subcontractor checks in spreadsheets",
      anti_portfolio: "Full practice-management suites",
    });

    const readiness = computeDiscoveryReadiness(customPrefs);
    expect(readiness.filledCount).toBe(6);
    expect(readiness.missingPrompts).toHaveLength(0);

    const { saved } = await upsertFounderProfilePreset({
      label: "Brian — Discovery Tuned",
      profile: {
        ...DEFAULT_FOUNDER_PROFILE,
        name: "Brian Cummings",
        discovery_preferences: customPrefs,
      },
      setAsActive: true,
    });

    const reloaded = await getFounderProfilesState();
    const found = reloaded.profiles.find((p) => p.id === saved.id);
    expect(found?.discovery_preferences.income_goal).toBe("side_cashflow");
    expect(found?.discovery_preferences.day_job_off_limits).toBe(
      "California charter schools"
    );
    expect(found?.discovery_preferences.preferred_product_shapes).toEqual([
      "data_monitoring",
      "platform_plugin",
    ]);

    const promptText = formatDiscoveryPreferencesForPrompt(customPrefs);
    expect(promptText).toContain("California charter schools");
    expect(promptText).toContain("Manual CSLB subcontractor checks");
    expect(promptText).toContain("Strictly Avoid Regulated Data");
  });
});

describe("Concept Discovery engine & lifecycle", () => {
  it("filters regulated and retired concepts in offline demo mode and persists history", async () => {
    await setOfflineDemoMode(true);

    const { saved: profile } = await upsertFounderProfilePreset({
      label: "Async Non-Regulated Solo",
      profile: {
        ...DEFAULT_FOUNDER_PROFILE,
        discovery_preferences: {
          ...DEFAULT_DISCOVERY_PREFERENCES,
          compliance_tolerance: "avoid_regulated",
          urgency_tolerance: "async_only",
          retired_or_avoid_domains: "shopify ecommerce",
          energized_domains: "RV travel and California trades",
        },
      },
      setAsActive: true,
    });

    const { session, store } = await runConceptDiscovery({
      profileId: profile.id,
      strategy: "balanced",
      ideaCount: 4,
    });

    expect(session.offline_fixture).toBe(true);
    expect(session.ideas.length).toBeGreaterThan(0);
    // Bodywork (regulated) and Shopify (retired) should be excluded
    expect(
      session.ideas.some((i) => i.title.toLowerCase().includes("soap"))
    ).toBe(false);
    expect(
      session.ideas.some((i) => i.title.toLowerCase().includes("shopify"))
    ).toBe(false);
    expect(store.sessions).toHaveLength(1);

    // Promote first idea to portfolio backlog
    const targetIdea = session.ideas[0];
    const found = await findDiscoveryIdea(session.id, targetIdea.id);
    expect(found?.idea.title).toBe(targetIdea.title);

    const createdConcept = await createConceptRecord({
      title: targetIdea.title,
      status: "backlog",
      businessArchetype: targetIdea.business_archetype,
      brief: targetIdea.draft_brief,
    });
    const afterSave = await markDiscoveryIdeaSaved({
      sessionId: session.id,
      ideaId: targetIdea.id,
      conceptId: createdConcept.id,
      status: "backlog",
    });
    const updatedIdea = afterSave.sessions[0].ideas.find(
      (i) => i.id === targetIdea.id
    );
    expect(updatedIdea?.saved_concept_id).toBe(createdConcept.id);
    expect(updatedIdea?.saved_status).toBe("backlog");

    // Dismiss second idea and verify taste memory + restore
    const secondIdea = session.ideas[1];
    const afterDismiss = await dismissDiscoveryIdea({
      sessionId: session.id,
      ideaId: secondIdea.id,
      reason: "Already crowded",
    });
    expect(afterDismiss.dismissed).toHaveLength(1);
    expect(afterDismiss.dismissed[0].title).toBe(secondIdea.title);
    expect(afterDismiss.dismissed[0].reason).toBe("Already crowded");

    const afterRestore = await restoreDismissedDiscoveryIdea({
      dismissedId: afterDismiss.dismissed[0].id,
    });
    expect(afterRestore.dismissed).toHaveLength(0);
    expect(
      afterRestore.sessions[0].ideas.find((i) => i.id === secondIdea.id)
        ?.dismissed
    ).toBe(false);

    // Delete discovery session cleanly
    const afterDelete = await deleteDiscoverySession(session.id);
    expect(afterDelete.sessions).toHaveLength(0);
    expect((await getDiscoveryStore()).sessions).toHaveLength(0);
  });

  it("injects discovery preferences, single-wedge rules, and exclusions into live Gemini prompts", async () => {
    await setOfflineDemoMode(false);
    process.env.GEMINI_API_KEY = "test-key";

    let capturedPrompt = "";
    let capturedSystem = "";
    let capturedTools: unknown = null;
    let capturedGenConfig: unknown = null;

    setGeminiClientForTests({
      interactions: {
        create: async (params) => {
          capturedPrompt = String(params.input ?? "");
          capturedSystem = String(params.system_instruction ?? "");
          capturedTools = params.tools ?? null;
          capturedGenConfig = params.generation_config ?? null;

          return {
            status: "completed",
            output_text: JSON.stringify({
              search_summary:
                "Scouted 3 single-wedge ideas strictly honoring async non-regulated guardrails.",
              ideas: [
                {
                  title: "California Prevailing-Wage Rate Change Alert",
                  one_liner:
                    "Tracks DIR prevailing-wage determination updates for small California trades contractors via weekly email diff.",
                  business_archetype: "b2b_ops_mso",
                  product_shape: "data_monitoring",
                  single_wedge_focus:
                    "Purely monitors CA DIR wage schedule changes by county/trade. Leaves out payroll processing and timekeeping.",
                  why_it_fits_you:
                    "Async weekly public-data pipeline with zero live workday support risk.",
                  inbound_distribution_hook:
                    "Free CA county prevailing wage lookup tables ranking in Google search.",
                  first_14_day_test:
                    "Publish 5 Shasta/Northern CA county wage lookup pages with a $29/mo alert waitlist.",
                  biggest_risk:
                    "Contractors may only bid public works seasonally.",
                  estimated_monthly_ceiling: "$2,000-$5,000/mo",
                  time_to_first_dollar: "30-45 days",
                  grounding_notes: [
                    "California DIR publishes regular prevailing wage determination updates twice yearly plus interim changes.",
                  ],
                  draft_brief: {
                    target_customer:
                      "Small California specialty trade contractors bidding municipal projects",
                    core_problem_hypothesis:
                      "Missing a mid-year DIR wage determination update triggers costly certified payroll penalties.",
                    delivery_mechanism:
                      "Weekly automated DIR determination diff alert by county and trade.",
                    monetization_model: "$29/mo self-serve Stripe subscription",
                    founder_background:
                      "Python/Playwright automated data pipelines and California SMB familiarity",
                  },
                },
              ],
            }),
            steps: [
              {
                type: "model_output",
                content: [
                  {
                    type: "text",
                    text: "grounded",
                    annotations: [
                      {
                        type: "url_citation",
                        url: "https://www.dir.ca.gov/Public-Works/Prevailing-Wage.html",
                        title: "California DIR Prevailing Wage",
                      },
                    ],
                  },
                ],
              },
            ],
          };
        },
      },
    });

    await upsertFounderProfilePreset({
      label: "Live Scout Profile",
      profile: {
        ...DEFAULT_FOUNDER_PROFILE,
        discovery_preferences: {
          ...DEFAULT_DISCOVERY_PREFERENCES,
          day_job_off_limits: "Charter school SIS tools",
          retired_or_avoid_domains: "Massage practice suites",
          observed_pain_radar: "Contractors checking DIR PDFs manually",
          geographic_scope: "california_edge",
        },
      },
      setAsActive: true,
    });

    const { session } = await runConceptDiscovery({
      strategy: "data_automation",
      focusPrompt: "Focus on California public data feeds",
      ideaCount: 3,
      useWebGrounding: true,
    });

    expect(capturedSystem).toContain("STRICT SINGLE-WEDGE COHERENCE");
    expect(capturedPrompt).toContain("Charter school SIS tools");
    expect(capturedPrompt).toContain("Massage practice suites");
    expect(capturedPrompt).toContain("Contractors checking DIR PDFs manually");
    expect(capturedPrompt).toContain("Focus on California public data feeds");
    expect(capturedTools).toEqual([{ type: "google_search" }]);
    expect(capturedGenConfig).toEqual({ thinking_level: "low" });

    expect(session.offline_fixture).toBe(false);
    expect(session.used_web_grounding).toBe(true);
    expect(session.ideas).toHaveLength(1);
    expect(session.ideas[0].title).toBe(
      "California Prevailing-Wage Rate Change Alert"
    );
    expect(session.citations).toHaveLength(1);
    expect(session.citations[0].domain).toBe("dir.ca.gov");
  });

  it("prioritizes underserved niche directories and advises on monetization likelihood in niche_directory angle", async () => {
    await setOfflineDemoMode(true);

    const { session: offlineSession } = await runConceptDiscovery({
      strategy: "niche_directory",
      ideaCount: 3,
    });

    expect(offlineSession.strategy).toBe("niche_directory");
    expect(offlineSession.ideas.length).toBeGreaterThan(0);
    expect(offlineSession.ideas[0].product_shape).toBe("niche_directory");
    expect(offlineSession.ideas[0].business_archetype).toBe(
      "marketplace_directory"
    );
    expect(offlineSession.ideas[0].monetization_outlook).toBeTruthy();

    await setOfflineDemoMode(false);
    process.env.GEMINI_API_KEY = "test-key";

    let capturedSystem = "";
    setGeminiClientForTests({
      interactions: {
        create: async (params) => {
          capturedSystem = String(params.system_instruction ?? "");
          return {
            status: "completed",
            output_text: JSON.stringify({
              search_summary:
                "Scouted underserved vertical directories with multi-stream ad, affiliate, and lead-gen potential.",
              ideas: [
                {
                  title: "In-Home Pet Euthanasia & Cremation Vet Directory",
                  one_liner:
                    "City-by-city directory of licensed mobile veterinarians providing compassionate at-home pet euthanasia and memorial aftercare.",
                  single_wedge_focus:
                    "Strictly helps pet owners compare local mobile end-of-life vets, transparent pricing ranges, and aftercare options. Leaves out general vet booking.",
                  why_it_fits_you:
                    "High urgent local search intent, fragmented mobile vets, and multi-stream ad/affiliate/lead-gen monetization.",
                  inbound_distribution_hook:
                    "Programmatic city pages ('at home pet euthanasia near [City]') outranking generic directory lists.",
                  first_14_day_test:
                    "Seed 200 mobile vets across 3 metro areas and test memorial-product affiliate CTR plus provider featured-listing interest.",
                  biggest_risk:
                    "Sensitive end-of-life content may face lower display-ad fill rates, making vet lead-gen and memorial affiliates essential.",
                  monetization_outlook:
                    "High (Lead-Gen + Affiliate) / Low-Medium (Display Ads): Mobile vet leads ($25-$60/lead) and memorial urn/keepsake affiliates carry stronger upside than display ads on grief topics.",
                  estimated_monthly_ceiling: "$1,000-$2,500/mo",
                  time_to_first_dollar: "2-4 months",
                  draft_brief: {
                    target_customer:
                      "Pet owners seeking compassionate at-home pet euthanasia and memorial aftercare, plus mobile end-of-life veterinarians.",
                    core_problem_hypothesis:
                      "Grieving families struggle to find transparent local availability and pricing for mobile end-of-life vets.",
                    delivery_mechanism:
                      "Searchable city directory of mobile vets with service-area filters and memorial guides.",
                    monetization_model:
                      "Display ads, pet memorial/urn affiliates, and paid featured listings / lead referrals for mobile vets.",
                    founder_background:
                      "Automated directory pipelines and programmatic SEO.",
                  },
                },
              ],
            }),
          };
        },
      },
    });

    const { session: liveSession } = await runConceptDiscovery({
      strategy: "niche_directory",
      ideaCount: 3,
      useWebGrounding: false,
    });

    expect(capturedSystem).toContain("UNDERSERVED NICHE DIRECTORIES");
    expect(capturedSystem).toContain("Display Ads");
    expect(capturedSystem).toContain("Adjacent Affiliates");
    expect(capturedSystem).toContain("Digital Guides & Insider Cheat Sheets");
    expect(capturedSystem).toContain("Lead Generation & Featured Listings");
    expect(capturedSystem).toContain("CONDITIONAL SUB-10K VOLUME RULE");
    expect(capturedSystem).toContain("Sweaty Data");
    expect(liveSession.ideas[0].business_archetype).toBe(
      "marketplace_directory"
    );
    expect(liveSession.ideas[0].product_shape).toBe("niche_directory");
    expect(liveSession.ideas[0].monetization_outlook).toContain("Lead-Gen");
  });
});
