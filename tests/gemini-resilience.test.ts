import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_FAST_MODEL,
  DEFAULT_REASONING_MODEL,
  extractTextFromInteraction,
  generateChallengerReply,
  generateStructuredJson,
  setGeminiClientForTests,
} from "@/lib/clients/gemini";

afterEach(() => {
  setGeminiClientForTests(null, 600);
});

describe("Gemini client retry and fallback resilience", () => {
  it("extracts text from model_output steps when output_text is omitted", () => {
    const text = extractTextFromInteraction({
      status: "completed",
      steps: [
        { type: "thought" },
        {
          type: "model_output",
          content: [{ type: "text", text: '{"ok": true}' }],
        },
      ],
    });
    expect(text).toBe('{"ok": true}');
  });

  it("retries reasoning calls on status=failed empty response and falls back to fast model", async () => {
    const calledModels: string[] = [];
    const createMock = vi.fn(async (req: Record<string, unknown>) => {
      const model = String(req.model);
      calledModels.push(model);
      if (calledModels.length === 1) {
        return { status: "failed", steps: [] };
      }
      return {
        status: "completed",
        output_text: '```json\n{"ai_score": 81}\n```',
        steps: [],
      };
    });

    setGeminiClientForTests({ interactions: { create: createMock } }, 0);

    const res = await generateStructuredJson<{ ai_score: number }>({
      tier: "reasoning",
      systemInstruction: "Return JSON",
      prompt: "Evaluate concept",
    });

    expect(res.data).toEqual({ ai_score: 81 });
    expect(calledModels).toEqual([
      DEFAULT_REASONING_MODEL,
      DEFAULT_FAST_MODEL,
    ]);
  });

  it("retries when first attempt returns malformed JSON and succeeds on retry", async () => {
    let attempt = 0;
    const createMock = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) {
        return { status: "completed", output_text: "{not valid json" };
      }
      return { status: "completed", output_text: '{"status": "ready"}' };
    });

    setGeminiClientForTests({ interactions: { create: createMock } }, 0);

    const res = await generateStructuredJson<{ status: string }>({
      tier: "fast",
      systemInstruction: "Return JSON",
      prompt: "Intake",
    });

    expect(res.data).toEqual({ status: "ready" });
    expect(attempt).toBe(2);
  });

  it("retries challenger chat once when first attempt returns status=failed", async () => {
    let attempt = 0;
    const createMock = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) {
        return { status: "failed", steps: [] };
      }
      return {
        status: "completed",
        output_text: "Validate willingness to pay with 3 program directors first.",
      };
    });

    setGeminiClientForTests({ interactions: { create: createMock } }, 0);

    const reply = await generateChallengerReply({
      systemInstruction: "Be skeptical.",
      history: [],
      userMessage: "What is my biggest risk?",
    });

    expect(reply).toContain("3 program directors");
    expect(attempt).toBe(2);
  });

  it("aborts timed-out request signal, steps down thinking_level to low, and succeeds on retry", async () => {
    const recordedCalls: Array<{
      params: Record<string, unknown>;
      options?: {
        timeout_ms?: number;
        maxRetries?: number;
        fetch_options?: { signal?: AbortSignal };
      };
    }> = [];
    let attempt1Aborted = false;

    const createMock = vi.fn(
      async (
        params: Record<string, unknown>,
        options?: {
          timeout_ms?: number;
          maxRetries?: number;
          fetch_options?: { signal?: AbortSignal };
        }
      ) => {
        recordedCalls.push({ params, options });
        if (recordedCalls.length === 1) {
          return new Promise<never>((_resolve) => {
            options?.fetch_options?.signal?.addEventListener("abort", () => {
              attempt1Aborted = true;
            });
          });
        }
        return {
          status: "completed",
          output_text: JSON.stringify({ ai_score: 77 }),
        };
      }
    );

    setGeminiClientForTests({ interactions: { create: createMock } }, 0);

    const res = await generateStructuredJson<{ ai_score: number }>({
      tier: "reasoning",
      systemInstruction: "Return JSON",
      prompt: "Evaluate concept",
      thinkingLevel: "medium",
      attemptTimeoutMs: 25,
      retryTimeoutMs: 500,
    });

    expect(res.data).toEqual({ ai_score: 77 });
    expect(recordedCalls).toHaveLength(2);
    expect(attempt1Aborted).toBe(true);
    expect(recordedCalls[0].options?.timeout_ms).toBe(25);
    expect(recordedCalls[0].options?.maxRetries).toBe(1);
    expect(recordedCalls[0].options?.fetch_options?.signal?.aborted).toBe(true);
    expect(recordedCalls[0].params.model).toBe(DEFAULT_REASONING_MODEL);
    expect(recordedCalls[0].params.generation_config).toEqual({
      thinking_level: "medium",
    });

    expect(recordedCalls[1].params.model).toBe(DEFAULT_FAST_MODEL);
    expect(recordedCalls[1].params.generation_config).toEqual({
      thinking_level: "low",
    });
    expect(String(recordedCalls[1].params.system_instruction)).toContain(
      "SPEED GUARDRAIL (RETRY AFTER TIMEOUT)"
    );
    expect(recordedCalls[1].options?.timeout_ms).toBe(500);
    expect(recordedCalls[1].options?.maxRetries).toBe(0);
  });

  it("drops direct file_search and steps down thinking_level after attempt 1 timeout", async () => {
    const recordedCalls: Array<Record<string, unknown>> = [];
    const createMock = vi.fn(async (params: Record<string, unknown>) => {
      recordedCalls.push(params);
      if (recordedCalls.length === 1) {
        return new Promise<never>(() => {});
      }
      return {
        status: "completed",
        output_text: JSON.stringify({ ok: true }),
      };
    });

    setGeminiClientForTests({ interactions: { create: createMock } }, 0);

    const res = await generateStructuredJson<{ ok: boolean }>({
      tier: "reasoning",
      systemInstruction: "Return JSON",
      prompt: "Check directory playbook",
      useGoogleSearch: false,
      fileSearchStoreNames: ["fileSearchStores/dir-1"],
      thinkingLevel: "medium",
      attemptTimeoutMs: 25,
      retryTimeoutMs: 500,
    });

    expect(res.data).toEqual({ ok: true });
    expect(recordedCalls).toHaveLength(2);
    expect(recordedCalls[0].tools).toEqual([
      {
        type: "file_search",
        file_search_store_names: ["fileSearchStores/dir-1"],
      },
    ]);
    expect(recordedCalls[1].tools).toBeUndefined();
    expect(recordedCalls[1].generation_config).toEqual({
      thinking_level: "low",
    });
    expect(String(recordedCalls[1].system_instruction)).toContain(
      "File Search was skipped on this retry due to timeout"
    );
  });

  it("keeps google_search with max-1-search guardrail and low thinking_level after timeout", async () => {
    const recordedCalls: Array<Record<string, unknown>> = [];
    const createMock = vi.fn(async (params: Record<string, unknown>) => {
      recordedCalls.push(params);
      if (recordedCalls.length === 1) {
        return new Promise<never>(() => {});
      }
      return {
        status: "completed",
        output_text: JSON.stringify({ ok: true }),
      };
    });

    setGeminiClientForTests({ interactions: { create: createMock } }, 0);

    const res = await generateStructuredJson<{ ok: boolean }>({
      tier: "reasoning",
      systemInstruction: "Return JSON",
      prompt: "Check Reddit pain",
      useGoogleSearch: true,
      thinkingLevel: "medium",
      attemptTimeoutMs: 25,
      retryTimeoutMs: 500,
    });

    expect(res.data).toEqual({ ok: true });
    expect(recordedCalls).toHaveLength(2);
    expect(recordedCalls[1].tools).toEqual([{ type: "google_search" }]);
    expect(recordedCalls[1].generation_config).toEqual({
      thinking_level: "low",
    });
    expect(String(recordedCalls[1].system_instruction)).toContain(
      "Execute at most 1 quick, targeted Google Search"
    );
  });

  it("sends thinking_level=low on challenger chat and drops file_search if attempt 1 times out", async () => {
    const recordedCalls: Array<{
      params: Record<string, unknown>;
      options?: {
        timeout_ms?: number;
        maxRetries?: number;
        fetch_options?: { signal?: AbortSignal };
      };
    }> = [];

    const createMock = vi.fn(
      async (
        params: Record<string, unknown>,
        options?: {
          timeout_ms?: number;
          maxRetries?: number;
          fetch_options?: { signal?: AbortSignal };
        }
      ) => {
        recordedCalls.push({ params, options });
        if (recordedCalls.length === 1) {
          const timeoutErr = new Error("Request timed out");
          timeoutErr.name = "TimeoutError";
          throw timeoutErr;
        }
        return {
          status: "completed",
          output_text: "Validate willingness to pay with 3 schools first.",
        };
      }
    );

    setGeminiClientForTests({ interactions: { create: createMock } }, 0);

    const reply = await generateChallengerReply({
      systemInstruction: "Be skeptical.",
      history: [],
      userMessage: "What is my blind spot?",
      fileSearchStoreNames: ["fileSearchStores/dir-1"],
    });

    expect(reply).toBe("Validate willingness to pay with 3 schools first.");
    expect(recordedCalls).toHaveLength(2);
    expect(recordedCalls[0].params.generation_config).toEqual({
      thinking_level: "low",
    });
    expect(recordedCalls[0].params.tools).toEqual([
      {
        type: "file_search",
        file_search_store_names: ["fileSearchStores/dir-1"],
      },
    ]);
    expect(recordedCalls[0].options?.timeout_ms).toBe(30_000);
    expect(recordedCalls[0].options?.maxRetries).toBe(1);

    expect(recordedCalls[1].params.generation_config).toEqual({
      thinking_level: "low",
    });
    expect(recordedCalls[1].params.tools).toBeUndefined();
    expect(recordedCalls[1].options?.timeout_ms).toBe(22_000);
    expect(recordedCalls[1].options?.maxRetries).toBe(0);
  });

  it("aborts timed-out split-search pre-pass with maxRetries=0 and continues with google_search", async () => {
    const recordedCalls: Array<{
      params: Record<string, unknown>;
      options?: {
        timeout_ms?: number;
        maxRetries?: number;
        fetch_options?: { signal?: AbortSignal };
      };
    }> = [];
    let prepassAborted = false;

    const createMock = vi.fn(
      async (
        params: Record<string, unknown>,
        options?: {
          timeout_ms?: number;
          maxRetries?: number;
          fetch_options?: { signal?: AbortSignal };
        }
      ) => {
        recordedCalls.push({ params, options });
        const tools = (params.tools as Array<{ type?: string }> | undefined) ?? [];
        if (tools.some((t) => t.type === "file_search")) {
          return new Promise<never>((_resolve) => {
            options?.fetch_options?.signal?.addEventListener("abort", () => {
              prepassAborted = true;
            });
          });
        }
        return {
          status: "completed",
          output_text: JSON.stringify({ ok: true }),
        };
      }
    );

    setGeminiClientForTests({ interactions: { create: createMock } }, 0);

    const res = await generateStructuredJson<{ ok: boolean }>({
      tier: "fast",
      systemInstruction: "Return JSON",
      prompt: "Check directory playbook with web grounding",
      useGoogleSearch: true,
      fileSearchStoreNames: ["fileSearchStores/dir-1"],
      attemptTimeoutMs: 25,
      retryTimeoutMs: 500,
    });

    expect(res.data).toEqual({ ok: true });
    expect(res.fileCitations).toEqual([]);
    expect(prepassAborted).toBe(true);
    expect(recordedCalls).toHaveLength(2);
    expect(recordedCalls[0].options?.maxRetries).toBe(0);
    expect(recordedCalls[0].options?.timeout_ms).toBe(25);
    expect(recordedCalls[0].options?.fetch_options?.signal?.aborted).toBe(true);
    expect(recordedCalls[1].params.tools).toEqual([{ type: "google_search" }]);
  });
});
