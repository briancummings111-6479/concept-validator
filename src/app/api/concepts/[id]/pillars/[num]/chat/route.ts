import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ensureDbReady } from "@/db";
import { pillarMessages } from "@/db/schema";
import { getConceptById, getPillarMessages } from "@/lib/concepts";
import { runPillarChallengerChat } from "@/lib/pillars/runner";

export const maxDuration = 60;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; num: string }> }
) {
  try {
    const { id, num } = await context.params;
    const pillarNumber = Number(num);
    if (!Number.isInteger(pillarNumber) || pillarNumber < 0 || pillarNumber > 7) {
      return NextResponse.json(
        { error: "Invalid pillar number (expected 0-7)." },
        { status: 400 }
      );
    }
    const messages = await getPillarMessages(id, pillarNumber);
    return NextResponse.json({ messages });
  } catch (err) {
    console.error("GET pillar chat error:", err);
    return NextResponse.json(
      { error: "Failed to load chat history." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; num: string }> }
) {
  try {
    const { id, num } = await context.params;
    const pillarNumber = Number(num);
    if (!Number.isInteger(pillarNumber) || pillarNumber < 1 || pillarNumber > 7) {
      return NextResponse.json(
        { error: "Invalid pillar number (expected 1-7)." },
        { status: 400 }
      );
    }

    const concept = await getConceptById(id);
    if (!concept) {
      return NextResponse.json({ error: "Concept not found." }, { status: 404 });
    }

    const body = (await request.json()) as { message?: string };
    const message = String(body.message ?? "").trim();
    if (!message) {
      return NextResponse.json(
        { error: "Message is required." },
        { status: 400 }
      );
    }

    const existing = await getPillarMessages(id, pillarNumber);
    const db = await ensureDbReady();
    const now = Date.now();

    await db.insert(pillarMessages).values({
      id: crypto.randomUUID(),
      conceptId: id,
      pillarNumber,
      role: "user",
      content: message,
      createdAt: now,
    });

    const reply = await runPillarChallengerChat({
      concept,
      pillarNumber,
      history: existing.map((m) => ({
        role: m.role as "user" | "assistant" | "system",
        content: m.content,
      })),
      userMessage: message,
    });

    await db.insert(pillarMessages).values({
      id: crypto.randomUUID(),
      conceptId: id,
      pillarNumber,
      role: "assistant",
      content: reply,
      createdAt: Date.now(),
    });

    const messages = await getPillarMessages(id, pillarNumber);
    return NextResponse.json({ reply, messages });
  } catch (err) {
    console.error("POST pillar chat error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to run challenger chat.",
      },
      { status: 500 }
    );
  }
}
