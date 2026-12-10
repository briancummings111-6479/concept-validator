import { eq } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import { appSettings } from "@/db/schema";
import { decryptSecret, encryptSecret } from "./crypto";
import {
  DEFAULT_FOUNDER_PROFILE,
  DEFAULT_SCORECARD_WEIGHTS,
  type FounderProfile,
  type ScorecardWeights,
} from "./types";
import { normalizeWeights } from "./scoring";

const KEYS = {
  FOUNDER_PROFILE: "founder_profile",
  MONTHLY_SPEND_CAP: "monthly_spend_cap_usd",
  OFFLINE_DEMO_MODE: "offline_demo_mode",
  DEFAULT_WEIGHTS: "default_weights",
  GDRIVE_REFRESH_TOKEN: "gdrive_refresh_token_enc",
  GDRIVE_FOLDER_ID: "gdrive_folder_id",
} as const;

const DEFAULT_MONTHLY_SPEND_CAP_USD = 5.0;

async function getRawSetting(key: string): Promise<{ valueJson: string; isEncrypted: boolean } | null> {
  const db = await ensureDbReady();
  const rows = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, key))
    .limit(1);
  if (rows.length === 0) return null;
  return { valueJson: rows[0].valueJson, isEncrypted: rows[0].isEncrypted };
}

async function setRawSetting(
  key: string,
  value: unknown,
  isEncrypted = false
): Promise<void> {
  const db = await ensureDbReady();
  const now = Date.now();
  const serialized = isEncrypted
    ? encryptSecret(typeof value === "string" ? value : JSON.stringify(value))
    : JSON.stringify(value);

  await db
    .insert(appSettings)
    .values({
      key,
      valueJson: serialized,
      isEncrypted,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        valueJson: serialized,
        isEncrypted,
        updatedAt: now,
      },
    });
}

export async function getFounderProfile(): Promise<FounderProfile> {
  const row = await getRawSetting(KEYS.FOUNDER_PROFILE);
  if (!row) return { ...DEFAULT_FOUNDER_PROFILE };
  try {
    const parsed = JSON.parse(row.valueJson) as Partial<FounderProfile>;
    return {
      ...DEFAULT_FOUNDER_PROFILE,
      ...parsed,
      sales_willingness: {
        ...DEFAULT_FOUNDER_PROFILE.sales_willingness,
        ...(parsed.sales_willingness ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_FOUNDER_PROFILE };
  }
}

export async function saveFounderProfile(profile: FounderProfile): Promise<FounderProfile> {
  await setRawSetting(KEYS.FOUNDER_PROFILE, profile, false);
  return profile;
}

export async function getMonthlySpendCapUsd(): Promise<number> {
  const row = await getRawSetting(KEYS.MONTHLY_SPEND_CAP);
  if (!row) return DEFAULT_MONTHLY_SPEND_CAP_USD;
  const val = Number(JSON.parse(row.valueJson));
  return Number.isFinite(val) && val >= 0 ? val : DEFAULT_MONTHLY_SPEND_CAP_USD;
}

export async function setMonthlySpendCapUsd(capUsd: number): Promise<number> {
  const safe = Math.max(0, Number(capUsd.toFixed(2)));
  await setRawSetting(KEYS.MONTHLY_SPEND_CAP, safe, false);
  return safe;
}

export async function getOfflineDemoMode(): Promise<boolean> {
  const row = await getRawSetting(KEYS.OFFLINE_DEMO_MODE);
  if (!row) {
    // Default to offline demo mode if GEMINI_API_KEY is not configured yet
    return !process.env.GEMINI_API_KEY;
  }
  return Boolean(JSON.parse(row.valueJson));
}

export async function setOfflineDemoMode(enabled: boolean): Promise<boolean> {
  await setRawSetting(KEYS.OFFLINE_DEMO_MODE, Boolean(enabled), false);
  return Boolean(enabled);
}

export async function getDefaultWeights(): Promise<ScorecardWeights> {
  const row = await getRawSetting(KEYS.DEFAULT_WEIGHTS);
  if (!row) return { ...DEFAULT_SCORECARD_WEIGHTS };
  try {
    return normalizeWeights(JSON.parse(row.valueJson));
  } catch {
    return { ...DEFAULT_SCORECARD_WEIGHTS };
  }
}

export async function setDefaultWeights(
  weights: Partial<ScorecardWeights>
): Promise<ScorecardWeights> {
  const normalized = normalizeWeights(weights);
  await setRawSetting(KEYS.DEFAULT_WEIGHTS, normalized, false);
  return normalized;
}

export async function saveGoogleDriveRefreshToken(token: string): Promise<void> {
  await setRawSetting(KEYS.GDRIVE_REFRESH_TOKEN, token, true);
}

export async function getGoogleDriveRefreshToken(): Promise<string | null> {
  const row = await getRawSetting(KEYS.GDRIVE_REFRESH_TOKEN);
  if (!row) return null;
  try {
    return row.isEncrypted ? decryptSecret(row.valueJson) : JSON.parse(row.valueJson);
  } catch {
    return null;
  }
}

export async function clearGoogleDriveConnection(): Promise<void> {
  const db = await ensureDbReady();
  await db.delete(appSettings).where(eq(appSettings.key, KEYS.GDRIVE_REFRESH_TOKEN));
}

export async function getGoogleDriveFolderId(): Promise<string> {
  const row = await getRawSetting(KEYS.GDRIVE_FOLDER_ID);
  if (!row) return "";
  try {
    return String(JSON.parse(row.valueJson) ?? "");
  } catch {
    return "";
  }
}

export async function setGoogleDriveFolderId(folderId: string): Promise<string> {
  const trimmed = folderId.trim();
  await setRawSetting(KEYS.GDRIVE_FOLDER_ID, trimmed, false);
  return trimmed;
}

export async function getAllSettingsSnapshot() {
  const [
    founderProfile,
    monthlySpendCapUsd,
    offlineDemoMode,
    defaultWeights,
    driveToken,
    driveFolderId,
  ] = await Promise.all([
    getFounderProfile(),
    getMonthlySpendCapUsd(),
    getOfflineDemoMode(),
    getDefaultWeights(),
    getGoogleDriveRefreshToken(),
    getGoogleDriveFolderId(),
  ]);

  return {
    founderProfile,
    monthlySpendCapUsd,
    offlineDemoMode,
    defaultWeights,
    googleDriveConnected: Boolean(driveToken),
    googleDriveFolderId: driveFolderId,
    envStatus: {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      dataforseoConfigured: Boolean(
        process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD
      ),
      googleOauthConfigured: Boolean(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ),
      tursoRemote: Boolean(
        process.env.TURSO_DATABASE_URL &&
          !process.env.TURSO_DATABASE_URL.startsWith("file:")
      ),
    },
  };
}
