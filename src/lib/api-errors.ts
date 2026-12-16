import { NextResponse } from "next/server";
import { SpendCapExceededError } from "@/lib/cache";

/**
 * Convert a DataForSEO or Gemini monthly spend-cap violation into a consistent HTTP 402 response.
 */
export function spendCapErrorResponse(err: unknown): NextResponse | null {
  if (!(err instanceof SpendCapExceededError)) return null;
  return NextResponse.json(
    {
      error: err.message,
      code: "SPEND_CAP_EXCEEDED",
      provider: err.provider,
      currentSpendUsd: err.currentSpendUsd,
      estimatedCostUsd: err.estimatedCostUsd,
      capUsd: err.capUsd,
    },
    { status: 402 }
  );
}
