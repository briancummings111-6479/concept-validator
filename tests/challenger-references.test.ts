import { createClient } from "@libsql/client";
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getChatRoute, POST as postChatRoute } from "@/app/api/concepts/[id]/pillars/[num]/chat/route";
import { ensureDbReady, resetDbForTests } from "@/db";
import { pillarMessages, pillarRuns } from "@/db/schema";
import { setGeminiClientForTests } from "@/lib/clients/gemini";
import { createConceptRecord, getConceptById } from "@/lib/concepts";
import {
  formatCarryForwardForPrompt,
  formatEvidenceBundleForPrompt,
  formatPillarStateForChallenger,
  humanizePillarReferences,
  sanitizeBriefForPrompt,
} from "@/lib/pillars/references";
import { runPillarChallengerChat } from "@/lib/pillars/runner";
import { setOfflineDemoMode } from "@/lib/settings";
import type { PillarSummaryForCarryForward } from "@/lib/types";

const originalGeminiKey = process.env.GEMINI_API_KEY;

beforeEach(async () => {
  const client = createClient({ url: ":memory:" });
  resetDbForTests(client);
  await ensureDbReady();
  await setOfflineDemoMode(false);
  process.env.GEMINI_API_KEY = "test-gemini-key";
});

afterEach(() => {
  setGeminiClientForTests(null, 600);
  if (originalGeminiKey === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = originalGeminiKey;
  }
});

describe("human-readable pillar references & ID stripping", () => {
  it("strips opaque IDs from challenger state, brief, carry-forward, and evidence bundles", () => {
    const sanitizedBrief = sanitizeBriefForPrompt({
      target_customer: "Rural homeowners",
      core_problem_hypothesis: "Permit rules vary by county",
      delivery_mechanism: "State + county guide directory",
      monetization_model: "Digital guide + affiliates",
      founder_background: "Applied AI engineer",
      founder_profile_id: "profile-secret-uuid-999",
    });
    expect(sanitizedBrief).not.toHaveProperty("founder_profile_id");

    const state = formatPillarStateForChallenger({
      pillarNumber: 4,
      redFlags: [
        {
          id: "rf-aaadbe73",
          title: "County-Level Override Complexity",
          detail: "Counties override state rules.",
          severity: "warning",
          disposition: "active",
        },
      ],
      dataGaps: [
        {
          id: "dg-ef5740c9",
          topic: "5-State County Override Audit",
          reason: "County PDFs are not indexed uniformly.",
          suggested_manual_check: "Audit 5 populous states' .gov pages.",
          disposition: "active",
        },
      ],
      evidence: [
        {
          id: "dfs-kw-1234abcd",
          quote_or_fact: 'Keyword "septic permit lookup": 1,900 searches/mo',
          source_type: "dataforseo_metrics",
          source_label: "DataForSEO Google Ads (Live)",
          created_at: "2026-01-01T00:00:00.000Z",
        },
      ],
      synthesis: {
        headline: "Headline",
        summary: "Summary",
        key_findings: [],
        ai_score_rationale: "Rationale",
        wedge_candidates: [
          {
            id: "wedge-1",
            name: "County Permit Guide",
            target_customer: "Homeowners",
            delivery_and_monetization: "$19 guide",
            why_distinct: "County-level detail",
          },
        ],
      },
    });

    const serialized = JSON.stringify(state);
    expect(serialized).not.toContain("rf-aaadbe73");
    expect(serialized).not.toContain("dg-ef5740c9");
    expect(serialized).not.toContain("dfs-kw-1234abcd");
    expect(serialized).not.toContain("wedge-1");
    expect(state.redFlags[0].label).toBe("Red Flag #1");
    expect(state.dataGaps[0].label).toBe("Data Gap #1");
    expect(state.evidenceSample[0].source_type).toBe("Search Volume & Ad Cost (CPC)");

    const carryForward: PillarSummaryForCarryForward[] = [
      {
        pillar_number: 2,
        title: "Market Timing",
        status: "reviewed",
        ai_score: 75,
        founder_score_override: null,
        override_reason: null,
        founder_conviction: "high",
        founder_context_input: null,
        operator_takeaway_md: null,
        active_red_flags: [
          {
            id: "rf-deadbeef",
            title: "Seasonal Demand",
            detail: "Winter slowdown",
            severity: "warning",
            disposition: "active",
          },
        ],
        mitigated_or_dismissed_flags: [],
        founder_field_notes: [
          {
            id: "founder-note-abcd1234",
            quote_or_fact: "Interviewed 2 inspectors",
            source_type: "founder_field_note",
            source_label: "Call #1",
            created_at: "2026-01-01T00:00:00.000Z",
          },
        ],
        headline: "Timing",
        summary: "Summary",
      },
    ];

    const cfSerialized = JSON.stringify(formatCarryForwardForPrompt(carryForward));
    expect(cfSerialized).not.toContain("rf-deadbeef");
    expect(cfSerialized).not.toContain("founder-note-abcd1234");
    expect(cfSerialized).toContain("Pillar 2 Red Flag #1");

    const bundleSerialized = JSON.stringify(
      formatEvidenceBundleForPrompt([
        {
          id: "gem-web-99887766",
          quote_or_fact: "Fact",
          source_type: "gemini_web_grounding",
          source_label: "State.gov",
          created_at: "2026-01-01T00:00:00.000Z",
        },
      ])
    );
    expect(bundleSerialized).not.toContain("gem-web-99887766");
  });

  it("replaces known and unknown internal codes with readable labels without altering URLs", () => {
    const input =
      "* **Don't dismiss `rf-aaadbe73` yet.** First run the manual check in **`dg-ef5740c9`** (audit 5 populous states' `.gov` pages for county overrides). Also verify `dg-warn-1122aabb` and https://example.com/docs/rf-aaadbe73.";

    const output = humanizePillarReferences(input, {
      pillar: {
        pillarNumber: 2,
        redFlags: [
          {
            id: "rf-aaadbe73",
            title: "County-Level Override Complexity",
            detail: "Counties add rules beyond state rules.",
            severity: "warning",
            disposition: "active",
          },
        ],
        dataGaps: [
          {
            id: "dg-ef5740c9",
            topic: "5-State County Override Audit",
            reason: "Missing county-level rules",
            suggested_manual_check: "Audit 5 populous states' .gov pages",
            disposition: "active",
          },
        ],
        evidence: [],
      },
    });

    expect(output).toBe(
      '* **Don\'t dismiss Red Flag #1 ("County-Level Override Complexity") yet.** First run the manual check in **Data Gap #1 ("5-State County Override Audit")** (audit 5 populous states\' `.gov` pages for county overrides). Also verify the External Research Source Notice and https://example.com/docs/rf-aaadbe73.'
    );
    expect(output).not.toContain("`rf-aaadbe73`");
    expect(output).not.toContain("`dg-ef5740c9`");
    expect(output).not.toContain("dg-warn-1122aabb");
  });

  it("capitalizes unmatched fallback labels at the start of sentences or bullets", () => {
    const output = humanizePillarReferences(
      "* **`rf-1234abcd`** is unproven. See `dg-99887766` next.",
      {}
    );
    expect(output).toBe("* **The Red Flag** is unproven. See the Data Gap next.");
  });
});

describe("Devil's Advocate prompt & chat route end-to-end protection", () => {
  it("never leaks internal IDs in Challenger prompt and humanizes both stored and returned chat messages", async () => {
    const created = await createConceptRecord({
      title: "State Septic Permit Hub",
      businessArchetype: "marketplace_directory",
      brief: {
        target_customer: "Rural landowners",
        core_problem_hypothesis: "State vs. county rules are confusing",
        delivery_mechanism: "Directory + checklist",
        monetization_model: "Digital guide + leads",
        founder_background: "Full-stack builder",
        founder_profile_id: "profile-uuid-hidden",
      },
    });

    const db = await ensureDbReady();
    await db
      .update(pillarRuns)
      .set({
        status: "draft",
        redFlagsJson: JSON.stringify([
          {
            id: "rf-aaadbe73",
            title: "County Overrides Can Invalidate State Rules",
            detail: "Local counties frequently impose stricter setback requirements.",
            severity: "warning",
            disposition: "active",
          },
        ]),
        dataGapsJson: JSON.stringify([
          {
            id: "dg-ef5740c9",
            topic: "5-State County Override Audit",
            reason: "State .gov pages rarely list every county exception.",
            suggested_manual_check:
              "Audit 5 populous states' .gov pages for county overrides.",
            disposition: "active",
          },
        ]),
      })
      .where(
        and(eq(pillarRuns.conceptId, created.id), eq(pillarRuns.pillarNumber, 2))
      );

    // Simulate a legacy stored message containing raw codes in the DB
    await db.insert(pillarMessages).values({
      id: "msg-legacy-1",
      conceptId: created.id,
      pillarNumber: 2,
      role: "assistant",
      content:
        "* **Don't dismiss `rf-aaadbe73` yet.** First run the manual check in **`dg-ef5740c9`** (audit 5 populous states' `.gov` pages for county overrides).",
      createdAt: Date.now() - 1000,
    });

    // GET route should sanitize legacy messages for the user immediately
    const getRes = await getChatRoute(new Request("http://localhost/api"), {
      params: Promise.resolve({ id: created.id, num: "2" }),
    });
    expect(getRes.status).toBe(200);
    const getJson = (await getRes.json()) as {
      messages: { role: string; content: string }[];
    };
    expect(getJson.messages).toHaveLength(1);
    expect(getJson.messages[0].content).toContain(
      'Red Flag #1 ("County Overrides Can Invalidate State Rules")'
    );
    expect(getJson.messages[0].content).toContain(
      'Data Gap #1 ("5-State County Override Audit")'
    );
    expect(getJson.messages[0].content).not.toContain("rf-aaadbe73");
    expect(getJson.messages[0].content).not.toContain("dg-ef5740c9");

    // Mock Gemini to inspect the prompt/history sent AND simulate stray codes in reply
    let capturedSystemInstruction = "";
    let capturedInput = "";
    const createMock = vi.fn(async (req: Record<string, unknown>) => {
      capturedSystemInstruction = String(req.system_instruction ?? "");
      capturedInput = String(req.input ?? "");
      return {
        status: "completed",
        output_text:
          "Focus on `rf-aaadbe73` and complete **`dg-ef5740c9`** before writing code.",
      };
    });
    setGeminiClientForTests({ interactions: { create: createMock } }, 0);

    const concept = (await getConceptById(created.id))!;
    const directReply = await runPillarChallengerChat({
      concept,
      pillarNumber: 2,
      history: [
        {
          role: "assistant",
          content: "Earlier I mentioned `rf-aaadbe73` and `dg-ef5740c9`.",
        },
      ],
      userMessage: "Should I dismiss that flag?",
    });

    // Neither system prompt nor prior transcript sent to Gemini should contain raw codes
    expect(capturedSystemInstruction).not.toContain("rf-aaadbe73");
    expect(capturedSystemInstruction).not.toContain("dg-ef5740c9");
    expect(capturedSystemInstruction).not.toContain("profile-uuid-hidden");
    expect(capturedSystemInstruction).toContain("Red Flag #1");
    expect(capturedSystemInstruction).toContain("Data Gap #1");
    expect(capturedInput).not.toContain("rf-aaadbe73");
    expect(capturedInput).not.toContain("dg-ef5740c9");

    // Returned reply should also replace any stray codes with readable labels
    expect(directReply).toBe(
      'Focus on Red Flag #1 ("County Overrides Can Invalidate State Rules") and complete **Data Gap #1 ("5-State County Override Audit")** before writing code.'
    );

    // POST route should persist & return sanitized reply cleanly
    const postRes = await postChatRoute(
      new Request("http://localhost/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "What next?" }),
      }),
      { params: Promise.resolve({ id: created.id, num: "2" }) }
    );
    expect(postRes.status).toBe(200);
    const postJson = (await postRes.json()) as {
      reply: string;
      messages: { role: string; content: string }[];
    };
    expect(postJson.reply).not.toContain("rf-aaadbe73");
    expect(postJson.reply).not.toContain("dg-ef5740c9");
    expect(postJson.reply).toContain('Red Flag #1 ("County Overrides Can Invalidate State Rules")');
    expect(
      postJson.messages.every(
        (m) => !m.content.includes("rf-aaadbe73") && !m.content.includes("dg-ef5740c9")
      )
    ).toBe(true);
  });
});
