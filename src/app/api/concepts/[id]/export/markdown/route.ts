import { NextResponse } from "next/server";
import { getConceptById, toMemoConceptData } from "@/lib/concepts";
import { renderMemoMarkdown } from "@/lib/export/memo-markdown";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const concept = await getConceptById(id);
    if (!concept) {
      return NextResponse.json({ error: "Concept not found." }, { status: 404 });
    }

    const md = renderMemoMarkdown(toMemoConceptData(concept));
    return new Response(md, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${concept.slug}-validation-memo.md"`,
      },
    });
  } catch (err) {
    console.error("GET export markdown error:", err);
    return NextResponse.json(
      { error: "Failed to export Markdown." },
      { status: 500 }
    );
  }
}
