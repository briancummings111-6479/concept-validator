import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import { pillarRuns } from "@/db/schema";
import { searchArcticShiftReddit } from "@/lib/clients/arctic-shift";
import {
  estimateDataForSeoPlanCost,
  fetchKeywordMetrics,
  fetchSerpAndDomainStrength,
} from "@/lib/clients/dataforseo";
import {
  getOfflineIntakeResult,
  getOfflinePillarResult,
  getOfflineQueryPlan,
} from "@/lib/clients/fixtures";
import {
  generateChallengerReply,
  generateStructuredJson,
  isGeminiConfigured,
} from "@/lib/clients/gemini";
import {
  buildCarryForwardSummaries,
  getConceptById,
  syncConceptScores,
  type HydratedConcept,
} from "@/lib/concepts";
import {
  ADAPTIVE_PILLAR5_GUIDANCE,
  ARCHETYPE_LABELS,
  getPillarDefinition,
  PILLAR_TITLES,
} from "@/lib/pillars/definitions";
import { getFounderProfileById, getOfflineDemoMode } from "@/lib/settings";
import type {
  BusinessArchetype,
  ConceptBrief,
  DataGapItem,
  EvidenceItem,
  FounderProfile,
  Pillar7Synthesis,
  PillarQueryPlan,
  PillarSynthesis,
  RedFlagItem,
} from "@/lib/types";

function formatFounderContext(
  profile: FounderProfile,
  conceptOverride: string | null
): string {
  const sales = profile.sales_willingness;
  const enabledChannels = [
    sales.passive_affiliate_ads && "Passive Affiliate / Display Ads",
    sales.inbound_self_serve && "Inbound Self-Serve Checkout",
    sales.warm_network_outreach && "Warm Network / Partner Outreach",
    sales.cold_outbound_sales && "Cold Outbound Sales",
    sales.high_touch_enterprise && "High-Touch Enterprise Sales",
  ].filter(Boolean);

  const disabledChannels = [
    !sales.passive_affiliate_ads && "Passive Affiliate / Display Ads",
    !sales.inbound_self_serve && "Inbound Self-Serve Checkout",
    !sales.warm_network_outreach && "Warm Network / Partner Outreach",
    !sales.cold_outbound_sales && "Cold Outbound Sales",
    !sales.high_touch_enterprise && "High-Touch Enterprise Sales",
  ].filter(Boolean);

  return [
    `Founder Skills: ${profile.skills_summary}`,
    `Domain Networks: ${profile.domain_networks || "None specified"}`,
    `Time Budget: ${profile.time_budget_hours_wk} hrs/week | Capital Budget: $${profile.capital_budget_usd}`,
    `Sales Willingness (ENABLED): ${enabledChannels.join(", ") || "None"}`,
    `Sales Willingness (DISABLED — AVOID): ${disabledChannels.join(", ") || "None"}`,
    `Hard Constraints: ${profile.hard_constraints || "None"}`,
    conceptOverride ? `Per-Concept Founder Override: ${conceptOverride}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function runSmartIntake(params: {
  rawNotes: string;
  history: { role: "user" | "assistant"; content: string }[];
  founderOverrideText?: string | null;
  founderProfileId?: string | null;
}) {
  const offline = (await getOfflineDemoMode()) || !isGeminiConfigured();
  if (offline) {
    return getOfflineIntakeResult(params.rawNotes);
  }

  const profile = await getFounderProfileById(params.founderProfileId);
  const founderStr = formatFounderContext(
    profile,
    params.founderOverrideText ?? null
  );

  const systemInstruction = `You are a sharp, investor-grade business concept framer running Step 0 (Concept Intake & Framing).
Your job: turn a founder's rough napkin sketch into a crisp 5-field Concept Brief.
Rules:
1. Do NOT ask questions the founder already answered in their brain dump or Founder Profile.
2. Ask 1 to 3 surgical follow-up questions ONLY for fields that are genuinely vague or missing.
3. Always populate draft_brief with your best concrete synthesis so far (mark fuzzy parts explicitly).
4. Classify business_archetype as one of: "b2b_ops_mso" | "ai_saas" | "service_agency" | "marketplace_directory" | "info_community" | "other".
5. Set status="ready" if all 5 fields are clear enough to begin Pillar 1, else "needs_clarification".

Return JSON with this exact shape:
{
  "status": "needs_clarification" | "ready",
  "assistant_reply": "Concise 2-3 sentence response summarizing what is sharp and what still needs clarity.",
  "follow_up_questions": ["string"],
  "detected_archetype": "b2b_ops_mso" | "ai_saas" | "service_agency" | "marketplace_directory" | "info_community" | "other",
  "suggested_title": "Short 3-6 word concept title",
  "draft_brief": {
    "target_customer": "string",
    "core_problem_hypothesis": "string",
    "delivery_mechanism": "string",
    "monetization_model": "string",
    "founder_background": "string"
  }
}`;

  const historyText = params.history
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join("\n\n");

  const prompt = `FOUNDER PROFILE:\n${founderStr}\n\nINITIAL BRAIN DUMP:\n${params.rawNotes}\n\nCONVERSATION SO FAR:\n${historyText || "(First pass)"}`;

  const { data } = await generateStructuredJson<{
    status: "needs_clarification" | "ready";
    assistant_reply: string;
    follow_up_questions: string[];
    detected_archetype: BusinessArchetype;
    suggested_title: string;
    draft_brief: ConceptBrief;
  }>({
    tier: "fast",
    systemInstruction,
    prompt,
  });

  return data;
}

export async function planPillarQueries(params: {
  concept: HydratedConcept;
  pillarNumber: number;
  founderContextInput?: string | null;
}): Promise<PillarQueryPlan> {
  const def = getPillarDefinition(params.pillarNumber);
  const brief = params.concept.brief;
  if (!brief) {
    throw new Error("Lock the Step 0 Concept Brief before planning pillar queries.");
  }

  if (!def.usesExternalResearch) {
    return {
      estimated_dataforseo_cost_usd: 0,
      cached_calls_count: 0,
      live_calls_count: 0,
    };
  }

  const offline = (await getOfflineDemoMode()) || !isGeminiConfigured();
  let plan: PillarQueryPlan;

  if (offline) {
    plan = getOfflineQueryPlan(params.pillarNumber, brief);
  } else {
    const systemInstruction = `You are a research query planner for Pillar ${params.pillarNumber}: ${def.title}.
Generate tight, high-signal, buyer-authentic search queries (NOT generic buzzwords) based on the Concept Brief and Founder Context.
- If Pillar 3 (Reddit Netnography): return 2–4 real, active subreddits (without 'r/' prefix) and 2–4 short natural-language complaint phrases buyers actually type on Reddit.
- If Pillar 4 (Competition & 10X Wedge): return 1–2 commercial buyer-intent Google SERP queries, 2–4 likely incumbent competitor names, and 1–2 web-grounding angles for 1-star and 2-star reviews.
- If Pillar 2, 5, or 6: return 3–5 focused commercial keyword_seeds for DataForSEO volume/CPC checks and 1–2 web_grounding_angles.
Return ONLY valid JSON:
{
  "subreddits": ["string"],
  "reddit_queries": ["string"],
  "reddit_lookback": "1y" | "2y" | "all",
  "serp_queries": ["string"],
  "keyword_seeds": ["string"],
  "competitor_names": ["string"],
  "web_grounding_angles": ["string"]
}`;

    const prompt = `CONCEPT BRIEF:\n${JSON.stringify(brief, null, 2)}\n\nARCHETYPE: ${
      ARCHETYPE_LABELS[params.concept.businessArchetype]
    }\n\nFOUNDER PRE-RUN HYPOTHESIS / CONTEXT:\n${
      params.founderContextInput?.trim() || "(None provided)"
    }`;

    const { data } = await generateStructuredJson<Partial<PillarQueryPlan>>({
      tier: "fast",
      systemInstruction,
      prompt,
    });

    plan = {
      subreddits: def.usesArcticShift ? (data.subreddits ?? []).slice(0, 5) : undefined,
      reddit_queries: def.usesArcticShift
        ? (data.reddit_queries ?? []).slice(0, 5)
        : undefined,
      reddit_lookback: def.usesArcticShift ? data.reddit_lookback || "2y" : undefined,
      serp_queries:
        params.pillarNumber === 4 ? (data.serp_queries ?? []).slice(0, 3) : undefined,
      keyword_seeds:
        def.usesDataForSeo && params.pillarNumber !== 4
          ? (data.keyword_seeds ?? []).slice(0, 8)
          : undefined,
      competitor_names:
        params.pillarNumber === 4 || params.pillarNumber === 5
          ? (data.competitor_names ?? []).slice(0, 5)
          : undefined,
      web_grounding_angles: def.usesGeminiGrounding
        ? (data.web_grounding_angles ?? []).slice(0, 3)
        : undefined,
      estimated_dataforseo_cost_usd: 0,
      cached_calls_count: 0,
      live_calls_count: 0,
    };
  }

  const estimate = await estimateDataForSeoPlanCost({
    keywordSeeds: plan.keyword_seeds,
    serpQueries: plan.serp_queries,
    offline,
  });

  plan.estimated_dataforseo_cost_usd = estimate.estimatedCostUsd;
  plan.cached_calls_count = estimate.cachedCallsCount;
  plan.live_calls_count = estimate.liveCallsCount;

  // Persist proposed plan on the pillar_run
  const db = await ensureDbReady();
  await db
    .update(pillarRuns)
    .set({
      proposedQueriesJson: JSON.stringify(plan),
      founderContextInput: params.founderContextInput ?? undefined,
      updatedAt: Date.now(),
    })
    .where(
      and(
        eq(pillarRuns.conceptId, params.concept.id),
        eq(pillarRuns.pillarNumber, params.pillarNumber)
      )
    );

  return plan;
}

function getPillarSpecificPromptInstructions(
  pillarNumber: number,
  archetype: BusinessArchetype
): string {
  switch (pillarNumber) {
    case 1:
      return `PILLAR 1 — FOUNDER-MARKET FIT:
Evaluate personal alignment with the Concept Brief and Founder Profile:
1. Unfair Advantages (lived experience, domain expertise, network access, technical leverage).
2. Operational & Structural Skill Gaps (explicitly check for Sales-Willingness conflicts — e.g., if the concept requires cold outbound or enterprise sales while the founder profile disables them, emit a Red Flag!).
3. "Why Me, Why Now?" concise positioning narrative.
4. Scope Checkpoint: If the Concept Brief blends multiple distinct business models or customer wedges (e.g., SaaS tool vs. managed agency vs. directory), set "wedge_split_detected": true and return 2–3 distinct "wedge_candidates" so the founder can pick one wedge and send the others to Backlog.`;

    case 2:
      return `PILLAR 2 — MARKET TIMING (THE 3 LENSES):
Evaluate why this business is urgent TODAY across three explicit headings:
1. Asymmetric Situation (regulatory shifts, supply/demand imbalances, staffing shortages).
2. Capability Bets (AI model, API, or infrastructure thresholds crossed in the last 12–24 months).
3. Complexity Absorption (compliance-heavy or tedious workflows hidden behind a simple interface).
Cite real dates, rules, or sources via Google Search Grounding; emit [DATA GAP] for any lens lacking real recent evidence.`;

    case 3:
      return `PILLAR 3 — DEEP CUSTOMER TRUTH (NETNOGRAPHY & JTBD):
Analyze the Arctic Shift Reddit evidence AND any founder field notes:
1. Verbatim Customer Complaints & Recurring Pain Points (quote exact language from the provided Reddit items, never invent quotes!).
2. Emotional Drivers & Pricing Resistance (what makes buyers skeptical, frustrated, or unwilling to pay).
3. Current DIY Workarounds & True Jobs-to-be-Done (JTBD) (spreadsheets, manual hacks, agencies).
If Arctic Shift returned sparse results, explicitly flag it in data_gaps rather than inventing community complaints.`;

    case 4:
      return `PILLAR 4 — COMPETITIVE LANDSCAPE & THE "10X WEDGE":
Combine DataForSEO Page 1 SERP / Domain Rank / Traffic data with live web-grounded 1-star & 2-star competitor reviews (G2, Capterra, Trustpilot, Reddit, Google):
1. Incumbent Strength & Vulnerability Map (who dominates Page 1, their DR/traffic, and where independent niches still rank).
2. Verbatim 1-Star & 2-Star Incumbent Weaknesses (actual recurring buyer frustrations).
3. The Defensible "10X Wedge" — isolate ONE clear axis where this concept is 10x faster, cheaper, or easier than incumbents.`;

    case 5:
      return `PILLAR 5 — ECONOMIC VIABILITY & ADAPTIVE LEVERAGE:
1. Market Price Anchors, Budget Ownership & Financial Cost of Inaction (verify live competitor pricing via Google Search Grounding and commercial CPC via DataForSEO).
2. Unit Economics Stress Test (gross margin realism, payback against CAC, pricing traps).
3. Adaptive Build-vs-Integrate Leverage (${ARCHETYPE_LABELS[archetype]}): ${ADAPTIVE_PILLAR5_GUIDANCE[archetype]}`;

    case 6:
      return `PILLAR 6 — DISTRIBUTION, RETENTION & PLATFORM RISK:
1. Low-Cost Customer Acquisition Channels (pSEO, B2B partner networks, LLM/AI search visibility, warm network — strictly cross-checked against Founder Sales Willingness!).
2. Retention Habit Loops (recurring workflows, daily/weekly digests, switching friction).
3. Third-Party API & Platform Dependency Audit (existential API cliffs, HIPAA/compliance gates, Google/EHR/LLM lock-in, and concrete de-risking steps).`;

    case 7:
    default:
      return `PILLAR 7 — STRATEGIC RISK, ADVERSARIAL 18-MONTH PRE-MORTEM & VERDICT:
Act as an objective, skeptical investment committee partner trying to break this idea before capital is risked.
CRITICAL RULE FOR FOUNDER JUDGMENT:
You are given the complete carry-forward record of Pillars 1–6, INCLUDING the founder's pre-run hypotheses, manual field notes, mitigated/dismissed red flags, and any score overrides!
- Respect mitigated flags (do not blindly repeat settled points as if unaddressed).
- DO explicitly test the founder's overrides, dismissed flags, and founder-asserted assumptions inside the 18-Month Pre-Mortem ("from_founder_override": true) so conviction gets paired with concrete real-world verification.
Return:
- "pre_mortem": Top 3–5 ranked fatal failure modes over the next 18 months.
- "smoke_test_plan": Concrete 14-day pre-build validation sequence (3–4 phases with exact pass metrics & kill signals).
- "pivot_suggestions": 1–3 concrete alternative wedges if the current angle stalls.
- "recommended_verdict_rationale": Objective reasoning for GO / PIVOT / NO-GO.`;
  }
}

export async function runPillarEvaluation(params: {
  conceptId: string;
  pillarNumber: number;
  founderContextInput?: string | null;
  queryPlanOverride?: Partial<PillarQueryPlan>;
  forceRefresh?: boolean;
}) {
  const concept = await getConceptById(params.conceptId);
  if (!concept) throw new Error("Concept not found.");
  if (!concept.brief) {
    throw new Error("Please lock the Step 0 Concept Brief before running pillars.");
  }

  const def = getPillarDefinition(params.pillarNumber);
  const existingPillar = concept.pillars.find(
    (p) => p.pillarNumber === params.pillarNumber
  );
  if (!existingPillar) throw new Error("Pillar record not found.");

  const offline = await getOfflineDemoMode();
  const useOffline = offline || !isGeminiConfigured();
  const profile = await getFounderProfileById(concept.brief.founder_profile_id);

  const founderContext =
    params.founderContextInput !== undefined
      ? params.founderContextInput
      : existingPillar.founderContextInput;

  // Preserve any founder manual field notes already logged on this pillar!
  const preservedFieldNotes = existingPillar.evidence.filter(
    (e) => e.source_type === "founder_field_note"
  );

  // Merge active query plan
  const basePlan =
    existingPillar.proposedQueries ||
    (await planPillarQueries({
      concept,
      pillarNumber: params.pillarNumber,
      founderContextInput: founderContext,
    }));

  const activePlan: PillarQueryPlan = {
    ...basePlan,
    ...(params.queryPlanOverride ?? {}),
  };

  // Step 1: Collect live/cached external research evidence
  const collectedEvidence: EvidenceItem[] = [...preservedFieldNotes];
  const collectorWarnings: string[] = [];
  let actualDataForSeoCost = 0;

  if (def.usesArcticShift && activePlan.reddit_queries?.length) {
    const asResult = await searchArcticShiftReddit({
      subreddits: activePlan.subreddits ?? [],
      queries: activePlan.reddit_queries,
      lookback: activePlan.reddit_lookback ?? "2y",
      offline: useOffline,
      forceRefresh: params.forceRefresh,
    });
    collectedEvidence.push(...asResult.evidence);
    collectorWarnings.push(...asResult.warnings);
  }

  if (def.usesDataForSeo) {
    const nowIso = new Date().toISOString();

    if (activePlan.keyword_seeds?.length) {
      const kwRes = await fetchKeywordMetrics({
        keywords: activePlan.keyword_seeds,
        offline: useOffline,
        forceRefresh: params.forceRefresh,
      });
      actualDataForSeoCost += kwRes.costUsd;
      if (kwRes.warning) collectorWarnings.push(kwRes.warning);

      for (const row of kwRes.metrics) {
        collectedEvidence.push({
          id: `dfs-kw-${crypto.randomUUID().slice(0, 8)}`,
          quote_or_fact: `Keyword "${row.keyword}": ${row.searchVolume.toLocaleString()} US monthly searches · $${row.cpc.toFixed(
            2
          )} CPC`,
          source_type: "dataforseo_metrics",
          source_label: `DataForSEO Google Ads (${kwRes.fromCache ? "Cached" : "Live"})`,
          metadata: {
            keyword: row.keyword,
            search_volume: row.searchVolume,
            cpc: row.cpc,
            cached: kwRes.fromCache,
          },
          created_at: nowIso,
        });
      }
    }

    if (activePlan.serp_queries?.length) {
      for (const sq of activePlan.serp_queries.slice(0, 3)) {
        const serpRes = await fetchSerpAndDomainStrength({
          query: sq,
          offline: useOffline,
          forceRefresh: params.forceRefresh,
        });
        actualDataForSeoCost += serpRes.costUsd;
        if (serpRes.warning) collectorWarnings.push(serpRes.warning);

        for (const item of serpRes.items.slice(0, 8)) {
          collectedEvidence.push({
            id: `dfs-serp-${crypto.randomUUID().slice(0, 8)}`,
            quote_or_fact: `#${item.position} "${item.title}" — ${item.domain} (DR ~${item.domainRank}, est. ${item.estimatedMonthlyVisits.toLocaleString()} visits/mo). ${item.description}`,
            source_type: "dataforseo_serp",
            source_url: item.url,
            source_label: `SERP "${sq}" · #${item.position} ${item.domain}`,
            metadata: {
              query: sq,
              position: item.position,
              domain: item.domain,
              domain_rank: item.domainRank,
              est_monthly_visits: item.estimatedMonthlyVisits,
            },
            created_at: nowIso,
          });
        }
      }
    }
  }

  // Step 2: Synthesize with Gemini (or Offline Demo Fixture)
  let synthesis: PillarSynthesis | Pillar7Synthesis;
  let aiScore: number;
  let redFlags: RedFlagItem[];
  let dataGaps: DataGapItem[];

  if (useOffline) {
    const mock = getOfflinePillarResult(
      params.pillarNumber,
      concept.brief,
      founderContext
    );
    synthesis = mock.synthesis;
    aiScore = mock.ai_score;
    redFlags = mock.red_flags;
    dataGaps = mock.data_gaps;
    collectedEvidence.push(...mock.grounding_evidence);
  } else {
    const carryForward = buildCarryForwardSummaries(concept, params.pillarNumber);
    const founderStr = formatFounderContext(profile, concept.founderOverrideText);
    const pillarGuidance = getPillarSpecificPromptInstructions(
      params.pillarNumber,
      concept.businessArchetype
    );

    const extraPillar7Schema =
      params.pillarNumber === 7
        ? `,
  "pre_mortem": [
    {
      "rank": 1,
      "failure_mode": "string",
      "trigger_assumption": "string",
      "from_founder_override": true | false,
      "likelihood": "high" | "medium",
      "mitigation_experiment": "string"
    }
  ],
  "smoke_test_plan": [
    {
      "day_range": "Days 1-4",
      "action": "string",
      "success_metric": "string",
      "kill_signal": "string"
    }
  ],
  "pivot_suggestions": ["string"],
  "recommended_verdict_rationale": "string"`
        : "";

    const extraPillar1Schema =
      params.pillarNumber === 1
        ? `,
  "wedge_split_detected": true | false,
  "wedge_candidates": [
    {
      "id": "wedge-1",
      "name": "string",
      "target_customer": "string",
      "delivery_and_monetization": "string",
      "why_distinct": "string",
      "recommended": true | false
    }
  ]`
        : "";

    const systemInstruction = `You are a rigorous, evidence-first venture underwriter executing Pillar ${params.pillarNumber}: ${PILLAR_TITLES[params.pillarNumber]}.
CORE RULES:
1. NO CONFIRMATION BIAS: Actively look for reasons the idea could fail (free alternatives, high CAC, platform risk, weak willingness to pay, sales-model mismatch).
2. EVIDENCE-FIRST RIGOR: Never fabricate statistics, review quotes, or pricing numbers. Cite exact URLs from the supplied evidence or Google Search Grounding. If evidence is thin or missing, add an explicit entry to "data_gaps".
3. SEPARATE EXTERNAL EVIDENCE FROM FOUNDER JUDGMENT: Respect and engage directly with the founder's pre-run hypothesis, manual field notes, and carry-forward decisions—while clearly tagging each finding section as "external_evidence", "founder_assumption", or "mixed".
4. DIRECT, CRISP WRITING: Concrete specifics, active voice, zero hype or AI filler.

${pillarGuidance}

Return ONLY valid JSON with this exact schema:
{
  "ai_score": 0-100,
  "synthesis": {
    "headline": "Sharp 1-sentence executive takeaway",
    "summary": "2-4 sentences grounded in evidence and founder context",
    "key_findings": [
      {
        "heading": "Section heading",
        "bullets": ["Concrete evidence-backed point"],
        "external_vs_founder": "external_evidence" | "founder_assumption" | "mixed"
      }
    ],
    "ai_score_rationale": "1-2 sentences explaining the 0-100 score"${extraPillar1Schema}${extraPillar7Schema}
  },
  "red_flags": [
    {
      "title": "Short risk name",
      "detail": "Concrete explanation of the structural risk",
      "severity": "warning" | "fatal"
    }
  ],
  "data_gaps": [
    {
      "topic": "What could not be verified",
      "reason": "Why data was missing",
      "suggested_manual_check": "Exact manual step to verify"
    }
  ],
  "web_evidence_items": [
    {
      "quote_or_fact": "Specific verified quote, review complaint, pricing figure, or regulatory fact discovered via Google Search",
      "source_url": "https://...",
      "source_label": "Site / review platform / publication name"
    }
  ]
}`;

    const prompt = `CONCEPT TITLE: ${concept.title}
ARCHETYPE: ${ARCHETYPE_LABELS[concept.businessArchetype]}

STEP 0 CONCEPT BRIEF:
${JSON.stringify(concept.brief, null, 2)}

FOUNDER PROFILE:
${founderStr}

FOUNDER PRE-RUN HYPOTHESIS / PRIVATE CONTEXT FOR PILLAR ${params.pillarNumber}:
${founderContext?.trim() || "(None provided)"}

CARRY-FORWARD DECISIONS & JUDGMENT FROM OTHER PILLARS:
${carryForward.length > 0 ? JSON.stringify(carryForward, null, 2) : "(None yet)"}

WEB GROUNDING ANGLES / COMPETITORS TO CHECK:
${JSON.stringify(
  {
    competitor_names: activePlan.competitor_names ?? [],
    web_grounding_angles: activePlan.web_grounding_angles ?? [],
  },
  null,
  2
)}

COLLECTED EVIDENCE BUNDLE (${collectedEvidence.length} items — includes Reddit Arctic Shift, DataForSEO SERP/Keywords, and Founder Field Notes):
${JSON.stringify(collectedEvidence.slice(0, 26), null, 2)}

COLLECTOR WARNINGS:
${collectorWarnings.length > 0 ? collectorWarnings.join("\n") : "None"}`;

    const { data, citations } = await generateStructuredJson<{
      ai_score: number;
      synthesis: PillarSynthesis | Pillar7Synthesis;
      red_flags?: { title: string; detail: string; severity: "warning" | "fatal" }[];
      data_gaps?: {
        topic: string;
        reason: string;
        suggested_manual_check: string;
      }[];
      web_evidence_items?: {
        quote_or_fact: string;
        source_url?: string;
        source_label: string;
      }[];
    }>({
      tier: "reasoning",
      systemInstruction,
      prompt,
      useGoogleSearch: def.usesGeminiGrounding,
    });

    aiScore = Math.max(0, Math.min(100, Math.round(Number(data.ai_score ?? 50))));
    synthesis = data.synthesis;

    // Preserve prior founder dispositions if re-running a pillar with matching flag titles
    const priorFlagByTitle = new Map(
      existingPillar.redFlags.map((f) => [f.title.toLowerCase(), f])
    );
    redFlags = (data.red_flags ?? []).map((rf) => {
      const prior = priorFlagByTitle.get(rf.title.toLowerCase());
      return {
        id: prior?.id || `rf-${crypto.randomUUID().slice(0, 8)}`,
        title: rf.title,
        detail: rf.detail,
        severity: rf.severity === "fatal" ? "fatal" : "warning",
        disposition: prior?.disposition ?? "active",
        founder_note: prior?.founder_note,
      };
    });

    const priorGapByTopic = new Map(
      existingPillar.dataGaps.map((g) => [g.topic.toLowerCase(), g])
    );
    dataGaps = (data.data_gaps ?? []).map((dg) => {
      const prior = priorGapByTopic.get(dg.topic.toLowerCase());
      return {
        id: prior?.id || `dg-${crypto.randomUUID().slice(0, 8)}`,
        topic: dg.topic,
        reason: dg.reason,
        suggested_manual_check: dg.suggested_manual_check,
        disposition: prior?.disposition ?? "active",
        founder_note: prior?.founder_note,
      };
    });

    const nowIso = new Date().toISOString();
    for (const item of data.web_evidence_items ?? []) {
      if (!item.quote_or_fact?.trim()) continue;
      collectedEvidence.push({
        id: `gem-web-${crypto.randomUUID().slice(0, 8)}`,
        quote_or_fact: item.quote_or_fact.trim(),
        source_type: "gemini_web_grounding",
        source_url: item.source_url?.startsWith("http")
          ? item.source_url
          : undefined,
        source_label: item.source_label || "Gemini Web Grounding",
        created_at: nowIso,
      });
    }
    collectedEvidence.push(...citations);
  }

  // Add collector warnings as visible data gaps if any API failed cleanly
  for (const warn of collectorWarnings) {
    dataGaps.push({
      id: `dg-warn-${crypto.randomUUID().slice(0, 8)}`,
      topic: "External Research Source Notice",
      reason: warn,
      suggested_manual_check:
        "Retry query with broader keywords or add a manual Founder Field Note.",
      disposition: "active",
    });
  }

  // Persist pillar output while preserving any existing founder takeaway/override/conviction
  const db = await ensureDbReady();
  await db
    .update(pillarRuns)
    .set({
      status: "draft",
      founderContextInput: founderContext ?? null,
      proposedQueriesJson: JSON.stringify(activePlan),
      executedQueriesJson: JSON.stringify({
        ...activePlan,
        estimated_dataforseo_cost_usd: actualDataForSeoCost,
      }),
      evidenceBundleJson: JSON.stringify(collectedEvidence),
      synthesisJson: JSON.stringify(synthesis),
      redFlagsJson: JSON.stringify(redFlags),
      dataGapsJson: JSON.stringify(dataGaps),
      aiScore,
      updatedAt: Date.now(),
    })
    .where(
      and(
        eq(pillarRuns.conceptId, concept.id),
        eq(pillarRuns.pillarNumber, params.pillarNumber)
      )
    );

  await syncConceptScores(concept.id);

  const updated = await getConceptById(concept.id);
  return {
    concept: updated,
    actualDataForSeoCost,
    offlineModeUsed: useOffline,
  };
}

export async function runPillarChallengerChat(params: {
  concept: HydratedConcept;
  pillarNumber: number;
  history: { role: "user" | "assistant" | "system"; content: string }[];
  userMessage: string;
}): Promise<string> {
  const pillar = params.concept.pillars.find(
    (p) => p.pillarNumber === params.pillarNumber
  );
  const offline = (await getOfflineDemoMode()) || !isGeminiConfigured();

  if (offline) {
    return `[Offline Demo Challenger — Pillar ${params.pillarNumber}: ${PILLAR_TITLES[params.pillarNumber]}]\n\nYou asked: "${params.userMessage}"\n\nChallenge to consider: Separate what is proven by external buyer behavior from what relies on founder optimism. If you have private customer knowledge that refutes a red flag here, log it via "+ Add Field Note" or mark the flag Mitigated with your 1-line rationale so Pillar 7's Pre-Mortem can design a crisp 14-day smoke test for it.`;
  }

  const systemInstruction = `You are a sharp, candid venture challenger assisting a solo founder on Pillar ${params.pillarNumber}: ${PILLAR_TITLES[params.pillarNumber]}.
Your role is NOT to flatter the founder and NOT to lecture blindly:
- Engage seriously with the founder's real-world experience and hypotheses.
- Point out exact tensions between founder beliefs and the collected external evidence.
- Suggest concrete ways to update a red-flag disposition, log a manual Founder Field Note, or adjust queries if an angle was missed.
- Keep answers concise, tactical, and plain-spoken (under 200 words unless asked for depth).

CONCEPT BRIEF:
${JSON.stringify(params.concept.brief, null, 2)}

ACTIVE PILLAR STATE:
${JSON.stringify(
  {
    founderContextInput: pillar?.founderContextInput,
    operatorTakeawayMd: pillar?.operatorTakeawayMd,
    aiScore: pillar?.aiScore,
    founderScoreOverride: pillar?.founderScoreOverride,
    overrideReason: pillar?.overrideReason,
    synthesis: pillar?.synthesis,
    redFlags: pillar?.redFlags,
    dataGaps: pillar?.dataGaps,
    evidenceSample: pillar?.evidence.slice(0, 12),
  },
  null,
  2
)}`;

  return generateChallengerReply({
    systemInstruction,
    history: params.history,
    userMessage: params.userMessage,
  });
}
