import { NextResponse } from "next/server";
import { clearGoogleDriveConnection } from "@/lib/settings";

export async function POST() {
  try {
    await clearGoogleDriveConnection();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST google disconnect error:", err);
    return NextResponse.json(
      { error: "Failed to disconnect Google Drive." },
      { status: 500 }
    );
  }
}
