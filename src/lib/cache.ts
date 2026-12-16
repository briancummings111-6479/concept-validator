import crypto from "node:crypto";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import { apiCache } from "@/db/schema";

const DEFAULT_CACHE_TTL_DAYS = 30;

export type ApiProvider =
  | "dataforseo"
  | "arctic_shift"
  | "gemini"
  | "directoryplays";
export type SpendCappedProvider = "dataforseo" | "gemini";

export interface GeminiUsageLike {
  total_cached_tokens?: number;
  total_input_tokens?: number;
  total_output_tokens?: number;
  total_thought_tokens?: number;
  total_tool_use_tokens?: number;
  total_tokens?: number;
}

interface GeminiModelRatesPer1M {
  inputUsd: number;
  cachedInputUsd: number;
  outputUsd: number;
}

const GEMINI_MODEL_RATES_PER_1M: Record<string, GeminiModelRatesPer1M> = {
  "gemini-4-hydrogen": { inputUsd: 1.5, cachedInputUsd: 0.075, outputUsd: 7.5 },
  "gemini-4-neon": { inputUsd: 3.0, cachedInputUsd: 0.15, outputUsd: 15.0 },
  "gemini-4-carbon": { inputUsd: 4.0, cachedInputUsd: 0.2, outputUsd: 20.0 },
  "gemini-2.5-flash": { inputUsd: 0.3, cachedInputUsd: 0.03, outputUsd: 2.5 },
  "gemini-2.5-pro": { inputUsd: 1.25, cachedInputUsd: 0.125, outputUsd: 10.0 },
};

const DEFAULT_GEMINI_RATES: GeminiModelRatesPer1M = {
  inputUsd: 3.0,
  cachedInputUsd: 0.15,
  outputUsd: 15.0,
};

function getGeminiModelRates(model: string): GeminiModelRatesPer1M {
  const normalized = model.trim().toLowerCase();
  if (GEMINI_MODEL_RATES_PER_1M[normalized]) {
    return GEMINI_MODEL_RATES_PER_1M[normalized];
  }
  if (normalized.includes("hydrogen")) {
    return GEMINI_MODEL_RATES_PER_1M["gemini-4-hydrogen"];
  }
  if (normalized.includes("carbon")) {
    return GEMINI_MODEL_RATES_PER_1M["gemini-4-carbon"];
  }
  if (normalized.includes("neon")) {
    return GEMINI_MODEL_RATES_PER_1M["gemini-4-neon"];
  }
  return DEFAULT_GEMINI_RATES;
}

/**
 * Conservatively project the USD cost of an upcoming Gemini Interactions call
 * before executing it so the monthly Gemini spend guard blocks over-budget runs early.
 */
export function projectGeminiCallCostUsd(params: {
  model: string;
  systemInstructionChars: number;
  promptChars: number;
  thinkingLevel?: "low" | "medium" | "high";
}): number {
  const rates = getGeminiModelRates(params.model);
  const estInputTokens = Math.max(
    100,
    Math.ceil((params.systemInstructionChars + params.promptChars) / 4)
  );
  const estOutputTokens =
    params.thinkingLevel === "high"
      ? 6000
      : params.thinkingLevel === "medium"
        ? 3000
        : 1200;
  const cost =
    (estInputTokens / 1_000_000) * rates.inputUsd +
    (estOutputTokens / 1_000_000) * rates.outputUsd;
  return Math.max(0.001, Number(cost.toFixed(6)));
}

/**
 * Compute USD cost of a completed Gemini interaction from token usage metadata,
 * falling back to char-length estimation when usage metadata is absent.
 */
export function calculateGeminiInteractionCostUsd(params: {
  model: string;
  usage?: GeminiUsageLike | null;
  fallbackPromptChars?: number;
  fallbackOutputChars?: number;
}): number {
  const rates = getGeminiModelRates(params.model);
  const u = params.usage;
  const hasUsageTokens =
    u &&
    [
      u.total_input_tokens,
      u.total_cached_tokens,
      u.total_output_tokens,
      u.total_thought_tokens,
      u.total_tool_use_tokens,
    ].some((v) => typeof v === "number" && v > 0);

  if (hasUsageTokens && u) {
    const inputTokens = Math.max(0, u.total_input_tokens ?? 0);
    const cachedTokens = Math.min(
      inputTokens,
      Math.max(0, u.total_cached_tokens ?? 0)
    );
    const toolUseTokens = Math.max(0, u.total_tool_use_tokens ?? 0);
    const nonCachedInputTokens =
      Math.max(0, inputTokens - cachedTokens) + toolUseTokens;

    const outputTokens = Math.max(0, u.total_output_tokens ?? 0);
    const thoughtTokens = Math.max(0, u.total_thought_tokens ?? 0);
    const totalTokens = u.total_tokens;
    const outputPlusThought =
      typeof totalTokens === "number" &&
      totalTokens > 0 &&
      inputTokens + outputTokens + thoughtTokens + toolUseTokens > totalTokens
        ? Math.max(outputTokens, totalTokens - inputTokens - toolUseTokens)
        : outputTokens + thoughtTokens;

    const cost =
      (nonCachedInputTokens / 1_000_000) * rates.inputUsd +
      (cachedTokens / 1_000_000) * rates.cachedInputUsd +
      (outputPlusThought / 1_000_000) * rates.outputUsd;
    return Number(cost.toFixed(6));
  }

  const promptChars = Math.max(0, params.fallbackPromptChars ?? 0);
  const outputChars = Math.max(0, params.fallbackOutputChars ?? 0);
  if (promptChars === 0 && outputChars === 0) return 0;

  const estInputTokens = Math.ceil(promptChars / 4);
  const estOutputTokens = Math.ceil(outputChars / 4);
  const cost =
    (estInputTokens / 1_000_000) * rates.inputUsd +
    (estOutputTokens / 1_000_000) * rates.outputUsd;
  return Math.max(0.0001, Number(cost.toFixed(6)));
}

export class SpendCapExceededError extends Error {
  public readonly provider: SpendCappedProvider;
  public readonly currentSpendUsd: number;
  public readonly estimatedCostUsd: number;
  public readonly capUsd: number;

  constructor(
    currentSpendUsd: number,
    estimatedCostUsd: number,
    capUsd: number,
    provider: SpendCappedProvider = "dataforseo"
  ) {
    const providerLabel = provider === "gemini" ? "Gemini" : "DataForSEO";
    const capSettingLabel =
      provider === "gemini"
        ? "Monthly Gemini Spend Cap"
        : "Monthly Spend Cap";
    super(
      `${providerLabel} monthly spend cap exceeded: current month spend is $${currentSpendUsd.toFixed(
        4
      )}, projected call adds $${estimatedCostUsd.toFixed(
        4
      )}, exceeding cap of $${capUsd.toFixed(
        2
      )}. Raise the ${capSettingLabel} in Settings or enable Offline Demo Mode.`
    );
    this.name = "SpendCapExceededError";
    this.provider = provider;
    this.currentSpendUsd = currentSpendUsd;
    this.estimatedCostUsd = estimatedCostUsd;
    this.capUsd = capUsd;
  }
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(",")}}`;
}

export function buildCacheKey(
  provider: ApiProvider,
  endpoint: string,
  payload: unknown
): string {
  const canonical = `${provider}|${endpoint}|${stableStringify(payload)}`;
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export async function hasValidCache(
  provider: ApiProvider,
  endpoint: string,
  payload: unknown
): Promise<boolean> {
  const db = await ensureDbReady();
  const key = buildCacheKey(provider, endpoint, payload);
  const now = Date.now();
  const rows = await db
    .select({ cacheKey: apiCache.cacheKey })
    .from(apiCache)
    .where(and(eq(apiCache.cacheKey, key), gte(apiCache.expiresAt, now)))
    .limit(1);
  return rows.length > 0;
}

export async function getCachedPayload<T>(
  provider: ApiProvider,
  endpoint: string,
  payload: unknown,
  forceRefresh = false
): Promise<T | null> {
  if (forceRefresh) return null;
  const db = await ensureDbReady();
  const key = buildCacheKey(provider, endpoint, payload);
  const now = Date.now();
  const rows = await db
    .select()
    .from(apiCache)
    .where(and(eq(apiCache.cacheKey, key), gte(apiCache.expiresAt, now)))
    .limit(1);
  if (rows.length === 0) return null;
  try {
    return JSON.parse(rows[0].responseJson) as T;
  } catch {
    return null;
  }
}

export async function setCachedPayload(params: {
  provider: ApiProvider;
  endpoint: string;
  payload: unknown;
  requestSummary: string;
  responseData: unknown;
  costUsd?: number;
  ttlDays?: number;
  accumulateMonthCost?: boolean;
}): Promise<void> {
  const db = await ensureDbReady();
  const key = buildCacheKey(params.provider, params.endpoint, params.payload);
  const now = Date.now();
  const ttlMs = (params.ttlDays ?? DEFAULT_CACHE_TTL_DAYS) * 24 * 60 * 60 * 1000;
  const expiresAt = now + ttlMs;
  const costUsd = Math.max(0, Number(params.costUsd ?? 0));

  let nextCostUsd = costUsd;
  if (params.accumulateMonthCost && costUsd > 0) {
    const monthStart = Date.UTC(
      new Date(now).getUTCFullYear(),
      new Date(now).getUTCMonth(),
      1
    );
    const existing = await db
      .select({ costUsd: apiCache.costUsd, fetchedAt: apiCache.fetchedAt })
      .from(apiCache)
      .where(eq(apiCache.cacheKey, key))
      .limit(1);
    if (existing.length > 0 && existing[0].fetchedAt >= monthStart) {
      nextCostUsd = Number(((existing[0].costUsd ?? 0) + costUsd).toFixed(6));
    }
  }

  await db
    .insert(apiCache)
    .values({
      cacheKey: key,
      provider: params.provider,
      endpoint: params.endpoint,
      requestSummary: params.requestSummary.slice(0, 240),
      responseJson: JSON.stringify(params.responseData),
      costUsd: nextCostUsd,
      fetchedAt: now,
      expiresAt,
    })
    .onConflictDoUpdate({
      target: apiCache.cacheKey,
      set: {
        requestSummary: params.requestSummary.slice(0, 240),
        responseJson: JSON.stringify(params.responseData),
        costUsd: nextCostUsd,
        fetchedAt: now,
        expiresAt,
      },
    });
}

async function getMonthlyProviderSpendUsd(
  provider: SpendCappedProvider
): Promise<number> {
  const db = await ensureDbReady();
  const now = new Date();
  const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const rows = await db
    .select({
      total: sql<number>`COALESCE(SUM(${apiCache.costUsd}), 0)`,
    })
    .from(apiCache)
    .where(
      and(
        eq(apiCache.provider, provider),
        gte(apiCache.fetchedAt, monthStart)
      )
    );
  return Number((rows[0]?.total ?? 0).toFixed(5));
}

export async function getMonthlyDataForSeoSpendUsd(): Promise<number> {
  return getMonthlyProviderSpendUsd("dataforseo");
}

export async function getMonthlyGeminiSpendUsd(): Promise<number> {
  return getMonthlyProviderSpendUsd("gemini");
}

async function assertWithinProviderSpendCap(
  provider: SpendCappedProvider,
  estimatedCostUsd: number,
  monthlyCapUsd: number,
  pendingSpendUsd = 0
): Promise<void> {
  if (estimatedCostUsd <= 0) return;
  const currentSpend = Number(
    ((await getMonthlyProviderSpendUsd(provider)) + pendingSpendUsd).toFixed(5)
  );
  if (currentSpend + estimatedCostUsd > monthlyCapUsd + 1e-9) {
    throw new SpendCapExceededError(
      currentSpend,
      estimatedCostUsd,
      monthlyCapUsd,
      provider
    );
  }
}

export async function assertWithinSpendCap(
  estimatedCostUsd: number,
  monthlyCapUsd: number
): Promise<void> {
  return assertWithinProviderSpendCap(
    "dataforseo",
    estimatedCostUsd,
    monthlyCapUsd
  );
}

export async function assertWithinGeminiSpendCap(
  estimatedCostUsd: number,
  monthlyCapUsd: number,
  pendingSpendUsd = 0
): Promise<void> {
  return assertWithinProviderSpendCap(
    "gemini",
    estimatedCostUsd,
    monthlyCapUsd,
    pendingSpendUsd
  );
}

export async function getCacheStats(): Promise<{
  totalEntries: number;
  activeEntries: number;
  dataforseoEntries: number;
  arcticShiftEntries: number;
  geminiEntries: number;
  monthlyDataForSeoSpendUsd: number;
  monthlyGeminiSpendUsd: number;
}> {
  const db = await ensureDbReady();
  const now = Date.now();
  const all = await db.select().from(apiCache);
  const active = all.filter((r) => r.expiresAt >= now);
  const [monthlyDataForSeoSpendUsd, monthlyGeminiSpendUsd] = await Promise.all([
    getMonthlyDataForSeoSpendUsd(),
    getMonthlyGeminiSpendUsd(),
  ]);
  return {
    totalEntries: all.length,
    activeEntries: active.length,
    dataforseoEntries: active.filter((r) => r.provider === "dataforseo").length,
    arcticShiftEntries: active.filter((r) => r.provider === "arctic_shift").length,
    geminiEntries: active.filter((r) => r.provider === "gemini").length,
    monthlyDataForSeoSpendUsd,
    monthlyGeminiSpendUsd,
  };
}

export async function purgeCache(mode: "expired" | "all" = "expired"): Promise<number> {
  const db = await ensureDbReady();
  if (mode === "all") {
    const existing = await db.select({ k: apiCache.cacheKey }).from(apiCache);
    await db.delete(apiCache);
    return existing.length;
  }
  const now = Date.now();
  const expired = await db
    .select({ k: apiCache.cacheKey })
    .from(apiCache)
    .where(lt(apiCache.expiresAt, now));
  await db.delete(apiCache).where(lt(apiCache.expiresAt, now));
  return expired.length;
}
