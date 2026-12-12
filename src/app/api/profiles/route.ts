import { NextResponse, type NextRequest } from "next/server";
import {
  deleteFounderProfilePreset,
  getFounderProfilesState,
  renameFounderProfilePreset,
  setActiveFounderProfile,
  upsertFounderProfilePreset,
} from "@/lib/settings";
import type { FounderProfile } from "@/lib/types";

export async function GET() {
  try {
    const store = await getFounderProfilesState();
    return NextResponse.json(store);
  } catch (err) {
    console.error("GET /api/profiles error:", err);
    return NextResponse.json(
      { error: "Failed to load saved founder profiles." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      label?: string;
      profile?: Partial<FounderProfile>;
      setAsActive?: boolean;
    };

    if (!body.profile) {
      return NextResponse.json(
        { error: "Profile payload is required." },
        { status: 400 }
      );
    }

    const result = await upsertFounderProfilePreset({
      label: body.label ?? body.profile.name ?? "New Profile",
      profile: body.profile,
      setAsActive: Boolean(body.setAsActive),
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("POST /api/profiles error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to save new founder profile.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: "set_active" | "update" | "rename";
      id?: string;
      label?: string;
      profile?: Partial<FounderProfile>;
      setAsActive?: boolean;
    };

    if (body.action === "set_active") {
      if (!body.id) {
        return NextResponse.json(
          { error: "Profile ID is required." },
          { status: 400 }
        );
      }
      const store = await setActiveFounderProfile(body.id);
      return NextResponse.json({ store });
    }

    if (body.action === "rename") {
      if (!body.id || !body.label?.trim()) {
        return NextResponse.json(
          { error: "Profile ID and a non-empty profile name are required." },
          { status: 400 }
        );
      }
      const result = await renameFounderProfilePreset(body.id, body.label);
      return NextResponse.json(result);
    }

    if (!body.id || !body.profile) {
      return NextResponse.json(
        { error: "Profile id and profile data are required." },
        { status: 400 }
      );
    }

    const result = await upsertFounderProfilePreset({
      id: body.id,
      label: body.label ?? body.profile.name ?? "Saved Profile",
      profile: body.profile,
      setAsActive: Boolean(body.setAsActive),
    });
    return NextResponse.json(result);
  } catch (err) {
    console.error("PATCH /api/profiles error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to update founder profile.",
      },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    let id = request.nextUrl.searchParams.get("id");
    if (!id) {
      const body = (await request.json().catch(() => ({}))) as { id?: string };
      id = body.id ?? null;
    }
    if (!id) {
      return NextResponse.json(
        { error: "Profile id is required." },
        { status: 400 }
      );
    }

    const store = await deleteFounderProfilePreset(id);
    return NextResponse.json({ store });
  } catch (err) {
    console.error("DELETE /api/profiles error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to delete founder profile.",
      },
      { status: 400 }
    );
  }
}
