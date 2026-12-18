import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import { pillarRuns } from "@/db/schema";
import {
  createConceptRecord,
  getConceptById,
  syncConceptScores,
} from "@/lib/concepts";
import {
  VALID_BUSINESS_ARCHETYPES,
  diffConceptModel,
  sanitizeConceptGoals,
} from "@/lib/model-adaptation";
import type {
  BusinessArchetype,
  ConceptBrief,
  ConceptGoals,
  ConceptStatus,
  ModelPivotEntry,
} from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const parent = await getConceptById(id);
    if (!parent) {
      return NextResponse.json(
        { error: "Parent concept not found." },
        { status: 404 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      mode?: "pivot_v2" | "wedge_split" | "model_pivot";
      title?: string;
      status?: ConceptStatus;
      businessArchetype?: BusinessArchetype;
      briefOverride?: Partial<ConceptBrief>;
      goalsOverride?: ConceptGoals | null;
      founderOverrideText?: string | null;
      rawIntakeNote?: string;
      pivotReason?: string;
      carryOverPillars?: number[];
      carryOverEvidenceOnlyPillars?: number[];
    };

    const mode =
      body.mode === "wedge_split"
        ? "wedge_split"
        : body.mode === "model_pivot"
          ? "model_pivot"
          : "pivot_v2";
    const baseBrief: ConceptBrief = parent.brief ?? {
      target_customer: "",
      core_problem_hypothesis: "",
      delivery_mechanism: "",
      monetization_model: "",
      founder_background: "",
    };

    const nextBrief: ConceptBrief = {
      ...baseBrief,
      ...(body.briefOverride ?? {}),
    };

    const nextArchetype: BusinessArchetype =
      body.businessArchetype &&
      VALID_BUSINESS_ARCHETYPES.has(body.businessArchetype)
        ? body.businessArchetype
        : parent.businessArchetype;

    const nextGoals =
      body.goalsOverride !== undefined
        ? sanitizeConceptGoals(body.goalsOverride)
        : parent.goals;

    const nextOverrideText =
      body.founderOverrideText !== undefined
        ? body.founderOverrideText
        : parent.founderOverrideText;

    const defaultTitle =
      mode === "wedge_split"
        ? body.title || `${parent.title} (Wedge)`
        : mode === "model_pivot"
          ? body.title || `${parent.title} (Model Variant)`
          : body.title || `${parent.title} (Pivot v2)`;

    const diff = diffConceptModel(
      {
        title: parent.title,
        businessArchetype: parent.businessArchetype,
        brief: parent.brief,
        goals: parent.goals,
        founderOverrideText: parent.founderOverrideText,
      },
      {
        title: defaultTitle,
        businessArchetype: nextArchetype,
        brief: nextBrief,
        goals: nextGoals,
        founderOverrideText: nextOverrideText,
      }
    );

    const now = Date.now();
    const initialHistory: ModelPivotEntry[] = [];
    if (body.pivotReason?.trim() || diff.hasMaterialChange) {
      initialHistory.push({
        id: `piv-${crypto.randomUUID().slice(0, 8)}`,
        revision: 1,
        created_at: now,
        trigger_pillar: null,
        reason:
          body.pivotReason?.trim() ||
          `Forked from "${parent.title}" (${diff.changesSummary})`,
        changes_summary: diff.hasMaterialChange
          ? diff.changesSummary
          : `Forked variant from "${parent.title}"`,
        changed_fields: diff.changedFields,
        affected_pillars: diff.recommendedAffectedPillars,
        before: {
          title: parent.title,
          businessArchetype: parent.businessArchetype,
          brief: parent.brief,
          goals: parent.goals,
          founderOverrideText: parent.founderOverrideText,
        },
        after: {
          title: defaultTitle,
          businessArchetype: nextArchetype,
          brief: nextBrief,
          goals: nextGoals,
          founderOverrideText: nextOverrideText,
        },
      });
    }

    const created = await createConceptRecord({
      title: defaultTitle,
      status: body.status ?? (mode === "wedge_split" ? "backlog" : "in_progress"),
      businessArchetype: nextArchetype,
      parentConceptId: parent.id,
      forkReason: mode,
      rawIntakeText: body.rawIntakeNote || parent.rawIntakeText,
      brief: nextBrief,
      goals: nextGoals,
      pivotHistory: initialHistory,
      founderOverrideText: nextOverrideText,
    });

    const fullCarrySet = new Set(
      (body.carryOverPillars ?? []).filter(
        (n) => Number.isInteger(n) && n >= 1 && n <= 7
      )
    );
    const evidenceOnlySet = new Set(
      (body.carryOverEvidenceOnlyPillars ?? []).filter(
        (n) => Number.isInteger(n) && n >= 1 && n <= 7 && !fullCarrySet.has(n)
      )
    );

    if (fullCarrySet.size > 0 || evidenceOnlySet.size > 0) {
      const db = await ensureDbReady();
      for (const p of parent.pillars) {
        if (fullCarrySet.has(p.pillarNumber)) {
          await db
            .update(pillarRuns)
            .set({
              status: p.status,
              founderContextInput: p.founderContextInput,
              proposedQueriesJson: p.proposedQueries
                ? JSON.stringify(p.proposedQueries)
                : null,
              executedQueriesJson: p.executedQueries
                ? JSON.stringify(p.executedQueries)
                : null,
              evidenceBundleJson: JSON.stringify(p.evidence),
              synthesisJson: p.synthesis ? JSON.stringify(p.synthesis) : null,
              operatorTakeawayMd: p.operatorTakeawayMd,
              founderConviction: p.founderConviction,
              redFlagsJson: JSON.stringify(p.redFlags),
              dataGapsJson: JSON.stringify(p.dataGaps),
              aiScore: p.aiScore,
              founderScoreOverride: p.founderScoreOverride,
              overrideReason: p.overrideReason,
              evaluatedModelRevision: 1,
              staleReason: null,
              updatedAt: now,
            })
            .where(
              and(
                eq(pillarRuns.conceptId, created.id),
                eq(pillarRuns.pillarNumber, p.pillarNumber)
              )
            );
        } else if (evidenceOnlySet.has(p.pillarNumber)) {
          await db
            .update(pillarRuns)
            .set({
              status: "ready",
              founderContextInput: p.founderContextInput,
              evidenceBundleJson: JSON.stringify(p.evidence),
              executedQueriesJson: p.executedQueries
                ? JSON.stringify(p.executedQueries)
                : null,
              synthesisJson: null,
              aiScore: null,
              evaluatedModelRevision: null,
              staleReason: null,
              updatedAt: now,
            })
            .where(
              and(
                eq(pillarRuns.conceptId, created.id),
                eq(pillarRuns.pillarNumber, p.pillarNumber)
              )
            );
        }
      }
      await syncConceptScores(created.id);
    }

    const reloaded = (await getConceptById(created.id)) ?? created;
    return NextResponse.json({ concept: reloaded }, { status: 201 });
  } catch (err) {
    console.error("POST /api/concepts/[id]/fork error:", err);
    return NextResponse.json(
      { error: "Failed to fork concept." },
      { status: 500 }
    );
  }
}
