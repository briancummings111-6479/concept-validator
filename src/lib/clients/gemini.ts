import crypto from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import {
  SpendCapExceededError,
  assertWithinGeminiSpendCap,
  calculateGeminiInteractionCostUsd,
  getCachedPayload,
  projectGeminiCallCostUsd,
  setCachedPayload,
  type GeminiUsageLike,
} from "@/lib/cache";
import { getMonthlyGeminiSpendCapUsd } from "@/lib/settings";
import type { DiscoveryFileCitation, EvidenceItem } from "@/lib/types";

export const DEFAULT_FAST_MODEL =
  process.env.GEMINI_FAST_MODEL || "gemini-4-hydrogen";
export const DEFAULT_REASONING_MODEL =
  process.env.GEMINI_REASONING_MODEL || "gemini-4-carbon";

interface InteractionStepLike {
  type?: string;
  result?: Array<{
    url?: string;
    title?: string;
    rendered_content?: string;
  }>;
  content?: Array<{
    type?: string;
    text?: string;
    annotations?: Array<{
      type?: string;
      url?: string;
      title?: string;
      source?: string;
      file_name?: string;
      document_uri?: string;
      page_number?: number;
    }>;
  }>;
}

interface InteractionLike {
  status?: string;
  output_text?: string;
  steps?: InteractionStepLike[];
  error?: unknown;
  usage?: unknown;
}

interface GeminiRequestOptions {
  timeout_ms?: number;
  maxRetries?: number;
  fetch_options?: {
    signal?: AbortSignal;
  };
}

interface GeminiClientLike {
  interactions: {
    create: (
      params: Record<string, unknown>,
      options?: GeminiRequestOptions
    ) => Promise<InteractionLike>;
  };
}

let _aiClient: GeminiClientLike | null = null;
let _retryDelayMs = 600;
let _useCacheAndCapInTests = false;

export function setGeminiClientForTests(
  client: GeminiClientLike | null,
  retryDelayMs = 0,
  options?: { enforceCacheAndCap?: boolean }
) {
  _aiClient = client;
  _retryDelayMs = retryDelayMs;
  _useCacheAndCapInTests = Boolean(options?.enforceCacheAndCap);
}

function shouldUseCacheAndSpendGuard(): boolean {
  return _aiClient === null || _useCacheAndCapInTests;
}

async function assertGeminiBudget(params: {
  model: string;
  systemInstructionChars: number;
  promptChars: number;
  thinkingLevel?: "low" | "medium" | "high";
  pendingSpendUsd?: number;
}): Promise<void> {
  if (!shouldUseCacheAndSpendGuard()) return;
  const capUsd = await getMonthlyGeminiSpendCapUsd();
  const projectedCostUsd = projectGeminiCallCostUsd({
    model: params.model,
    systemInstructionChars: params.systemInstructionChars,
    promptChars: params.promptChars,
    thinkingLevel: params.thinkingLevel,
  });
  await assertWithinGeminiSpendCap(
    projectedCostUsd,
    capUsd,
    params.pendingSpendUsd ?? 0
  );
}

async function recordGeminiSpendEntry(params: {
  endpoint: string;
  payload: unknown;
  requestSummary: string;
  responseData: unknown;
  costUsd: number;
  accumulateMonthCost?: boolean;
}): Promise<void> {
  if (!shouldUseCacheAndSpendGuard()) return;
  await setCachedPayload({
    provider: "gemini",
    endpoint: params.endpoint,
    payload: params.payload,
    requestSummary: params.requestSummary,
    responseData: params.responseData,
    costUsd: params.costUsd,
    ttlDays: 30,
    accumulateMonthCost: params.accumulateMonthCost,
  });
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
}

function getClient(): GeminiClientLike {
  if (_aiClient) {
    return _aiClient;
  }
  if (!isGeminiConfigured()) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add it to .env or enable Offline Demo Mode in Settings."
    );
  }
  _aiClient = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
  }) as unknown as GeminiClientLike;
  return _aiClient;
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function extractTextFromInteraction(
  interaction: InteractionLike | null | undefined
): string {
  if (!interaction) return "";
  if (typeof interaction.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text;
  }
  if (!Array.isArray(interaction.steps)) return "";

  const parts: string[] = [];
  for (const step of interaction.steps) {
    if (step?.type !== "model_output" || !Array.isArray(step.content)) continue;
    for (const block of step.content) {
      if (block?.type === "text" && typeof block.text === "string" && block.text) {
        parts.push(block.text);
      }
    }
  }
  return parts.join("");
}

function isNonRetryableClientError(err: unknown): boolean {
  if (err instanceof SpendCapExceededError) {
    return true;
  }
  const status = Number(
    (err as { status?: number; statusCode?: number; code?: number })?.status ??
      (err as { status?: number; statusCode?: number; code?: number })
        ?.statusCode ??
      (err as { status?: number; statusCode?: number; code?: number })?.code ??
      0
  );
  // 401/403/400 are config/auth/bad-request errors; 429 & 5xx are transient
  return status === 400 || status === 401 || status === 403;
}

function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    /timeout|abort/i.test(err.name) ||
    /timed out|timeout|aborted/i.test(err.message)
  );
}

function createAttemptRequestControl(
  timeoutMs: number | undefined,
  maxRetries: number
): {
  abortController?: AbortController;
  requestOptions: GeminiRequestOptions;
} {
  if (timeoutMs && timeoutMs > 0) {
    const abortController = new AbortController();
    return {
      abortController,
      requestOptions: {
        timeout_ms: timeoutMs,
        maxRetries,
        fetch_options: { signal: abortController.signal },
      },
    };
  }
  return {
    requestOptions: { maxRetries },
  };
}

function extractJsonString(raw: string): string {
  const trimmed = raw.trim();
  // Strip markdown code block fences if present
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }
  // Otherwise locate outermost JSON object or array
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function extractCitationsFromInteraction(interaction: unknown): EvidenceItem[] {
  const results: EvidenceItem[] = [];
  const seen = new Set<string>();
  const now = new Date().toISOString();

  const steps = (interaction as { steps?: unknown[] })?.steps;
  if (!Array.isArray(steps)) return results;

  for (const step of steps) {
    const s = step as InteractionStepLike;
    if (s.type === "google_search_result" && Array.isArray(s.result)) {
      for (const item of s.result) {
        const url = item?.url;
        if (!url || !url.startsWith("http") || seen.has(url)) continue;
        seen.add(url);
        let fallbackHost = "web source";
        try {
          fallbackHost = new URL(url).hostname;
        } catch {
          // keep fallback
        }
        results.push({
          id: `gem-cite-${crypto.randomUUID().slice(0, 8)}`,
          quote_or_fact: item.title
            ? `Web-grounded source referenced during synthesis: ${item.title}`
            : `Web-grounded source referenced during synthesis.`,
          source_type: "gemini_web_grounding",
          source_url: url,
          source_label: item.title || fallbackHost,
          created_at: now,
        });
      }
      continue;
    }

    if (s.type !== "model_output" || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (!Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations) {
        const url = ann.url || ann.source;
        if (!url || !url.startsWith("http") || seen.has(url)) continue;
        seen.add(url);
        let fallbackHost = "web source";
        try {
          fallbackHost = new URL(url).hostname;
        } catch {
          // keep fallback
        }
        results.push({
          id: `gem-cite-${crypto.randomUUID().slice(0, 8)}`,
          quote_or_fact: ann.title
            ? `Web-grounded source referenced during synthesis: ${ann.title}`
            : `Web-grounded source referenced during synthesis.`,
          source_type: "gemini_web_grounding",
          source_url: url,
          source_label: ann.title || fallbackHost,
          created_at: now,
        });
      }
    }
  }

  return results;
}

function extractFileCitationsFromInteraction(
  interaction: unknown
): DiscoveryFileCitation[] {
  const results: DiscoveryFileCitation[] = [];
  const seen = new Set<string>();
  const steps = (interaction as { steps?: unknown[] })?.steps;
  if (!Array.isArray(steps)) return results;

  for (const step of steps) {
    const s = step as InteractionStepLike;
    if (s.type !== "model_output" || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (!Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations) {
        if (ann.type !== "file_citation" && !ann.file_name && !ann.document_uri) {
          continue;
        }
        const fileName =
          ann.file_name?.trim() ||
          ann.title?.trim() ||
          ann.source?.trim() ||
          ann.document_uri?.trim();
        if (!fileName) continue;
        const dedupeKey = `${fileName}::${ann.page_number ?? ""}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        results.push({
          fileName,
          documentUri: ann.document_uri,
          pageNumber:
            typeof ann.page_number === "number" ? ann.page_number : undefined,
        });
      }
    }
  }

  return results;
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number | undefined,
  label: string,
  abortController?: AbortController
): Promise<T> {
  if (!timeoutMs || timeoutMs <= 0) return promise;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      abortController?.abort();
      reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

const FILE_SEARCH_PREPASS_SYSTEM_INSTRUCTION = `You are a research assistant querying the attached File Search knowledge base (file_search tool).
Extract concise, factual rules, benchmarks, niche filters, and pitfalls from the knowledge base that directly inform the task and concept below.
Cite document names where possible and do NOT invent facts outside the files. Return a concise bulleted brief (under 600 words).`;

function dedupeFileCitations(
  citations: DiscoveryFileCitation[]
): DiscoveryFileCitation[] {
  const seen = new Set<string>();
  const out: DiscoveryFileCitation[] = [];
  for (const fc of citations) {
    const key = `${fc.fileName}::${fc.pageNumber ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(fc);
  }
  return out;
}

async function retrieveFileSearchContext(params: {
  client: GeminiClientLike;
  fileSearchStoreNames: string[];
  prompt: string;
  attemptTimeoutMs?: number;
  forceRefresh?: boolean;
  skipCache?: boolean;
}): Promise<{
  notes: string;
  fileCitations: DiscoveryFileCitation[];
}> {
  const promptExcerpt =
    params.prompt.length > 8000
      ? `${params.prompt.slice(0, 6500)}\n...\n${params.prompt.slice(-1500)}`
      : params.prompt;

  const cachePayload = {
    model: DEFAULT_FAST_MODEL,
    fileSearchStoreNames: params.fileSearchStoreNames,
    promptExcerpt,
  };

  if (shouldUseCacheAndSpendGuard() && !params.skipCache) {
    const cached = await getCachedPayload<{
      notes: string;
      fileCitations: DiscoveryFileCitation[];
    }>(
      "gemini",
      "interactions.create.file_search_prepass",
      cachePayload,
      Boolean(params.forceRefresh)
    );
    if (cached) {
      return cached;
    }
  }

  await assertGeminiBudget({
    model: DEFAULT_FAST_MODEL,
    systemInstructionChars: FILE_SEARCH_PREPASS_SYSTEM_INSTRUCTION.length,
    promptChars: promptExcerpt.length,
    thinkingLevel: "low",
  });

  const prepassTimeoutMs = Math.min(
    params.attemptTimeoutMs && params.attemptTimeoutMs > 0
      ? params.attemptTimeoutMs
      : 30_000,
    30_000
  );
  const { abortController, requestOptions } = createAttemptRequestControl(
    prepassTimeoutMs,
    0
  );

  try {
    const interaction = await withTimeout(
      params.client.interactions.create(
        {
          model: DEFAULT_FAST_MODEL,
          system_instruction: FILE_SEARCH_PREPASS_SYSTEM_INSTRUCTION,
          input: promptExcerpt,
          store: false,
          tools: [
            {
              type: "file_search",
              file_search_store_names: params.fileSearchStoreNames,
            },
          ],
          generation_config: { thinking_level: "low" },
        },
        requestOptions
      ),
      prepassTimeoutMs,
      `Gemini File Search (${DEFAULT_FAST_MODEL})`,
      abortController
    );

    const notes = extractTextFromInteraction(interaction).trim();
    const costUsd = calculateGeminiInteractionCostUsd({
      model: DEFAULT_FAST_MODEL,
      usage: interaction.usage as GeminiUsageLike | undefined,
      fallbackPromptChars:
        FILE_SEARCH_PREPASS_SYSTEM_INSTRUCTION.length + promptExcerpt.length,
      fallbackOutputChars: notes.length,
    });

    if (
      !notes ||
      interaction.status === "failed" ||
      interaction.status === "cancelled"
    ) {
      if (costUsd > 0) {
        await recordGeminiSpendEntry({
          endpoint: "interactions.create.file_search_prepass.failed",
          payload: { nonce: crypto.randomUUID(), model: DEFAULT_FAST_MODEL },
          requestSummary: `${DEFAULT_FAST_MODEL} file_search prepass empty/failed`,
          responseData: { status: interaction.status ?? "empty" },
          costUsd,
        });
      }
      console.warn(
        "Gemini File Search pre-pass returned empty/failed response; continuing with Google Search only.",
        { status: interaction.status ?? "empty" }
      );
      return { notes: "", fileCitations: [] };
    }

    const fileCitations = extractFileCitationsFromInteraction(interaction);
    const result = { notes, fileCitations };

    await recordGeminiSpendEntry({
      endpoint: "interactions.create.file_search_prepass",
      payload: params.skipCache
        ? { nonce: crypto.randomUUID(), model: DEFAULT_FAST_MODEL }
        : cachePayload,
      requestSummary: `${DEFAULT_FAST_MODEL} file_search prepass: ${promptExcerpt
        .replace(/\s+/g, " ")
        .slice(0, 100)}`,
      responseData: params.skipCache ? { skippedCache: true } : result,
      costUsd,
      accumulateMonthCost: !params.skipCache,
    });

    return result;
  } catch (err) {
    if (err instanceof SpendCapExceededError) {
      throw err;
    }
    const status = Number(
      (err as { status?: number; code?: number })?.status ??
        (err as { status?: number; code?: number })?.code ??
        0
    );
    if (status === 401 || status === 403) {
      throw err;
    }
    console.warn(
      "Gemini File Search pre-pass errored; continuing with Google Search only:",
      err instanceof Error ? err.message : String(err)
    );
    return { notes: "", fileCitations: [] };
  }
}

export async function generateStructuredJson<T>(params: {
  tier?: "fast" | "reasoning";
  systemInstruction: string;
  prompt: string;
  useGoogleSearch?: boolean;
  fileSearchStoreNames?: string[];
  thinkingLevel?: "low" | "medium" | "high";
  attemptTimeoutMs?: number;
  retryTimeoutMs?: number;
  forceRefresh?: boolean;
  skipCache?: boolean;
}): Promise<{
  data: T;
  citations: EvidenceItem[];
  fileCitations: DiscoveryFileCitation[];
}> {
  const client = getClient();
  const modelChain =
    params.tier === "reasoning" && DEFAULT_REASONING_MODEL !== DEFAULT_FAST_MODEL
      ? [DEFAULT_REASONING_MODEL, DEFAULT_FAST_MODEL]
      : [DEFAULT_FAST_MODEL, DEFAULT_FAST_MODEL];

  const cleanFileStores = (params.fileSearchStoreNames ?? [])
    .map((s) => s.trim())
    .filter(Boolean);

  // Gemini Interactions API rejects combining google_search and file_search in the
  // same request (HTTP 400). When both are requested, run a focused file_search
  // pre-pass first and inject its findings into the google_search-grounded call.
  const needsSplitSearch =
    Boolean(params.useGoogleSearch) && cleanFileStores.length > 0;

  const tools: Array<Record<string, unknown>> = [];
  if (params.useGoogleSearch) {
    tools.push({ type: "google_search" });
  } else if (cleanFileStores.length > 0) {
    tools.push({
      type: "file_search",
      file_search_store_names: cleanFileStores,
    });
  }

  const cachePayload = {
    modelChain,
    thinkingLevel: params.thinkingLevel ?? null,
    useGoogleSearch: Boolean(params.useGoogleSearch),
    fileSearchStoreNames: cleanFileStores,
    systemInstruction: params.systemInstruction,
    prompt: params.prompt,
  };

  if (shouldUseCacheAndSpendGuard() && !params.skipCache) {
    const cached = await getCachedPayload<{
      data: T;
      citations: EvidenceItem[];
      fileCitations: DiscoveryFileCitation[];
    }>(
      "gemini",
      "interactions.create.json",
      cachePayload,
      Boolean(params.forceRefresh)
    );
    if (cached) {
      return cached;
    }
  }

  let prepassFileCitations: DiscoveryFileCitation[] = [];
  let effectivePrompt = params.prompt;
  if (needsSplitSearch) {
    const prepass = await retrieveFileSearchContext({
      client,
      fileSearchStoreNames: cleanFileStores,
      prompt: params.prompt,
      attemptTimeoutMs: params.attemptTimeoutMs,
      forceRefresh: params.forceRefresh,
      skipCache: params.skipCache,
    });
    prepassFileCitations = prepass.fileCitations;
    if (prepass.notes) {
      effectivePrompt = `${params.prompt}\n\nDIRECTORY KNOWLEDGE BASE FINDINGS (already retrieved via Gemini File Search — incorporate these rules/benchmarks alongside your Google Search grounding; do NOT attempt to call a file_search tool):\n${prepass.notes}`;
    }
  }

  await assertGeminiBudget({
    model: modelChain[0],
    systemInstructionChars: params.systemInstruction.length,
    promptChars: effectivePrompt.length,
    thinkingLevel: params.thinkingLevel,
  });

  let lastFailureDetail = "empty response";
  let lastAttemptTimedOut = false;
  let accumulatedSpendUsd = 0;

  for (let i = 0; i < modelChain.length; i++) {
    const model = modelChain[i];
    const isRetryAfterTimeout = i > 0 && lastAttemptTimedOut;
    const attemptThinkingLevel = isRetryAfterTimeout
      ? "low"
      : params.thinkingLevel;
    const dropFileSearchOnRetry =
      isRetryAfterTimeout && tools.some((t) => t.type === "file_search");
    const attemptTools = dropFileSearchOnRetry
      ? tools.filter((t) => t.type !== "file_search")
      : tools;
    const effectiveTimeoutMs =
      i === 0
        ? params.attemptTimeoutMs
        : (params.retryTimeoutMs ??
          (params.attemptTimeoutMs
            ? Math.min(params.attemptTimeoutMs, 75_000)
            : undefined));

    if (dropFileSearchOnRetry) {
      console.warn(
        "Gemini timed out with file_search attached; retrying with thinking_level=low and without file_search.",
        { attempt: i + 1, model }
      );
    }

    let attemptSystemInstruction = `${params.systemInstruction}\n\nSTRICT OUTPUT RULE: Return ONLY valid JSON matching the requested schema. Do not wrap in commentary outside the JSON object.`;
    if (isRetryAfterTimeout) {
      if (dropFileSearchOnRetry) {
        attemptSystemInstruction +=
          "\n\nSPEED GUARDRAIL (RETRY AFTER TIMEOUT): File Search was skipped on this retry due to timeout — do NOT attempt to call file_search. Keep reasoning and bullets concise and return valid JSON immediately.";
      } else if (attemptTools.some((t) => t.type === "google_search")) {
        attemptSystemInstruction +=
          "\n\nSPEED GUARDRAIL (RETRY AFTER TIMEOUT): Execute at most 1 quick, targeted Google Search (do not loop across multiple searches), keep bullets concise, and return valid JSON immediately.";
      } else {
        attemptSystemInstruction +=
          "\n\nSPEED GUARDRAIL (RETRY AFTER TIMEOUT): Keep reasoning and bullets concise and return valid JSON immediately.";
      }
    }

    if (i > 0) {
      try {
        await assertGeminiBudget({
          model,
          systemInstructionChars: params.systemInstruction.length,
          promptChars: effectivePrompt.length,
          thinkingLevel: attemptThinkingLevel,
          pendingSpendUsd: accumulatedSpendUsd,
        });
      } catch (budgetErr) {
        if (accumulatedSpendUsd > 0) {
          await recordGeminiSpendEntry({
            endpoint: "interactions.create.failed",
            payload: { nonce: crypto.randomUUID(), modelChain, partial: true },
            requestSummary: `${model} aborted retry (cap reached)`,
            responseData: { error: lastFailureDetail },
            costUsd: accumulatedSpendUsd,
          });
        }
        throw budgetErr;
      }
      await sleep(_retryDelayMs * i);
    }

    const { abortController, requestOptions } = createAttemptRequestControl(
      effectiveTimeoutMs,
      isRetryAfterTimeout ? 0 : 1
    );

    try {
      const interaction = await withTimeout(
        client.interactions.create(
          {
            model,
            system_instruction: attemptSystemInstruction,
            input: effectivePrompt,
            store: false,
            ...(attemptTools.length > 0 ? { tools: attemptTools } : {}),
            ...(attemptThinkingLevel
              ? { generation_config: { thinking_level: attemptThinkingLevel } }
              : {}),
          },
          requestOptions
        ),
        effectiveTimeoutMs,
        `Gemini (${model})`,
        abortController
      );

      const rawText = extractTextFromInteraction(interaction);
      accumulatedSpendUsd += calculateGeminiInteractionCostUsd({
        model,
        usage: interaction.usage as GeminiUsageLike | undefined,
        fallbackPromptChars:
          params.systemInstruction.length + effectivePrompt.length,
        fallbackOutputChars: rawText.length,
      });

      if (
        !rawText.trim() ||
        interaction.status === "failed" ||
        interaction.status === "cancelled"
      ) {
        lastAttemptTimedOut = false;
        lastFailureDetail = `model=${model}, status=${interaction.status ?? "unknown"}`;
        console.warn("Gemini empty/failed interaction, retrying:", {
          attempt: i + 1,
          totalAttempts: modelChain.length,
          model,
          status: interaction.status,
          stepCount: interaction.steps?.length ?? 0,
          error: interaction.error ?? null,
        });
        continue;
      }

      const jsonCandidate = extractJsonString(rawText);
      try {
        const parsed = JSON.parse(jsonCandidate) as T;
        const citations = extractCitationsFromInteraction(interaction);
        const fileCitations = dedupeFileCitations([
          ...prepassFileCitations,
          ...extractFileCitationsFromInteraction(interaction),
        ]);
        const result = { data: parsed, citations, fileCitations };

        const cacheKeyPayload = params.skipCache
          ? { nonce: crypto.randomUUID(), model }
          : cachePayload;
        await recordGeminiSpendEntry({
          endpoint: "interactions.create.json",
          payload: cacheKeyPayload,
          requestSummary: `${model} ${params.tier ?? "fast"}: ${params.prompt
            .replace(/\s+/g, " ")
            .slice(0, 120)}`,
          responseData: params.skipCache ? { skippedCache: true } : result,
          costUsd: accumulatedSpendUsd,
          accumulateMonthCost: !params.skipCache,
        });

        return result;
      } catch (parseErr) {
        lastAttemptTimedOut = false;
        lastFailureDetail = `model=${model}, invalid JSON (${
          parseErr instanceof Error ? parseErr.message : "parse error"
        })`;
        console.warn("Gemini invalid JSON output, retrying:", {
          attempt: i + 1,
          totalAttempts: modelChain.length,
          model,
          snippet: rawText.slice(0, 200),
        });
        continue;
      }
    } catch (err) {
      if (isNonRetryableClientError(err)) {
        if (accumulatedSpendUsd > 0) {
          await recordGeminiSpendEntry({
            endpoint: "interactions.create.failed",
            payload: { nonce: crypto.randomUUID(), model },
            requestSummary: `${model} failed (non-retryable)`,
            responseData: {
              error: err instanceof Error ? err.message : String(err),
            },
            costUsd: accumulatedSpendUsd,
          });
        }
        throw err;
      }
      const timedOut = isTimeoutError(err);
      lastAttemptTimedOut = timedOut;
      const errDetail =
        timedOut && effectiveTimeoutMs && effectiveTimeoutMs > 0
          ? `timed out after ${Math.round(effectiveTimeoutMs / 1000)}s`
          : err instanceof Error
            ? err.message
            : "request error";
      lastFailureDetail = `model=${model}, ${errDetail}`;
      console.warn("Gemini request error, retrying:", {
        attempt: i + 1,
        totalAttempts: modelChain.length,
        model,
        timedOut,
        thinkingLevel: attemptThinkingLevel ?? "default",
        toolTypes: attemptTools.map((t) => t.type),
        error: errDetail,
      });
    }
  }

  if (accumulatedSpendUsd > 0) {
    await recordGeminiSpendEntry({
      endpoint: "interactions.create.failed",
      payload: { nonce: crypto.randomUUID(), modelChain },
      requestSummary: `${modelChain[0]} failed after retries`,
      responseData: { error: lastFailureDetail },
      costUsd: accumulatedSpendUsd,
    });
  }

  throw new Error(
    `Gemini returned an empty or failed response after ${modelChain.length} attempts (${lastFailureDetail}). Please retry in a moment.`
  );
}

export async function generateChallengerReply(params: {
  systemInstruction: string;
  history: { role: "user" | "assistant" | "system"; content: string }[];
  userMessage: string;
  fileSearchStoreNames?: string[];
}): Promise<string> {
  const client = getClient();
  const cleanFileStores = (params.fileSearchStoreNames ?? [])
    .map((s) => s.trim())
    .filter(Boolean);
  const transcript = params.history
    .slice(-10)
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join("\n\n");

  const input = transcript
    ? `PRIOR DISCUSSION ON THIS PILLAR:\n${transcript}\n\nFOUNDER'S NEW MESSAGE:\n${params.userMessage}`
    : `FOUNDER'S MESSAGE:\n${params.userMessage}`;

  await assertGeminiBudget({
    model: DEFAULT_FAST_MODEL,
    systemInstructionChars: params.systemInstruction.length,
    promptChars: input.length,
    thinkingLevel: "low",
  });

  let accumulatedSpendUsd = 0;
  let lastAttemptTimedOut = false;

  for (let i = 0; i < 2; i++) {
    if (i > 0) {
      try {
        await assertGeminiBudget({
          model: DEFAULT_FAST_MODEL,
          systemInstructionChars: params.systemInstruction.length,
          promptChars: input.length,
          thinkingLevel: "low",
          pendingSpendUsd: accumulatedSpendUsd,
        });
      } catch (budgetErr) {
        if (accumulatedSpendUsd > 0) {
          await recordGeminiSpendEntry({
            endpoint: "interactions.create.chat.failed",
            payload: { nonce: crypto.randomUUID() },
            requestSummary: `${DEFAULT_FAST_MODEL} chat aborted (cap reached)`,
            responseData: { aborted: true },
            costUsd: accumulatedSpendUsd,
          });
        }
        throw budgetErr;
      }
      await sleep(_retryDelayMs);
    }

    const attemptTimeoutMs = i === 0 ? 30_000 : 22_000;
    const dropFileSearchOnRetry =
      i > 0 && lastAttemptTimedOut && cleanFileStores.length > 0;
    const attemptFileStores = dropFileSearchOnRetry ? [] : cleanFileStores;
    const { abortController, requestOptions } = createAttemptRequestControl(
      attemptTimeoutMs,
      i === 0 ? 1 : 0
    );

    try {
      const interaction = await withTimeout(
        client.interactions.create(
          {
            model: DEFAULT_FAST_MODEL,
            system_instruction: params.systemInstruction,
            input,
            store: false,
            generation_config: { thinking_level: "low" },
            ...(attemptFileStores.length > 0
              ? {
                  tools: [
                    {
                      type: "file_search" as const,
                      file_search_store_names: attemptFileStores,
                    },
                  ],
                }
              : {}),
          },
          requestOptions
        ),
        attemptTimeoutMs,
        `Gemini (${DEFAULT_FAST_MODEL}) chat`,
        abortController
      );
      const text = extractTextFromInteraction(interaction).trim();
      accumulatedSpendUsd += calculateGeminiInteractionCostUsd({
        model: DEFAULT_FAST_MODEL,
        usage: interaction.usage as GeminiUsageLike | undefined,
        fallbackPromptChars: params.systemInstruction.length + input.length,
        fallbackOutputChars: text.length,
      });

      if (
        text &&
        interaction.status !== "failed" &&
        interaction.status !== "cancelled"
      ) {
        await recordGeminiSpendEntry({
          endpoint: "interactions.create.chat",
          payload: { nonce: crypto.randomUUID() },
          requestSummary: `${DEFAULT_FAST_MODEL} chat: ${params.userMessage
            .replace(/\s+/g, " ")
            .slice(0, 120)}`,
          responseData: { replyChars: text.length },
          costUsd: accumulatedSpendUsd,
        });
        return text;
      }
      lastAttemptTimedOut = false;
      console.warn("Gemini challenger empty/failed interaction, retrying:", {
        attempt: i + 1,
        status: interaction.status,
      });
    } catch (err) {
      lastAttemptTimedOut = isTimeoutError(err);
      if (isNonRetryableClientError(err) || i === 1) {
        if (accumulatedSpendUsd > 0) {
          await recordGeminiSpendEntry({
            endpoint: "interactions.create.chat.failed",
            payload: { nonce: crypto.randomUUID() },
            requestSummary: `${DEFAULT_FAST_MODEL} chat error`,
            responseData: {
              error: err instanceof Error ? err.message : String(err),
            },
            costUsd: accumulatedSpendUsd,
          });
        }
        throw err;
      }
      console.warn("Gemini challenger request error, retrying:", {
        attempt: i + 1,
        timedOut: lastAttemptTimedOut,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (accumulatedSpendUsd > 0) {
    await recordGeminiSpendEntry({
      endpoint: "interactions.create.chat.failed",
      payload: { nonce: crypto.randomUUID() },
      requestSummary: `${DEFAULT_FAST_MODEL} chat empty after retries`,
      responseData: { empty: true },
      costUsd: accumulatedSpendUsd,
    });
  }

  return "I could not generate a response right now. Please try sending your question again.";
}
