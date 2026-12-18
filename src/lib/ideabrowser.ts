import { z } from "zod";
import { isGeminiConfigured } from "@/lib/clients/gemini";
import {
  createConceptRecord,
  listAllConcepts,
  type HydratedConcept,
} from "@/lib/concepts";
import { runSmartIntake } from "@/lib/pillars/runner";
import { getFounderProfilesState, getOfflineDemoMode } from "@/lib/settings";
import type {
  BusinessArchetype,
  ConceptBrief,
  ConceptStatus,
} from "@/lib/types";

export const DEFAULT_APP_BASE_URL = "https://concept-validator.vercel.app";
export const IDEABROWSER_DAILY_URL =
  "https://www.ideabrowser.com/idea-of-the-day";

const offerTierSchema = z.object({
  tier: z.string().trim().min(1),
  name: z.string().trim().min(1),
  price: z.string().trim().optional(),
  description: z.string().trim().min(1),
});

export const ideaBrowserReportSchema = z.object({
  title: z.string().trim().min(3, "Idea title is required."),
  sourceUrl: z
    .string()
    .trim()
    .url("Source URL must be a valid URL.")
    .default(IDEABROWSER_DAILY_URL),
  ideaDate: z.string().trim().optional(),
  badges: z.array(z.string().trim().min(1)).optional(),
  overview: z.string().trim().min(20, "Idea overview/pitch is required."),
  keywordTrend: z
    .object({
      keyword: z.string().trim().optional(),
      volume: z.string().trim().optional(),
      growth: z.string().trim().optional(),
    })
    .optional(),
  scores: z
    .object({
      opportunity: z.string().trim().optional(),
      problem: z.string().trim().optional(),
      feasibility: z.string().trim().optional(),
      whyNow: z.string().trim().optional(),
    })
    .optional(),
  businessFit: z
    .object({
      revenuePotential: z.string().trim().optional(),
      executionDifficulty: z.string().trim().optional(),
      goToMarket: z.string().trim().optional(),
      founderFit: z.string().trim().optional(),
    })
    .optional(),
  offerLadder: z.array(offerTierSchema).optional(),
  sections: z
    .object({
      whyNow: z.string().trim().optional(),
      proofAndSignals: z.string().trim().optional(),
      marketGap: z.string().trim().optional(),
      executionPlan: z.string().trim().optional(),
    })
    .optional(),
  categorization: z
    .object({
      type: z.string().trim().optional(),
      market: z.string().trim().optional(),
      target: z.string().trim().optional(),
      mainCompetitor: z.string().trim().optional(),
      communitySignals: z.string().trim().optional(),
      topKeywords: z.array(z.string().trim().min(1)).optional(),
    })
    .optional(),
  rawFullText: z.string().trim().optional(),
});

export type IdeaBrowserReportInput = z.infer<typeof ideaBrowserReportSchema>;

export interface IdeaBrowserImportResult {
  status: "created" | "duplicate";
  concept: HydratedConcept;
  conceptUrl: string;
  usedSmartIntake: boolean;
  duplicateReason?: string;
  warning?: string;
}

export function normalizeIdeaTitle(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function extractIdeaBrowserSlug(url: string): string | null {
  try {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/\/idea\/([a-z0-9-]+)/i);
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

export function inferArchetypeFromIdeaBrowser(
  report: IdeaBrowserReportInput
): BusinessArchetype {
  const typeText = [
    report.categorization?.type,
    report.categorization?.market,
    report.title,
    report.overview,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (
    typeText.includes("marketplace") ||
    typeText.includes("directory") ||
    typeText.includes("group-buying") ||
    typeText.includes("group buying")
  ) {
    return "marketplace_directory";
  }
  if (typeText.includes("community") || typeText.includes("newsletter") || typeText.includes("course")) {
    return "info_community";
  }
  if (typeText.includes("agency") || typeText.includes("productized service")) {
    return "service_agency";
  }
  if (typeText.includes("mso") || typeText.includes("back-office") || typeText.includes("operations platform")) {
    return "b2b_ops_mso";
  }
  if (typeText.includes("saas") || typeText.includes("software") || typeText.includes("ai")) {
    return "ai_saas";
  }
  return "other";
}

export function formatIdeaBrowserRawIntake(
  report: IdeaBrowserReportInput
): string {
  const lines: string[] = [
    "# IdeaBrowser Daily Startup Idea",
    "",
    `- **Original IdeaBrowser Title:** ${report.title}`,
    `- **Report URL:** ${report.sourceUrl}`,
  ];

  if (report.ideaDate) {
    lines.push(`- **Idea Date:** ${report.ideaDate}`);
  }
  if (report.badges && report.badges.length > 0) {
    lines.push(`- **Badges:** ${report.badges.join(" | ")}`);
  }

  lines.push("", "## Overview & Pitch", "", report.overview);

  const scoreLines: string[] = [];
  if (report.scores?.opportunity) {
    scoreLines.push(`- **Opportunity:** ${report.scores.opportunity}`);
  }
  if (report.scores?.problem) {
    scoreLines.push(`- **Problem:** ${report.scores.problem}`);
  }
  if (report.scores?.feasibility) {
    scoreLines.push(`- **Feasibility:** ${report.scores.feasibility}`);
  }
  if (report.scores?.whyNow) {
    scoreLines.push(`- **Why Now:** ${report.scores.whyNow}`);
  }

  const fitLines: string[] = [];
  if (report.businessFit?.revenuePotential) {
    fitLines.push(`- **Revenue Potential:** ${report.businessFit.revenuePotential}`);
  }
  if (report.businessFit?.executionDifficulty) {
    fitLines.push(
      `- **Execution Difficulty:** ${report.businessFit.executionDifficulty}`
    );
  }
  if (report.businessFit?.goToMarket) {
    fitLines.push(`- **Go-To-Market:** ${report.businessFit.goToMarket}`);
  }
  if (report.businessFit?.founderFit) {
    fitLines.push(`- **Founder Fit:** ${report.businessFit.founderFit}`);
  }

  if (scoreLines.length > 0 || fitLines.length > 0) {
    lines.push("", "## Scores & Business Fit", "");
    lines.push(...scoreLines, ...fitLines);
  }

  if (report.offerLadder && report.offerLadder.length > 0) {
    lines.push("", "## Offer Value Ladder", "");
    for (const tier of report.offerLadder) {
      const priceSuffix = tier.price ? ` (${tier.price})` : "";
      lines.push(`- **${tier.tier}${priceSuffix} — ${tier.name}:** ${tier.description}`);
    }
  }

  if (report.sections?.whyNow) {
    lines.push("", "## Why Now?", "", report.sections.whyNow);
  }
  if (report.sections?.proofAndSignals) {
    lines.push("", "## Proof & Signals", "", report.sections.proofAndSignals);
  }
  if (report.sections?.marketGap) {
    lines.push("", "## The Market Gap", "", report.sections.marketGap);
  }
  if (report.sections?.executionPlan) {
    lines.push("", "## Execution Plan", "", report.sections.executionPlan);
  }

  const metaLines: string[] = [];
  if (report.categorization?.type) {
    metaLines.push(`- **Type:** ${report.categorization.type}`);
  }
  if (report.categorization?.market) {
    metaLines.push(`- **Market:** ${report.categorization.market}`);
  }
  if (report.categorization?.target) {
    metaLines.push(`- **Target Customer:** ${report.categorization.target}`);
  }
  if (report.categorization?.mainCompetitor) {
    metaLines.push(
      `- **Main Competitor:** ${report.categorization.mainCompetitor}`
    );
  }
  if (report.keywordTrend?.keyword) {
    const details = [report.keywordTrend.volume, report.keywordTrend.growth]
      .filter(Boolean)
      .join(", ");
    metaLines.push(
      `- **Primary Keyword Trend:** ${report.keywordTrend.keyword}${details ? ` (${details})` : ""}`
    );
  }
  if (report.categorization?.communitySignals) {
    metaLines.push(
      `- **Community Signals:** ${report.categorization.communitySignals}`
    );
  }
  if (
    report.categorization?.topKeywords &&
    report.categorization.topKeywords.length > 0
  ) {
    metaLines.push(
      `- **Top Keywords:** ${report.categorization.topKeywords.join("; ")}`
    );
  }

  if (metaLines.length > 0) {
    lines.push("", "## Categorization & Signals", "", ...metaLines);
  }

  if (report.rawFullText) {
    lines.push("", "## Additional Extracted Notes", "", report.rawFullText);
  }

  return lines.join("\n").trim();
}

export function buildFallbackBrief(
  report: IdeaBrowserReportInput,
  founderSkillsSummary: string,
  founderProfileId: string
): ConceptBrief {
  const firstParagraph = report.overview.split(/\n\s*\n/)[0]?.trim() || report.overview;
  const offerSummary = report.offerLadder?.length
    ? report.offerLadder
        .map((t) => `${t.tier}${t.price ? ` (${t.price})` : ""}: ${t.name}`)
        .join(" | ")
    : "";

  return {
    target_customer:
      report.categorization?.target ||
      report.categorization?.market ||
      "See IdeaBrowser report overview.",
    core_problem_hypothesis:
      report.sections?.marketGap || firstParagraph.slice(0, 400),
    delivery_mechanism:
      report.sections?.executionPlan ||
      [report.categorization?.type, report.title].filter(Boolean).join(" — "),
    monetization_model:
      offerSummary ||
      report.businessFit?.revenuePotential ||
      "See IdeaBrowser report monetization details.",
    founder_background: founderSkillsSummary,
    founder_profile_id: founderProfileId,
  };
}

export function findDuplicateIdeaBrowserConcept(
  existingConcepts: HydratedConcept[],
  report: IdeaBrowserReportInput
): { concept: HydratedConcept; reason: string } | null {
  const incomingSlug = extractIdeaBrowserSlug(report.sourceUrl);
  const incomingNormTitle = normalizeIdeaTitle(report.title);

  for (const existing of existingConcepts) {
    const raw = existing.rawIntakeText || "";

    if (incomingSlug && raw.toLowerCase().includes(`/idea/${incomingSlug}`)) {
      return {
        concept: existing,
        reason: `Matched existing IdeaBrowser report slug "/idea/${incomingSlug}".`,
      };
    }

    if (normalizeIdeaTitle(existing.title) === incomingNormTitle) {
      return {
        concept: existing,
        reason: `Matched existing portfolio title "${existing.title}".`,
      };
    }

    const origTitleMatch = raw.match(
      /^\s*-\s*\*\*Original IdeaBrowser Title:\*\*\s*(.+)$/im
    );
    if (
      origTitleMatch &&
      normalizeIdeaTitle(origTitleMatch[1]) === incomingNormTitle
    ) {
      return {
        concept: existing,
        reason: `Matched existing IdeaBrowser original title "${origTitleMatch[1].trim()}".`,
      };
    }
  }

  return null;
}

export function buildConceptUrl(conceptId: string, baseUrl?: string): string {
  const root = (
    baseUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    DEFAULT_APP_BASE_URL
  ).replace(/\/+$/, "");
  return `${root}/concepts/${conceptId}`;
}

export async function importIdeaBrowserReport(
  rawInput: unknown,
  options?: {
    status?: ConceptStatus;
    useSmartIntake?: boolean;
    appBaseUrl?: string;
    dryRun?: boolean;
  }
): Promise<IdeaBrowserImportResult> {
  const report = ideaBrowserReportSchema.parse(rawInput);
  const status: ConceptStatus = options?.status ?? "backlog";
  const useSmartIntake = options?.useSmartIntake ?? true;

  const existing = await listAllConcepts();
  const duplicate = findDuplicateIdeaBrowserConcept(existing, report);
  if (duplicate) {
    return {
      status: "duplicate",
      concept: duplicate.concept,
      conceptUrl: buildConceptUrl(duplicate.concept.id, options?.appBaseUrl),
      usedSmartIntake: false,
      duplicateReason: duplicate.reason,
    };
  }

  const profileStore = await getFounderProfilesState();
  const activeProfile =
    profileStore.profiles.find((p) => p.id === profileStore.activeProfileId) ??
    profileStore.profiles[0];

  const rawIntakeText = formatIdeaBrowserRawIntake(report);
  let title = report.title;
  let businessArchetype = inferArchetypeFromIdeaBrowser(report);
  let brief = buildFallbackBrief(
    report,
    activeProfile.skills_summary,
    activeProfile.id
  );
  let usedSmartIntake = false;
  let warning: string | undefined;

  if (useSmartIntake) {
    const offlineDemoMode = await getOfflineDemoMode();
    if (offlineDemoMode || !isGeminiConfigured()) {
      warning = offlineDemoMode
        ? "Offline Demo Mode is enabled; used structured IdeaBrowser report mapping instead of Gemini Smart Intake."
        : "GEMINI_API_KEY is not configured; used structured IdeaBrowser report mapping instead of Gemini Smart Intake.";
    } else {
      try {
        const intake = await runSmartIntake({
          rawNotes: rawIntakeText,
          history: [],
          founderProfileId: activeProfile.id,
        });

        if (intake.suggested_title && intake.suggested_title.trim().length >= 3) {
          title = intake.suggested_title.trim();
        }
        if (intake.detected_archetype) {
          businessArchetype = intake.detected_archetype;
        }
        if (intake.draft_brief) {
          brief = {
            target_customer:
              intake.draft_brief.target_customer?.trim() || brief.target_customer,
            core_problem_hypothesis:
              intake.draft_brief.core_problem_hypothesis?.trim() ||
              brief.core_problem_hypothesis,
            delivery_mechanism:
              intake.draft_brief.delivery_mechanism?.trim() ||
              brief.delivery_mechanism,
            monetization_model:
              intake.draft_brief.monetization_model?.trim() ||
              brief.monetization_model,
            founder_background:
              intake.draft_brief.founder_background?.trim() ||
              activeProfile.skills_summary,
            founder_profile_id: activeProfile.id,
          };
        }
        usedSmartIntake = true;
      } catch (err) {
        warning = `Smart Intake fell back to structured report mapping: ${
          err instanceof Error ? err.message : String(err)
        }`;
      }
    }
  }

  if (options?.dryRun) {
    const now = Date.now();
    const previewConcept: HydratedConcept = {
      id: "dry-run-preview",
      slug: "dry-run-preview",
      title,
      status,
      founderDesignation: null,
      businessArchetype,
      parentConceptId: null,
      forkReason: null,
      rawIntakeText,
      brief,
      goals: null,
      modelRevision: 1,
      pivotHistory: [],
      founderOverrideText: null,
      scorecardWeights: { 1: 15, 2: 10, 3: 25, 4: 15, 5: 20, 6: 15 },
      aiBaselineScore: null,
      adjustedScore: null,
      aiVerdict: null,
      founderVerdict: null,
      founderConvictionMemo: null,
      shareToken: "dry-run",
      shareEnabled: false,
      googleDocUrl: null,
      createdAt: now,
      updatedAt: now,
      scorecard: {
        ai_baseline_score: 0,
        adjusted_score: 0,
        ai_verdict: "NO-GO",
        adjusted_verdict: "NO-GO",
        active_fatal_flags: 0,
        total_scored_weight: 0,
        breakdown: [],
      },
      pillars: [],
    };
    return {
      status: "created",
      concept: previewConcept,
      conceptUrl: buildConceptUrl(previewConcept.id, options?.appBaseUrl),
      usedSmartIntake,
      warning,
    };
  }

  const created = await createConceptRecord({
    title,
    status,
    businessArchetype,
    rawIntakeText,
    brief,
  });

  return {
    status: "created",
    concept: created,
    conceptUrl: buildConceptUrl(created.id, options?.appBaseUrl),
    usedSmartIntake,
    warning,
  };
}
