import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import { concepts } from "@/db/schema";
import {
  getConceptById,
  slugifyTitle,
  syncConceptScores,
} from "@/lib/concepts";
import { normalizeWeights } from "@/lib/scoring";
import { isFounderDesignation } from "@/lib/designations";
import type {
  BusinessArchetype,
  ConceptBrief,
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
      founderOverrideText?: string | null;
      scorecardWeights?: Partial<ScorecardWeights>;
      founderVerdict?: VerdictValue | null;
      founderConvictionMemo?: string | null;
      shareEnabled?: boolean;
    };

    const updates: Record<string, unknown> = {
      updatedAt: Date.now(),
    };

    if (typeof body.title === "string" && body.title.trim()) {
      updates.title = body.title.trim();
      updates.slug = slugifyTitle(body.title.trim());
    }
    if (body.status) updates.status = body.status;
    if (body.founderDesignation !== undefined) {
      if (
        body.founderDesignation !== null &&
        !isFounderDesignation(body.founderDesignation)
      ) {
        return NextResponse.json(
          { error: "Invalid founderDesignation value." },
          { status: 400 }
        );
      }
      updates.founderDesignation = body.founderDesignation;
    }
    if (body.businessArchetype) updates.businessArchetype = body.businessArchetype;
    if (typeof body.rawIntakeText === "string") {
      updates.rawIntakeText = body.rawIntakeText;
    }
    if (body.brief) {
      updates.conceptBriefJson = JSON.stringify(body.brief);
    }
    if (body.founderOverrideText !== undefined) {
      updates.founderOverrideText = body.founderOverrideText;
    }
    if (body.scorecardWeights) {
      updates.scorecardWeightsJson = JSON.stringify(
        normalizeWeights(body.scorecardWeights)
      );
    }
    if (body.founderVerdict !== undefined) {
      updates.founderVerdict = body.founderVerdict;
      if (body.founderVerdict === "GO") updates.status = "go";
      else if (body.founderVerdict === "PIVOT") updates.status = "pivot";
      else if (body.founderVerdict === "NO-GO") updates.status = "no_go";
    }
    if (body.founderConvictionMemo !== undefined) {
      updates.founderConvictionMemo = body.founderConvictionMemo;
    }
    if (typeof body.shareEnabled === "boolean") {
      updates.shareEnabled = body.shareEnabled;
    }

    const db = await ensureDbReady();
    await db.update(concepts).set(updates).where(eq(concepts.id, id));
    await syncConceptScores(id);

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
