import { NextResponse } from "next/server";
import {
  fetchDirectoryPlayByIdFromApi,
  listDirectoryPlaysFromApi,
  testDirectoryPlaysConnection,
} from "@/lib/clients/directoryplays";
import { listAllConcepts } from "@/lib/concepts";
import {
  findDuplicateDirectoryPlayConcept,
  importDirectoryPlayToPortfolio,
} from "@/lib/directoryplays";
import {
  extractDirectoryPlaysApiKey,
  recommendDirectoryPlaysConfig,
  type DirectoryPlaysPlay,
} from "@/lib/directoryplays-parser";
import {
  clearDirectoryPlaysApiKey,
  getDirectoryPlaysKeyStatus,
  saveDirectoryPlaysApiKey,
} from "@/lib/settings";
import type { ConceptStatus } from "@/lib/types";

export const maxDuration = 60;

function parseOptionalInt(raw: string | null): number | undefined {
  if (!raw || !raw.trim()) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n) : undefined;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const action = url.searchParams.get("action") || "status";

    if (action === "status") {
      const status = await getDirectoryPlaysKeyStatus();
      return NextResponse.json(status);
    }

    if (action === "play") {
      const id = url.searchParams.get("id")?.trim();
      if (!id) {
        return NextResponse.json(
          { error: "Missing required query parameter: id" },
          { status: 400 }
        );
      }
      const forceRefresh = url.searchParams.get("forceRefresh") === "1";
      const [{ play, fromCache }, existingConcepts] = await Promise.all([
        fetchDirectoryPlayByIdFromApi(id, { forceRefresh }),
        listAllConcepts(),
      ]);
      const recommendation = recommendDirectoryPlaysConfig(play);
      const duplicate = findDuplicateDirectoryPlayConcept(existingConcepts, play);
      return NextResponse.json({
        play,
        recommendation,
        existingConceptId: duplicate?.concept.id ?? null,
        existingConceptTitle: duplicate?.concept.title ?? null,
        fromCache,
      });
    }

    if (action === "list") {
      const [{ plays, total, limit, offset, fromCache }, existingConcepts] =
        await Promise.all([
          listDirectoryPlaysFromApi({
            q: url.searchParams.get("q") || undefined,
            kind: url.searchParams.get("kind") || undefined,
            confidence: url.searchParams.get("confidence") || undefined,
            money: url.searchParams.get("money") || undefined,
            proof: url.searchParams.get("proof") || undefined,
            min_visits: parseOptionalInt(url.searchParams.get("min_visits")),
            min_searches: parseOptionalInt(url.searchParams.get("min_searches")),
            max_dr: parseOptionalInt(url.searchParams.get("max_dr")),
            limit: parseOptionalInt(url.searchParams.get("limit")) ?? 25,
            offset: parseOptionalInt(url.searchParams.get("offset")) ?? 0,
            forceRefresh: url.searchParams.get("forceRefresh") === "1",
          }),
          listAllConcepts(),
        ]);

      const items = plays.map((play) => {
        const duplicate = findDuplicateDirectoryPlayConcept(
          existingConcepts,
          play
        );
        return {
          play,
          recommendation: recommendDirectoryPlaysConfig(play),
          existingConceptId: duplicate?.concept.id ?? null,
          existingConceptTitle: duplicate?.concept.title ?? null,
        };
      });

      return NextResponse.json({
        items,
        total,
        limit,
        offset,
        fromCache,
      });
    }

    return NextResponse.json(
      { error: `Unsupported action: ${action}` },
      { status: 400 }
    );
  } catch (err) {
    console.error("GET /api/integrations/directoryplays error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "DirectoryPlays request failed.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: "save_key" | "test_key" | "clear_key" | "import_play";
      apiKey?: string;
      skipTest?: boolean;
      play?: DirectoryPlaysPlay;
      playId?: string;
      status?: ConceptStatus;
      profileId?: string | null;
      fetchFullIfConnected?: boolean;
      allowDuplicate?: boolean;
    };

    if (body.action === "save_key") {
      const rawKey = String(body.apiKey ?? "").trim();
      const extracted = extractDirectoryPlaysApiKey(rawKey);
      if (!extracted) {
        return NextResponse.json(
          {
            error:
              "Paste a valid DirectoryPlays dp_... API key or your private SKILL.md prompt link.",
          },
          { status: 400 }
        );
      }

      let testResult: {
        ok: true;
        sampleTitle: string | null;
        totalCount: number | null;
      } | null = null;
      if (!body.skipTest) {
        testResult = await testDirectoryPlaysConnection(extracted);
      }

      await saveDirectoryPlaysApiKey(extracted);
      const status = await getDirectoryPlaysKeyStatus();
      return NextResponse.json({
        ok: true,
        ...status,
        testResult,
      });
    }

    if (body.action === "test_key") {
      const rawKey = String(body.apiKey ?? "").trim();
      const override = rawKey ? extractDirectoryPlaysApiKey(rawKey) : undefined;
      if (rawKey && !override) {
        return NextResponse.json(
          {
            error:
              "Could not extract a valid dp_... key from the pasted text.",
          },
          { status: 400 }
        );
      }
      const result = await testDirectoryPlaysConnection(override ?? undefined);
      return NextResponse.json(result);
    }

    if (body.action === "clear_key") {
      await clearDirectoryPlaysApiKey();
      const status = await getDirectoryPlaysKeyStatus();
      return NextResponse.json({ ok: true, ...status });
    }

    if (body.action === "import_play") {
      let targetPlay = body.play;
      let preFetchedFromApi = false;
      let preFetchedFromCache = false;

      if (!targetPlay && body.playId?.trim()) {
        const fetched = await fetchDirectoryPlayByIdFromApi(body.playId.trim());
        targetPlay = fetched.play;
        preFetchedFromApi = true;
        preFetchedFromCache = fetched.fromCache;
      }

      if (!targetPlay || !targetPlay.title?.trim()) {
        return NextResponse.json(
          { error: "Provide a valid DirectoryPlays play object or playId." },
          { status: 400 }
        );
      }

      const validStatus: ConceptStatus =
        body.status === "backlog" || body.status === "in_progress"
          ? body.status
          : "in_progress";

      const result = await importDirectoryPlayToPortfolio(targetPlay, {
        status: validStatus,
        profileId: body.profileId ?? null,
        fetchFullIfConnected:
          preFetchedFromApi ? false : body.fetchFullIfConnected !== false,
        allowDuplicate: Boolean(body.allowDuplicate),
      });

      return NextResponse.json({
        ...result,
        upgradedFromApi: result.upgradedFromApi || preFetchedFromApi,
        fromApiCache: result.fromApiCache || preFetchedFromCache,
      });
    }

    return NextResponse.json(
      { error: "Invalid action for DirectoryPlays integration." },
      { status: 400 }
    );
  } catch (err) {
    console.error("POST /api/integrations/directoryplays error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "DirectoryPlays integration action failed.",
      },
      { status: 500 }
    );
  }
}
