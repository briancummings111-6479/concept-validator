import { NextResponse } from "next/server";
import { createConceptRecord, getConceptById } from "@/lib/concepts";
import type { ConceptBrief, ConceptStatus } from "@/lib/types";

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
      mode?: "pivot_v2" | "wedge_split";
      title?: string;
      status?: ConceptStatus;
      briefOverride?: Partial<ConceptBrief>;
      rawIntakeNote?: string;
    };

    const mode = body.mode === "wedge_split" ? "wedge_split" : "pivot_v2";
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

    const defaultTitle =
      mode === "wedge_split"
        ? body.title || `${parent.title} (Wedge)`
        : body.title || `${parent.title} (Pivot v2)`;

    const created = await createConceptRecord({
      title: defaultTitle,
      status: body.status ?? (mode === "wedge_split" ? "backlog" : "in_progress"),
      businessArchetype: parent.businessArchetype,
      parentConceptId: parent.id,
      forkReason: mode,
      rawIntakeText: body.rawIntakeNote || parent.rawIntakeText,
      brief: nextBrief,
      founderOverrideText: parent.founderOverrideText,
    });

    return NextResponse.json({ concept: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/concepts/[id]/fork error:", err);
    return NextResponse.json(
      { error: "Failed to fork concept." },
      { status: 500 }
    );
  }
}
