import { NextResponse, type NextRequest } from "next/server";
import { spendCapErrorResponse } from "@/lib/api-errors";
import { createConceptRecord } from "@/lib/concepts";
import { runConceptDiscovery } from "@/lib/discovery";
import {
  deleteDiscoverySession,
  dismissDiscoveryIdea,
  findDiscoveryIdea,
  getDiscoveryStore,
  markDiscoveryIdeaSaved,
  restoreDismissedDiscoveryIdea,
} from "@/lib/settings";
import type { DiscoveryStrategyMode } from "@/lib/types";

export const maxDuration = 240;

export async function GET() {
  try {
    const store = await getDiscoveryStore();
    return NextResponse.json({ store });
  } catch (err) {
    console.error("GET /api/discover error:", err);
    return NextResponse.json(
      { error: "Failed to load concept discovery history." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      profileId?: string | null;
      strategy?: DiscoveryStrategyMode;
      focusPrompt?: string;
      ideaCount?: number;
      excludeExistingPortfolio?: boolean;
      useWebGrounding?: boolean;
      useFileSearch?: boolean;
    };

    const result = await runConceptDiscovery({
      profileId: body.profileId ?? null,
      strategy: body.strategy,
      focusPrompt: body.focusPrompt,
      ideaCount: body.ideaCount,
      excludeExistingPortfolio: body.excludeExistingPortfolio,
      useWebGrounding: body.useWebGrounding,
      useFileSearch: body.useFileSearch,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("POST /api/discover error:", err);
    const capResponse = spendCapErrorResponse(err);
    if (capResponse) return capResponse;
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate concept discovery ideas.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: "promote" | "dismiss" | "restore_dismissed";
      sessionId?: string;
      ideaId?: string;
      status?: "in_progress" | "backlog";
      reason?: string;
      dismissedId?: string;
    };

    if (body.action === "promote") {
      if (!body.sessionId || !body.ideaId) {
        return NextResponse.json(
          { error: "sessionId and ideaId are required." },
          { status: 400 }
        );
      }

      const found = await findDiscoveryIdea(body.sessionId, body.ideaId);
      if (!found) {
        return NextResponse.json(
          { error: "Discovered concept idea not found." },
          { status: 404 }
        );
      }

      const targetStatus = body.status === "backlog" ? "backlog" : "in_progress";
      const { idea, session } = found;
      const rawIntakeText = [
        idea.one_liner,
        `Single-Wedge Focus: ${idea.single_wedge_focus}`,
        `Distribution Hook: ${idea.inbound_distribution_hook}`,
        `First 14-Day Test: ${idea.first_14_day_test}`,
        `Biggest Risk: ${idea.biggest_risk}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const concept = await createConceptRecord({
        title: idea.title,
        status: targetStatus,
        businessArchetype: idea.business_archetype,
        rawIntakeText,
        brief: {
          ...idea.draft_brief,
          founder_profile_id:
            idea.draft_brief.founder_profile_id || session.profile_id,
        },
      });

      const store = await markDiscoveryIdeaSaved({
        sessionId: body.sessionId,
        ideaId: body.ideaId,
        conceptId: concept.id,
        status: targetStatus,
      });

      return NextResponse.json({ concept, store });
    }

    if (body.action === "dismiss") {
      if (!body.sessionId || !body.ideaId) {
        return NextResponse.json(
          { error: "sessionId and ideaId are required." },
          { status: 400 }
        );
      }
      const store = await dismissDiscoveryIdea({
        sessionId: body.sessionId,
        ideaId: body.ideaId,
        reason: body.reason,
      });
      return NextResponse.json({ store });
    }

    if (body.action === "restore_dismissed") {
      if (!body.dismissedId) {
        return NextResponse.json(
          { error: "dismissedId is required." },
          { status: 400 }
        );
      }
      const store = await restoreDismissedDiscoveryIdea({
        dismissedId: body.dismissedId,
      });
      return NextResponse.json({ store });
    }

    return NextResponse.json(
      { error: "Unsupported discovery action." },
      { status: 400 }
    );
  } catch (err) {
    console.error("PATCH /api/discover error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to update discovered concept.",
      },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const sessionId = request.nextUrl.searchParams.get("sessionId");
    if (!sessionId) {
      return NextResponse.json(
        { error: "sessionId query parameter is required." },
        { status: 400 }
      );
    }
    const store = await deleteDiscoverySession(sessionId);
    return NextResponse.json({ store });
  } catch (err) {
    console.error("DELETE /api/discover error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to delete discovery session.",
      },
      { status: 400 }
    );
  }
}
