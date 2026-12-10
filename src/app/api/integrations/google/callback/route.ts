import { NextResponse, type NextRequest } from "next/server";
import {
  exchangeGoogleCodeAndStore,
  resolveAppOrigin,
} from "@/lib/clients/google-drive";

export async function GET(request: NextRequest) {
  const baseUrl = resolveAppOrigin(request.nextUrl.origin);
  try {
    const code = request.nextUrl.searchParams.get("code");
    const state = request.nextUrl.searchParams.get("state");
    const expectedState = request.cookies.get("gdrive_oauth_state")?.value;

    if (!code) {
      return NextResponse.redirect(
        new URL("/settings?drive_error=Missing+authorization+code", baseUrl)
      );
    }
    if (!expectedState || state !== expectedState) {
      return NextResponse.redirect(
        new URL("/settings?drive_error=Invalid+OAuth+state+cookie", baseUrl)
      );
    }

    await exchangeGoogleCodeAndStore(code, baseUrl);
    const response = NextResponse.redirect(
      new URL("/settings?drive_connected=1", baseUrl)
    );
    response.cookies.set("gdrive_oauth_state", "", { path: "/", maxAge: 0 });
    return response;
  } catch (err) {
    console.error("GET google callback error:", err);
    const msg = encodeURIComponent(
      err instanceof Error ? err.message : "Google Drive connection failed"
    );
    return NextResponse.redirect(
      new URL(`/settings?drive_error=${msg}`, baseUrl)
    );
  }
}
