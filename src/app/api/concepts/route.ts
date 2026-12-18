import { NextResponse } from "next/server";
import { createConceptRecord, listAllConcepts } from "@/lib/concepts";
import { getCacheStats } from "@/lib/cache";
import {
  getMonthlyGeminiSpendCapUsd,
  getMonthlySpendCapUsd,
  getOfflineDemoMode,
} from "@/lib/settings";
import { isFounderDesignation } from "@/lib/designations";
import { sanitizeConceptGoals } from "@/lib/model-adaptation";
import type {
  BusinessArchetype,
  ConceptBrief,
  ConceptGoals,
  ConceptStatus,
  FounderDesignation,
} from "@/lib/types";

export async function GET() {
  try {
    const [
      items,
      cacheStats,
      monthlySpendCapUsd,
      monthlyGeminiSpendCapUsd,
      offlineDemoMode,
    ] = await Promise.all([
      listAllConcepts(),
      getCacheStats(),
      getMonthlySpendCapUsd(),
      getMonthlyGeminiSpendCapUsd(),
      getOfflineDemoMode(),
    ]);
    return NextResponse.json({
      concepts: items,
      monthlyDataForSeoSpendUsd: cacheStats.monthlyDataForSeoSpendUsd,
      monthlySpendCapUsd,
      monthlyGeminiSpendUsd: cacheStats.monthlyGeminiSpendUsd,
      monthlyGeminiSpendCapUsd,
      offlineDemoMode,
    });
  } catch (err) {
    console.error("GET /api/concepts error:", err);
    return NextResponse.json(
      { error: "Failed to list concepts." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      title?: string;
      rawIntakeText?: string;
      status?: ConceptStatus;
      founderDesignation?: FounderDesignation | null;
      businessArchetype?: BusinessArchetype;
      brief?: ConceptBrief | null;
      goals?: ConceptGoals | null;
      founderOverrideText?: string | null;
      parentConceptId?: string | null;
      forkReason?: "wedge_split" | "pivot_v2" | "model_pivot" | null;
    };

    const title = (body.title || "").trim() || "Untitled Business Concept";
    const created = await createConceptRecord({
      title,
      rawIntakeText: body.rawIntakeText ?? "",
      status: body.status ?? "in_progress",
      founderDesignation: isFounderDesignation(body.founderDesignation)
        ? body.founderDesignation
        : null,
      businessArchetype: body.businessArchetype ?? "other",
      brief: body.brief ?? null,
      goals: sanitizeConceptGoals(body.goals),
      founderOverrideText: body.founderOverrideText ?? null,
      parentConceptId: body.parentConceptId ?? null,
      forkReason: body.forkReason ?? null,
    });

    return NextResponse.json({ concept: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/concepts error:", err);
    return NextResponse.json(
      { error: "Failed to create concept." },
      { status: 500 }
    );
  }
}
