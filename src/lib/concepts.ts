import crypto from "node:crypto";
import { desc, eq, inArray } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import {
  concepts,
  pillarMessages,
  pillarRuns,
  type ConceptRow,
  type PillarRunRow,
} from "@/db/schema";
import {
  DEFAULT_SCORECARD_WEIGHTS,
  type BusinessArchetype,
  type ComputedScorecard,
  type ConceptBrief,
  type ConceptStatus,
  type DataGapItem,
  type EvidenceItem,
  type ForkReason,
  type FounderConviction,
  type FounderDesignation,
  type Pillar7Synthesis,
  type PillarQueryPlan,
  type PillarStatus,
  type PillarSummaryForCarryForward,
  type PillarSynthesis,
  type RedFlagItem,
  type ScorecardWeights,
  type VerdictValue,
} from "./types";
import { computeWeightedScorecard } from "./scoring";
import { PILLAR_TITLES } from "./pillars/definitions";
import { normalizeFounderDesignation } from "./designations";
import { getDefaultWeights } from "./settings";
import type { MemoConceptData } from "./export/memo-markdown";

export interface HydratedPillar {
  id: string;
  conceptId: string;
  pillarNumber: number;
  status: PillarStatus;
  founderContextInput: string | null;
  proposedQueries: PillarQueryPlan | null;
  executedQueries: PillarQueryPlan | null;
  evidence: EvidenceItem[];
  synthesis: PillarSynthesis | Pillar7Synthesis | null;
  operatorTakeawayMd: string | null;
  founderConviction: FounderConviction;
  redFlags: RedFlagItem[];
  dataGaps: DataGapItem[];
  aiScore: number | null;
  founderScoreOverride: number | null;
  overrideReason: string | null;
  updatedAt: number;
}

export interface HydratedConcept {
  id: string;
  slug: string;
  title: string;
  status: ConceptStatus;
  founderDesignation: FounderDesignation | null;
  businessArchetype: BusinessArchetype;
  parentConceptId: string | null;
  forkReason: ForkReason;
  rawIntakeText: string;
  brief: ConceptBrief | null;
  founderOverrideText: string | null;
  scorecardWeights: ScorecardWeights;
  aiBaselineScore: number | null;
  adjustedScore: number | null;
  aiVerdict: VerdictValue | null;
  founderVerdict: VerdictValue | null;
  founderConvictionMemo: string | null;
  shareToken: string;
  shareEnabled: boolean;
  googleDocUrl: string | null;
  createdAt: number;
  updatedAt: number;
  scorecard: ComputedScorecard;
  pillars: HydratedPillar[];
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "concept";
}

export function hydratePillarRow(row: PillarRunRow): HydratedPillar {
  return {
    id: row.id,
    conceptId: row.conceptId,
    pillarNumber: row.pillarNumber,
    status: (row.status as PillarStatus) || "ready",
    founderContextInput: row.founderContextInput ?? null,
    proposedQueries: safeJsonParse<PillarQueryPlan | null>(
      row.proposedQueriesJson,
      null
    ),
    executedQueries: safeJsonParse<PillarQueryPlan | null>(
      row.executedQueriesJson,
      null
    ),
    evidence: safeJsonParse<EvidenceItem[]>(row.evidenceBundleJson, []),
    synthesis: safeJsonParse<PillarSynthesis | Pillar7Synthesis | null>(
      row.synthesisJson,
      null
    ),
    operatorTakeawayMd: row.operatorTakeawayMd ?? null,
    founderConviction: (row.founderConviction as FounderConviction) ?? null,
    redFlags: safeJsonParse<RedFlagItem[]>(row.redFlagsJson, []),
    dataGaps: safeJsonParse<DataGapItem[]>(row.dataGapsJson, []),
    aiScore: row.aiScore ?? null,
    founderScoreOverride: row.founderScoreOverride ?? null,
    overrideReason: row.overrideReason ?? null,
    updatedAt: row.updatedAt,
  };
}

export function hydrateConcept(
  row: ConceptRow,
  pillarRows: PillarRunRow[]
): HydratedConcept {
  const sortedPillars = [...pillarRows]
    .sort((a, b) => a.pillarNumber - b.pillarNumber)
    .map(hydratePillarRow);

  const weights = safeJsonParse<ScorecardWeights>(
    row.scorecardWeightsJson,
    DEFAULT_SCORECARD_WEIGHTS
  );

  const scorecard = computeWeightedScorecard(
    sortedPillars.map((p) => ({
      pillarNumber: p.pillarNumber,
      aiScore: p.aiScore,
      founderScoreOverride: p.founderScoreOverride,
      overrideReason: p.overrideReason,
      redFlags: p.redFlags,
    })),
    weights
  );

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    status: (row.status as ConceptStatus) || "in_progress",
    founderDesignation: normalizeFounderDesignation(row.founderDesignation),
    businessArchetype: (row.businessArchetype as BusinessArchetype) || "other",
    parentConceptId: row.parentConceptId ?? null,
    forkReason: (row.forkReason as ForkReason) ?? null,
    rawIntakeText: row.rawIntakeText,
    brief: safeJsonParse<ConceptBrief | null>(row.conceptBriefJson, null),
    founderOverrideText: row.founderOverrideText ?? null,
    scorecardWeights: weights,
    aiBaselineScore: row.aiBaselineScore ?? scorecard.ai_baseline_score,
    adjustedScore: row.adjustedScore ?? scorecard.adjusted_score,
    aiVerdict: (row.aiVerdict as VerdictValue) ?? null,
    founderVerdict: (row.founderVerdict as VerdictValue) ?? null,
    founderConvictionMemo: row.founderConvictionMemo ?? null,
    shareToken: row.shareToken,
    shareEnabled: row.shareEnabled,
    googleDocUrl: row.googleDocUrl ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    scorecard,
    pillars: sortedPillars,
  };
}

export async function createConceptRecord(params: {
  title: string;
  rawIntakeText?: string;
  status?: ConceptStatus;
  founderDesignation?: FounderDesignation | null;
  businessArchetype?: BusinessArchetype;
  brief?: ConceptBrief | null;
  founderOverrideText?: string | null;
  parentConceptId?: string | null;
  forkReason?: ForkReason;
}): Promise<HydratedConcept> {
  const db = await ensureDbReady();
  const id = crypto.randomUUID();
  const now = Date.now();
  const weights = await getDefaultWeights();
  const shareToken = crypto.randomBytes(16).toString("hex");

  await db.insert(concepts).values({
    id,
    slug: slugifyTitle(params.title),
    title: params.title.trim() || "Untitled Concept",
    status: params.status ?? "in_progress",
    founderDesignation: normalizeFounderDesignation(params.founderDesignation),
    businessArchetype: params.businessArchetype ?? "other",
    parentConceptId: params.parentConceptId ?? null,
    forkReason: params.forkReason ?? null,
    rawIntakeText: params.rawIntakeText ?? "",
    conceptBriefJson: params.brief ? JSON.stringify(params.brief) : null,
    founderOverrideText: params.founderOverrideText ?? null,
    scorecardWeightsJson: JSON.stringify(weights),
    shareToken,
    shareEnabled: false,
    createdAt: now,
    updatedAt: now,
  });

  // Pre-seed pillar_runs rows 1..7 so navigation is always immediate and non-blocking
  const pillarSeeds = [1, 2, 3, 4, 5, 6, 7].map((num) => ({
    id: crypto.randomUUID(),
    conceptId: id,
    pillarNumber: num,
    status: "ready",
    evidenceBundleJson: "[]",
    redFlagsJson: "[]",
    dataGapsJson: "[]",
    updatedAt: now,
  }));
  await db.insert(pillarRuns).values(pillarSeeds);

  const created = await getConceptById(id);
  if (!created) throw new Error("Failed to reload created concept.");
  return created;
}

export async function getConceptById(id: string): Promise<HydratedConcept | null> {
  const db = await ensureDbReady();
  const rows = await db
    .select()
    .from(concepts)
    .where(eq(concepts.id, id))
    .limit(1);
  if (rows.length === 0) return null;

  const pRows = await db
    .select()
    .from(pillarRuns)
    .where(eq(pillarRuns.conceptId, id));

  return hydrateConcept(rows[0], pRows);
}

export async function getConceptByShareToken(
  token: string
): Promise<HydratedConcept | null> {
  const db = await ensureDbReady();
  const rows = await db
    .select()
    .from(concepts)
    .where(eq(concepts.shareToken, token))
    .limit(1);
  if (rows.length === 0 || !rows[0].shareEnabled) return null;

  const pRows = await db
    .select()
    .from(pillarRuns)
    .where(eq(pillarRuns.conceptId, rows[0].id));

  return hydrateConcept(rows[0], pRows);
}

export async function listAllConcepts(): Promise<HydratedConcept[]> {
  const db = await ensureDbReady();
  const allConcepts = await db
    .select()
    .from(concepts)
    .orderBy(desc(concepts.updatedAt));
  if (allConcepts.length === 0) return [];

  const allPillars = await db.select().from(pillarRuns);
  const pillarsByConcept = new Map<string, PillarRunRow[]>();
  for (const p of allPillars) {
    const arr = pillarsByConcept.get(p.conceptId) ?? [];
    arr.push(p);
    pillarsByConcept.set(p.conceptId, arr);
  }

  return allConcepts.map((c) =>
    hydrateConcept(c, pillarsByConcept.get(c.id) ?? [])
  );
}

export async function getConceptsByIds(ids: string[]): Promise<HydratedConcept[]> {
  if (ids.length === 0) return [];
  const db = await ensureDbReady();
  const rows = await db
    .select()
    .from(concepts)
    .where(inArray(concepts.id, ids));
  if (rows.length === 0) return [];

  const pRows = await db
    .select()
    .from(pillarRuns)
    .where(inArray(pillarRuns.conceptId, ids));
  const map = new Map<string, PillarRunRow[]>();
  for (const p of pRows) {
    const arr = map.get(p.conceptId) ?? [];
    arr.push(p);
    map.set(p.conceptId, arr);
  }

  const byId = new Map(
    rows.map((r) => [r.id, hydrateConcept(r, map.get(r.id) ?? [])])
  );
  return ids
    .map((id) => byId.get(id))
    .filter((c): c is HydratedConcept => Boolean(c));
}

export async function syncConceptScores(conceptId: string): Promise<ComputedScorecard> {
  const db = await ensureDbReady();
  const hydrated = await getConceptById(conceptId);
  if (!hydrated) throw new Error("Concept not found.");

  const sc = hydrated.scorecard;
  const hasAnyScore = sc.total_scored_weight > 0;

  await db
    .update(concepts)
    .set({
      aiBaselineScore: hasAnyScore ? sc.ai_baseline_score : null,
      adjustedScore: hasAnyScore ? sc.adjusted_score : null,
      aiVerdict: hasAnyScore ? sc.ai_verdict : null,
      updatedAt: Date.now(),
    })
    .where(eq(concepts.id, conceptId));

  return sc;
}

export function buildCarryForwardSummaries(
  concept: HydratedConcept,
  excludePillarNumber: number
): PillarSummaryForCarryForward[] {
  return concept.pillars
    .filter(
      (p) =>
        p.pillarNumber !== excludePillarNumber &&
        p.pillarNumber <= 6 &&
        (p.synthesis !== null ||
          Boolean(p.operatorTakeawayMd) ||
          Boolean(p.founderContextInput) ||
          p.evidence.some((e) => e.source_type === "founder_field_note"))
    )
    .map((p) => ({
      pillar_number: p.pillarNumber,
      title: PILLAR_TITLES[p.pillarNumber],
      status: p.status,
      ai_score: p.aiScore,
      founder_score_override: p.founderScoreOverride,
      override_reason: p.overrideReason,
      founder_conviction: p.founderConviction,
      founder_context_input: p.founderContextInput,
      operator_takeaway_md: p.operatorTakeawayMd,
      active_red_flags: p.redFlags.filter((f) => f.disposition === "active"),
      mitigated_or_dismissed_flags: p.redFlags.filter(
        (f) => f.disposition !== "active"
      ),
      founder_field_notes: p.evidence.filter(
        (e) => e.source_type === "founder_field_note"
      ),
      headline: p.synthesis?.headline ?? null,
      summary: p.synthesis?.summary ?? null,
    }));
}

export function toMemoConceptData(concept: HydratedConcept): MemoConceptData {
  return {
    id: concept.id,
    title: concept.title,
    status: concept.status,
    founderDesignation: concept.founderDesignation,
    businessArchetype: concept.businessArchetype,
    brief: concept.brief,
    founderOverrideText: concept.founderOverrideText,
    founderVerdict: concept.founderVerdict,
    founderConvictionMemo: concept.founderConvictionMemo,
    scorecard: concept.scorecard,
    updatedAt: concept.updatedAt,
    pillars: concept.pillars.map((p) => ({
      pillarNumber: p.pillarNumber,
      status: p.status,
      founderContextInput: p.founderContextInput,
      operatorTakeawayMd: p.operatorTakeawayMd,
      founderConviction: p.founderConviction,
      aiScore: p.aiScore,
      founderScoreOverride: p.founderScoreOverride,
      overrideReason: p.overrideReason,
      synthesis: p.synthesis,
      evidence: p.evidence,
      redFlags: p.redFlags,
      dataGaps: p.dataGaps,
    })),
  };
}

export async function getPillarMessages(
  conceptId: string,
  pillarNumber: number
) {
  const db = await ensureDbReady();
  return db
    .select()
    .from(pillarMessages)
    .where(eq(pillarMessages.conceptId, conceptId))
    .orderBy(pillarMessages.createdAt)
    .then((rows) => rows.filter((r) => r.pillarNumber === pillarNumber));
}
