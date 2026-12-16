import { createClient } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ensureDbReady, resetDbForTests } from "@/db";
import { spendCapErrorResponse } from "@/lib/api-errors";
import {
  SpendCapExceededError,
  assertWithinGeminiSpendCap,
  calculateGeminiInteractionCostUsd,
  getCacheStats,
  getMonthlyGeminiSpendUsd,
  setCachedPayload,
} from "@/lib/cache";
import {
  DEFAULT_FAST_MODEL,
  generateChallengerReply,
  generateStructuredJson,
  setGeminiClientForTests,
} from "@/lib/clients/gemini";
import {
  getAllSettingsSnapshot,
  getMonthlyGeminiSpendCapUsd,
  setMonthlyGeminiSpendCapUsd,
} from "@/lib/settings";

beforeEach(async () => {
  const client = createClient({ url: ":memory:" });
  resetDbForTests(client);
  await ensureDbReady();
});

afterEach(() => {
  setGeminiClientForTests(null);
});

describe("Gemini 30-day cache & $20/month spend guard", () => {
  it("defaults Monthly Gemini Spend Cap to $20.00 and persists updates", async () => {
    expect(await getMonthlyGeminiSpendCapUsd()).toBe(20.0);

    const saved = await setMonthlyGeminiSpendCapUsd(12.346);
    expect(saved).toBe(12.35);
    expect(await getMonthlyGeminiSpendCapUsd()).toBe(12.35);

    const snapshot = await getAllSettingsSnapshot();
    expect(snapshot.monthlyGeminiSpendCapUsd).toBe(12.35);
  });

  it("calculates Gemini interaction token costs accurately without double-counting", () => {
    const cost = calculateGeminiInteractionCostUsd({
      model: "gemini-4-hydrogen",
      usage: {
        total_input_tokens: 1_000_000,
        total_cached_tokens: 200_000,
        total_output_tokens: 100_000,
        total_thought_tokens: 50_000,
        total_tokens: 1_150_000,
      },
    });
    // 800k * $1.50/M = $1.20; 200k * $0.075/M = $0.015; 150k * $7.50/M = $1.125
    expect(cost).toBeCloseTo(2.34, 5);

    const noDoubleCount = calculateGeminiInteractionCostUsd({
      model: "gemini-4-hydrogen",
      usage: {
        total_input_tokens: 1_000_000,
        total_cached_tokens: 0,
        total_output_tokens: 150_000,
        total_thought_tokens: 50_000,
        total_tokens: 1_150_000,
      },
    });
    // 1M * $1.50/M + 150k * $7.50/M = $1.50 + $1.125 = $2.625
    expect(noDoubleCount).toBeCloseTo(2.625, 5);
  });

  it("caches structured Gemini calls for 30 days and accumulates spend on forceRefresh", async () => {
    let calls = 0;
    setGeminiClientForTests(
      {
        interactions: {
          create: async () => {
            calls += 1;
            return {
              status: "completed",
              output_text: JSON.stringify({ ok: true, run: calls }),
              usage: {
                total_input_tokens: 10_000,
                total_cached_tokens: 0,
                total_output_tokens: 2_000,
                total_thought_tokens: 0,
                total_tokens: 12_000,
              },
            };
          },
        },
      },
      0,
      { enforceCacheAndCap: true }
    );

    // On DEFAULT_FAST_MODEL (or hydrogen fallback in rates): track expected single-call cost
    const singleCallCost = calculateGeminiInteractionCostUsd({
      model: DEFAULT_FAST_MODEL,
      usage: {
        total_input_tokens: 10_000,
        total_cached_tokens: 0,
        total_output_tokens: 2_000,
        total_thought_tokens: 0,
        total_tokens: 12_000,
      },
    });

    const first = await generateStructuredJson<{ ok: boolean; run: number }>({
      tier: "fast",
      systemInstruction: "Return JSON.",
      prompt: "Plan queries for Mobile Dog Grooming",
      thinkingLevel: "low",
    });
    expect(calls).toBe(1);
    expect(first.data).toEqual({ ok: true, run: 1 });
    expect(await getMonthlyGeminiSpendUsd()).toBeCloseTo(singleCallCost, 5);

    // Repeat identical call hits 30-day cache at $0 extra spend
    const cachedHit = await generateStructuredJson<{ ok: boolean; run: number }>({
      tier: "fast",
      systemInstruction: "Return JSON.",
      prompt: "Plan queries for Mobile Dog Grooming",
      thinkingLevel: "low",
    });
    expect(calls).toBe(1);
    expect(cachedHit.data).toEqual({ ok: true, run: 1 });
    expect(await getMonthlyGeminiSpendUsd()).toBeCloseTo(singleCallCost, 5);

    // forceRefresh bypasses cache, executes live call, and accumulates month spend cleanly
    const refreshed = await generateStructuredJson<{ ok: boolean; run: number }>({
      tier: "fast",
      systemInstruction: "Return JSON.",
      prompt: "Plan queries for Mobile Dog Grooming",
      thinkingLevel: "low",
      forceRefresh: true,
    });
    expect(calls).toBe(2);
    expect(refreshed.data).toEqual({ ok: true, run: 2 });
    expect(await getMonthlyGeminiSpendUsd()).toBeCloseTo(singleCallCost * 2, 5);

    const stats = await getCacheStats();
    expect(stats.geminiEntries).toBe(1);
    expect(stats.monthlyGeminiSpendUsd).toBeCloseTo(singleCallCost * 2, 5);
  });

  it("blocks uncached calls when monthly spend exceeds default $20 cap while allowing cached hits", async () => {
    let calls = 0;
    setGeminiClientForTests(
      {
        interactions: {
          create: async () => {
            calls += 1;
            return {
              status: "completed",
              output_text: JSON.stringify({ cached: true }),
              usage: {
                total_input_tokens: 1_000,
                total_output_tokens: 500,
              },
            };
          },
        },
      },
      0,
      { enforceCacheAndCap: true }
    );

    // Populate one cached entry first
    await generateStructuredJson<{ cached: boolean }>({
      tier: "fast",
      systemInstruction: "Return JSON.",
      prompt: "Already cached prompt",
      thinkingLevel: "low",
    });
    expect(calls).toBe(1);

    // Push month-to-date Gemini spend right up to $19.999 under the default $20.00 cap
    const priorSpend = await getMonthlyGeminiSpendUsd();
    await setCachedPayload({
      provider: "gemini",
      endpoint: "interactions.create.json",
      payload: { seed: "near-cap" },
      requestSummary: "Seed near $20 cap",
      responseData: { seeded: true },
      costUsd: 19.999 - priorSpend,
    });

    // Already-cached prompt STILL returns at $0 even near cap
    const hit = await generateStructuredJson<{ cached: boolean }>({
      tier: "fast",
      systemInstruction: "Return JSON.",
      prompt: "Already cached prompt",
      thinkingLevel: "low",
    });
    expect(hit.data).toEqual({ cached: true });
    expect(calls).toBe(1);

    // Brand-new prompt triggers SpendCapExceededError BEFORE calling Gemini
    let capturedErr: unknown = null;
    try {
      await generateStructuredJson<{ fresh: boolean }>({
        tier: "reasoning",
        systemInstruction: "Return JSON.",
        prompt: "Brand new uncached concept evaluation",
        thinkingLevel: "medium",
      });
    } catch (err) {
      capturedErr = err;
    }

    expect(calls).toBe(1);
    expect(capturedErr).toBeInstanceOf(SpendCapExceededError);
    const capErr = capturedErr as SpendCapExceededError;
    expect(capErr.provider).toBe("gemini");
    expect(capErr.capUsd).toBe(20);
    expect(capErr.message).toContain("Gemini monthly spend cap exceeded");

    // Verify consistent HTTP 402 JSON payload helper
    const res = spendCapErrorResponse(capErr);
    expect(res?.status).toBe(402);
    const body = await res?.json();
    expect(body).toMatchObject({
      code: "SPEND_CAP_EXCEEDED",
      provider: "gemini",
      capUsd: 20,
    });

    // Challenger chat also enforces the $20 spend guard upfront
    await expect(
      generateChallengerReply({
        systemInstruction: "Challenge assumptions.",
        history: [],
        userMessage: "Why would anyone pay for this?",
      })
    ).rejects.toBeInstanceOf(SpendCapExceededError);
    expect(calls).toBe(1);
  });

  it("tracks challenger chat spend and rejects directly via assertWithinGeminiSpendCap", async () => {
    await setMonthlyGeminiSpendCapUsd(5.0);
    await setCachedPayload({
      provider: "gemini",
      endpoint: "interactions.create.chat",
      payload: { turn: 1 },
      requestSummary: "Chat turn",
      responseData: { replyChars: 120 },
      costUsd: 4.99,
    });

    await expect(assertWithinGeminiSpendCap(0.02, 5.0)).rejects.toBeInstanceOf(
      SpendCapExceededError
    );

    let chatCalls = 0;
    setGeminiClientForTests(
      {
        interactions: {
          create: async () => {
            chatCalls += 1;
            return {
              status: "completed",
              output_text: "Show paying customer receipts.",
              usage: {
                total_input_tokens: 500,
                total_output_tokens: 200,
              },
            };
          },
        },
      },
      0,
      { enforceCacheAndCap: true }
    );

    await setMonthlyGeminiSpendCapUsd(20.0);
    const reply = await generateChallengerReply({
      systemInstruction: "Be concise.",
      history: [],
      userMessage: "What is my blind spot?",
    });
    expect(chatCalls).toBe(1);
    expect(reply).toBe("Show paying customer receipts.");
    expect(await getMonthlyGeminiSpendUsd()).toBeGreaterThan(4.99);
  });
});
