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
      if (calledModels.length <= 2) {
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
});
