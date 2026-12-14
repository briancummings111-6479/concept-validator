import { NextResponse } from "next/server";
import { getConceptById } from "@/lib/concepts";
import { planPillarQueries } from "@/lib/pillars/runner";

export const maxDuration = 120;

export async function POST(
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

    const body = (await request.json().catch(() => ({}))) as {
      founderContextInput?: string | null;
    };

    const plan = await planPillarQueries({
      concept,
      pillarNumber,
      founderContextInput: body.founderContextInput,
    });

    return NextResponse.json({ queryPlan: plan });
  } catch (err) {
    console.error("POST plan-queries error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to plan pillar queries.",
      },
      { status: 500 }
    );
  }
}
