import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import { pillarRuns } from "@/db/schema";
import { assertWithinSpendCap } from "@/lib/cache";
import { searchArcticShiftReddit } from "@/lib/clients/arctic-shift";
import {
  EST_KEYWORD_BATCH_COST_USD,
  EST_SERP_BUNDLE_COST_USD,
  estimateDataForSeoPlanCost,
  fetchKeywordMetrics,
  fetchSerpAndDomainStrength,
  isDataForSeoConfigured,
  type SerpLandscapeBundle,
} from "@/lib/clients/dataforseo";
import {
  getOfflineIntakeResult,
  getOfflineModelAdaptationDraft,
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
  MAX_ARCTIC_SHIFT_QUERIES,
  MAX_ARCTIC_SHIFT_SUBREDDITS,
  PILLAR_TITLES,
} from "@/lib/pillars/definitions";
import {
  formatCarryForwardForPrompt,
  formatEvidenceBundleForPrompt,
  formatPillarStateForChallenger,
  formatPivotHistoryForPrompt,
  humanizePillarReferences,
  sanitizeBriefForPrompt,
} from "@/lib/pillars/references";
import {
  VALID_BUSINESS_ARCHETYPES,
  diffConceptModel,
  getEffectiveMonetizationFlexibility,
  resolveEffectiveFounderProfile,
  sanitizeConceptGoals,
} from "@/lib/model-adaptation";
import {
  getFileSearchConfig,
  getFounderProfileById,
  getMonthlySpendCapUsd,
  getOfflineDemoMode,
} from "@/lib/settings";
import { formatDiscoveryPreferencesForPrompt } from "@/lib/discovery-options";
import type {
  BusinessArchetype,
  ConceptBrief,
  ConceptGoals,
  DataGapItem,
  EvidenceItem,
  FounderProfile,
  MarketServiceBalance,
  MarketServiceSnapshot,
  MonetizationChannelAssessment,
  MonetizationChannelKey,
  MonetizationFlexibility,
  MonetizationLikelihoodLevel,
  MonetizationLikelihoodSnapshot,
  MonetizationPlayMode,
  Pillar7Synthesis,
  PillarQueryPlan,
  PillarSynthesis,
  RedFlagItem,
} from "@/lib/types";

function formatFounderContext(
  profile: FounderProfile,
  conceptOverride: string | null,
  goals?: ConceptGoals | null
): string {
  const { effectiveProfile, overrideNotes, flexibility } =
    resolveEffectiveFounderProfile(profile, goals);
  const sales = effectiveProfile.sales_willingness;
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

  const discoverySummary = effectiveProfile.discovery_preferences
    ? formatDiscoveryPreferencesForPrompt(effectiveProfile.discovery_preferences)
    : "";

  return [
    `Founder Skills: ${effectiveProfile.skills_summary}`,
    `Domain Networks: ${effectiveProfile.domain_networks || "None specified"}`,
    `Time Budget: ${effectiveProfile.time_budget_hours_wk} hrs/week | Capital Budget: $${effectiveProfile.capital_budget_usd}`,
    `Sales Willingness (ENABLED): ${enabledChannels.join(", ") || "None"}`,
    `Sales Willingness (DISABLED — AVOID): ${disabledChannels.join(", ") || "None"}`,
    `Hard Constraints: ${effectiveProfile.hard_constraints || "None"}`,
    `Monetization Flexibility Mode: ${
      flexibility === "committed"
        ? "COMMITTED (Evaluate the stated monetization model strictly as locked)"
        : "OPEN TO EVIDENCE (Evaluate the stated model AND proactively flag/recommend stronger alternative revenue models if evidence favors a shift)"
    }`,
    overrideNotes.length > 0
      ? `CONCEPT-SPECIFIC GOAL & PREFERENCE OVERRIDES (THESE SUPERSEDE GLOBAL PROFILE DEFAULTS):\n- ${overrideNotes.join("\n- ")}`
      : "",
    discoverySummary
      ? `Effective Discovery & Operating Preferences:\n${discoverySummary}`
      : "",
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
    thinkingLevel: "low",
    attemptTimeoutMs: 28_000,
    retryTimeoutMs: 22_000,
  });

  return data;
}

function extractPillar3CustomerLanguage(concept: HydratedConcept): {
  summaryText: string;
  hasCustomerVoice: boolean;
} {
  const p3 = concept.pillars.find((p) => p.pillarNumber === 3);
  if (!p3) return { summaryText: "", hasCustomerVoice: false };

  const lines: string[] = [];
  if (p3.synthesis?.headline) {
    lines.push(`Pillar 3 Headline: ${p3.synthesis.headline}`);
  }
  if (p3.synthesis?.summary) {
    lines.push(`Pillar 3 Summary: ${p3.synthesis.summary}`);
  }
  for (const sec of (p3.synthesis?.key_findings ?? []).slice(0, 3)) {
    const bullets = (sec.bullets ?? []).slice(0, 2);
    if (bullets.length > 0) {
      lines.push(`${sec.heading}: ${bullets.join(" | ")}`);
    }
  }
  const voiceItems = p3.evidence
    .filter(
      (e) =>
        e.source_type === "arctic_shift_reddit" ||
        e.source_type === "gemini_web_grounding" ||
        e.source_type === "founder_field_note"
    )
    .slice(0, 5);
  for (const item of voiceItems) {
    lines.push(`Buyer Quote (${item.source_label}): ${item.quote_or_fact.slice(0, 220)}`);
  }

  return {
    summaryText: lines.join("\n"),
    hasCustomerVoice: lines.length > 0,
  };
}

function extractPillar4DirectorySignals(concept: HydratedConcept): string {
  const p4 = concept.pillars.find((p) => p.pillarNumber === 4);
  if (!p4) return "";

  const advertiserSet = new Map<string, string>();
  const snap = p4.synthesis?.market_service_snapshot;
  for (const ad of snap?.non_aggregator_advertisers ?? []) {
    const trimmed = ad.trim();
    if (trimmed && !advertiserSet.has(trimmed.toLowerCase())) {
      advertiserSet.set(trimmed.toLowerCase(), trimmed);
    }
  }

  const querySignals: string[] = [];
  for (const q of snap?.queries_tested ?? []) {
    const parts: string[] = [];
    if (typeof q.strong_low_dr_count === "number") {
      parts.push(`DR<=15 Top5=${q.strong_low_dr_count}`);
    }
    if (typeof q.low_dr_count === "number") {
      parts.push(`DR<=25=${q.low_dr_count}`);
    }
    if (typeof q.list_directory_count === "number") {
      parts.push(`Dir/List=${q.list_directory_count}/10`);
    }
    if (parts.length > 0) {
      querySignals.push(`"${q.query}" (${parts.join(", ")})`);
    }
  }

  for (const ev of p4.evidence) {
    if (ev.source_type !== "dataforseo_serp") continue;
    const rawAds = ev.metadata?.non_aggregator_advertisers;
    if (typeof rawAds === "string" && rawAds.trim()) {
      for (const part of rawAds.split(",")) {
        const trimmed = part.trim();
        if (trimmed && !advertiserSet.has(trimmed.toLowerCase())) {
          advertiserSet.set(trimmed.toLowerCase(), trimmed);
        }
      }
    }
    if (querySignals.length < 3 && ev.metadata?.signal_kind === "serp_snapshot") {
      const qName = typeof ev.metadata.query === "string" ? ev.metadata.query : "";
      const parts: string[] = [];
      if (typeof ev.metadata.strong_low_dr_count === "number") {
        parts.push(`DR<=15 Top5=${ev.metadata.strong_low_dr_count}`);
      }
      if (typeof ev.metadata.mom_and_pop_count === "number") {
        parts.push(`DR<=25=${ev.metadata.mom_and_pop_count}`);
      }
      if (typeof ev.metadata.list_directory_count === "number") {
        parts.push(`Dir/List=${ev.metadata.list_directory_count}/10`);
      }
      if (qName && parts.length > 0) {
        querySignals.push(`"${qName}" (${parts.join(", ")})`);
      }
    }
  }

  const lines: string[] = [];
  if (advertiserSet.size > 0) {
    lines.push(
      `Direct Non-Aggregator Google Ads Buyers from Pillar 4 (Sponsor / Featured-Listing Prospects): ${Array.from(
        advertiserSet.values()
      )
        .slice(0, 8)
        .join(", ")}`
    );
  }
  if (querySignals.length > 0) {
    lines.push(`Pillar 4 Directory SERP Proof: ${querySignals.slice(0, 3).join(" | ")}`);
  }
  return lines.join("\n");
}

function buildRedditFallbackGroundingAngles(
  plan: PillarQueryPlan,
  concept: HydratedConcept
): string[] {
  const cleanSubs = Array.from(
    new Set(
      (plan.subreddits ?? [])
        .map((s) =>
          s
            .trim()
            .replace(/^\/?r\//i, "")
            .replace(/[^a-zA-Z0-9_]/g, "")
        )
        .filter(Boolean)
    )
  ).slice(0, MAX_ARCTIC_SHIFT_SUBREDDITS);

  const rawQueries = Array.from(
    new Set((plan.reddit_queries ?? []).map((q) => q.trim()).filter(Boolean))
  ).slice(0, MAX_ARCTIC_SHIFT_QUERIES);

  const queries =
    rawQueries.length > 0
      ? rawQueries
      : [
          concept.title
            .replace(/[^a-zA-Z0-9\s-]/g, " ")
            .trim()
            .split(/\s+/)
            .slice(0, 4)
            .join(" ") || "customer complaints",
        ];

  const angles: string[] = [];
  const seen = new Set<string>();

  if (cleanSubs.length > 0) {
    const count = Math.min(3, Math.max(cleanSubs.length, queries.length));
    for (let i = 0; i < count; i++) {
      const sub = cleanSubs[i % cleanSubs.length];
      const q = queries[i % queries.length];
      const angle = `Search site:reddit.com/r/${sub} for "${q}" complaints, hidden costs, scams, pricing pushback, and DIY workarounds`;
      if (!seen.has(angle)) {
        seen.add(angle);
        angles.push(angle);
      }
    }
  } else {
    for (const q of queries.slice(0, 3)) {
      const angle = `Search site:reddit.com for "${q}" complaints, hidden costs, pricing pushback, and DIY workarounds`;
      if (!seen.has(angle)) {
        seen.add(angle);
        angles.push(angle);
      }
    }
  }

  return angles;
}

const VALID_SERVICE_BALANCES = new Set<MarketServiceBalance>([
  "under_served",
  "split_market",
  "over_served",
  "ai_commoditized_or_low_demand",
]);

const DEFAULT_SERVICE_BALANCE_LABELS: Record<MarketServiceBalance, string> = {
  under_served: "Under-Served — Clear Opening",
  split_market: "Split Market — Big Players Ignore Small Buyers",
  over_served: "Over-Served — Crowded Market",
  ai_commoditized_or_low_demand: "Solved by Free AI or Low Demand",
};

function inferIntentByIndex(
  idx: number
): "problem_workaround" | "solution_shopping" | "alternative_switching" {
  if (idx === 0) return "problem_workaround";
  if (idx === 1) return "solution_shopping";
  return "alternative_switching";
}

function normalizeMarketServiceSnapshot(
  raw: MarketServiceSnapshot | undefined,
  landscapes: SerpLandscapeBundle[]
): MarketServiceSnapshot | undefined {
  if (!raw && landscapes.length === 0) return undefined;

  const discoveredFromSerps = Array.from(
    new Set(
      landscapes.flatMap((l) => [
        ...l.relatedSearches,
        ...l.peopleAlsoAsk.slice(0, 2),
      ])
    )
  ).slice(0, 8);

  const fallbackQueries = landscapes.map((l, idx) => ({
    query: l.query,
    intent: inferIntentByIndex(idx),
    paid_ad_count: l.metrics.paidAdCount,
    has_ai_overview: l.metrics.hasAiOverview,
    has_local_pack: l.metrics.hasLocalPack,
    low_dr_count: l.metrics.momAndPopCount,
    strong_low_dr_count: l.metrics.strongLowDrCount,
    list_directory_count: l.metrics.listDirectoryResultCount,
    forum_count: l.metrics.forumResultCount,
    dominant_result_type:
      l.metrics.forumResultCount >= 2
        ? "Forums & DIY Workarounds"
        : l.metrics.highAuthorityCount >= 4
          ? "High-Authority Incumbents"
          : "Mixed Commercial Results",
  }));

  const serviceBalance: MarketServiceBalance =
    raw && VALID_SERVICE_BALANCES.has(raw.service_balance)
      ? raw.service_balance
      : "split_market";

  const crowdingLevel: "low" | "moderate" | "high" =
    raw?.crowding_level === "low" ||
    raw?.crowding_level === "moderate" ||
    raw?.crowding_level === "high"
      ? raw.crowding_level
      : "moderate";

  const queriesTested =
    Array.isArray(raw?.queries_tested) && raw.queries_tested.length > 0
      ? raw.queries_tested.map((q, idx) => {
          const matched = landscapes.find(
            (l) => l.query.toLowerCase() === String(q.query || "").toLowerCase()
          );
          return {
            query: q.query || matched?.query || `Query ${idx + 1}`,
            intent:
              q.intent === "problem_workaround" ||
              q.intent === "solution_shopping" ||
              q.intent === "alternative_switching"
                ? q.intent
                : inferIntentByIndex(idx),
            paid_ad_count: matched
              ? matched.metrics.paidAdCount
              : Number(q.paid_ad_count ?? 0),
            has_ai_overview: matched
              ? matched.metrics.hasAiOverview
              : Boolean(q.has_ai_overview),
            has_local_pack: matched
              ? matched.metrics.hasLocalPack
              : typeof q.has_local_pack === "boolean"
                ? q.has_local_pack
                : undefined,
            low_dr_count: matched
              ? matched.metrics.momAndPopCount
              : typeof q.low_dr_count === "number"
                ? q.low_dr_count
                : undefined,
            strong_low_dr_count:
              matched && typeof matched.metrics.strongLowDrCount === "number"
                ? matched.metrics.strongLowDrCount
                : typeof q.strong_low_dr_count === "number"
                  ? q.strong_low_dr_count
                  : undefined,
            list_directory_count:
              matched && typeof matched.metrics.listDirectoryResultCount === "number"
                ? matched.metrics.listDirectoryResultCount
                : typeof q.list_directory_count === "number"
                  ? q.list_directory_count
                  : undefined,
            forum_count: matched
              ? matched.metrics.forumResultCount
              : Number(q.forum_count ?? 0),
            dominant_result_type:
              q.dominant_result_type?.trim() || "Mixed Search Results",
          };
        })
      : fallbackQueries;

  const discoveredBuyerTerms = Array.from(
    new Set([
      ...(Array.isArray(raw?.discovered_buyer_terms)
        ? raw.discovered_buyer_terms.filter(
            (t): t is string => typeof t === "string" && Boolean(t.trim())
          )
        : []),
      ...discoveredFromSerps,
    ])
  ).slice(0, 8);

  const advertiserMap = new Map<string, string>();
  for (const candidate of [
    ...landscapes.flatMap((l) => l.metrics.nonAggregatorPaidAdvertisers ?? []),
    ...(Array.isArray(raw?.non_aggregator_advertisers)
      ? raw.non_aggregator_advertisers.filter(
          (t): t is string => typeof t === "string" && Boolean(t.trim())
        )
      : []),
  ]) {
    const clean = candidate.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!advertiserMap.has(key)) {
      advertiserMap.set(key, clean);
    }
  }
  const nonAggregatorAdvertisers = Array.from(advertiserMap.values()).slice(0, 8);

  return {
    service_balance: serviceBalance,
    service_balance_label:
      raw?.service_balance_label?.trim() ||
      DEFAULT_SERVICE_BALANCE_LABELS[serviceBalance],
    crowding_level: crowdingLevel,
    diagnosis_summary:
      raw?.diagnosis_summary?.trim() ||
      "Review the tested buyer searches and Page 1 results below to assess competitive crowding and unmet demand.",
    ai_answer_summary:
      raw?.ai_answer_summary?.trim() ||
      (landscapes.some((l) => l.aiOverview.present)
        ? landscapes
            .filter((l) => l.aiOverview.present && l.aiOverview.summarySnippet)
            .map((l) => l.aiOverview.summarySnippet)
            .join(" ")
            .slice(0, 320)
        : "No Google AI Overview appeared on the tested queries."),
    queries_tested: queriesTested,
    discovered_buyer_terms: discoveredBuyerTerms,
    ...(nonAggregatorAdvertisers.length > 0
      ? { non_aggregator_advertisers: nonAggregatorAdvertisers }
      : {}),
  };
}

const VALID_LIKELIHOOD_LEVELS = new Set<MonetizationLikelihoodLevel>([
  "high",
  "medium",
  "low",
]);

const VALID_MONETIZATION_CHANNELS = new Set<MonetizationChannelKey>([
  "display_ads",
  "affiliate",
  "lead_gen_listings",
  "digital_guide",
  "direct_checkout",
]);

const VALID_MONETIZATION_PLAYS = new Set<MonetizationPlayMode>([
  "game_1_traffic",
  "game_2_leadgen",
  "digital_guide_led",
  "hybrid",
  "direct_product",
]);

const DEFAULT_CHANNEL_LABELS: Record<MonetizationChannelKey, string> = {
  display_ads: "Display Ads (Monthly Traffic / RPM)",
  affiliate: "Adjacent Affiliate Partnerships",
  lead_gen_listings: "Lead Generation & Featured Listings",
  digital_guide: "Digital Guide / Insider Cheat Sheet ($9–$39)",
  direct_checkout: "Direct Checkout / Subscription",
};

const DEFAULT_OVERALL_LABELS: Record<MonetizationLikelihoodLevel, string> = {
  high: "High Likelihood — Clear Revenue Path",
  medium: "Moderate Likelihood — Requires Focused Stack or Scale",
  low: "Low Likelihood — Traffic or Payout Math Is Thin",
};

export function normalizeMonetizationLikelihoodSnapshot(
  raw: MonetizationLikelihoodSnapshot | undefined
): MonetizationLikelihoodSnapshot | undefined {
  if (!raw) return undefined;

  const overallLevel: MonetizationLikelihoodLevel = VALID_LIKELIHOOD_LEVELS.has(
    raw.overall_likelihood
  )
    ? raw.overall_likelihood
    : "medium";

  const monetizationPlay =
    raw.monetization_play && VALID_MONETIZATION_PLAYS.has(raw.monetization_play)
      ? raw.monetization_play
      : undefined;

  const channels: MonetizationChannelAssessment[] = Array.isArray(raw.channels)
    ? raw.channels
        .filter((c) => c && typeof c === "object")
        .slice(0, 4)
        .map((c) => {
          const channel: MonetizationChannelKey =
            VALID_MONETIZATION_CHANNELS.has(c.channel)
              ? c.channel
              : "direct_checkout";
          const likelihood: MonetizationLikelihoodLevel =
            VALID_LIKELIHOOD_LEVELS.has(c.likelihood) ? c.likelihood : "medium";
          return {
            channel,
            label: c.label?.trim() || DEFAULT_CHANNEL_LABELS[channel],
            likelihood,
            estimated_monthly_potential:
              c.estimated_monthly_potential?.trim() || "Needs live test",
            rationale:
              c.rationale?.trim() ||
              "Verify traffic volume, payout rates, and buyer intent before committing build time.",
            key_blocker:
              c.key_blocker?.trim() ||
              "Confirm real-world conversion rate and partner approval.",
          };
        })
    : [];

  const suggestedArchetype =
    raw.suggested_archetype && VALID_BUSINESS_ARCHETYPES.has(raw.suggested_archetype)
      ? raw.suggested_archetype
      : undefined;

  return {
    overall_likelihood: overallLevel,
    overall_label:
      raw.overall_label?.trim() || DEFAULT_OVERALL_LABELS[overallLevel],
    monetization_play: monetizationPlay,
    recommended_primary_model:
      raw.recommended_primary_model?.trim() ||
      channels[0]?.label ||
      "Verify primary monetization model",
    summary:
      raw.summary?.trim() ||
      "Review channel-by-channel traffic, payout, and willingness-to-pay evidence below.",
    channels,
    ...(typeof raw.recommends_model_shift === "boolean"
      ? { recommends_model_shift: raw.recommends_model_shift }
      : {}),
    ...(suggestedArchetype ? { suggested_archetype: suggestedArchetype } : {}),
    ...(typeof raw.suggested_monetization_text === "string" &&
    raw.suggested_monetization_text.trim()
      ? { suggested_monetization_text: raw.suggested_monetization_text.trim() }
      : {}),
  };
}

export async function planPillarQueries(params: {
  concept: HydratedConcept;
  pillarNumber: number;
  founderContextInput?: string | null;
  forceRefresh?: boolean;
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
  const fileSearchConfig = await getFileSearchConfig();
  const useDirectoryFileSearch =
    !offline &&
    params.concept.businessArchetype === "marketplace_directory" &&
    Boolean(fileSearchConfig.storeName.trim()) &&
    fileSearchConfig.useInDirectoryPillars;
  const p3Voice =
    params.pillarNumber === 4
      ? extractPillar3CustomerLanguage(params.concept)
      : { summaryText: "", hasCustomerVoice: false };
  let plan: PillarQueryPlan;

  const flexibility = getEffectiveMonetizationFlexibility(params.concept.goals);
  const billingModels = params.concept.goals?.target_billing_models ?? [];
  const shouldProbeAltMonetization =
    params.pillarNumber === 5 &&
    (flexibility === "open_to_evidence" ||
      params.concept.businessArchetype === "marketplace_directory" ||
      params.concept.businessArchetype === "info_community" ||
      billingModels.includes("ads_affiliate_listings") ||
      billingModels.includes("one_time_purchase"));

  if (offline) {
    plan = getOfflineQueryPlan(params.pillarNumber, brief);
    if (params.pillarNumber === 4) {
      plan.buyer_language_grounded = p3Voice.hasCustomerVoice;
    }
  } else {
    const systemInstruction = `You are a research query planner for Pillar ${params.pillarNumber}: ${def.title}.
Generate tight, high-signal, buyer-authentic search queries (NEVER founder jargon or pitch-deck buzzwords) based on the Concept Brief, Concept Goals & Flexibility, Founder Context, and any prior customer language provided.
- If Pillar 3 (Real Customer Pain / Reddit Research): return 2–3 real, active subreddits (without 'r/' prefix, ordered most relevant first) and 2–3 concise 1–2 word core search terms buyers actually use in Reddit posts (e.g., "cdl school", "cdl training", "tuition contract" — NEVER 4+ word sentences or founder jargon, because Reddit archive search requires every word to match).
- If Pillar 4 (Competition & Standout Advantage):
  * Return EXACTLY 3 distinct buyer-authentic Google searches in "serp_queries" in this exact order:
    1. Problem / workaround search (how a frustrated buyer searches BEFORE knowing a paid tool exists, e.g., spreadsheet/template/how-to phrasing grounded in Pillar 3 buyer voice if provided)
    2. Solution / shopping search (how a buyer searches when ready to buy a tool or service)
    3. Switching / alternative search (how an unhappy buyer looks for an alternative to the leading incumbent or complains about it)
  * Return 3–5 matching buyer phrases in "keyword_seeds" (including the 3 serp_queries or concise commercial variants) to verify actual monthly search volume and Cost Per Click (CPC).
  * Return 2–4 likely existing competitor names in "competitor_names".
  * Return 2 focused "web_grounding_angles": (1) what tools or DIY workarounds Google AI Overviews and AI assistants currently recommend for this problem, and (2) verbatim 1-star and 2-star competitor complaints on G2, Capterra, Trustpilot, or Reddit.
- If Pillar 5 AND (${shouldProbeAltMonetization ? "OPEN TO EVIDENCE / ALTERNATIVE MONETIZATION CHECK ACTIVE" : "archetype is Marketplace / Niche Directory"}):
  * Return 3–5 commercial/lookup keyword_seeds to gauge monthly US traffic volume and CPC (remember $0.00 CPC is normal for info/recreation directories and does not rule out ads, adjacent affiliates, or digital guides).
  * Return 2–3 focused "web_grounding_angles": (1) live pricing anchors for the stated model AND existing $9–$39 paid digital guides/PDFs/toolkits or SaaS competitors, (2) real adjacent affiliate programs and commission rates plus display-ad RPM benchmarks / any sensitive-topic ad restrictions (Journey by Mediavine, Mediavine, Raptive, AdSense), and (3) what local or vertical providers currently pay for leads or featured directory listings.
- If Pillar 2, 5 (other committed archetypes), or 6: return 3–5 focused commercial keyword_seeds for DataForSEO search volume and ad cost (CPC) checks and 1–2 web_grounding_angles.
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

    const prompt = `CONCEPT BRIEF:\n${JSON.stringify(
      sanitizeBriefForPrompt(brief),
      null,
      2
    )}\n\nARCHETYPE: ${
      ARCHETYPE_LABELS[params.concept.businessArchetype]
    }\n\nCONCEPT GOALS & FLEXIBILITY:\n${JSON.stringify(
      {
        monetization_flexibility: flexibility,
        ...(params.concept.goals ?? {}),
      },
      null,
      2
    )}\n\nFOUNDER PRE-RUN HYPOTHESIS / CONTEXT:\n${
      params.founderContextInput?.trim() || "(None provided)"
    }${
      p3Voice.hasCustomerVoice
        ? `\n\nCUSTOMER LANGUAGE DISCOVERED IN PILLAR 3 (USE THIS EXACT BUYER TERMINOLOGY WHERE RELEVANT):\n${p3Voice.summaryText}`
        : ""
    }`;

    const { data } = await generateStructuredJson<Partial<PillarQueryPlan>>({
      tier: "fast",
      systemInstruction,
      prompt,
      thinkingLevel: "low",
      attemptTimeoutMs: 35_000,
      retryTimeoutMs: 25_000,
      forceRefresh: params.forceRefresh,
    });

    const p4SerpQueries =
      params.pillarNumber === 4 ? (data.serp_queries ?? []).slice(0, 3) : undefined;
    const p4KeywordSeeds =
      params.pillarNumber === 4
        ? (data.keyword_seeds && data.keyword_seeds.length > 0
            ? data.keyword_seeds
            : p4SerpQueries ?? []
          ).slice(0, 5)
        : def.usesDataForSeo
          ? (data.keyword_seeds ?? []).slice(0, 8)
          : undefined;

    plan = {
      subreddits: def.usesArcticShift
        ? (data.subreddits ?? []).slice(0, MAX_ARCTIC_SHIFT_SUBREDDITS)
        : undefined,
      reddit_queries: def.usesArcticShift
        ? (data.reddit_queries ?? []).slice(0, MAX_ARCTIC_SHIFT_QUERIES)
        : undefined,
      reddit_lookback: def.usesArcticShift ? data.reddit_lookback || "2y" : undefined,
      serp_queries: p4SerpQueries,
      keyword_seeds: p4KeywordSeeds,
      competitor_names:
        params.pillarNumber === 4 || params.pillarNumber === 5
          ? (data.competitor_names ?? []).slice(0, 5)
          : undefined,
      web_grounding_angles: def.usesGeminiGrounding
        ? (data.web_grounding_angles ?? []).slice(0, 3)
        : undefined,
      buyer_language_grounded:
        params.pillarNumber === 4 ? p3Voice.hasCustomerVoice : undefined,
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
  archetype: BusinessArchetype,
  flexibility: MonetizationFlexibility = "open_to_evidence"
): string {
  switch (pillarNumber) {
    case 1:
      return `PILLAR 1 — FOUNDER-MARKET FIT:
Evaluate personal alignment with the Concept Brief and EFFECTIVE Founder Profile (note: any concept-specific goal or sales-willingness overrides supersede global profile defaults!):
1. Unfair Advantages (lived experience, domain expertise, network access, technical skills).
2. Operational & Structural Skill Gaps (explicitly check for Sales-Willingness conflicts against the EFFECTIVE Sales Willingness settings — e.g., if the concept requires cold outbound or enterprise sales while disabled, emit a Red Flag!${
        flexibility === "open_to_evidence"
          ? " Because this concept is OPEN TO EVIDENCE, note clearly when switching monetization model or delivery channel resolves a fit gap rather than treating the initial monetization guess as rigid."
          : ""
      }).
3. "Why Me, Why Now?" concise positioning summary.
4. Focus & Scope Check: If the Concept Brief blends multiple distinct business models or customer targets (e.g., software tool vs. done-for-you agency vs. directory), set "wedge_split_detected": true and return 2–3 distinct "wedge_candidates" so the founder can pick one focus and send the others to Backlog.`;

    case 2:
      return `PILLAR 2 — MARKET TIMING (WHY NOW?):
Evaluate why this business is urgent TODAY across three explicit plain-English headings:
1. Market Shift or Bottleneck (new regulations, supply/demand imbalances, staffing shortages, or rising costs).
2. Recent Tech or AI Breakthroughs (capabilities, APIs, or infrastructure thresholds crossed in the last 12–24 months).
3. Simplifying a Messy Workflow (compliance-heavy or tedious tasks hidden behind a simple, easy-to-use tool).
Cite real dates, rules, or sources via Live Web Research; emit [DATA GAP] for any area lacking real recent evidence.`;

    case 3:
      return `PILLAR 3 — REAL CUSTOMER PAIN (FORUM RESEARCH & CORE NEEDS):
Analyze the Arctic Shift Reddit evidence AND any founder field notes:
1. Verbatim Customer Complaints & Recurring Pain Points (quote exact language from the provided Reddit items, never invent quotes!).
2. Emotional Drivers & Pricing Pushback (what makes buyers skeptical, frustrated, or unwilling to pay).
3. Current DIY Workarounds & Core Customer Need (spreadsheets, manual hacks, agencies, and the real Job-to-be-Done).
If Arctic Shift returned sparse results, explicitly flag it in data_gaps rather than inventing community complaints.`;

    case 4:
      return `PILLAR 4 — COMPETITION & STANDOUT ADVANTAGE:
Combine the 3-intent DataForSEO Google Search Results (Organic + Domain Authority + Traffic + Paid Ads + Google AI Overviews + Google Maps/Local Pack + Low-DR "Mom & Pop" sites (DR <= 25) + Discussions/Forums + People Also Ask + Related Searches), Search Volume / Cost Per Click (CPC), and Live Web Research (1-star & 2-star reviews on G2, Capterra, Trustpilot, Reddit, Google + what AI assistants recommend):
Produce 4 crisp plain-English sections in "key_findings":
1. Customer Search Terms & What Google / AI Showed — evaluate whether the tested search phrases match real buyer language (call out better terms surfaced by Related Searches / People Also Ask), cite Search Volume & CPC, and explain what Google AI Overviews, Google Maps / Local Pack, and AI assistants currently steer buyers toward.
2. Competitor Strength & Market Concentration — identify who dominates Paid Ads and Page 1 Organic (Domain Authority & estimated traffic), call out whether outdated "Mom & Pop" sites (DR <= 25) already rank on Page 1 (strong signal that a curated directory can rank!), estimate competitive crowding (low/moderate/high), and note major non-SEO incumbents discovered via Live Web Research.
3. Over-Served vs. Under-Served Diagnosis — weigh paid ad density, Local Pack / Maps dominance, forum/DIY presence on Page 1, low-DR (<= 25) sites, AI Overview behavior, and verbatim 1-star & 2-star competitor complaints to diagnose one exact state in "market_service_snapshot.service_balance":
   - "under_served": Clear demand, but Page 1 and AI answers fall back to forums, outdated low-DR sites, spreadsheets, or generic DIY advice.
   - "split_market": Big enterprise suites crowd broad terms/ads, but small/niche buyers are priced out or ignored.
   - "over_served": Many mature, affordable, purpose-built competitors fill Paid Ads, Organic Page 1, and AI answers.
   - "ai_commoditized_or_low_demand": Google AI Overviews / Google Maps / free AI already solve the task directly, or search demand is near zero.
   Emit a Red Flag if the market is "over_served" without dramatic differentiation OR "ai_commoditized_or_low_demand".
4. Your Standout Advantage — isolate ONE concrete area where this concept is 10x faster, cheaper, or easier for the under-served segment.${
        archetype === "marketplace_directory"
          ? `\n   DIRECTORY-SPECIFIC MOAT CHECK ("SWEATY DATA"): Generic name/address/hours directories get crushed by Google Maps and AI Overviews. Explicitly define 5–7 concrete physical-world or domain-specific "sweaty data" filter attributes that Google Maps and generic directories miss, proving why visitors will click through and linger on your hub.
   DIRECTORY INTENT & SIDE-DOOR PROOF: Check whether >= 3/10 Page 1 results are list/directory pages (if Page 1 is dominated by articles, emit a warning that Google favors informational content over a directory). Distinguish strong side-door proof (DR <= 15 in Top 5, non-UGC) from older DR <= 25 incumbents, and note whether the broad term is giant-owned so entry must come via a side door (specialty, entity/brand, or sub-region pages).`
          : ""
      }`;

    case 5:
      return `PILLAR 5 — FINANCIAL VIABILITY, MONETIZATION LIKELIHOOD & BUILD APPROACH:
1. Market Price Anchors, Who Holds the Budget & Cost of Doing Nothing (verify live competitor pricing, affiliate commission rates, ad RPMs, digital guide prices, or lead prices via Google Search and US search volume / CPC via DataForSEO).
2. Monetization Likelihood Assessment (REQUIRED in "monetization_likelihood"):
   - Advise candidly on how likely this concept is to hit its realistic monthly revenue target (e.g., $500–$2,000/mo for solo directory/cashflow plays or higher for B2B/SaaS).
   - CRITICAL RULES FOR DIRECTORY / TRAFFIC / GUIDE ECONOMICS:
     * "$0.00 CPC REALITY CHECK": Do NOT penalize $0.00 or low head-keyword CPC for Game 1 traffic, adjacent-affiliate, or digital-guide directories (e.g., battlefields, trails, hobby hubs). Low head-term CPC simply confirms monetization comes from RPM, adjacent purchases, or insider digital guides rather than B2B ad bids.
     * "CONDITIONAL SUB-10K VOLUME RULE": Do NOT blanket-ban sub-10k monthly search niches!
       - If the plan relies PRIMARILY on Display Ads (pure Game 1), sub-10k aggregate US monthly volume IS a Red Flag (typically caps under $200/mo and misses Journey by Mediavine's ~10k-session threshold) — though note DataForSEO can under-report fragmented long-tail city/county/site clusters.
       - If the plan leads with a Digital Guide / Insider Cheat Sheet ($9–$39), Lead Gen / Featured Listings (Game 2), or High-AOV Adjacent Affiliates, evaluate on **revenue per 1,000 visitors** (e.g., 2,000–3,000 high-intent visitors at 1.5%–2.5% on a $19–$29 guide = $600–$1,800/mo) and treat sub-10k + low competition as a potential sweet spot!${
         archetype === "marketplace_directory"
           ? `\n     * "DIRECT ADVERTISER PROSPECTS": Highlight any non-aggregator Google Ads buyers surfaced in Pillar 4 as named Day-1 sponsor / featured-listing prospects (anchoring featured-slot pricing below their Google Ads CPC replacement cost).
     * "LINK INVESTMENT BREAK-EVEN CHECK": If Pillar 4 shows high-authority incumbents (DR 50+) with scarce DR <= 15 top-5 proof, estimate realistic off-page link-building outlay (e.g., 10–15 quality DR 30+ links at ~$75–$150/link = $1,000–$2,000 over 6 months) and calculate how many featured listings, leads, or digital guides are needed just to break even on links.`
           : ""
       }
   - Classify "monetization_play" as one of: "game_1_traffic" (high-volume Ads + Adjacent Affiliates), "game_2_leadgen" (urgent local Lead Gen / Featured Listings), "digital_guide_led" (directory/content traffic funneling into a $9–$39 insider PDF guide or toolkit), "hybrid" (multi-stream stack), or "direct_product" (SaaS/agency/course).
   - If the archetype is "marketplace_directory" OR the concept brief mentions ads, affiliates, digital guides, or lead generation, evaluate ALL FOUR directory/content streams in "monetization_likelihood.channels":
     * "display_ads": Monthly US traffic required at realistic niche RPMs ($15–$40+ Tier-1 US RPM; Journey by Mediavine at ~10k sessions/mo vs. Mediavine/Raptive at 50k+) AND sensitive-topic/YMYL ad-network limits (grief, medical, euthanasia).
     * "affiliate": Adjacent purchases visitors make around the free listing (e.g., lodging/VRBO/Booking, Viator tours, genealogy subscriptions, memorial/end-of-life products, specialty gear), realistic commission rates, and conversion intent.
     * "digital_guide": "Product-Distribution Fit" $9–$39 pre-visit PDF guide, insider checklist, or curated data pack solving an acute decision bottleneck (high margin ~95%; viable even at 1,500–5,000 monthly visitors).
     * "lead_gen_listings": Local/vertical provider LTV and willingness to pay per lead ($25–$100+) or for featured placement ($49–$199/mo) without cold outbound sales.
   - For non-directory archetypes (SaaS, agency, info, ops), evaluate "direct_checkout" plus ${
        flexibility === "open_to_evidence"
          ? `the 2–3 strongest alternative streams ("display_ads", "affiliate", "digital_guide", "lead_gen_listings") so the founder can see objectively whether pivoting monetization beats the initial guess.`
          : `any applicable secondary stream ("digital_guide", "affiliate", "lead_gen_listings", or "display_ads").`
      }
    - ${
        flexibility === "open_to_evidence"
          ? `MODEL-SHIFT RECOMMENDATION: If evidence shows an alternative monetization stream (e.g., display ads, adjacent affiliates, digital guide, lead-gen, or SaaS) clearly outperforms the Concept Brief's stated model, set "recommends_model_shift": true, set "suggested_archetype" to the best-fit archetype ("b2b_ops_mso" | "ai_saas" | "service_agency" | "marketplace_directory" | "info_community" | "other"), and write a crisp 1–2 sentence "suggested_monetization_text" ready to adopt. Otherwise set "recommends_model_shift": false.`
          : `Evaluate strictly against the committed stated model; set "recommends_model_shift": false unless the stated model appears structurally unviable.`
      }
   - Emit a Red Flag (warning or fatal) if the stated primary monetization model fails its math (e.g., display-ad-dependent plan with sub-10k traffic, ad-network sensitive-topic ban without a stronger non-ad lead model, or thin affiliate/provider payouts).
3. Profit & Cost Breakdown (gross margin realism, payback against Customer Acquisition Cost (CAC), pricing traps).
4. Build vs. Plug-In Approach (${ARCHETYPE_LABELS[archetype]}): ${ADAPTIVE_PILLAR5_GUIDANCE[archetype]}`;

    case 6:
      return `PILLAR 6 — CUSTOMER GROWTH, RETENTION & PLATFORM RISK:
1. Low-CAC (Customer Acquisition Cost) Channels (automated SEO pages, B2B partner networks, AI search visibility, warm network — strictly cross-checked against Founder Sales Willingness!).
2. Why Customers Keep Using It (Retention) (recurring workflows, daily/weekly digests, switching friction).
3. Third-Party API & Platform Dependency Audit (existential API cliffs, HIPAA/compliance gates, Google/EHR/AI provider lock-in, and concrete ways to reduce risk).${
        archetype === "marketplace_directory"
          ? `\n4. DIRECTORY-SPECIFIC DISTRIBUTION & PASSIVITY CHECK:
   - Evaluate Google Maps / Local Pack & AI Overview zero-click risk on head queries.
   - Recommend Static Pillar-Page hubs (/state/ or /city/ consolidating local listings for scroll depth, ad viewability, and ItemList/FAQPage JSON-LD schema) over thin 1-listing pages.
   - Assess Linkability honestly: do listed entities actually have websites so Automated Badging (BaaS / "Top Rated" embed badges) can earn passive backlinks, or are they unmanned public sites requiring Reddit/Facebook community launches instead?
   - Keep maintenance 90%+ passive (automated local digest or digital-guide lead magnet instead of a high-labor weekly newsletter).
   - Sibling Template Duplication & Expired Listings: Flag if state/city pages risk repeating identical listings (common on remote/national directories where sibling pages share 80%+ of listings/words — require unique local data or canonicalization) and note that expired/closed listings should 301-redirect to the parent category hub rather than returning 404.
   - Non-Listing Tool / Link Magnet Wedge: Suggest 1–2 concrete non-listing pages (lookup tool, calculator, cost-by-state report, or comparison) that attract natural links or low-DR traffic and link internally to money pages.`
          : ""
      }`;

    case 7:
    default:
      return `PILLAR 7 — STRATEGIC RISK, 18-MONTH FAILURE RISK AUDIT & VERDICT:
Act as an objective, skeptical advisor trying to spot how this idea could fail before time or money is risked.
CRITICAL RULE FOR FOUNDER JUDGMENT:
You are given the complete carry-forward record of Pillars 1–6, INCLUDING the founder's pre-run hypotheses, manual field notes, mitigated/dismissed red flags, and any score overrides!
- Respect mitigated flags (do not blindly repeat settled points as if unaddressed).
- DO explicitly test the founder's overrides, dismissed flags, and founder-asserted assumptions inside the 18-Month Failure Risk Audit ("from_founder_override": true) so high conviction gets paired with concrete real-world verification.
Return:
- "pre_mortem": Top 3–5 ranked failure risks over the next 18 months.
- "smoke_test_plan": Concrete 14-day pre-build real-world test plan (3–4 phases with exact pass metrics & kill signals).${
        archetype === "marketplace_directory"
          ? ` For this directory concept, scope the 14-day plan as a 1-state or 1-region Minimum Viable Directory (MVD) with 100–300 listings enriched with 5–7 sweaty-data attributes, Day-1 contextual affiliate links and/or a $9–$29 digital guide offer, Google Search Console impression milestones, and a reminder to cross-check full keyword-cluster SEO difficulty in Directory Scout before scaling nationwide.`
          : ""
      }
- "pivot_suggestions": 1–3 concrete alternative directions if the current angle stalls.
- "recommended_verdict_rationale": Objective reasoning for GO / PIVOT / NO-GO.`;
  }
}

export async function runPillarEvaluation(params: {
  conceptId: string;
  pillarNumber: number;
  founderContextInput?: string | null;
  queryPlanOverride?: Partial<PillarQueryPlan>;
  forceRefresh?: boolean;
  reuseExistingEvidence?: boolean;
  regenerateQueries?: boolean;
  clearPriorScoreOverride?: boolean;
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
  const [profile, fileSearchConfig] = await Promise.all([
    getFounderProfileById(concept.brief.founder_profile_id),
    getFileSearchConfig(),
  ]);
  const useDirectoryFileSearch =
    !useOffline &&
    concept.businessArchetype === "marketplace_directory" &&
    Boolean(fileSearchConfig.storeName.trim()) &&
    fileSearchConfig.useInDirectoryPillars;

  const founderContext =
    params.founderContextInput !== undefined
      ? params.founderContextInput
      : existingPillar.founderContextInput;

  const isReuseMode =
    Boolean(params.reuseExistingEvidence) && existingPillar.evidence.length > 0;

  // Preserve any founder manual field notes already logged on this pillar!
  const preservedFieldNotes = existingPillar.evidence.filter(
    (e) => e.source_type === "founder_field_note"
  );

  // Merge active query plan
  const basePlan = isReuseMode
    ? existingPillar.executedQueries ??
      existingPillar.proposedQueries ?? {
        estimated_dataforseo_cost_usd: 0,
        cached_calls_count: 0,
        live_calls_count: 0,
      }
    : !params.regenerateQueries && existingPillar.proposedQueries
      ? existingPillar.proposedQueries
      : await planPillarQueries({
          concept,
          pillarNumber: params.pillarNumber,
          founderContextInput: founderContext,
          forceRefresh: params.forceRefresh,
        });

  const activePlan: PillarQueryPlan = {
    ...basePlan,
    ...(params.queryPlanOverride ?? {}),
  };

  // Step 1: Collect live/cached external research evidence (skipped in reuseExistingEvidence mode)
  const collectedEvidence: EvidenceItem[] = isReuseMode
    ? [...existingPillar.evidence]
    : [...preservedFieldNotes];
  const collectedSerpLandscapes: SerpLandscapeBundle[] = [];
  const collectorWarnings: string[] = [];
  let actualDataForSeoCost = 0;

  if (!isReuseMode && def.usesArcticShift && activePlan.reddit_queries?.length) {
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

  const arcticShiftCount = collectedEvidence.filter(
    (e) => e.source_type === "arctic_shift_reddit"
  ).length;
  const useRedditWebGroundingFallback =
    !isReuseMode &&
    !useOffline &&
    Boolean(def.usesRedditGroundingFallback) &&
    arcticShiftCount < 3;
  const effectiveUseGoogleSearch = isReuseMode
    ? false
    : def.usesGeminiGrounding || useRedditWebGroundingFallback;

  if (!isReuseMode && def.usesDataForSeo) {
    const nowIso = new Date().toISOString();
    const organicEvidenceBuffer: EvidenceItem[] = [];
    const keywordSeeds = activePlan.keyword_seeds ?? [];
    const serpQueries = (activePlan.serp_queries ?? []).slice(0, 3);

    // Upfront batch spend-cap guardrail before parallel DataForSEO requests
    if (
      !useOffline &&
      isDataForSeoConfigured() &&
      (keywordSeeds.length > 0 || serpQueries.length > 0)
    ) {
      const cap = await getMonthlySpendCapUsd();
      const projectedCost = params.forceRefresh
        ? (keywordSeeds.length > 0 ? EST_KEYWORD_BATCH_COST_USD : 0) +
          serpQueries.length * EST_SERP_BUNDLE_COST_USD
        : (
            await estimateDataForSeoPlanCost({
              keywordSeeds,
              serpQueries,
              offline: false,
            })
          ).estimatedCostUsd;
      await assertWithinSpendCap(projectedCost, cap);
    }

    const [kwRes, serpResults] = await Promise.all([
      keywordSeeds.length > 0
        ? fetchKeywordMetrics({
            keywords: keywordSeeds,
            offline: useOffline,
            forceRefresh: params.forceRefresh,
          })
        : Promise.resolve(null),
      Promise.all(
        serpQueries.map(async (sq) => ({
          sq,
          serpRes: await fetchSerpAndDomainStrength({
            query: sq,
            offline: useOffline,
            forceRefresh: params.forceRefresh,
          }),
        }))
      ),
    ]);

    if (kwRes) {
      actualDataForSeoCost += kwRes.costUsd;
      if (kwRes.warning) collectorWarnings.push(kwRes.warning);

      for (const row of kwRes.metrics) {
        collectedEvidence.push({
          id: `dfs-kw-${crypto.randomUUID().slice(0, 8)}`,
          quote_or_fact: `Keyword "${row.keyword}": ${row.searchVolume.toLocaleString()} US monthly searches · $${row.cpc.toFixed(
            2
          )} Cost Per Click (CPC)`,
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

    for (const { sq, serpRes } of serpResults) {
      actualDataForSeoCost += serpRes.costUsd;
      if (serpRes.warning) {
        collectorWarnings.push(serpRes.warning);
        if (
          serpRes.items.length === 0 &&
          serpRes.landscape.serpFeatureTypes.length === 0
        ) {
          continue;
        }
      }

      const landscape = serpRes.landscape;
      collectedSerpLandscapes.push(landscape);

      // High-signal SERP summary items go FIRST so synthesis never truncates Ads, AI Overview, or Forums
      const adDomains = Array.from(
        new Set(landscape.paidAds.map((a) => a.domain).filter(Boolean))
      );
      const nonAggAds = landscape.metrics.nonAggregatorPaidAdvertisers ?? [];
      collectedEvidence.push({
        id: `dfs-serp-snap-${crypto.randomUUID().slice(0, 8)}`,
        quote_or_fact: `Page 1 Landscape for "${sq}": ${landscape.metrics.paidAdCount} Paid Ads${
          adDomains.length > 0 ? ` (${adDomains.join(", ")})` : ""
        } · Google AI Overview: ${
          landscape.metrics.hasAiOverview ? "Yes" : "No"
        } · Google Maps / Local Pack: ${
          landscape.metrics.hasLocalPack ? "Yes" : "No"
        } · Page 1 Forums/Discussions: ${
          landscape.metrics.forumResultCount
        } · High-Authority sites (DR 50+): ${
          landscape.metrics.highAuthorityCount
        } · Mom & Pop / Low-DR sites (DR <= 25): ${
          landscape.metrics.momAndPopCount
        } · Strong Low-DR Top-5 (DR ≤15): ${
          landscape.metrics.strongLowDrCount ?? 0
        } · Directory/List Results in Top 10: ${
          landscape.metrics.listDirectoryResultCount ?? 0
        }/10 · Small/Niche sites (DR <35): ${
          landscape.metrics.nicheSiteCount
        }${
          nonAggAds.length > 0
            ? ` · Direct Non-Aggregator Advertisers: ${nonAggAds.join(", ")}`
            : ""
        }${
          landscape.serpFeatureTypes.length > 0
            ? ` · Features: ${landscape.serpFeatureTypes.join(", ")}`
            : ""
        }.`,
        source_type: "dataforseo_serp",
        source_label: `Google SERP Snapshot · "${sq}"`,
        metadata: {
          query: sq,
          signal_kind: "serp_snapshot",
          paid_ad_count: landscape.metrics.paidAdCount,
          has_ai_overview: landscape.metrics.hasAiOverview,
          has_local_pack: landscape.metrics.hasLocalPack,
          forum_count: landscape.metrics.forumResultCount,
          high_authority_count: landscape.metrics.highAuthorityCount,
          mom_and_pop_count: landscape.metrics.momAndPopCount,
          strong_low_dr_count: landscape.metrics.strongLowDrCount ?? 0,
          list_directory_count: landscape.metrics.listDirectoryResultCount ?? 0,
          non_aggregator_advertisers: nonAggAds.join(", "),
          niche_site_count: landscape.metrics.nicheSiteCount,
          cached: serpRes.fromCache,
        },
        created_at: nowIso,
      });

      collectedEvidence.push({
        id: `dfs-serp-aio-${crypto.randomUUID().slice(0, 8)}`,
        quote_or_fact: landscape.aiOverview.present
          ? `Google AI Overview PRESENT for "${sq}": "${
              landscape.aiOverview.summarySnippet || "AI Overview returned without text snippet."
            }"${
              landscape.aiOverview.citedDomains.length > 0
                ? ` (Cited sources: ${landscape.aiOverview.citedDomains.join(", ")})`
                : ""
            }`
          : `Google AI Overview NOT present on Page 1 for "${sq}".`,
        source_type: "dataforseo_serp",
        source_url: landscape.aiOverview.citedSources[0]?.url,
        source_label: `Google AI Overview · "${sq}"`,
        metadata: {
          query: sq,
          signal_kind: "ai_overview",
          has_ai_overview: landscape.aiOverview.present,
          cited_domains: landscape.aiOverview.citedDomains.join(", "),
        },
        created_at: nowIso,
      });

      if (
        landscape.forumsAndDiscussions.length > 0 ||
        landscape.peopleAlsoAsk.length > 0 ||
        landscape.relatedSearches.length > 0
      ) {
        const parts: string[] = [];
        if (landscape.forumsAndDiscussions.length > 0) {
          parts.push(
            `Page 1 Forums (${landscape.forumsAndDiscussions.length}): ${landscape.forumsAndDiscussions
              .slice(0, 3)
              .map((f) => `"${f.title}" (${f.domain})`)
              .join("; ")}`
          );
        }
        if (landscape.peopleAlsoAsk.length > 0) {
          parts.push(
            `People Also Ask: ${landscape.peopleAlsoAsk.slice(0, 3).join(" | ")}`
          );
        }
        if (landscape.relatedSearches.length > 0) {
          parts.push(
            `Related Buyer Searches: ${landscape.relatedSearches.slice(0, 6).join(", ")}`
          );
        }
        collectedEvidence.push({
          id: `dfs-serp-terms-${crypto.randomUUID().slice(0, 8)}`,
          quote_or_fact: parts.join(" — "),
          source_type: "dataforseo_serp",
          source_url: landscape.forumsAndDiscussions[0]?.url,
          source_label: `Forums & Buyer Terms · "${sq}"`,
          metadata: {
            query: sq,
            signal_kind: "forums_and_terms",
            forum_count: landscape.forumsAndDiscussions.length,
          },
          created_at: nowIso,
        });
      }

      for (const item of serpRes.items.slice(0, 6)) {
        organicEvidenceBuffer.push({
          id: `dfs-serp-${crypto.randomUUID().slice(0, 8)}`,
          quote_or_fact: `#${item.position} "${item.title}" — ${item.domain} (Domain Authority ~${item.domainRank}, est. ${item.estimatedMonthlyVisits.toLocaleString()} visits/mo). ${item.description}`,
          source_type: "dataforseo_serp",
          source_url: item.url,
          source_label: `Google Search "${sq}" · #${item.position} ${item.domain}`,
          metadata: {
            query: sq,
            signal_kind: "organic",
            position: item.position,
            domain: item.domain,
            domain_rank: item.domainRank,
            est_monthly_visits: item.estimatedMonthlyVisits,
          },
          created_at: nowIso,
        });
      }
    }

    collectedEvidence.push(...organicEvidenceBuffer);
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
    if (!isReuseMode) {
      collectedEvidence.push(...mock.grounding_evidence);
    } else {
      const existingIds = new Set(collectedEvidence.map((e) => e.id));
      for (const item of mock.grounding_evidence) {
        if (!existingIds.has(item.id)) {
          collectedEvidence.push(item);
        }
      }
    }
  } else {
    const flexibility = getEffectiveMonetizationFlexibility(concept.goals);
    const carryForward = buildCarryForwardSummaries(concept, params.pillarNumber);
    const pivotTimeline = formatPivotHistoryForPrompt(concept.pivotHistory);
    const founderStr = formatFounderContext(
      profile,
      concept.founderOverrideText,
      concept.goals
    );
    const basePillarGuidance = getPillarSpecificPromptInstructions(
      params.pillarNumber,
      concept.businessArchetype,
      flexibility
    );
    const p4DirectorySignals =
      params.pillarNumber === 5 &&
      concept.businessArchetype === "marketplace_directory"
        ? extractPillar4DirectorySignals(concept)
        : "";
    const fallbackRedditAngles = useRedditWebGroundingFallback
      ? buildRedditFallbackGroundingAngles(activePlan, concept)
      : [];
    const effectiveWebGroundingAngles = useRedditWebGroundingFallback
      ? Array.from(
          new Set([
            ...(activePlan.web_grounding_angles ?? []),
            ...fallbackRedditAngles,
          ])
        )
      : activePlan.web_grounding_angles ?? [];
    const pillarGuidance = useRedditWebGroundingFallback
      ? `${basePillarGuidance}\n\nARCTIC SHIFT SPARSE-RESULT FALLBACK ACTIVE: Direct Reddit archive returned ${arcticShiftCount} item(s). Live Google Search Grounding is enabled for this run — execute 2 to 3 targeted \`site:reddit.com\` searches (prioritizing the target subreddits and search terms above) to extract real verbatim Reddit complaints, pricing pushback, and DIY workarounds. Put verified quotes with exact \`https://www.reddit.com/...\` URLs into "web_evidence_items" (never fabricate quotes or links), and emit the final JSON immediately (do not loop across many searches).`
      : basePillarGuidance;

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

    const extraPillar4Schema =
      params.pillarNumber === 4
        ? `,
  "market_service_snapshot": {
    "service_balance": "under_served" | "split_market" | "over_served" | "ai_commoditized_or_low_demand",
    "service_balance_label": "Plain-English verdict label (e.g., Under-Served — Clear Opening, Split Market — Big Players Ignore Small Buyers, Over-Served — Crowded Market, Solved by Free AI or Low Demand)",
    "crowding_level": "low" | "moderate" | "high",
    "diagnosis_summary": "1-2 plain-English sentences explaining why the market fits this verdict based on ads, forums, AI Overviews, and review gaps",
    "ai_answer_summary": "1-2 plain-English sentences explaining what Google AI Overviews and AI assistants currently recommend to buyers",
    "queries_tested": [
      {
        "query": "exact search query tested",
        "intent": "problem_workaround" | "solution_shopping" | "alternative_switching",
        "paid_ad_count": 0,
        "has_ai_overview": true | false,
        "has_local_pack": true | false,
        "low_dr_count": 0,
        "strong_low_dr_count": 0,
        "list_directory_count": 0,
        "forum_count": 0,
        "dominant_result_type": "Short 2-5 word summary of Page 1 (e.g., Reddit & DIY Workarounds, Enterprise EHR Suites)"
      }
    ],
    "discovered_buyer_terms": ["Up to 6-8 real customer search phrases from Google Related Searches & People Also Ask"],
    "non_aggregator_advertisers": ["Non-aggregator domains actively buying Google Ads on these queries (drop Indeed, Yelp, Amazon, etc.)"]
  }`
        : "";

    const extraPillar5Schema =
      params.pillarNumber === 5
        ? `,
  "monetization_likelihood": {
    "overall_likelihood": "high" | "medium" | "low",
    "overall_label": "Plain-English monetization verdict (e.g., High Likelihood — Multi-Stream Path to $500-$2,000/mo, High — Ideal Sub-10k Digital Guide + Lead-Gen Niche, Moderate — Needs Digital Guide Over Display Ads)",
    "monetization_play": "game_1_traffic" | "game_2_leadgen" | "digital_guide_led" | "hybrid" | "direct_product",
    "recommended_primary_model": "Single best primary revenue stream to lead with",
    "summary": "1-2 plain-English sentences advising on overall monetization likelihood, whether this is Game 1 / Game 2 / Digital-Guide-Led / Hybrid, and what revenue mix is most realistic",
    "recommends_model_shift": true | false,
    "suggested_archetype": "b2b_ops_mso" | "ai_saas" | "service_agency" | "marketplace_directory" | "info_community" | "other",
    "suggested_monetization_text": "Optional 1-2 sentence monetization description if recommends_model_shift is true",
    "channels": [
      {
        "channel": "display_ads" | "affiliate" | "lead_gen_listings" | "digital_guide" | "direct_checkout",
        "label": "Plain-English channel name (e.g., Display Ads, Adjacent Affiliates, Digital Guide / Cheat Sheet ($9-$39), Lead Gen & Featured Listings)",
        "likelihood": "high" | "medium" | "low",
        "estimated_monthly_potential": "Realistic monthly range with volume/conversion assumption (e.g., '$600-$1,500/mo at 2% on a $19 guide with 2.5k visitors' or '$400-$1,200/mo at 25k-45k US visits/mo')",
        "rationale": "1-2 concrete sentences explaining traffic/RPM, adjacent affiliate conversion, digital-guide decision bottleneck, or provider lead-value math",
        "key_blocker": "Main real-world obstacle (e.g., sub-10k traffic for Mediavine Journey, sensitive-content ad limits, or proving guide willingness to pay)"
      }
    ]
  }`
        : "";

    const toolDisciplineRule = effectiveUseGoogleSearch
      ? `\n6. TOOL & LATENCY DISCIPLINE: Run at most 2–3 focused Google Search queries total (never loop across exhaustive searches), keep findings crisp (2–4 concise bullets per section), and emit the final JSON immediately.`
      : useDirectoryFileSearch
        ? `\n6. TOOL & LATENCY DISCIPLINE: Run at most 1–2 quick file_search lookups, keep findings crisp (2–4 concise bullets per section), and emit the final JSON immediately.`
        : "";

    const systemInstruction = `You are a rigorous, evidence-first venture underwriter executing Pillar ${params.pillarNumber}: ${PILLAR_TITLES[params.pillarNumber]}.
CORE RULES:
1. NO CONFIRMATION BIAS: Actively look for reasons the idea could fail (free alternatives, high Customer Acquisition Cost (CAC), platform risk, weak willingness to pay, sales-model mismatch).
2. EVIDENCE-FIRST RIGOR: Never fabricate statistics, review quotes, or pricing numbers. Cite exact URLs from the supplied evidence or Google Search Grounding. If evidence is thin or missing, add an explicit entry to "data_gaps".
3. SEPARATE EXTERNAL EVIDENCE FROM FOUNDER JUDGMENT: Respect and engage directly with the founder's pre-run hypothesis, manual field notes, and carry-forward decisions—while clearly tagging each finding section as "external_evidence", "founder_assumption", or "mixed".
4. DIRECT, CRISP WRITING: Concrete specifics, active voice, zero hype or AI filler.
5. PLAIN-ENGLISH REFERENCES: Never output internal system IDs or codes (e.g., rf-..., dg-..., dfs-..., gem-..., as-...). Refer to prior flags, gaps, or evidence by their human-readable title, topic, or source name.${
      pivotTimeline.length > 0
        ? `\n6. PRIOR-MODEL CARRY-FORWARD RULE: This concept has evolved (currently Rev ${concept.modelRevision}). Pillars marked \`evaluated_under_prior_model: true\` were scored before the latest business model/goal shift — reuse their verified market/customer facts, but do NOT enforce superseded pre-pivot monetization/delivery critiques or red flags.`
        : ""
    }${
      isReuseMode
        ? `\nRE-EVALUATION MODE: You are re-scoring ALREADY-COLLECTED evidence ($0 external fetch) against the updated Concept Brief, Business Model Type, and Concept Goals. Do not fabricate new web findings.`
        : ""
    }${toolDisciplineRule}

${pillarGuidance}${
      useDirectoryFileSearch
        ? effectiveUseGoogleSearch
          ? `\n\nDIRECTORY KNOWLEDGE BASE (FILE SEARCH ENABLED — "${
              fileSearchConfig.storeDisplayName || "Niche Directory Playbook"
            }"):\nCross-check this directory concept against the retrieved Directory Knowledge Base notes included in the prompt alongside live Google Search grounding.`
          : `\n\nDIRECTORY KNOWLEDGE BASE (FILE SEARCH ENABLED — "${
              fileSearchConfig.storeDisplayName || "Niche Directory Playbook"
            }"):\nUse the file_search tool to cross-check this directory concept against the founder's Niche Directory Playbook criteria, traffic/monetization benchmarks, and pitfalls.`
        : ""
    }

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
    "ai_score_rationale": "1-2 sentences explaining the 0-100 score"${extraPillar1Schema}${extraPillar4Schema}${extraPillar5Schema}${extraPillar7Schema}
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

    const evidencePromptLimit = params.pillarNumber === 4 ? 38 : 26;
    const prompt = `CONCEPT TITLE: ${concept.title} (Model Revision ${concept.modelRevision})
ARCHETYPE: ${ARCHETYPE_LABELS[concept.businessArchetype]}

STEP 0 CONCEPT BRIEF:
${JSON.stringify(sanitizeBriefForPrompt(concept.brief), null, 2)}

FOUNDER PROFILE (WITH CONCEPT-LEVEL GOAL & CONSTRAINT OVERRIDES APPLIED):
${founderStr}

FOUNDER PRE-RUN HYPOTHESIS / PRIVATE CONTEXT FOR PILLAR ${params.pillarNumber}:
${founderContext?.trim() || "(None provided)"}${
      pivotTimeline.length > 0
        ? `\n\nBUSINESS MODEL EVOLUTION / PIVOT LOG:\n${JSON.stringify(
            pivotTimeline,
            null,
            2
          )}`
        : ""
    }${
      p4DirectorySignals
        ? `\n\nPILLAR 4 DIRECTORY SIGNALS (ADVERTISER PROSPECTS & SERP PROOF):\n${p4DirectorySignals}`
        : ""
    }

CARRY-FORWARD DECISIONS & JUDGMENT FROM OTHER PILLARS:
${
  carryForward.length > 0
    ? JSON.stringify(formatCarryForwardForPrompt(carryForward), null, 2)
    : "(None yet)"
}

WEB GROUNDING ANGLES / COMPETITORS TO CHECK:
${JSON.stringify(
  {
    competitor_names: activePlan.competitor_names ?? [],
    web_grounding_angles: effectiveWebGroundingAngles,
  },
  null,
  2
)}

COLLECTED EVIDENCE BUNDLE (${collectedEvidence.length} items — includes Reddit Arctic Shift, DataForSEO SERP/AI Overviews/Keywords, and Founder Field Notes):
${JSON.stringify(
  formatEvidenceBundleForPrompt(
    collectedEvidence.slice(0, evidencePromptLimit)
  ),
  null,
  2
)}

COLLECTOR WARNINGS:
${collectorWarnings.length > 0 ? collectorWarnings.join("\n") : "None"}`;

    const { data, citations, fileCitations } = await generateStructuredJson<{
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
      useGoogleSearch: effectiveUseGoogleSearch,
      fileSearchStoreNames: useDirectoryFileSearch
        ? [fileSearchConfig.storeName]
        : undefined,
      thinkingLevel: "medium",
      attemptTimeoutMs: 105_000,
      retryTimeoutMs: 75_000,
      forceRefresh: params.forceRefresh,
    });

    aiScore = Math.max(0, Math.min(100, Math.round(Number(data.ai_score ?? 50))));
    synthesis = data.synthesis;
    if (params.pillarNumber === 4) {
      synthesis = {
        ...synthesis,
        market_service_snapshot: normalizeMarketServiceSnapshot(
          synthesis.market_service_snapshot,
          collectedSerpLandscapes
        ),
      };
    }
    if (params.pillarNumber === 5) {
      synthesis = {
        ...synthesis,
        monetization_likelihood: normalizeMonetizationLikelihoodSnapshot(
          synthesis.monetization_likelihood
        ),
      };
    }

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
    for (const fc of fileCitations) {
      collectedEvidence.push({
        id: `gem-kb-${crypto.randomUUID().slice(0, 8)}`,
        quote_or_fact: fc.pageNumber
          ? `Directory Playbook source referenced: ${fc.fileName} (p. ${fc.pageNumber})`
          : `Directory Playbook source referenced: ${fc.fileName}`,
        source_type: "notebook_playbook",
        source_label: fc.fileName,
        metadata: {
          page_number: fc.pageNumber ?? null,
          document_uri: fc.documentUri ?? null,
        },
        created_at: nowIso,
      });
    }
  }

  // Add unique collector warnings as visible data gaps if any API failed cleanly
  for (const warn of Array.from(new Set(collectorWarnings))) {
    const isArcticShiftWarn = warn.toLowerCase().includes("arctic shift");
    dataGaps.push({
      id: `dg-warn-${crypto.randomUUID().slice(0, 8)}`,
      topic: "External Research Source Notice",
      reason: warn,
      suggested_manual_check: isArcticShiftWarn
        ? "Verify subreddit names, keep Reddit search terms to 1–2 words, check 'Bypass 30-day API cache' on re-run, or add a manual Founder Field Note."
        : "Check API access/credentials (e.g., DataForSEO IP whitelist), retry with broader keywords, or add a manual Founder Field Note.",
      disposition: "active",
    });
  }

  // Persist pillar output while preserving any existing founder takeaway/override/conviction
  const db = await ensureDbReady();
  const pillarUpdate: Record<string, unknown> = {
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
    evaluatedModelRevision: concept.modelRevision,
    staleReason: null,
    updatedAt: Date.now(),
  };
  if (params.clearPriorScoreOverride) {
    pillarUpdate.founderScoreOverride = null;
    pillarUpdate.overrideReason = null;
  }

  await db
    .update(pillarRuns)
    .set(pillarUpdate)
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
  const fileSearchConfig = await getFileSearchConfig();
  const useDirectoryFileSearch =
    !offline &&
    params.concept.businessArchetype === "marketplace_directory" &&
    Boolean(fileSearchConfig.storeName.trim()) &&
    fileSearchConfig.useInDirectoryPillars;

  if (offline) {
    return `[Offline Demo Devil's Advocate — Pillar ${params.pillarNumber}: ${PILLAR_TITLES[params.pillarNumber]}]\n\nYou asked: "${params.userMessage}"\n\nPoint to consider: Separate what is proven by external buyer behavior from what relies on founder optimism. If you have private customer knowledge that addresses a red flag here, log it via "+ Add Founder Field Note" or mark the flag Mitigated with your 1-line rationale so Pillar 7's Failure Risk Audit can design a crisp 14-day test for it.`;
  }

  const pivotTimeline = formatPivotHistoryForPrompt(params.concept.pivotHistory);
  const flexibility = getEffectiveMonetizationFlexibility(params.concept.goals);

  const systemInstruction = `You are a sharp, candid Devil's Advocate helping a solo founder stress-test Pillar ${params.pillarNumber}: ${PILLAR_TITLES[params.pillarNumber]}.
Your role is NOT to flatter the founder and NOT to lecture blindly:
- Engage seriously with the founder's real-world experience and hypotheses.
- Point out exact tensions between founder beliefs and the collected external evidence.
- Suggest concrete ways to update a red-flag disposition, log a manual Founder Field Note, adjust queries, or pivot the monetization model/concept goals if evidence favors a shift.
- NEVER output internal codes, IDs, or hashes (such as \`rf-...\`, \`dg-...\`, \`dfs-...\`, \`gem-...\`, \`as-...\`, or snake_case enum keys). Always refer to items in plain English the founder sees on screen—for example, Red Flag #1 ("<title>"), Data Gap #1 ("<topic>"), or the evidence source label.
- Keep answers concise, tactical, and plain-spoken (under 200 words unless asked for depth).

CONCEPT BRIEF (Model Revision ${params.concept.modelRevision}):
${JSON.stringify(sanitizeBriefForPrompt(params.concept.brief), null, 2)}

CONCEPT GOALS & FLEXIBILITY:
${JSON.stringify(
    {
      monetization_flexibility: flexibility,
      ...(params.concept.goals ?? {}),
    },
    null,
    2
  )}${
    pivotTimeline.length > 0
      ? `\n\nBUSINESS MODEL EVOLUTION / PIVOT LOG:\n${JSON.stringify(
          pivotTimeline,
          null,
          2
        )}`
      : ""
  }

ACTIVE PILLAR STATE:
${JSON.stringify(formatPillarStateForChallenger(pillar), null, 2)}`;

  const sanitizedHistory = params.history.map((m) =>
    m.role === "user"
      ? m
      : {
          ...m,
          content: humanizePillarReferences(m.content, {
            pillar,
            allPillars: params.concept.pillars,
          }),
        }
  );

  const rawReply = await generateChallengerReply({
    systemInstruction,
    history: sanitizedHistory,
    userMessage: params.userMessage,
    fileSearchStoreNames: useDirectoryFileSearch
      ? [fileSearchConfig.storeName]
      : undefined,
  });

  return humanizePillarReferences(rawReply, {
    pillar,
    allPillars: params.concept.pillars,
  });
}

export interface ModelAdaptationDraft {
  suggested_title: string;
  suggested_archetype: BusinessArchetype;
  suggested_brief: ConceptBrief;
  suggested_goals: ConceptGoals | null;
  reason: string;
  rationale: string;
  recommended_affected_pillars: number[];
  offline_fixture: boolean;
}

export async function draftModelAdaptation(params: {
  concept: HydratedConcept;
  founderIntent: string;
  triggerPillar?: number | null;
}): Promise<ModelAdaptationDraft> {
  const { concept, founderIntent, triggerPillar } = params;
  const offline = (await getOfflineDemoMode()) || !isGeminiConfigured();

  const baseBrief: ConceptBrief = concept.brief ?? {
    target_customer: "",
    core_problem_hypothesis: "",
    delivery_mechanism: "",
    monetization_model: "",
    founder_background: "",
  };

  if (offline) {
    const mock = getOfflineModelAdaptationDraft({
      title: concept.title,
      businessArchetype: concept.businessArchetype,
      brief: baseBrief,
      goals: concept.goals,
      founderIntent,
      triggerPillar,
    });
    const cleanGoals = sanitizeConceptGoals(mock.suggested_goals);
    const diff = diffConceptModel(
      {
        title: concept.title,
        businessArchetype: concept.businessArchetype,
        brief: concept.brief,
        goals: concept.goals,
        founderOverrideText: concept.founderOverrideText,
      },
      {
        title: mock.suggested_title,
        businessArchetype: mock.suggested_archetype,
        brief: mock.suggested_brief,
        goals: cleanGoals,
        founderOverrideText: concept.founderOverrideText,
      }
    );
    return {
      ...mock,
      suggested_goals: cleanGoals,
      recommended_affected_pillars: diff.recommendedAffectedPillars,
      offline_fixture: true,
    };
  }

  const profile = await getFounderProfileById(concept.brief?.founder_profile_id);
  const founderStr = formatFounderContext(
    profile,
    concept.founderOverrideText,
    concept.goals
  );
  const carryForward = buildCarryForwardSummaries(concept, 0);

  const systemInstruction = `You help a solo founder adapt an existing business concept's monetization model, archetype, brief, and concept-level goals midstream based on new evidence.
Preserve everything that is still true (especially Target Customer, Core Problem, and Founder Background unless the founder explicitly asked to change them).
Only override concept goals when needed to prevent false conflicts with the global Founder Profile (for example, shifting to a Display Ads play should set payback_horizon="compounding_seo", target_billing_models=["ads_affiliate_listings"], and sales_willingness_overrides={"passive_affiliate_ads": true}).

Valid business_archetype values: "b2b_ops_mso" | "ai_saas" | "service_agency" | "marketplace_directory" | "info_community" | "other".
Valid income_goal values: "side_cashflow" | "income_replacement" | "build_to_sell" | "open".
Valid payback_horizon values: "fast_cash" | "balanced" | "compounding_seo".
Valid target_billing_models values: "recurring_subscription" | "one_time_purchase" | "usage_credits" | "ads_affiliate_listings".
Valid target_product_shapes values: "micro_saas" | "data_monitoring" | "platform_plugin" | "digital_toolkit" | "niche_directory" | "paid_community".

Return ONLY valid JSON:
{
  "suggested_title": "string (usually keep current title unless the pivot fundamentally renames the product)",
  "suggested_archetype": "b2b_ops_mso" | "ai_saas" | "service_agency" | "marketplace_directory" | "info_community" | "other",
  "suggested_brief": {
    "target_customer": "string",
    "core_problem_hypothesis": "string",
    "delivery_mechanism": "string",
    "monetization_model": "string",
    "founder_background": "string"
  },
  "suggested_goals": {
    "monetization_flexibility": "open_to_evidence" | "committed",
    "income_goal": "side_cashflow" | "income_replacement" | "build_to_sell" | "open" | null,
    "payback_horizon": "fast_cash" | "balanced" | "compounding_seo" | null,
    "target_billing_models": ["string"] | null,
    "target_product_shapes": ["string"] | null,
    "sales_willingness_overrides": {
      "passive_affiliate_ads": true | false,
      "inbound_self_serve": true | false,
      "warm_network_outreach": true | false,
      "cold_outbound_sales": true | false,
      "high_touch_enterprise": true | false
    },
    "custom_goal_statement": "optional concise 1-line goal"
  },
  "reason": "Crisp 1-sentence pivot reason for the audit log",
  "rationale": "1-2 sentences explaining what changed and which pillars stay reusable"
}`;

  const prompt = `CURRENT CONCEPT TITLE: ${concept.title}
CURRENT ARCHETYPE: ${concept.businessArchetype} (${ARCHETYPE_LABELS[concept.businessArchetype]})
TRIGGER PILLAR: ${triggerPillar ? `Pillar ${triggerPillar}` : "General / Workspace"}

FOUNDER'S PIVOT INTENT:
${founderIntent.trim()}

CURRENT STEP 0 BRIEF:
${JSON.stringify(sanitizeBriefForPrompt(baseBrief), null, 2)}

CURRENT CONCEPT GOALS:
${JSON.stringify(concept.goals ?? {}, null, 2)}

EFFECTIVE FOUNDER PROFILE:
${founderStr}

EXISTING PILLAR SUMMARIES:
${JSON.stringify(formatCarryForwardForPrompt(carryForward), null, 2)}`;

  const { data } = await generateStructuredJson<{
    suggested_title?: string;
    suggested_archetype?: BusinessArchetype;
    suggested_brief?: Partial<ConceptBrief>;
    suggested_goals?: Partial<ConceptGoals>;
    reason?: string;
    rationale?: string;
  }>({
    tier: "fast",
    systemInstruction,
    prompt,
    thinkingLevel: "low",
    attemptTimeoutMs: 30_000,
    retryTimeoutMs: 22_000,
    forceRefresh: true,
  });

  const nextArchetype: BusinessArchetype =
    data.suggested_archetype &&
    VALID_BUSINESS_ARCHETYPES.has(data.suggested_archetype)
      ? data.suggested_archetype
      : concept.businessArchetype;

  const nextBrief: ConceptBrief = {
    target_customer:
      data.suggested_brief?.target_customer?.trim() || baseBrief.target_customer,
    core_problem_hypothesis:
      data.suggested_brief?.core_problem_hypothesis?.trim() ||
      baseBrief.core_problem_hypothesis,
    delivery_mechanism:
      data.suggested_brief?.delivery_mechanism?.trim() ||
      baseBrief.delivery_mechanism,
    monetization_model:
      data.suggested_brief?.monetization_model?.trim() ||
      baseBrief.monetization_model,
    founder_background:
      data.suggested_brief?.founder_background?.trim() ||
      baseBrief.founder_background,
    ...(baseBrief.founder_profile_id
      ? { founder_profile_id: baseBrief.founder_profile_id }
      : {}),
  };

  const cleanGoals = sanitizeConceptGoals({
    ...(concept.goals ?? {}),
    ...(data.suggested_goals ?? {}),
  });

  const nextTitle = data.suggested_title?.trim() || concept.title;

  const diff = diffConceptModel(
    {
      title: concept.title,
      businessArchetype: concept.businessArchetype,
      brief: concept.brief,
      goals: concept.goals,
      founderOverrideText: concept.founderOverrideText,
    },
    {
      title: nextTitle,
      businessArchetype: nextArchetype,
      brief: nextBrief,
      goals: cleanGoals,
      founderOverrideText: concept.founderOverrideText,
    }
  );

  return {
    suggested_title: nextTitle,
    suggested_archetype: nextArchetype,
    suggested_brief: nextBrief,
    suggested_goals: cleanGoals,
    reason: data.reason?.trim() || founderIntent.trim(),
    rationale:
      data.rationale?.trim() ||
      "Updated business model and concept goals to reflect the new direction.",
    recommended_affected_pillars: diff.recommendedAffectedPillars,
    offline_fixture: false,
  };
}
