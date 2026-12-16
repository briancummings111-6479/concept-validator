import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import { appSettings } from "@/db/schema";
import { decryptSecret, encryptSecret } from "./crypto";
import {
  DEFAULT_DIRECTORY_BUILDER_URL,
  DEFAULT_DISCOVERY_PREFERENCES,
  DEFAULT_FILE_SEARCH_CONFIG,
  DEFAULT_FOUNDER_PROFILE,
  DEFAULT_SCORECARD_WEIGHTS,
  type DiscoveredConceptIdea,
  type DiscoverySession,
  type DiscoveryStore,
  type DismissedDiscoveryIdea,
  type FileSearchConfig,
  type FounderProfile,
  type FounderProfileStore,
  type SavedFounderProfile,
  type ScorecardWeights,
} from "./types";
import {
  extractDirectoryPlaysApiKey,
  maskDirectoryPlaysApiKey,
} from "./directoryplays-parser";
import { sanitizeDiscoveryPreferences } from "./discovery-options";
import { normalizeWeights } from "./scoring";

const KEYS = {
  FOUNDER_PROFILE: "founder_profile",
  FOUNDER_PROFILES: "founder_profiles",
  ACTIVE_FOUNDER_PROFILE_ID: "active_founder_profile_id",
  MONTHLY_SPEND_CAP: "monthly_spend_cap_usd",
  MONTHLY_GEMINI_SPEND_CAP: "monthly_gemini_spend_cap_usd",
  OFFLINE_DEMO_MODE: "offline_demo_mode",
  DEFAULT_WEIGHTS: "default_weights",
  GDRIVE_REFRESH_TOKEN: "gdrive_refresh_token_enc",
  GDRIVE_FOLDER_ID: "gdrive_folder_id",
  FILE_SEARCH_CONFIG: "gemini_file_search_config",
  DIRECTORY_BUILDER_URL: "directory_builder_url",
  DIRECTORYPLAYS_API_KEY: "directoryplays_api_key_enc",
  DISCOVERY_SESSIONS: "concept_discovery_sessions",
  DISCOVERY_DISMISSED: "concept_discovery_dismissed",
} as const;

const MAX_DISCOVERY_SESSIONS = 10;
const MAX_DISMISSED_IDEAS = 60;

const DEFAULT_MONTHLY_SPEND_CAP_USD = 5.0;
const DEFAULT_MONTHLY_GEMINI_SPEND_CAP_USD = 20.0;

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
    discovery_preferences: sanitizeDiscoveryPreferences(
      input?.discovery_preferences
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
    discovery_preferences: sanitizeDiscoveryPreferences(
      saved.discovery_preferences
    ),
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

export async function renameFounderProfilePreset(
  profileId: string,
  label: string
): Promise<{ store: FounderProfileStore; saved: SavedFounderProfile }> {
  const cleanLabel = String(label ?? "").trim();
  if (!cleanLabel) {
    throw new Error("Profile name cannot be empty.");
  }

  const current = await getFounderProfilesState();
  const existingIdx = current.profiles.findIndex((p) => p.id === profileId);
  if (existingIdx < 0) {
    throw new Error("Founder profile not found.");
  }

  const saved: SavedFounderProfile = {
    ...current.profiles[existingIdx],
    label: cleanLabel,
    updated_at: Date.now(),
  };

  const nextStore: FounderProfileStore = {
    activeProfileId: current.activeProfileId,
    profiles: current.profiles.map((p, idx) =>
      idx === existingIdx ? saved : p
    ),
  };

  await persistProfileStore(nextStore);
  return { store: nextStore, saved };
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

async function getNumericCapSetting(
  key: string,
  fallbackUsd: number
): Promise<number> {
  const row = await getRawSetting(key);
  if (!row) return fallbackUsd;
  const val = Number(JSON.parse(row.valueJson));
  return Number.isFinite(val) && val >= 0 ? val : fallbackUsd;
}

async function setNumericCapSetting(
  key: string,
  capUsd: number
): Promise<number> {
  const safe = Math.max(0, Number(capUsd.toFixed(2)));
  await setRawSetting(key, safe, false);
  return safe;
}

export async function getMonthlySpendCapUsd(): Promise<number> {
  return getNumericCapSetting(
    KEYS.MONTHLY_SPEND_CAP,
    DEFAULT_MONTHLY_SPEND_CAP_USD
  );
}

export async function setMonthlySpendCapUsd(capUsd: number): Promise<number> {
  return setNumericCapSetting(KEYS.MONTHLY_SPEND_CAP, capUsd);
}

export async function getMonthlyGeminiSpendCapUsd(): Promise<number> {
  return getNumericCapSetting(
    KEYS.MONTHLY_GEMINI_SPEND_CAP,
    DEFAULT_MONTHLY_GEMINI_SPEND_CAP_USD
  );
}

export async function setMonthlyGeminiSpendCapUsd(
  capUsd: number
): Promise<number> {
  return setNumericCapSetting(KEYS.MONTHLY_GEMINI_SPEND_CAP, capUsd);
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

export async function saveDirectoryPlaysApiKey(rawInput: string): Promise<{
  maskedPreview: string;
}> {
  const extracted = extractDirectoryPlaysApiKey(rawInput);
  if (!extracted) {
    throw new Error(
      "Could not find a valid DirectoryPlays API key (expected a dp_... token or the DirectoryPlays SKILL.md link)."
    );
  }
  await setRawSetting(KEYS.DIRECTORYPLAYS_API_KEY, extracted, true);
  return { maskedPreview: maskDirectoryPlaysApiKey(extracted) };
}

export async function getDirectoryPlaysApiKey(): Promise<string | null> {
  const row = await getRawSetting(KEYS.DIRECTORYPLAYS_API_KEY);
  if (row) {
    try {
      const decrypted = row.isEncrypted
        ? decryptSecret(row.valueJson)
        : String(JSON.parse(row.valueJson) ?? "");
      if (decrypted.trim()) return decrypted.trim();
    } catch {
      // fall through to env
    }
  }
  const envKey = process.env.DIRECTORYPLAYS_API_KEY?.trim();
  if (envKey) {
    return extractDirectoryPlaysApiKey(envKey) ?? envKey;
  }
  return null;
}

export async function clearDirectoryPlaysApiKey(): Promise<void> {
  const db = await ensureDbReady();
  await db
    .delete(appSettings)
    .where(eq(appSettings.key, KEYS.DIRECTORYPLAYS_API_KEY));
}

export async function getDirectoryPlaysKeyStatus(): Promise<{
  connected: boolean;
  source: "settings" | "env" | "none";
  maskedPreview: string | null;
}> {
  const row = await getRawSetting(KEYS.DIRECTORYPLAYS_API_KEY);
  if (row) {
    try {
      const decrypted = row.isEncrypted
        ? decryptSecret(row.valueJson)
        : String(JSON.parse(row.valueJson) ?? "");
      if (decrypted.trim()) {
        return {
          connected: true,
          source: "settings",
          maskedPreview: maskDirectoryPlaysApiKey(decrypted.trim()),
        };
      }
    } catch {
      // ignore corrupted encrypted row and fall back to env
    }
  }
  const envKey = process.env.DIRECTORYPLAYS_API_KEY?.trim();
  if (envKey) {
    const clean = extractDirectoryPlaysApiKey(envKey) ?? envKey;
    return {
      connected: true,
      source: "env",
      maskedPreview: maskDirectoryPlaysApiKey(clean),
    };
  }
  return { connected: false, source: "none", maskedPreview: null };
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

export function sanitizeFileSearchConfig(
  input: Partial<FileSearchConfig> | null | undefined
): FileSearchConfig {
  return {
    storeName: String(input?.storeName ?? "").trim(),
    storeDisplayName: String(input?.storeDisplayName ?? "").trim(),
    useInDirectoryDiscovery:
      typeof input?.useInDirectoryDiscovery === "boolean"
        ? input.useInDirectoryDiscovery
        : DEFAULT_FILE_SEARCH_CONFIG.useInDirectoryDiscovery,
    useInDirectoryPillars:
      typeof input?.useInDirectoryPillars === "boolean"
        ? input.useInDirectoryPillars
        : DEFAULT_FILE_SEARCH_CONFIG.useInDirectoryPillars,
  };
}

export async function getFileSearchConfig(): Promise<FileSearchConfig> {
  const row = await getRawSetting(KEYS.FILE_SEARCH_CONFIG);
  if (!row) return { ...DEFAULT_FILE_SEARCH_CONFIG };
  try {
    return sanitizeFileSearchConfig(
      JSON.parse(row.valueJson) as Partial<FileSearchConfig>
    );
  } catch {
    return { ...DEFAULT_FILE_SEARCH_CONFIG };
  }
}

export async function setFileSearchConfig(
  input: Partial<FileSearchConfig>
): Promise<FileSearchConfig> {
  const existing = await getFileSearchConfig();
  const next = sanitizeFileSearchConfig({
    ...existing,
    ...input,
  });
  await setRawSetting(KEYS.FILE_SEARCH_CONFIG, next, false);
  return next;
}

export function sanitizeDirectoryBuilderUrl(raw: string | null | undefined): string {
  const trimmed = String(raw ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return DEFAULT_DIRECTORY_BUILDER_URL;

  // Reject explicit non-HTTP(S) schemes like javascript:, data:, file:
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return DEFAULT_DIRECTORY_BUILDER_URL;
  }

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(trimmed)
      ? `http://${trimmed}`
      : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      parsed.hostname
    ) {
      return candidate.replace(/\/+$/, "");
    }
  } catch {
    // fall through to default
  }

  return DEFAULT_DIRECTORY_BUILDER_URL;
}

export async function getDirectoryBuilderUrl(): Promise<string> {
  const row = await getRawSetting(KEYS.DIRECTORY_BUILDER_URL);
  if (!row) return DEFAULT_DIRECTORY_BUILDER_URL;
  try {
    return sanitizeDirectoryBuilderUrl(String(JSON.parse(row.valueJson) ?? ""));
  } catch {
    return DEFAULT_DIRECTORY_BUILDER_URL;
  }
}

export async function setDirectoryBuilderUrl(url: string): Promise<string> {
  const clean = sanitizeDirectoryBuilderUrl(url);
  await setRawSetting(KEYS.DIRECTORY_BUILDER_URL, clean, false);
  return clean;
}

export async function getDiscoveryStore(): Promise<DiscoveryStore> {
  const [sessionsRow, dismissedRow] = await Promise.all([
    getRawSetting(KEYS.DISCOVERY_SESSIONS),
    getRawSetting(KEYS.DISCOVERY_DISMISSED),
  ]);

  let sessions: DiscoverySession[] = [];
  if (sessionsRow) {
    try {
      const parsed = JSON.parse(sessionsRow.valueJson);
      if (Array.isArray(parsed)) {
        sessions = parsed as DiscoverySession[];
      }
    } catch {
      sessions = [];
    }
  }

  let dismissed: DismissedDiscoveryIdea[] = [];
  if (dismissedRow) {
    try {
      const parsed = JSON.parse(dismissedRow.valueJson);
      if (Array.isArray(parsed)) {
        dismissed = parsed as DismissedDiscoveryIdea[];
      }
    } catch {
      dismissed = [];
    }
  }

  return { sessions, dismissed };
}

export async function saveDiscoverySession(
  session: DiscoverySession
): Promise<DiscoveryStore> {
  const current = await getDiscoveryStore();
  const nextSessions = [
    session,
    ...current.sessions.filter((s) => s.id !== session.id),
  ].slice(0, MAX_DISCOVERY_SESSIONS);

  await setRawSetting(KEYS.DISCOVERY_SESSIONS, nextSessions, false);
  return { sessions: nextSessions, dismissed: current.dismissed };
}

export async function findDiscoveryIdea(
  sessionId: string,
  ideaId: string
): Promise<{ session: DiscoverySession; idea: DiscoveredConceptIdea } | null> {
  const store = await getDiscoveryStore();
  const session = store.sessions.find((s) => s.id === sessionId);
  if (!session) return null;
  const idea = session.ideas.find((i) => i.id === ideaId);
  if (!idea) return null;
  return { session, idea };
}

export async function markDiscoveryIdeaSaved(params: {
  sessionId: string;
  ideaId: string;
  conceptId: string;
  status: "in_progress" | "backlog";
}): Promise<DiscoveryStore> {
  const current = await getDiscoveryStore();
  const nextSessions = current.sessions.map((session) => {
    if (session.id !== params.sessionId) return session;
    return {
      ...session,
      ideas: session.ideas.map((idea) =>
        idea.id === params.ideaId
          ? {
              ...idea,
              saved_concept_id: params.conceptId,
              saved_status: params.status,
              dismissed: false,
            }
          : idea
      ),
    };
  });
  await setRawSetting(KEYS.DISCOVERY_SESSIONS, nextSessions, false);
  return { sessions: nextSessions, dismissed: current.dismissed };
}

export async function dismissDiscoveryIdea(params: {
  sessionId: string;
  ideaId: string;
  reason?: string;
}): Promise<DiscoveryStore> {
  const current = await getDiscoveryStore();
  let dismissedTitle = "";
  const cleanReason = String(params.reason ?? "").trim() || "Not a fit";

  const nextSessions = current.sessions.map((session) => {
    if (session.id !== params.sessionId) return session;
    return {
      ...session,
      ideas: session.ideas.map((idea) => {
        if (idea.id !== params.ideaId) return idea;
        dismissedTitle = idea.title;
        return {
          ...idea,
          dismissed: true,
          dismiss_reason: cleanReason,
        };
      }),
    };
  });

  let nextDismissed = current.dismissed;
  if (dismissedTitle) {
    const entry: DismissedDiscoveryIdea = {
      id: `${params.sessionId}:${params.ideaId}`,
      title: dismissedTitle,
      reason: cleanReason,
      dismissed_at: Date.now(),
    };
    nextDismissed = [
      entry,
      ...current.dismissed.filter(
        (d) => d.title.toLowerCase() !== dismissedTitle.toLowerCase()
      ),
    ].slice(0, MAX_DISMISSED_IDEAS);
  }

  await Promise.all([
    setRawSetting(KEYS.DISCOVERY_SESSIONS, nextSessions, false),
    setRawSetting(KEYS.DISCOVERY_DISMISSED, nextDismissed, false),
  ]);

  return { sessions: nextSessions, dismissed: nextDismissed };
}

export async function restoreDismissedDiscoveryIdea(params: {
  dismissedId: string;
}): Promise<DiscoveryStore> {
  const current = await getDiscoveryStore();
  const target = current.dismissed.find((d) => d.id === params.dismissedId);
  const nextDismissed = current.dismissed.filter(
    (d) => d.id !== params.dismissedId
  );

  const nextSessions = target
    ? current.sessions.map((session) => ({
        ...session,
        ideas: session.ideas.map((idea) =>
          `${session.id}:${idea.id}` === target.id ||
          idea.title.toLowerCase() === target.title.toLowerCase()
            ? { ...idea, dismissed: false, dismiss_reason: null }
            : idea
        ),
      }))
    : current.sessions;

  await Promise.all([
    setRawSetting(KEYS.DISCOVERY_SESSIONS, nextSessions, false),
    setRawSetting(KEYS.DISCOVERY_DISMISSED, nextDismissed, false),
  ]);

  return { sessions: nextSessions, dismissed: nextDismissed };
}

export async function deleteDiscoverySession(
  sessionId: string
): Promise<DiscoveryStore> {
  const current = await getDiscoveryStore();
  const nextSessions = current.sessions.filter((s) => s.id !== sessionId);
  await setRawSetting(KEYS.DISCOVERY_SESSIONS, nextSessions, false);
  return { sessions: nextSessions, dismissed: current.dismissed };
}

export async function getAllSettingsSnapshot() {
  const [
    profileStore,
    monthlySpendCapUsd,
    monthlyGeminiSpendCapUsd,
    offlineDemoMode,
    defaultWeights,
    driveToken,
    driveFolderId,
    fileSearchConfig,
    directoryBuilderUrl,
    directoryPlaysStatus,
  ] = await Promise.all([
    getFounderProfilesState(),
    getMonthlySpendCapUsd(),
    getMonthlyGeminiSpendCapUsd(),
    getOfflineDemoMode(),
    getDefaultWeights(),
    getGoogleDriveRefreshToken(),
    getGoogleDriveFolderId(),
    getFileSearchConfig(),
    getDirectoryBuilderUrl(),
    getDirectoryPlaysKeyStatus(),
  ]);

  const activeProfile =
    profileStore.profiles.find((p) => p.id === profileStore.activeProfileId) ??
    profileStore.profiles[0];

  return {
    founderProfile: toBaseFounderProfile(activeProfile),
    activeProfileLabel: activeProfile.label,
    savedProfilesCount: profileStore.profiles.length,
    monthlySpendCapUsd,
    monthlyGeminiSpendCapUsd,
    offlineDemoMode,
    defaultWeights,
    googleDriveConnected: Boolean(driveToken),
    googleDriveFolderId: driveFolderId,
    fileSearchConfig,
    directoryBuilderUrl,
    directoryPlaysConnected: directoryPlaysStatus.connected,
    directoryPlaysKeySource: directoryPlaysStatus.source,
    directoryPlaysKeyPreview: directoryPlaysStatus.maskedPreview,
    envStatus: {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      dataforseoConfigured: Boolean(
        process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD
      ),
      googleOauthConfigured: Boolean(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ),
      directoryPlaysConfigured: directoryPlaysStatus.connected,
      tursoRemote: Boolean(
        process.env.TURSO_DATABASE_URL &&
          !process.env.TURSO_DATABASE_URL.startsWith("file:")
      ),
    },
  };
}
