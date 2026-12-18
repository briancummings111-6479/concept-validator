import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import { concepts } from "@/db/schema";
import {
  applyConceptModelAdaptation,
  getConceptById,
  slugifyTitle,
  syncConceptScores,
} from "@/lib/concepts";
import { normalizeWeights } from "@/lib/scoring";
import { isFounderDesignation } from "@/lib/designations";
import { sanitizeConceptGoals } from "@/lib/model-adaptation";
import type {
  BusinessArchetype,
  ConceptBrief,
  ConceptGoals,
  ConceptStatus,
  FounderDesignation,
  ScorecardWeights,
  VerdictValue,
} from "@/lib/types";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const concept = await getConceptById(id);
    if (!concept) {
      return NextResponse.json({ error: "Concept not found." }, { status: 404 });
    }
    return NextResponse.json({ concept });
  } catch (err) {
    console.error("GET /api/concepts/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load concept." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const existing = await getConceptById(id);
    if (!existing) {
      return NextResponse.json({ error: "Concept not found." }, { status: 404 });
    }

    const body = (await request.json()) as {
      title?: string;
      status?: ConceptStatus;
      founderDesignation?: FounderDesignation | null;
      businessArchetype?: BusinessArchetype;
      rawIntakeText?: string;
      brief?: ConceptBrief;
      goals?: ConceptGoals | null;
      founderOverrideText?: string | null;
      adaptationReason?: string;
      affectedPillars?: number[];
      clearStaleOverrides?: boolean;
      scorecardWeights?: Partial<ScorecardWeights>;
      founderVerdict?: VerdictValue | null;
      founderConvictionMemo?: string | null;
      shareEnabled?: boolean;
    };

    const hasModelFields =
      body.businessArchetype !== undefined ||
      body.brief !== undefined ||
      body.goals !== undefined ||
      body.founderOverrideText !== undefined;

    if (
      body.founderDesignation !== undefined &&
      body.founderDesignation !== null &&
      !isFounderDesignation(body.founderDesignation)
    ) {
      return NextResponse.json(
        { error: "Invalid founderDesignation value." },
        { status: 400 }
      );
    }

    const db = await ensureDbReady();

    if (hasModelFields) {
      await applyConceptModelAdaptation({
        conceptId: id,
        title: typeof body.title === "string" ? body.title : undefined,
        status: body.status,
        founderDesignation: body.founderDesignation,
        businessArchetype: body.businessArchetype,
        rawIntakeText: body.rawIntakeText,
        brief: body.brief,
        goals:
          body.goals !== undefined ? sanitizeConceptGoals(body.goals) : undefined,
        founderOverrideText: body.founderOverrideText,
        reason: body.adaptationReason,
        affectedPillarsOverride: Array.isArray(body.affectedPillars)
          ? body.affectedPillars
          : undefined,
        clearStaleOverrides: body.clearStaleOverrides,
      });
    }

    const secondaryUpdates: Record<string, unknown> = {
      updatedAt: Date.now(),
    };
    let hasSecondary = false;

    if (!hasModelFields) {
      if (typeof body.title === "string" && body.title.trim()) {
        secondaryUpdates.title = body.title.trim();
        secondaryUpdates.slug = slugifyTitle(body.title.trim());
        hasSecondary = true;
      }
      if (body.status) {
        secondaryUpdates.status = body.status;
        hasSecondary = true;
      }
      if (body.founderDesignation !== undefined) {
        secondaryUpdates.founderDesignation = body.founderDesignation;
        hasSecondary = true;
      }
      if (typeof body.rawIntakeText === "string") {
        secondaryUpdates.rawIntakeText = body.rawIntakeText;
        hasSecondary = true;
      }
    }
    if (body.scorecardWeights) {
      secondaryUpdates.scorecardWeightsJson = JSON.stringify(
        normalizeWeights(body.scorecardWeights)
      );
      hasSecondary = true;
    }
    if (body.founderVerdict !== undefined) {
      secondaryUpdates.founderVerdict = body.founderVerdict;
      if (body.founderVerdict === "GO") secondaryUpdates.status = "go";
      else if (body.founderVerdict === "PIVOT") secondaryUpdates.status = "pivot";
      else if (body.founderVerdict === "NO-GO") secondaryUpdates.status = "no_go";
      hasSecondary = true;
    }
    if (body.founderConvictionMemo !== undefined) {
      secondaryUpdates.founderConvictionMemo = body.founderConvictionMemo;
      hasSecondary = true;
    }
    if (typeof body.shareEnabled === "boolean") {
      secondaryUpdates.shareEnabled = body.shareEnabled;
      hasSecondary = true;
    }

    if (hasSecondary) {
      await db.update(concepts).set(secondaryUpdates).where(eq(concepts.id, id));
      await syncConceptScores(id);
    }

    const updated = await getConceptById(id);
    return NextResponse.json({ concept: updated });
  } catch (err) {
    console.error("PATCH /api/concepts/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update concept." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = await ensureDbReady();
    await db.delete(concepts).where(eq(concepts.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/concepts/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete concept." },
      { status: 500 }
    );
  }
}
