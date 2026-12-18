import { NextResponse } from "next/server";
import { spendCapErrorResponse } from "@/lib/api-errors";
import { runPillarEvaluation } from "@/lib/pillars/runner";
import type { PillarQueryPlan } from "@/lib/types";

export const maxDuration = 300;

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
      reuseExistingEvidence?: boolean;
      regenerateQueries?: boolean;
      clearPriorScoreOverride?: boolean;
    };

    const result = await runPillarEvaluation({
      conceptId: id,
      pillarNumber,
      founderContextInput: body.founderContextInput,
      queryPlanOverride: body.queryPlanOverride,
      forceRefresh: Boolean(body.forceRefresh),
      reuseExistingEvidence: Boolean(body.reuseExistingEvidence),
      regenerateQueries: Boolean(body.regenerateQueries),
      clearPriorScoreOverride: Boolean(body.clearPriorScoreOverride),
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("POST pillar run error:", err);
    const capResponse = spendCapErrorResponse(err);
    if (capResponse) return capResponse;
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to run pillar evaluation.",
      },
      { status: 500 }
    );
  }
}
