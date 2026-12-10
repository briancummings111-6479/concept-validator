import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import { concepts } from "@/db/schema";
import { exportHtmlToGoogleDoc } from "@/lib/clients/google-drive";
import { getConceptById, toMemoConceptData } from "@/lib/concepts";
import { renderMemoHtmlForGoogleDoc } from "@/lib/export/memo-markdown";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const concept = await getConceptById(id);
    if (!concept) {
      return NextResponse.json({ error: "Concept not found." }, { status: 404 });
    }

    const htmlContent = renderMemoHtmlForGoogleDoc(toMemoConceptData(concept));
    const dateStamp = new Date().toISOString().slice(0, 10);
    const title = `${concept.title} — Validation Memo (${dateStamp})`;

    const { fileId, webViewLink } = await exportHtmlToGoogleDoc({
      title,
      htmlContent,
    });

    const db = await ensureDbReady();
    await db
      .update(concepts)
      .set({
        googleDocUrl: webViewLink,
        updatedAt: Date.now(),
      })
      .where(eq(concepts.id, id));

    return NextResponse.json({ ok: true, fileId, webViewLink });
  } catch (err) {
    console.error("POST export google-doc error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to export to Google Docs.",
      },
      { status: 400 }
    );
  }
}
