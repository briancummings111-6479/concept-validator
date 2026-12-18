import { NextResponse } from "next/server";
import { spendCapErrorResponse } from "@/lib/api-errors";
import {
  applyConceptModelAdaptation,
  getConceptById,
} from "@/lib/concepts";
import {
  VALID_BUSINESS_ARCHETYPES,
  sanitizeConceptGoals,
} from "@/lib/model-adaptation";
import { draftModelAdaptation } from "@/lib/pillars/runner";
import type { BusinessArchetype, ConceptBrief, ConceptGoals } from "@/lib/types";

export const maxDuration = 60;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const concept = await getConceptById(id);
    if (!concept) {
      return NextResponse.json({ error: "Concept not found." }, { status: 404 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      action?: "draft" | "apply";
      founderIntent?: string;
      triggerPillar?: number | null;
      title?: string;
      businessArchetype?: BusinessArchetype;
      brief?: ConceptBrief;
      goals?: ConceptGoals | null;
      founderOverrideText?: string | null;
      reason?: string;
      affectedPillars?: number[];
      clearStaleOverrides?: boolean;
    };

    if (body.action === "draft") {
      const founderIntent = String(body.founderIntent ?? "").trim();
      if (!founderIntent) {
        return NextResponse.json(
          { error: "Describe how you want to shift the model or goals first." },
          { status: 400 }
        );
      }
      const triggerPillar =
        typeof body.triggerPillar === "number" &&
        Number.isInteger(body.triggerPillar) &&
        body.triggerPillar >= 1 &&
        body.triggerPillar <= 7
          ? body.triggerPillar
          : null;

      const draft = await draftModelAdaptation({
        concept,
        founderIntent,
        triggerPillar,
      });
      return NextResponse.json({ draft });
    }

    if (body.action === "apply") {
      const nextArchetype =
        body.businessArchetype &&
        VALID_BUSINESS_ARCHETYPES.has(body.businessArchetype)
          ? body.businessArchetype
          : concept.businessArchetype;

      const result = await applyConceptModelAdaptation({
        conceptId: id,
        title: typeof body.title === "string" ? body.title : undefined,
        businessArchetype: nextArchetype,
        brief: body.brief ?? concept.brief,
        goals:
          body.goals !== undefined
            ? sanitizeConceptGoals(body.goals)
            : concept.goals,
        founderOverrideText:
          body.founderOverrideText !== undefined
            ? body.founderOverrideText
            : concept.founderOverrideText,
        reason: typeof body.reason === "string" ? body.reason : undefined,
        triggerPillar:
          typeof body.triggerPillar === "number" ? body.triggerPillar : null,
        affectedPillarsOverride: Array.isArray(body.affectedPillars)
          ? body.affectedPillars.filter(
              (n): n is number =>
                typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 7
            )
          : undefined,
        clearStaleOverrides: Boolean(body.clearStaleOverrides),
      });

      return NextResponse.json(result);
    }

    return NextResponse.json(
      { error: 'Invalid action (expected "draft" or "apply").' },
      { status: 400 }
    );
  } catch (err) {
    console.error("POST /api/concepts/[id]/adapt error:", err);
    const capResponse = spendCapErrorResponse(err);
    if (capResponse) return capResponse;
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to adapt concept model.",
      },
      { status: 500 }
    );
  }
}
