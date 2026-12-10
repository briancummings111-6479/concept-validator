import { NextResponse } from "next/server";
import { SpendCapExceededError } from "@/lib/cache";
import { runPillarEvaluation } from "@/lib/pillars/runner";
import type { PillarQueryPlan } from "@/lib/types";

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

    const body = (await request.json().catch(() => ({}))) as {
      founderContextInput?: string | null;
      queryPlanOverride?: Partial<PillarQueryPlan>;
      forceRefresh?: boolean;
    };

    const result = await runPillarEvaluation({
      conceptId: id,
      pillarNumber,
      founderContextInput: body.founderContextInput,
      queryPlanOverride: body.queryPlanOverride,
      forceRefresh: Boolean(body.forceRefresh),
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("POST pillar run error:", err);
    if (err instanceof SpendCapExceededError) {
      return NextResponse.json(
        {
          error: err.message,
          code: "SPEND_CAP_EXCEEDED",
          currentSpendUsd: err.currentSpendUsd,
          estimatedCostUsd: err.estimatedCostUsd,
          capUsd: err.capUsd,
        },
        { status: 402 }
      );
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to run pillar evaluation.",
      },
      { status: 500 }
    );
  }
}
