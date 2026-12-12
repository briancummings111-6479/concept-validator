import { createClient } from "@libsql/client";
import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { ensureDbReady, resetDbForTests } from "@/db";
import { concepts, pillarRuns } from "@/db/schema";
import {
  SpendCapExceededError,
  assertWithinSpendCap,
  getCachedPayload,
  getMonthlyDataForSeoSpendUsd,
  purgeCache,
  setCachedPayload,
} from "@/lib/cache";
import {
  buildCarryForwardSummaries,
  createConceptRecord,
  getConceptById,
  getConceptByShareToken,
  toMemoConceptData,
} from "@/lib/concepts";
import {
  renderMemoHtmlForGoogleDoc,
  renderMemoMarkdown,
} from "@/lib/export/memo-markdown";
import {
  normalizeMonetizationLikelihoodSnapshot,
  planPillarQueries,
  runPillarChallengerChat,
  runPillarEvaluation,
  runSmartIntake,
} from "@/lib/pillars/runner";
import { setOfflineDemoMode } from "@/lib/settings";
import type { EvidenceItem } from "@/lib/types";

beforeEach(async () => {
  const client = createClient({ url: ":memory:" });
  resetDbForTests(client);
  await ensureDbReady();
  await setOfflineDemoMode(true);
});

describe("30-day API cache & monthly spend guardrail", () => {
  it("caches payloads, tracks monthly DataForSEO spend, and blocks when cap is exceeded", async () => {
    const payload = { keywords: ["pt prior authorization software"] };
    expect(
      await getCachedPayload("dataforseo", "keywords/search_volume", payload)
    ).toBeNull();

    await setCachedPayload({
      provider: "dataforseo",
      endpoint: "keywords/search_volume",
      payload,
      requestSummary: "test keyword batch",
      responseData: { volume: 1200, cpc: 14.5 },
      costUsd: 1.75,
    });

    const hit = await getCachedPayload<{ volume: number; cpc: number }>(
      "dataforseo",
      "keywords/search_volume",
      payload
    );
    expect(hit).toEqual({ volume: 1200, cpc: 14.5 });

    // Force refresh bypasses cache
    expect(
      await getCachedPayload(
        "dataforseo",
        "keywords/search_volume",
        payload,
        true
      )
    ).toBeNull();

    // Spend tracking sums DataForSEO costs for current month
    expect(await getMonthlyDataForSeoSpendUsd()).toBeCloseTo(1.75, 4);
    await expect(assertWithinSpendCap(0.2, 2.0)).resolves.toBeUndefined();
    await expect(assertWithinSpendCap(0.5, 2.0)).rejects.toBeInstanceOf(
      SpendCapExceededError
    );

    const purged = await purgeCache("all");
    expect(purged).toBe(1);
    expect(await getMonthlyDataForSeoSpendUsd()).toBe(0);
  });
});

describe("offline 7-pillar validation workflow & founder judgment persistence", () => {
  it("runs intake, preserves founder field notes across re-runs, carries judgment to Pillar 7, and renders exports", async () => {
    const intake = await runSmartIntake({
      rawNotes:
        "AI prior-auth & denial guard service for independent outpatient PT clinics.",
      history: [],
    });
    expect(intake.draft_brief.target_customer.length).toBeGreaterThan(10);

    const created = await createConceptRecord({
      title: intake.suggested_title,
      rawIntakeText: "Test raw pitch",
      businessArchetype: intake.detected_archetype,
      brief: intake.draft_brief,
    });
    expect(created.pillars).toHaveLength(7);

    // Run Pillar 1 (Founder Fit)
    const p1Res = await runPillarEvaluation({
      conceptId: created.id,
      pillarNumber: 1,
      founderContextInput: "I know 3 clinic directors in Missouri.",
    });
    expect(p1Res.offlineModeUsed).toBe(true);
    expect(p1Res.actualDataForSeoCost).toBe(0);

    // Plan and run Pillar 3 (Deep Customer Truth)
    const plan3 = await planPillarQueries({
      concept: created,
      pillarNumber: 3,
      founderContextInput: "Clinic owners complain about unpaid 4th visits.",
    });
    expect(plan3.subreddits?.length).toBeGreaterThan(0);

    await runPillarEvaluation({
      conceptId: created.id,
      pillarNumber: 3,
    });

    // Inject a Founder Field Note + override score + mitigate a red flag on Pillar 3
    const db = await ensureDbReady();
    const afterP3 = (await getConceptById(created.id))!;
    const p3 = afterP3.pillars.find((p) => p.pillarNumber === 3)!;
    const fieldNote: EvidenceItem = {
      id: "founder-note-test-1",
      quote_or_fact:
        "Interviewed Kansas City PT owner: loses ~$2,400/mo on missed re-auths.",
      source_type: "founder_field_note",
      source_label: "Founder Discovery Call #1",
      created_at: new Date().toISOString(),
    };
    const updatedFlags = p3.redFlags.map((rf, idx) =>
      idx === 0
        ? {
            ...rf,
            disposition: "mitigated" as const,
            founder_note: "Validated willingness to pay in call #1.",
          }
        : rf
    );
    await db
      .update(pillarRuns)
      .set({
        evidenceBundleJson: JSON.stringify([fieldNote, ...p3.evidence]),
        redFlagsJson: JSON.stringify(updatedFlags),
        operatorTakeawayMd: "Pain is concrete and quantifiable.",
        founderScoreOverride: 88,
        overrideReason: "Direct clinic owner interviews confirmed WTP",
      })
      .where(
        and(
          eq(pillarRuns.conceptId, created.id),
          eq(pillarRuns.pillarNumber, 3)
        )
      );

    // Re-running Pillar 3 MUST preserve Founder Field Notes and prior flag dispositions
    await runPillarEvaluation({
      conceptId: created.id,
      pillarNumber: 3,
    });
    const afterRerun = (await getConceptById(created.id))!;
    const p3Rerun = afterRerun.pillars.find((p) => p.pillarNumber === 3)!;
    expect(
      p3Rerun.evidence.some((e) => e.id === "founder-note-test-1")
    ).toBe(true);
    if (p3Rerun.redFlags.length > 0) {
      expect(p3Rerun.redFlags[0].disposition).toBe("mitigated");
    }

    // Carry-forward summary must include founder field notes and override
    const carryForward = buildCarryForwardSummaries(afterRerun, 7);
    const cfP3 = carryForward.find((c) => c.pillar_number === 3)!;
    expect(cfP3.founder_score_override).toBe(88);
    expect(cfP3.founder_field_notes).toHaveLength(1);

    // Plan and run Pillar 4 (3-intent customer search + AI Overview + Market Service Snapshot)
    const plan4 = await planPillarQueries({
      concept: afterRerun,
      pillarNumber: 4,
    });
    expect(plan4.serp_queries).toHaveLength(3);
    expect(plan4.keyword_seeds?.length).toBeGreaterThanOrEqual(3);
    expect(plan4.buyer_language_grounded).toBe(true);

    await runPillarEvaluation({
      conceptId: created.id,
      pillarNumber: 4,
    });
    const afterP4 = (await getConceptById(created.id))!;
    const p4 = afterP4.pillars.find((p) => p.pillarNumber === 4)!;
    expect(p4.synthesis?.market_service_snapshot?.service_balance).toBe(
      "split_market"
    );
    expect(
      p4.synthesis?.market_service_snapshot?.queries_tested.length
    ).toBe(3);
    expect(
      p4.evidence.some((e) => e.source_label.startsWith("Google AI Overview"))
    ).toBe(true);
    expect(
      p4.evidence.some((e) => e.source_type === "dataforseo_metrics")
    ).toBe(true);

    // Run Pillar 5 (Monetization Likelihood Advisory) & Pillar 7 + Challenger Chat in offline mode
    await runPillarEvaluation({
      conceptId: created.id,
      pillarNumber: 5,
    });
    const afterP5 = (await getConceptById(created.id))!;
    const p5 = afterP5.pillars.find((p) => p.pillarNumber === 5)!;
    expect(p5.synthesis?.monetization_likelihood?.overall_likelihood).toBe(
      "high"
    );
    expect(
      p5.synthesis?.monetization_likelihood?.channels.length
    ).toBeGreaterThanOrEqual(1);

    await runPillarEvaluation({
      conceptId: created.id,
      pillarNumber: 7,
    });
    const refreshedForChat = (await getConceptById(created.id))!;
    const chatReply = await runPillarChallengerChat({
      concept: refreshedForChat,
      pillarNumber: 3,
      history: [],
      userMessage: "Attack my biggest blind spot here.",
    });
    expect(chatReply.length).toBeGreaterThan(20);

    // Public share link is hidden until explicitly enabled
    expect(await getConceptByShareToken(created.shareToken)).toBeNull();
    await db
      .update(concepts)
      .set({ shareEnabled: true, founderVerdict: "GO", founderConvictionMemo: "Strong unit economics and direct access." })
      .where(eq(concepts.id, created.id));
    const shared = await getConceptByShareToken(created.shareToken);
    expect(shared).not.toBeNull();
    expect(shared!.founderVerdict).toBe("GO");

    // Markdown & Google Doc HTML render cleanly with founder judgment, field notes, and Market Service Diagnosis
    const md = renderMemoMarkdown(toMemoConceptData(shared!));
    expect(md).toContain("Founder Conviction Memo");
    expect(md).toContain("Interviewed Kansas City PT owner");
    expect(md).toContain("Pain is concrete and quantifiable.");
    expect(md).toContain("Market Service Diagnosis");
    expect(md).toContain("Split Market");
    expect(md).toContain("Monetization Likelihood Advisory");
    expect(md).toContain("18-Month Failure Risk Audit");

    const html = renderMemoHtmlForGoogleDoc(toMemoConceptData(shared!));
    expect(html).toContain("<h1>");
    expect(html).toContain("Interviewed Kansas City PT owner");
    expect(html).toContain("Market Service Diagnosis");
    expect(html).toContain("Monetization Likelihood Advisory");
  });

  it("normalizes Pillar 5 monetization likelihood snapshots cleanly for directory streams", () => {
    const normalized = normalizeMonetizationLikelihoodSnapshot({
      overall_likelihood: "high",
      overall_label: "",
      monetization_play: "hybrid",
      recommended_primary_model: "Digital Guide + Lead Gen + Memorial Affiliates",
      summary: "Strong multi-stream path to $1,000-$2,000/mo even under 10k visits/mo.",
      channels: [
        {
          channel: "display_ads",
          label: "",
          likelihood: "low",
          estimated_monthly_potential: "$100-$300/mo",
          rationale: "Sensitive end-of-life content reduces programmatic ad fill.",
          key_blocker: "AdSense/Mediavine sensitive-topic restrictions.",
        },
        {
          channel: "affiliate",
          label: "Pet Memorial & Urn Affiliates",
          likelihood: "medium",
          estimated_monthly_potential: "$300-$700/mo",
          rationale: "Keepsake urns and sympathy gifts carry 8%-15% commissions.",
          key_blocker: "Requires tasteful placement during grief journey.",
        },
        {
          channel: "digital_guide",
          label: "",
          likelihood: "high",
          estimated_monthly_potential: "$400-$900/mo",
          rationale: "A $19 End-of-Life Quality-of-Life & Aftercare Checklist PDF converts at 2% even on sub-10k traffic.",
          key_blocker: "Needs compassionate, vet-reviewed positioning.",
        },
        {
          channel: "lead_gen_listings",
          label: "Mobile End-of-Life Vet Leads",
          likelihood: "high",
          estimated_monthly_potential: "$700-$1,500/mo",
          rationale: "In-home euthanasia appointments ($300-$600) justify $25-$60/lead or $79/mo featured listings.",
          key_blocker: "Verify local vet coverage outside major metro areas.",
        },
      ],
    });

    expect(normalized).toBeDefined();
    expect(normalized!.overall_label).toContain("High Likelihood");
    expect(normalized!.monetization_play).toBe("hybrid");
    expect(normalized!.channels).toHaveLength(4);
    expect(normalized!.channels[0].label).toBe("Display Ads (Monthly Traffic / RPM)");
    expect(normalized!.channels[2].label).toBe(
      "Digital Guide / Insider Cheat Sheet ($9–$39)"
    );
    expect(normalized!.channels[3].likelihood).toBe("high");
  });
});
