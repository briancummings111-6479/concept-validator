import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  buildGoogleConnectUrl,
  resolveAppOrigin,
} from "@/lib/clients/google-drive";

export async function GET(request: NextRequest) {
  const origin = resolveAppOrigin(request.nextUrl.origin);
  try {
    const state = crypto.randomBytes(16).toString("hex");
    const authUrl = buildGoogleConnectUrl(state, origin);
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
      new URL(`/settings?drive_error=${msg}`, origin)
    );
  }
}
