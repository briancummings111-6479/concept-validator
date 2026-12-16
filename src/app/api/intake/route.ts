import { NextResponse } from "next/server";
import { spendCapErrorResponse } from "@/lib/api-errors";
import { runSmartIntake } from "@/lib/pillars/runner";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      rawNotes?: string;
      history?: { role: "user" | "assistant"; content: string }[];
      founderOverrideText?: string | null;
      founderProfileId?: string | null;
    };

    const rawNotes = String(body.rawNotes ?? "").trim();
    if (!rawNotes) {
      return NextResponse.json(
        { error: "Please enter a rough idea or brain dump first." },
        { status: 400 }
      );
    }

    const result = await runSmartIntake({
      rawNotes,
      history: Array.isArray(body.history) ? body.history : [],
      founderOverrideText: body.founderOverrideText ?? null,
      founderProfileId: body.founderProfileId ?? null,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/intake error:", err);
    const capResponse = spendCapErrorResponse(err);
    if (capResponse) return capResponse;
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to run concept intake.",
      },
      { status: 500 }
    );
  }
}
