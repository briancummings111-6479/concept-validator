import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { buildGoogleConnectUrl } from "@/lib/clients/google-drive";

export async function GET() {
  try {
    const state = crypto.randomBytes(16).toString("hex");
    const authUrl = buildGoogleConnectUrl(state);
    const response = NextResponse.redirect(authUrl);
    response.cookies.set("gdrive_oauth_state", state, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    });
    return response;
  } catch (err) {
    console.error("GET google connect error:", err);
    const msg = encodeURIComponent(
      err instanceof Error ? err.message : "Google Drive OAuth not configured"
    );
    return NextResponse.redirect(
      new URL(
        `/settings?drive_error=${msg}`,
        process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
      )
    );
  }
}
