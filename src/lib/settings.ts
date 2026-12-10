import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import { appSettings } from "@/db/schema";
import { decryptSecret, encryptSecret } from "./crypto";
import {
  DEFAULT_FOUNDER_PROFILE,
  DEFAULT_SCORECARD_WEIGHTS,
  type FounderProfile,
  type FounderProfileStore,
  type SavedFounderProfile,
  type ScorecardWeights,
} from "./types";
import { normalizeWeights } from "./scoring";

const KEYS = {
  FOUNDER_PROFILE: "founder_profile",
  FOUNDER_PROFILES: "founder_profiles",
  ACTIVE_FOUNDER_PROFILE_ID: "active_founder_profile_id",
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

function sanitizeFounderProfile(
  input: Partial<FounderProfile> | null | undefined
): FounderProfile {
  return {
    name:
      String(input?.name ?? DEFAULT_FOUNDER_PROFILE.name).trim() || "Founder",
    skills_summary: String(
      input?.skills_summary ?? DEFAULT_FOUNDER_PROFILE.skills_summary
    ),
    domain_networks: String(
      input?.domain_networks ?? DEFAULT_FOUNDER_PROFILE.domain_networks
    ),
    time_budget_hours_wk: Math.max(
      0,
      Math.min(
        168,
        Number(
          input?.time_budget_hours_wk ??
            DEFAULT_FOUNDER_PROFILE.time_budget_hours_wk
        ) || 0
      )
    ),
    capital_budget_usd: Math.max(
      0,
      Number(
        input?.capital_budget_usd ?? DEFAULT_FOUNDER_PROFILE.capital_budget_usd
      ) || 0
    ),
    sales_willingness: {
      passive_affiliate_ads: Boolean(
        input?.sales_willingness?.passive_affiliate_ads ??
          DEFAULT_FOUNDER_PROFILE.sales_willingness.passive_affiliate_ads
      ),
      inbound_self_serve: Boolean(
        input?.sales_willingness?.inbound_self_serve ??
          DEFAULT_FOUNDER_PROFILE.sales_willingness.inbound_self_serve
      ),
      warm_network_outreach: Boolean(
        input?.sales_willingness?.warm_network_outreach ??
          DEFAULT_FOUNDER_PROFILE.sales_willingness.warm_network_outreach
      ),
      cold_outbound_sales: Boolean(
        input?.sales_willingness?.cold_outbound_sales ??
          DEFAULT_FOUNDER_PROFILE.sales_willingness.cold_outbound_sales
      ),
      high_touch_enterprise: Boolean(
        input?.sales_willingness?.high_touch_enterprise ??
          DEFAULT_FOUNDER_PROFILE.sales_willingness.high_touch_enterprise
      ),
    },
    hard_constraints: String(
      input?.hard_constraints ?? DEFAULT_FOUNDER_PROFILE.hard_constraints
    ),
  };
}

function toBaseFounderProfile(saved: SavedFounderProfile): FounderProfile {
  return {
    name: saved.name,
    skills_summary: saved.skills_summary,
    domain_networks: saved.domain_networks,
    time_budget_hours_wk: saved.time_budget_hours_wk,
    capital_budget_usd: saved.capital_budget_usd,
    sales_willingness: { ...saved.sales_willingness },
    hard_constraints: saved.hard_constraints,
  };
}

async function getLegacyFounderProfile(): Promise<FounderProfile> {
  const row = await getRawSetting(KEYS.FOUNDER_PROFILE);
  if (!row) return sanitizeFounderProfile(DEFAULT_FOUNDER_PROFILE);
  try {
    return sanitizeFounderProfile(
      JSON.parse(row.valueJson) as Partial<FounderProfile>
    );
  } catch {
    return sanitizeFounderProfile(DEFAULT_FOUNDER_PROFILE);
  }
}

async function persistProfileStore(store: FounderProfileStore): Promise<void> {
  const active =
    store.profiles.find((p) => p.id === store.activeProfileId) ??
    store.profiles[0];
  await Promise.all([
    setRawSetting(KEYS.FOUNDER_PROFILES, store.profiles, false),
    setRawSetting(KEYS.ACTIVE_FOUNDER_PROFILE_ID, active.id, false),
    setRawSetting(KEYS.FOUNDER_PROFILE, toBaseFounderProfile(active), false),
  ]);
}

export async function getFounderProfilesState(): Promise<FounderProfileStore> {
  const [listRow, activeRow] = await Promise.all([
    getRawSetting(KEYS.FOUNDER_PROFILES),
    getRawSetting(KEYS.ACTIVE_FOUNDER_PROFILE_ID),
  ]);

  if (listRow) {
    try {
      const parsed = JSON.parse(listRow.valueJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const profiles: SavedFounderProfile[] = parsed.map((raw, idx) => {
          const obj = (raw ?? {}) as Partial<SavedFounderProfile>;
          const base = sanitizeFounderProfile(obj);
          const id =
            typeof obj.id === "string" && obj.id.trim()
              ? obj.id.trim()
              : `profile-${idx + 1}`;
          const label =
            typeof obj.label === "string" && obj.label.trim()
              ? obj.label.trim()
              : base.name || `Profile ${idx + 1}`;
          const updatedAt =
            typeof obj.updated_at === "number" && Number.isFinite(obj.updated_at)
              ? obj.updated_at
              : Date.now();
          return {
            id,
            label,
            updated_at: updatedAt,
            ...base,
          };
        });

        let activeId = profiles[0].id;
        if (activeRow) {
          try {
            const parsedActive = JSON.parse(activeRow.valueJson);
            if (
              typeof parsedActive === "string" &&
              profiles.some((p) => p.id === parsedActive)
            ) {
              activeId = parsedActive;
            }
          } catch {
            // keep first profile as fallback
          }
        }

        return { activeProfileId: activeId, profiles };
      }
    } catch {
      // fall through to legacy bootstrap
    }
  }

  // Seamless bootstrap from legacy single founder_profile key
  const legacy = await getLegacyFounderProfile();
  const initialLabel =
    legacy.name && legacy.name !== "Founder"
      ? `${legacy.name} — Default`
      : "Default Founder Profile";
  const initial: SavedFounderProfile = {
    id: "default-profile",
    label: initialLabel,
    updated_at: Date.now(),
    ...legacy,
  };
  return {
    activeProfileId: initial.id,
    profiles: [initial],
  };
}

export async function getFounderProfile(): Promise<FounderProfile> {
  const store = await getFounderProfilesState();
  const active =
    store.profiles.find((p) => p.id === store.activeProfileId) ??
    store.profiles[0];
  return toBaseFounderProfile(active);
}

export async function getFounderProfileById(
  profileId?: string | null
): Promise<FounderProfile> {
  const store = await getFounderProfilesState();
  if (profileId) {
    const found = store.profiles.find((p) => p.id === profileId);
    if (found) return toBaseFounderProfile(found);
  }
  const active =
    store.profiles.find((p) => p.id === store.activeProfileId) ??
    store.profiles[0];
  return toBaseFounderProfile(active);
}

export async function saveFounderProfile(
  profile: FounderProfile
): Promise<FounderProfile> {
  const store = await getFounderProfilesState();
  const clean = sanitizeFounderProfile(profile);
  const now = Date.now();
  const nextProfiles = store.profiles.map((p) =>
    p.id === store.activeProfileId
      ? { ...p, ...clean, updated_at: now }
      : p
  );
  await persistProfileStore({
    activeProfileId: store.activeProfileId,
    profiles: nextProfiles,
  });
  return clean;
}

export async function upsertFounderProfilePreset(input: {
  id?: string | null;
  label: string;
  profile: Partial<FounderProfile>;
  setAsActive?: boolean;
}): Promise<{ store: FounderProfileStore; saved: SavedFounderProfile }> {
  const current = await getFounderProfilesState();
  const clean = sanitizeFounderProfile(input.profile);
  const cleanLabel =
    String(input.label ?? "").trim() || clean.name || "Saved Profile";
  const now = Date.now();

  const existingIdx = input.id
    ? current.profiles.findIndex((p) => p.id === input.id)
    : -1;

  let saved: SavedFounderProfile;
  let nextProfiles: SavedFounderProfile[];

  if (existingIdx >= 0) {
    saved = {
      ...current.profiles[existingIdx],
      ...clean,
      label: cleanLabel,
      updated_at: now,
    };
    nextProfiles = current.profiles.map((p, idx) =>
      idx === existingIdx ? saved : p
    );
  } else {
    saved = {
      id: crypto.randomUUID(),
      label: cleanLabel,
      updated_at: now,
      ...clean,
    };
    nextProfiles = [...current.profiles, saved];
  }

  const nextActiveId = input.setAsActive ? saved.id : current.activeProfileId;
  const nextStore: FounderProfileStore = {
    activeProfileId: nextActiveId,
    profiles: nextProfiles,
  };
  await persistProfileStore(nextStore);
  return { store: nextStore, saved };
}

export async function setActiveFounderProfile(
  profileId: string
): Promise<FounderProfileStore> {
  const current = await getFounderProfilesState();
  if (!current.profiles.some((p) => p.id === profileId)) {
    throw new Error("Founder profile not found.");
  }
  const nextStore: FounderProfileStore = {
    activeProfileId: profileId,
    profiles: current.profiles,
  };
  await persistProfileStore(nextStore);
  return nextStore;
}

export async function deleteFounderProfilePreset(
  profileId: string
): Promise<FounderProfileStore> {
  const current = await getFounderProfilesState();
  if (current.profiles.length <= 1) {
    throw new Error("Keep at least one saved Founder Profile.");
  }
  const nextProfiles = current.profiles.filter((p) => p.id !== profileId);
  if (nextProfiles.length === current.profiles.length) {
    throw new Error("Founder profile not found.");
  }
  const nextActiveId =
    current.activeProfileId === profileId
      ? nextProfiles[0].id
      : current.activeProfileId;

  const nextStore: FounderProfileStore = {
    activeProfileId: nextActiveId,
    profiles: nextProfiles,
  };
  await persistProfileStore(nextStore);
  return nextStore;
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
    profileStore,
    monthlySpendCapUsd,
    offlineDemoMode,
    defaultWeights,
    driveToken,
    driveFolderId,
  ] = await Promise.all([
    getFounderProfilesState(),
    getMonthlySpendCapUsd(),
    getOfflineDemoMode(),
    getDefaultWeights(),
    getGoogleDriveRefreshToken(),
    getGoogleDriveFolderId(),
  ]);

  const activeProfile =
    profileStore.profiles.find((p) => p.id === profileStore.activeProfileId) ??
    profileStore.profiles[0];

  return {
    founderProfile: toBaseFounderProfile(activeProfile),
    activeProfileLabel: activeProfile.label,
    savedProfilesCount: profileStore.profiles.length,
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
