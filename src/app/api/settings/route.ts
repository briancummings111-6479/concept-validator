import { NextResponse } from "next/server";
import { getCacheStats, purgeCache } from "@/lib/cache";
import {
  getAllSettingsSnapshot,
  saveFounderProfile,
  setDefaultWeights,
  setDirectoryBuilderUrl,
  setFileSearchConfig,
  setGoogleDriveFolderId,
  setMonthlyGeminiSpendCapUsd,
  setMonthlySpendCapUsd,
  setOfflineDemoMode,
} from "@/lib/settings";
import type {
  FileSearchConfig,
  FounderProfile,
  ScorecardWeights,
} from "@/lib/types";

export async function GET() {
  try {
    const [settings, cacheStats] = await Promise.all([
      getAllSettingsSnapshot(),
      getCacheStats(),
    ]);
    return NextResponse.json({ ...settings, cacheStats });
  } catch (err) {
    console.error("GET /api/settings error:", err);
    return NextResponse.json(
      { error: "Failed to load settings." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      founderProfile?: FounderProfile;
      monthlySpendCapUsd?: number;
      monthlyGeminiSpendCapUsd?: number;
      offlineDemoMode?: boolean;
      defaultWeights?: Partial<ScorecardWeights>;
      googleDriveFolderId?: string;
      fileSearchConfig?: Partial<FileSearchConfig>;
      directoryBuilderUrl?: string;
    };

    if (body.founderProfile) {
      await saveFounderProfile(body.founderProfile);
    }
    if (typeof body.monthlySpendCapUsd === "number") {
      await setMonthlySpendCapUsd(body.monthlySpendCapUsd);
    }
    if (typeof body.monthlyGeminiSpendCapUsd === "number") {
      await setMonthlyGeminiSpendCapUsd(body.monthlyGeminiSpendCapUsd);
    }
    if (typeof body.offlineDemoMode === "boolean") {
      await setOfflineDemoMode(body.offlineDemoMode);
    }
    if (body.defaultWeights) {
      await setDefaultWeights(body.defaultWeights);
    }
    if (typeof body.googleDriveFolderId === "string") {
      await setGoogleDriveFolderId(body.googleDriveFolderId);
    }
    if (body.fileSearchConfig) {
      await setFileSearchConfig(body.fileSearchConfig);
    }
    if (typeof body.directoryBuilderUrl === "string") {
      await setDirectoryBuilderUrl(body.directoryBuilderUrl);
    }

    const [settings, cacheStats] = await Promise.all([
      getAllSettingsSnapshot(),
      getCacheStats(),
    ]);
    return NextResponse.json({ ...settings, cacheStats });
  } catch (err) {
    console.error("PATCH /api/settings error:", err);
    return NextResponse.json(
      { error: "Failed to save settings." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: "purge_expired" | "purge_all";
    };
    const mode = body.action === "purge_all" ? "all" : "expired";
    const removed = await purgeCache(mode);
    const cacheStats = await getCacheStats();
    return NextResponse.json({ ok: true, removed, cacheStats });
  } catch (err) {
    console.error("POST /api/settings cache purge error:", err);
    return NextResponse.json(
      { error: "Failed to purge cache." },
      { status: 500 }
    );
  }
}
