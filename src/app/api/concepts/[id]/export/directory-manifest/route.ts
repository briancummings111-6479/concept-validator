import { NextResponse } from "next/server";
import { getConceptById } from "@/lib/concepts";
import {
  buildDeterministicDirectoryManifest,
  generateDirectoryManifest,
} from "@/lib/export/directory-manifest";
import { getDirectoryBuilderUrl } from "@/lib/settings";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const [concept, directoryBuilderUrl] = await Promise.all([
      getConceptById(id),
      getDirectoryBuilderUrl(),
    ]);
    if (!concept) {
      return NextResponse.json({ error: "Concept not found." }, { status: 404 });
    }

    const url = new URL(request.url);
    const shouldDownload = url.searchParams.get("download") === "1";
    const manifest = buildDeterministicDirectoryManifest(concept);

    if (shouldDownload) {
      return new Response(JSON.stringify(manifest, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${manifest.project_slug}-directory-manifest.json"`,
        },
      });
    }

    return NextResponse.json({
      manifest,
      source: "deterministic",
      directoryBuilderUrl,
    });
  } catch (err) {
    console.error("GET export directory-manifest error:", err);
    return NextResponse.json(
      { error: "Failed to build directory handoff manifest." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const [concept, directoryBuilderUrl] = await Promise.all([
      getConceptById(id),
      getDirectoryBuilderUrl(),
    ]);
    if (!concept) {
      return NextResponse.json({ error: "Concept not found." }, { status: 404 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      refineWithAi?: boolean;
    };

    const result = await generateDirectoryManifest(concept, {
      refineWithAi: body.refineWithAi !== false,
    });

    return NextResponse.json({
      ...result,
      directoryBuilderUrl,
    });
  } catch (err) {
    console.error("POST export directory-manifest error:", err);
    return NextResponse.json(
      { error: "Failed to generate directory handoff manifest." },
      { status: 500 }
    );
  }
}
