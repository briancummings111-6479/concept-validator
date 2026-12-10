import { Readable } from "node:stream";
import { google } from "googleapis";
import {
  getGoogleDriveFolderId,
  getGoogleDriveRefreshToken,
  saveGoogleDriveRefreshToken,
} from "@/lib/settings";

export function resolveAppOrigin(requestOrigin?: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, "");
  }
  if (requestOrigin?.trim()) {
    return requestOrigin.trim().replace(/\/$/, "");
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim().replace(/\/$/, "")}`;
  }
  if (process.env.VERCEL_URL?.trim()) {
    return `https://${process.env.VERCEL_URL.trim().replace(/\/$/, "")}`;
  }
  return "http://localhost:3000";
}

export function getGoogleRedirectUri(requestOrigin?: string): string {
  return `${resolveAppOrigin(requestOrigin)}/api/integrations/google/callback`;
}

export function isGoogleOauthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

function createOAuth2Client(requestOrigin?: string) {
  if (!isGoogleOauthConfigured()) {
    throw new Error(
      "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set in environment variables to connect Google Drive."
    );
  }
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    getGoogleRedirectUri(requestOrigin)
  );
}

export function buildGoogleConnectUrl(
  stateToken: string,
  requestOrigin?: string
): string {
  const client = createOAuth2Client(requestOrigin);
  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: ["https://www.googleapis.com/auth/drive.file"],
    state: stateToken,
  });
}

export async function exchangeGoogleCodeAndStore(
  code: string,
  requestOrigin?: string
): Promise<void> {
  const client = createOAuth2Client(requestOrigin);
  const { tokens } = await client.getToken(code);
  if (!tokens.refresh_token) {
    throw new Error(
      "Google did not return a refresh token. Revoke prior app access in your Google Account or retry with consent."
    );
  }
  await saveGoogleDriveRefreshToken(tokens.refresh_token);
}

export async function exportHtmlToGoogleDoc(params: {
  title: string;
  htmlContent: string;
}): Promise<{ fileId: string; webViewLink: string }> {
  const refreshToken = await getGoogleDriveRefreshToken();
  if (!refreshToken) {
    throw new Error(
      "Google Drive is not connected yet. Open Settings and click Connect Google Drive first."
    );
  }

  const client = createOAuth2Client();
  client.setCredentials({ refresh_token: refreshToken });
  const drive = google.drive({ version: "v3", auth: client });
  const folderId = await getGoogleDriveFolderId();

  const requestBody: {
    name: string;
    mimeType: string;
    parents?: string[];
  } = {
    name: params.title,
    mimeType: "application/vnd.google-apps.document",
  };
  if (folderId) {
    requestBody.parents = [folderId];
  }

  const stream = Readable.from([Buffer.from(params.htmlContent, "utf8")]);

  const response = await drive.files.create({
    requestBody,
    media: {
      mimeType: "text/html",
      body: stream,
    },
    fields: "id, webViewLink",
  });

  const fileId = response.data.id || "";
  const webViewLink =
    response.data.webViewLink || `https://docs.google.com/document/d/${fileId}/edit`;

  return { fileId, webViewLink };
}
