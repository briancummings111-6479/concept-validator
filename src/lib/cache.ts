import crypto from "node:crypto";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import { apiCache } from "@/db/schema";

const DEFAULT_CACHE_TTL_DAYS = 30;

export class SpendCapExceededError extends Error {
  public readonly currentSpendUsd: number;
  public readonly estimatedCostUsd: number;
  public readonly capUsd: number;

  constructor(currentSpendUsd: number, estimatedCostUsd: number, capUsd: number) {
    super(
      `DataForSEO monthly spend cap exceeded: current month spend is $${currentSpendUsd.toFixed(
        4
      )}, projected call adds $${estimatedCostUsd.toFixed(
        4
      )}, exceeding cap of $${capUsd.toFixed(
        2
      )}. Raise the Monthly Spend Cap in Settings or enable Offline Demo Mode.`
    );
    this.name = "SpendCapExceededError";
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
  provider: "dataforseo" | "arctic_shift",
  endpoint: string,
  payload: unknown
): string {
  const canonical = `${provider}|${endpoint}|${stableStringify(payload)}`;
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export async function hasValidCache(
  provider: "dataforseo" | "arctic_shift",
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
  provider: "dataforseo" | "arctic_shift",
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
  provider: "dataforseo" | "arctic_shift";
  endpoint: string;
  payload: unknown;
  requestSummary: string;
  responseData: unknown;
  costUsd?: number;
  ttlDays?: number;
}): Promise<void> {
  const db = await ensureDbReady();
  const key = buildCacheKey(params.provider, params.endpoint, params.payload);
  const now = Date.now();
  const ttlMs = (params.ttlDays ?? DEFAULT_CACHE_TTL_DAYS) * 24 * 60 * 60 * 1000;
  const expiresAt = now + ttlMs;
  const costUsd = Math.max(0, Number(params.costUsd ?? 0));

  await db
    .insert(apiCache)
    .values({
      cacheKey: key,
      provider: params.provider,
      endpoint: params.endpoint,
      requestSummary: params.requestSummary.slice(0, 240),
      responseJson: JSON.stringify(params.responseData),
      costUsd,
      fetchedAt: now,
      expiresAt,
    })
    .onConflictDoUpdate({
      target: apiCache.cacheKey,
      set: {
        requestSummary: params.requestSummary.slice(0, 240),
        responseJson: JSON.stringify(params.responseData),
        costUsd,
        fetchedAt: now,
        expiresAt,
      },
    });
}

export async function getMonthlyDataForSeoSpendUsd(): Promise<number> {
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
        eq(apiCache.provider, "dataforseo"),
        gte(apiCache.fetchedAt, monthStart)
      )
    );
  return Number((rows[0]?.total ?? 0).toFixed(5));
}

export async function assertWithinSpendCap(
  estimatedCostUsd: number,
  monthlyCapUsd: number
): Promise<void> {
  if (estimatedCostUsd <= 0) return;
  const currentSpend = await getMonthlyDataForSeoSpendUsd();
  if (currentSpend + estimatedCostUsd > monthlyCapUsd + 1e-9) {
    throw new SpendCapExceededError(currentSpend, estimatedCostUsd, monthlyCapUsd);
  }
}

export async function getCacheStats(): Promise<{
  totalEntries: number;
  activeEntries: number;
  dataforseoEntries: number;
  arcticShiftEntries: number;
  monthlyDataForSeoSpendUsd: number;
}> {
  const db = await ensureDbReady();
  const now = Date.now();
  const all = await db.select().from(apiCache);
  const active = all.filter((r) => r.expiresAt >= now);
  const monthlySpend = await getMonthlyDataForSeoSpendUsd();
  return {
    totalEntries: all.length,
    activeEntries: active.length,
    dataforseoEntries: active.filter((r) => r.provider === "dataforseo").length,
    arcticShiftEntries: active.filter((r) => r.provider === "arctic_shift").length,
    monthlyDataForSeoSpendUsd: monthlySpend,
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
