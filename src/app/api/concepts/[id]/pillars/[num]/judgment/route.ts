import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import { pillarRuns } from "@/db/schema";
import { getConceptById, syncConceptScores } from "@/lib/concepts";
import type {
  DataGapItem,
  EvidenceItem,
  FounderConviction,
  PillarQueryPlan,
  PillarStatus,
  RedFlagItem,
} from "@/lib/types";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; num: string }> }
) {
  try {
    const { id, num } = await context.params;
    const pillarNumber = Number(num);
    if (!Number.isInteger(pillarNumber) || pillarNumber < 1 || pillarNumber > 7) {
      return NextResponse.json(
        { error: "Invalid pillar number (expected 1-7)." },
        { status: 400 }
      );
    }

    const concept = await getConceptById(id);
    if (!concept) {
      return NextResponse.json({ error: "Concept not found." }, { status: 404 });
    }
    const pillar = concept.pillars.find((p) => p.pillarNumber === pillarNumber);
    if (!pillar) {
      return NextResponse.json({ error: "Pillar not found." }, { status: 404 });
    }

    const body = (await request.json()) as {
      status?: PillarStatus;
      founderContextInput?: string | null;
      operatorTakeawayMd?: string | null;
      founderConviction?: FounderConviction;
      founderScoreOverride?: number | null;
      overrideReason?: string | null;
      redFlags?: RedFlagItem[];
      dataGaps?: DataGapItem[];
      proposedQueries?: PillarQueryPlan;
      addFieldNote?: {
        quote_or_fact: string;
        source_label?: string;
        source_url?: string;
      };
      removeEvidenceId?: string;
      acknowledgeStale?: boolean;
    };

    const updates: Record<string, unknown> = {
      updatedAt: Date.now(),
    };

    if (body.status) updates.status = body.status;
    if (body.acknowledgeStale === true) {
      updates.evaluatedModelRevision = concept.modelRevision;
      updates.staleReason = null;
    }
    if (body.founderContextInput !== undefined) {
      updates.founderContextInput = body.founderContextInput;
    }
    if (body.operatorTakeawayMd !== undefined) {
      updates.operatorTakeawayMd = body.operatorTakeawayMd;
    }
    if (body.founderConviction !== undefined) {
      updates.founderConviction = body.founderConviction;
    }
    if (body.founderScoreOverride !== undefined) {
      updates.founderScoreOverride =
        body.founderScoreOverride === null
          ? null
          : Math.max(0, Math.min(100, Math.round(Number(body.founderScoreOverride))));
    }
    if (body.overrideReason !== undefined) {
      updates.overrideReason = body.overrideReason;
    }
    if (Array.isArray(body.redFlags)) {
      updates.redFlagsJson = JSON.stringify(body.redFlags);
    }
    if (Array.isArray(body.dataGaps)) {
      updates.dataGapsJson = JSON.stringify(body.dataGaps);
    }
    if (body.proposedQueries) {
      updates.proposedQueriesJson = JSON.stringify(body.proposedQueries);
    }

    let nextEvidence: EvidenceItem[] | null = null;
    if (body.addFieldNote && body.addFieldNote.quote_or_fact?.trim()) {
      const noteItem: EvidenceItem = {
        id: `founder-note-${crypto.randomUUID().slice(0, 8)}`,
        quote_or_fact: body.addFieldNote.quote_or_fact.trim(),
        source_type: "founder_field_note",
        source_label:
          body.addFieldNote.source_label?.trim() || "Founder Field Note",
        source_url: body.addFieldNote.source_url?.trim().startsWith("http")
          ? body.addFieldNote.source_url.trim()
          : undefined,
        created_at: new Date().toISOString(),
      };
      nextEvidence = [noteItem, ...pillar.evidence];
    }

    if (body.removeEvidenceId) {
      const base = nextEvidence ?? pillar.evidence;
      nextEvidence = base.filter((e) => e.id !== body.removeEvidenceId);
    }

    if (nextEvidence !== null) {
      updates.evidenceBundleJson = JSON.stringify(nextEvidence);
    }

    const db = await ensureDbReady();
    await db
      .update(pillarRuns)
      .set(updates)
      .where(
        and(
          eq(pillarRuns.conceptId, id),
          eq(pillarRuns.pillarNumber, pillarNumber)
        )
      );

    await syncConceptScores(id);
    const updated = await getConceptById(id);
    return NextResponse.json({ concept: updated });
  } catch (err) {
    console.error("PATCH pillar judgment error:", err);
    return NextResponse.json(
      { error: "Failed to save founder judgment." },
      { status: 500 }
    );
  }
}
