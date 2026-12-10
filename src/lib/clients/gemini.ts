import crypto from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import type { EvidenceItem } from "@/lib/types";

export const DEFAULT_FAST_MODEL =
  process.env.GEMINI_FAST_MODEL || "gemini-4-hydrogen";
export const DEFAULT_REASONING_MODEL =
  process.env.GEMINI_REASONING_MODEL || "gemini-4-carbon";

let _aiClient: GoogleGenAI | null = null;

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
}

function getClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add it to .env or enable Offline Demo Mode in Settings."
    );
  }
  if (!_aiClient) {
    _aiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return _aiClient;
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
    const s = step as {
      type?: string;
      content?: Array<{
        type?: string;
        text?: string;
        annotations?: Array<{
          type?: string;
          url?: string;
          title?: string;
          source?: string;
        }>;
      }>;
    };
    if (s.type !== "model_output" || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (!Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations) {
        const url = ann.url || ann.source;
        if (!url || !url.startsWith("http") || seen.has(url)) continue;
        seen.add(url);
        results.push({
          id: `gem-cite-${crypto.randomUUID().slice(0, 8)}`,
          quote_or_fact: ann.title
            ? `Web-grounded source referenced during synthesis: ${ann.title}`
            : `Web-grounded source referenced during synthesis.`,
          source_type: "gemini_web_grounding",
          source_url: url,
          source_label: ann.title || new URL(url).hostname,
          created_at: now,
        });
      }
    }
  }

  return results;
}

export async function generateStructuredJson<T>(params: {
  tier?: "fast" | "reasoning";
  systemInstruction: string;
  prompt: string;
  useGoogleSearch?: boolean;
}): Promise<{ data: T; citations: EvidenceItem[] }> {
  const client = getClient();
  const model =
    params.tier === "reasoning" ? DEFAULT_REASONING_MODEL : DEFAULT_FAST_MODEL;

  const interaction = await client.interactions.create({
    model,
    system_instruction: `${params.systemInstruction}\n\nSTRICT OUTPUT RULE: Return ONLY valid JSON matching the requested schema. Do not wrap in commentary outside the JSON object.`,
    input: params.prompt,
    store: false,
    ...(params.useGoogleSearch
      ? { tools: [{ type: "google_search" as const }] }
      : {}),
  });

  const rawText = interaction.output_text || "";
  if (!rawText.trim()) {
    throw new Error("Gemini returned an empty response.");
  }

  const jsonCandidate = extractJsonString(rawText);
  let parsed: T;
  try {
    parsed = JSON.parse(jsonCandidate) as T;
  } catch (err) {
    throw new Error(
      `Failed to parse structured JSON from Gemini (${model}): ${
        err instanceof Error ? err.message : "Invalid JSON"
      }. Raw snippet: ${rawText.slice(0, 240)}`
    );
  }

  const citations = extractCitationsFromInteraction(interaction);
  return { data: parsed, citations };
}

export async function generateChallengerReply(params: {
  systemInstruction: string;
  history: { role: "user" | "assistant" | "system"; content: string }[];
  userMessage: string;
}): Promise<string> {
  const client = getClient();
  const transcript = params.history
    .slice(-10)
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join("\n\n");

  const input = transcript
    ? `PRIOR DISCUSSION ON THIS PILLAR:\n${transcript}\n\nFOUNDER'S NEW MESSAGE:\n${params.userMessage}`
    : `FOUNDER'S MESSAGE:\n${params.userMessage}`;

  const interaction = await client.interactions.create({
    model: DEFAULT_FAST_MODEL,
    system_instruction: params.systemInstruction,
    input,
    store: false,
  });

  return (
    interaction.output_text?.trim() ||
    "I could not generate a response. Please try rephrasing your question."
  );
}
