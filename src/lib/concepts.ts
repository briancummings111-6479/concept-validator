import crypto from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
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
  type ConceptGoals,
  type ConceptStatus,
  type DataGapItem,
  type EvidenceItem,
  type ForkReason,
  type FounderConviction,
  type FounderDesignation,
  type ModelPivotEntry,
  type ModelSnapshot,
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
import { diffConceptModel, sanitizeConceptGoals } from "./model-adaptation";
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
  evaluatedModelRevision: number | null;
  staleReason: string | null;
  isStale: boolean;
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
  goals: ConceptGoals | null;
  modelRevision: number;
  pivotHistory: ModelPivotEntry[];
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

export function hydratePillarRow(
  row: PillarRunRow,
  conceptModelRevision = 1
): HydratedPillar {
  const status = (row.status as PillarStatus) || "ready";
  const synthesis = safeJsonParse<PillarSynthesis | Pillar7Synthesis | null>(
    row.synthesisJson,
    null
  );
  const aiScore = row.aiScore ?? null;
  const evaluatedModelRevision = row.evaluatedModelRevision ?? null;
  const staleReason = row.staleReason ?? null;
  const hasRunContent =
    synthesis !== null || aiScore !== null || status !== "ready";
  const isStale =
    hasRunContent &&
    (Boolean(staleReason) ||
      (evaluatedModelRevision !== null &&
        evaluatedModelRevision < conceptModelRevision));

  return {
    id: row.id,
    conceptId: row.conceptId,
    pillarNumber: row.pillarNumber,
    status,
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
    synthesis,
    operatorTakeawayMd: row.operatorTakeawayMd ?? null,
    founderConviction: (row.founderConviction as FounderConviction) ?? null,
    redFlags: safeJsonParse<RedFlagItem[]>(row.redFlagsJson, []),
    dataGaps: safeJsonParse<DataGapItem[]>(row.dataGapsJson, []),
    aiScore,
    founderScoreOverride: row.founderScoreOverride ?? null,
    overrideReason: row.overrideReason ?? null,
    evaluatedModelRevision,
    staleReason,
    isStale,
    updatedAt: row.updatedAt,
  };
}

export function hydrateConcept(
  row: ConceptRow,
  pillarRows: PillarRunRow[]
): HydratedConcept {
  const modelRevision =
    typeof row.modelRevision === "number" && Number.isFinite(row.modelRevision)
      ? Math.max(1, Math.round(row.modelRevision))
      : 1;

  const sortedPillars = [...pillarRows]
    .sort((a, b) => a.pillarNumber - b.pillarNumber)
    .map((p) => hydratePillarRow(p, modelRevision));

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
      isStale: p.isStale,
    })),
    weights
  );

  const parsedGoals = safeJsonParse<ConceptGoals | null>(
    row.conceptGoalsJson,
    null
  );
  const parsedPivotHistory = safeJsonParse<ModelPivotEntry[]>(
    row.pivotHistoryJson,
    []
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
    goals: sanitizeConceptGoals(parsedGoals),
    modelRevision,
    pivotHistory: Array.isArray(parsedPivotHistory) ? parsedPivotHistory : [],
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
  goals?: ConceptGoals | null;
  pivotHistory?: ModelPivotEntry[];
  founderOverrideText?: string | null;
  parentConceptId?: string | null;
  forkReason?: ForkReason;
}): Promise<HydratedConcept> {
  const db = await ensureDbReady();
  const id = crypto.randomUUID();
  const now = Date.now();
  const weights = await getDefaultWeights();
  const shareToken = crypto.randomBytes(16).toString("hex");
  const cleanGoals = sanitizeConceptGoals(params.goals);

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
    conceptGoalsJson: cleanGoals ? JSON.stringify(cleanGoals) : null,
    modelRevision: 1,
    pivotHistoryJson: JSON.stringify(params.pivotHistory ?? []),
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

export async function applyConceptModelAdaptation(params: {
  conceptId: string;
  title?: string;
  status?: ConceptStatus;
  founderDesignation?: FounderDesignation | null;
  businessArchetype?: BusinessArchetype;
  rawIntakeText?: string;
  brief?: ConceptBrief | null;
  goals?: ConceptGoals | null;
  founderOverrideText?: string | null;
  reason?: string;
  triggerPillar?: number | null;
  affectedPillarsOverride?: number[];
  clearStaleOverrides?: boolean;
}): Promise<{
  concept: HydratedConcept;
  pivotEntry: ModelPivotEntry | null;
  affectedPillars: number[];
}> {
  const existing = await getConceptById(params.conceptId);
  if (!existing) throw new Error("Concept not found.");

  const nextTitle =
    typeof params.title === "string" && params.title.trim()
      ? params.title.trim()
      : existing.title;
  const nextArchetype = params.businessArchetype ?? existing.businessArchetype;
  const nextBrief = params.brief !== undefined ? params.brief : existing.brief;
  const nextGoals =
    params.goals !== undefined
      ? sanitizeConceptGoals(params.goals)
      : existing.goals;
  const nextOverrideText =
    params.founderOverrideText !== undefined
      ? params.founderOverrideText
      : existing.founderOverrideText;

  const beforeSnapshot: ModelSnapshot = {
    title: existing.title,
    businessArchetype: existing.businessArchetype,
    brief: existing.brief,
    goals: existing.goals,
    founderOverrideText: existing.founderOverrideText,
  };
  const afterSnapshot: ModelSnapshot = {
    title: nextTitle,
    businessArchetype: nextArchetype,
    brief: nextBrief,
    goals: nextGoals,
    founderOverrideText: nextOverrideText,
  };

  const diff = diffConceptModel(beforeSnapshot, afterSnapshot);
  const now = Date.now();
  const db = await ensureDbReady();

  const conceptUpdates: Record<string, unknown> = {
    title: nextTitle,
    slug: slugifyTitle(nextTitle),
    businessArchetype: nextArchetype,
    conceptBriefJson: nextBrief ? JSON.stringify(nextBrief) : null,
    conceptGoalsJson: nextGoals ? JSON.stringify(nextGoals) : null,
    founderOverrideText: nextOverrideText ?? null,
    updatedAt: now,
  };
  if (params.status) conceptUpdates.status = params.status;
  if (params.founderDesignation !== undefined) {
    conceptUpdates.founderDesignation = normalizeFounderDesignation(
      params.founderDesignation
    );
  }
  if (typeof params.rawIntakeText === "string") {
    conceptUpdates.rawIntakeText = params.rawIntakeText;
  }

  let pivotEntry: ModelPivotEntry | null = null;
  let affectedPillars: number[] = [];

  if (diff.hasMaterialChange) {
    const nextRevision = existing.modelRevision + 1;
    affectedPillars = Array.from(
      new Set(
        (params.affectedPillarsOverride ?? diff.recommendedAffectedPillars).filter(
          (n) => Number.isInteger(n) && n >= 1 && n <= 7
        )
      )
    ).sort((a, b) => a - b);

    const reasonText =
      params.reason?.trim() || diff.changesSummary || "Updated business model or goals.";

    pivotEntry = {
      id: `piv-${crypto.randomUUID().slice(0, 8)}`,
      revision: nextRevision,
      created_at: now,
      trigger_pillar:
        typeof params.triggerPillar === "number" ? params.triggerPillar : null,
      reason: reasonText,
      changes_summary: diff.changesSummary,
      changed_fields: diff.changedFields,
      affected_pillars: affectedPillars,
      before: beforeSnapshot,
      after: afterSnapshot,
    };

    const nextHistory = [...existing.pivotHistory, pivotEntry];
    conceptUpdates.modelRevision = nextRevision;
    conceptUpdates.pivotHistoryJson = JSON.stringify(nextHistory);

    await db
      .update(concepts)
      .set(conceptUpdates)
      .where(eq(concepts.id, params.conceptId));

    const affectedSet = new Set(affectedPillars);
    for (const p of existing.pillars) {
      const hasRunContent =
        p.synthesis !== null || p.aiScore !== null || p.status !== "ready";

      if (affectedSet.has(p.pillarNumber)) {
        const pUpdate: Record<string, unknown> = {
          proposedQueriesJson: null,
          updatedAt: now,
        };
        if (hasRunContent) {
          pUpdate.staleReason = reasonText;
          pUpdate.evaluatedModelRevision =
            p.evaluatedModelRevision ?? existing.modelRevision;
          if (params.clearStaleOverrides) {
            pUpdate.founderScoreOverride = null;
            pUpdate.overrideReason = null;
          }
        }
        await db
          .update(pillarRuns)
          .set(pUpdate)
          .where(
            and(
              eq(pillarRuns.conceptId, params.conceptId),
              eq(pillarRuns.pillarNumber, p.pillarNumber)
            )
          );
      } else if (hasRunContent && !p.isStale) {
        await db
          .update(pillarRuns)
          .set({
            evaluatedModelRevision: nextRevision,
            staleReason: null,
          })
          .where(
            and(
              eq(pillarRuns.conceptId, params.conceptId),
              eq(pillarRuns.pillarNumber, p.pillarNumber)
            )
          );
      }
    }
  } else {
    await db
      .update(concepts)
      .set(conceptUpdates)
      .where(eq(concepts.id, params.conceptId));
  }

  await syncConceptScores(params.conceptId);
  const updated = await getConceptById(params.conceptId);
  if (!updated) throw new Error("Failed to reload updated concept.");
  return { concept: updated, pivotEntry, affectedPillars };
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
      ...(p.isStale
        ? {
            evaluated_under_prior_model: true,
            stale_reason: p.staleReason,
          }
        : {}),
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
    goals: concept.goals,
    modelRevision: concept.modelRevision,
    pivotHistory: concept.pivotHistory,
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
      isStale: p.isStale,
      staleReason: p.staleReason,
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
