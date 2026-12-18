import { createClient } from "@libsql/client";
import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { ensureDbReady, resetDbForTests } from "@/db";
import { concepts, pillarRuns } from "@/db/schema";
import {
  applyConceptModelAdaptation,
  buildCarryForwardSummaries,
  createConceptRecord,
  getConceptById,
  toMemoConceptData,
} from "@/lib/concepts";
import {
  renderMemoHtmlForGoogleDoc,
  renderMemoMarkdown,
} from "@/lib/export/memo-markdown";
import {
  buildChannelPivotPreset,
  diffConceptModel,
  resolveEffectiveFounderProfile,
} from "@/lib/model-adaptation";
import {
  draftModelAdaptation,
  runPillarEvaluation,
} from "@/lib/pillars/runner";
import { setOfflineDemoMode } from "@/lib/settings";
import {
  DEFAULT_FOUNDER_PROFILE,
  type ConceptBrief,
  type EvidenceItem,
  type ModelSnapshot,
} from "@/lib/types";
import { POST as forkRoutePost } from "@/app/api/concepts/[id]/fork/route";
import { PATCH as judgmentRoutePatch } from "@/app/api/concepts/[id]/pillars/[num]/judgment/route";

const WORKBOOK_BRIEF: ConceptBrief = {
  target_customer:
    "Weekend RV travelers planning dispersed camping trips across national forests.",
  core_problem_hypothesis:
    "Campers waste hours piecing together conflicting Forest Service road closures, rig-length limits, and cell-signal notes.",
  delivery_mechanism: "Downloadable 90-page PDF workbook and spreadsheet planner.",
  monetization_model: "One-time $29 workbook purchase via self-serve checkout.",
  founder_background: "Full-stack builder with outdoor travel background.",
};

beforeEach(async () => {
  const client = createClient({ url: ":memory:" });
  resetDbForTests(client);
  await ensureDbReady();
  await setOfflineDemoMode(true);
});

describe("pure model-adaptation utilities", () => {
  it("computes domain-accurate pillar impact sets in diffConceptModel", () => {
    const base: ModelSnapshot = {
      title: "Boondocking Planner",
      businessArchetype: "info_community",
      brief: WORKBOOK_BRIEF,
      goals: { monetization_flexibility: "open_to_evidence" },
      founderOverrideText: null,
    };

    // Title-only change is NOT material
    expect(
      diffConceptModel(base, { ...base, title: "Boondocking Hub" })
    ).toEqual({
      hasMaterialChange: false,
      changedFields: [],
      changesSummary: "No material model changes",
      recommendedAffectedPillars: [],
    });

    // Monetization-only change impacts [1, 5, 6, 7]
    const monDiff = diffConceptModel(base, {
      ...base,
      brief: {
        ...WORKBOOK_BRIEF,
        monetization_model: "Free site monetized via Display Ads + affiliate links.",
      },
      goals: {
        monetization_flexibility: "open_to_evidence",
        payback_horizon: "compounding_seo",
        target_billing_models: ["ads_affiliate_listings"],
      },
    });
    expect(monDiff.hasMaterialChange).toBe(true);
    expect(monDiff.recommendedAffectedPillars).toEqual([1, 5, 6, 7]);

    // Archetype / delivery change impacts [1, 4, 5, 6, 7]
    const archDiff = diffConceptModel(base, {
      ...base,
      businessArchetype: "marketplace_directory",
      brief: {
        ...WORKBOOK_BRIEF,
        delivery_mechanism: "Free searchable map & campsite directory.",
      },
    });
    expect(archDiff.hasMaterialChange).toBe(true);
    expect(archDiff.recommendedAffectedPillars).toEqual([1, 4, 5, 6, 7]);

    // Customer or core problem change impacts all pillars [1..7]
    const custDiff = diffConceptModel(base, {
      ...base,
      brief: {
        ...WORKBOOK_BRIEF,
        target_customer: "Commercial RV fleet managers.",
      },
    });
    expect(custDiff.recommendedAffectedPillars).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("overrides global Founder Profile preferences without mutating the base profile", () => {
    const baseProfile = {
      ...DEFAULT_FOUNDER_PROFILE,
      sales_willingness: {
        ...DEFAULT_FOUNDER_PROFILE.sales_willingness,
        passive_affiliate_ads: false,
      },
      discovery_preferences: {
        ...DEFAULT_FOUNDER_PROFILE.discovery_preferences,
        payback_horizon: "fast_cash" as const,
        preferred_billing_models: ["one_time_purchase" as const],
      },
    };

    const { effectiveProfile, overrideNotes, flexibility } =
      resolveEffectiveFounderProfile(baseProfile, {
        monetization_flexibility: "open_to_evidence",
        payback_horizon: "compounding_seo",
        target_billing_models: ["ads_affiliate_listings"],
        sales_willingness_overrides: { passive_affiliate_ads: true },
        custom_goal_statement: "Target $1,500/mo passive display ads revenue",
      });

    expect(flexibility).toBe("open_to_evidence");
    expect(effectiveProfile.discovery_preferences.payback_horizon).toBe(
      "compounding_seo"
    );
    expect(
      effectiveProfile.discovery_preferences.preferred_billing_models
    ).toEqual(["ads_affiliate_listings"]);
    expect(effectiveProfile.sales_willingness.passive_affiliate_ads).toBe(true);
    expect(overrideNotes.length).toBeGreaterThanOrEqual(4);

    // Original base profile MUST remain unmutated
    expect(baseProfile.sales_willingness.passive_affiliate_ads).toBe(false);
    expect(baseProfile.discovery_preferences.payback_horizon).toBe("fast_cash");
  });

  it("builds smart Display Ads pivot presets from Pillar 5 channel cards", () => {
    const preset = buildChannelPivotPreset({
      channel: {
        channel: "display_ads",
        label: "Display Ads (Journey by Mediavine)",
        likelihood: "high",
        estimated_monthly_potential: "$800-$1,800/mo at 40k sessions",
        rationale: "High evergreen recreation search traffic.",
        key_blocker: "Requires 10k+ sessions to join Journey.",
      },
      snapshot: {
        overall_likelihood: "high",
        overall_label: "High Likelihood",
        recommended_primary_model: "Display Ads",
        summary: "Traffic play outperforms workbook.",
        channels: [],
      },
      currentArchetype: "info_community",
    });

    expect(preset.suggestedArchetype).toBe("marketplace_directory");
    expect(preset.goalsPatch.payback_horizon).toBe("compounding_seo");
    expect(preset.goalsPatch.target_billing_models).toEqual([
      "ads_affiliate_listings",
    ]);
    expect(preset.goalsPatch.sales_willingness_overrides?.passive_affiliate_ads).toBe(
      true
    );
  });
});

describe("DB migration, midstream adaptation, $0 re-evaluation, and smart fork", () => {
  it("runs idempotent ALTER TABLE migrations on a legacy database missing the new columns", async () => {
    const legacyClient = createClient({ url: ":memory:" });
    await legacyClient.execute(`CREATE TABLE concepts (
      id TEXT PRIMARY KEY NOT NULL,
      slug TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'in_progress',
      business_archetype TEXT NOT NULL DEFAULT 'other',
      parent_concept_id TEXT,
      fork_reason TEXT,
      raw_intake_text TEXT NOT NULL DEFAULT '',
      concept_brief_json TEXT,
      founder_override_text TEXT,
      scorecard_weights_json TEXT,
      ai_baseline_score REAL,
      adjusted_score REAL,
      ai_verdict TEXT,
      founder_verdict TEXT,
      founder_conviction_memo TEXT,
      share_token TEXT NOT NULL,
      share_enabled INTEGER NOT NULL DEFAULT 0,
      google_doc_url TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`);
    await legacyClient.execute(`CREATE TABLE pillar_runs (
      id TEXT PRIMARY KEY NOT NULL,
      concept_id TEXT NOT NULL,
      pillar_number INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'ready',
      founder_context_input TEXT,
      proposed_queries_json TEXT,
      executed_queries_json TEXT,
      evidence_bundle_json TEXT NOT NULL DEFAULT '[]',
      synthesis_json TEXT,
      operator_takeaway_md TEXT,
      founder_conviction TEXT,
      red_flags_json TEXT NOT NULL DEFAULT '[]',
      data_gaps_json TEXT NOT NULL DEFAULT '[]',
      ai_score REAL,
      founder_score_override REAL,
      override_reason TEXT,
      updated_at INTEGER NOT NULL
    )`);
    await legacyClient.execute({
      sql: `INSERT INTO concepts (id, slug, title, share_token, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
      args: ["leg-1", "legacy-idea", "Legacy Idea", "tok-1", 1000, 1000],
    });

    resetDbForTests(legacyClient);
    await ensureDbReady();
    // Run twice to verify idempotency
    await ensureDbReady();

    const migrated = await getConceptById("leg-1");
    expect(migrated).not.toBeNull();
    expect(migrated!.modelRevision).toBe(1);
    expect(migrated!.goals).toBeNull();
    expect(migrated!.pivotHistory).toEqual([]);
  });

  it("adapts a workbook concept in-place to an ad play, preserves P3 notes, supports $0 re-evaluation, acknowledges stale, forks research, and exports memo", async () => {
    const created = await createConceptRecord({
      title: "Boondocking Guide",
      businessArchetype: "info_community",
      brief: WORKBOOK_BRIEF,
      goals: {
        monetization_flexibility: "open_to_evidence",
        payback_horizon: "fast_cash",
        target_billing_models: ["one_time_purchase"],
      },
    });

    // Run Pillars 1, 3, 4, 5
    await runPillarEvaluation({ conceptId: created.id, pillarNumber: 1 });
    await runPillarEvaluation({ conceptId: created.id, pillarNumber: 3 });
    await runPillarEvaluation({ conceptId: created.id, pillarNumber: 4 });
    await runPillarEvaluation({ conceptId: created.id, pillarNumber: 5 });

    // Inject a Founder Field Note on Pillar 3 and a score override on Pillar 4
    const db = await ensureDbReady();
    const afterRuns = (await getConceptById(created.id))!;
    const p3 = afterRuns.pillars.find((p) => p.pillarNumber === 3)!;
    const p3Note: EvidenceItem = {
      id: "founder-note-p3-rv",
      quote_or_fact: "12 RVers said they never buy PDFs when free blogs exist.",
      source_type: "founder_field_note",
      source_label: "Campground Interviews",
      created_at: new Date().toISOString(),
    };
    await db
      .update(pillarRuns)
      .set({
        evidenceBundleJson: JSON.stringify([p3Note, ...p3.evidence]),
      })
      .where(
        and(eq(pillarRuns.conceptId, created.id), eq(pillarRuns.pillarNumber, 3))
      );

    await db
      .update(pillarRuns)
      .set({
        founderScoreOverride: 84,
        overrideReason: "Observed strong long-tail Google search openings",
      })
      .where(
        and(eq(pillarRuns.conceptId, created.id), eq(pillarRuns.pillarNumber, 4))
      );

    // Offline AI Quick-Draft
    const conceptBeforeDraft = (await getConceptById(created.id))!;
    const draft = await draftModelAdaptation({
      concept: conceptBeforeDraft,
      founderIntent: "Shift from workbook to display ads + affiliate play",
      triggerPillar: 5,
    });
    expect(draft.suggested_archetype).toBe("marketplace_directory");
    expect(draft.suggested_goals?.payback_horizon).toBe("compounding_seo");
    expect(draft.recommended_affected_pillars).toEqual([1, 4, 5, 6, 7]);

    // Apply in-place adaptation
    const adaptRes = await applyConceptModelAdaptation({
      conceptId: created.id,
      businessArchetype: draft.suggested_archetype,
      brief: draft.suggested_brief,
      goals: draft.suggested_goals,
      reason: "Evidence favors display ads + affiliates over a one-time workbook.",
      triggerPillar: 5,
    });

    expect(adaptRes.concept.modelRevision).toBe(2);
    expect(adaptRes.concept.pivotHistory).toHaveLength(1);
    expect(adaptRes.affectedPillars).toEqual([1, 4, 5, 6, 7]);

    // Verify unaffected Pillar 3 stayed fresh with its field note intact
    const p3After = adaptRes.concept.pillars.find((p) => p.pillarNumber === 3)!;
    expect(p3After.isStale).toBe(false);
    expect(p3After.evaluatedModelRevision).toBe(2);
    expect(p3After.evidence.some((e) => e.id === "founder-note-p3-rv")).toBe(
      true
    );

    // Verify impacted Pillars 1, 4, 5 are flagged stale and proposedQueries cleared
    for (const num of [1, 4, 5]) {
      const p = adaptRes.concept.pillars.find((x) => x.pillarNumber === num)!;
      expect(p.isStale).toBe(true);
      expect(p.proposedQueries).toBeNull();
    }

    // Carry-forward flags stale pillars explicitly
    const cf = buildCarryForwardSummaries(adaptRes.concept, 7);
    expect(cf.find((x) => x.pillar_number === 5)?.evaluated_under_prior_model).toBe(
      true
    );
    expect(cf.find((x) => x.pillar_number === 3)?.evaluated_under_prior_model).toBeUndefined();

    // $0 Re-Evaluation on Pillar 4 preserves existing evidence & score override by default
    const p4BeforeReeval = adaptRes.concept.pillars.find((p) => p.pillarNumber === 4)!;
    const prevEvidenceCount = p4BeforeReeval.evidence.length;
    const reevalRes = await runPillarEvaluation({
      conceptId: created.id,
      pillarNumber: 4,
      reuseExistingEvidence: true,
    });
    expect(reevalRes.actualDataForSeoCost).toBe(0);
    const p4AfterReeval = reevalRes.concept!.pillars.find((p) => p.pillarNumber === 4)!;
    expect(p4AfterReeval.isStale).toBe(false);
    expect(p4AfterReeval.evaluatedModelRevision).toBe(2);
    expect(p4AfterReeval.evidence.length).toBe(prevEvidenceCount);
    expect(p4AfterReeval.founderScoreOverride).toBe(84);

    // Explicit clearPriorScoreOverride clears override when requested
    const reevalClear = await runPillarEvaluation({
      conceptId: created.id,
      pillarNumber: 4,
      reuseExistingEvidence: true,
      clearPriorScoreOverride: true,
    });
    const p4Cleared = reevalClear.concept!.pillars.find((p) => p.pillarNumber === 4)!;
    expect(p4Cleared.founderScoreOverride).toBeNull();

    // Acknowledge stale via judgment route clears staleness on Pillar 1 without losing score
    const p1ScoreBefore = adaptRes.concept.pillars.find((p) => p.pillarNumber === 1)!.aiScore;
    const ackReq = new Request("http://localhost/api/concepts/x/pillars/1/judgment", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acknowledgeStale: true }),
    });
    const ackRes = await judgmentRoutePatch(ackReq, {
      params: Promise.resolve({ id: created.id, num: "1" }),
    });
    expect(ackRes.status).toBe(200);
    const ackJson = await ackRes.json();
    const p1Acked = ackJson.concept.pillars.find(
      (p: { pillarNumber: number }) => p.pillarNumber === 1
    );
    expect(p1Acked.isStale).toBe(false);
    expect(p1Acked.aiScore).toBe(p1ScoreBefore);

    // Research-preserving fork via fork route
    const forkReq = new Request("http://localhost/api/concepts/x/fork", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "model_pivot",
        title: "Boondocking Guide (Pure Affiliate Variant)",
        businessArchetype: "marketplace_directory",
        briefOverride: {
          monetization_model: "Pure affiliate links to outdoor gear & campsite memberships.",
        },
        pivotReason: "Testing affiliate-only model against ads play",
        carryOverPillars: [3],
        carryOverEvidenceOnlyPillars: [4],
      }),
    });
    const forkResp = await forkRoutePost(forkReq, {
      params: Promise.resolve({ id: created.id }),
    });
    expect(forkResp.status).toBe(201);
    const forkJson = await forkResp.json();
    const forkedId = forkJson.concept.id as string;
    const forked = (await getConceptById(forkedId))!;
    expect(forked.forkReason).toBe("model_pivot");
    expect(forked.pivotHistory).toHaveLength(1);
    const fp3 = forked.pillars.find((p) => p.pillarNumber === 3)!;
    const fp4 = forked.pillars.find((p) => p.pillarNumber === 4)!;
    const fp5 = forked.pillars.find((p) => p.pillarNumber === 5)!;
    expect(fp3.synthesis).not.toBeNull();
    expect(fp3.evidence.some((e) => e.id === "founder-note-p3-rv")).toBe(true);
    expect(fp4.status).toBe("ready");
    expect(fp4.synthesis).toBeNull();
    expect(fp4.evidence.length).toBeGreaterThan(0);
    expect(fp5.status).toBe("ready");
    expect(fp5.evidence).toHaveLength(0);

    // Memo Markdown & HTML export include Concept Goals & Business Model Evolution
    const latest = (await getConceptById(created.id))!;
    const md = renderMemoMarkdown(toMemoConceptData(latest));
    expect(md).toContain("Concept Goals & Flexibility Overrides");
    expect(md).toContain("Business Model Evolution (Pivot History)");
    expect(md).toContain("display ads + affiliates");
    const html = renderMemoHtmlForGoogleDoc(toMemoConceptData(latest));
    expect(html).toContain("Concept Goals &amp; Flexibility Overrides");
    expect(html).toContain("Business Model Evolution");
  });
});
