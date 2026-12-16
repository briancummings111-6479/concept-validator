"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Database,
  ExternalLink,
  FileText,
  FolderUp,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Terminal,
  Trash2,
  Unplug,
  UserCircle2,
  Workflow,
} from "lucide-react";
import { PILLAR_TITLES } from "@/lib/pillars/definitions";
import type {
  FileSearchConfig,
  FounderProfile,
  ScorecardWeights,
} from "@/lib/types";

interface SettingsPayload {
  founderProfile: FounderProfile;
  activeProfileLabel: string;
  savedProfilesCount: number;
  monthlySpendCapUsd: number;
  monthlyGeminiSpendCapUsd: number;
  offlineDemoMode: boolean;
  defaultWeights: ScorecardWeights;
  googleDriveConnected: boolean;
  googleDriveFolderId: string;
  fileSearchConfig: FileSearchConfig;
  directoryBuilderUrl: string;
  directoryPlaysConnected: boolean;
  directoryPlaysKeySource: "settings" | "env" | "none";
  directoryPlaysKeyPreview: string | null;
  envStatus: {
    geminiConfigured: boolean;
    dataforseoConfigured: boolean;
    googleOauthConfigured: boolean;
    directoryPlaysConfigured: boolean;
    tursoRemote: boolean;
  };
  cacheStats: {
    totalEntries: number;
    activeEntries: number;
    dataforseoEntries: number;
    arcticShiftEntries: number;
    geminiEntries: number;
    monthlyDataForSeoSpendUsd: number;
    monthlyGeminiSpendUsd: number;
  };
}

interface SettingsClientProps {
  initialData: SettingsPayload;
  driveConnectedBanner?: boolean;
  driveErrorBanner?: string | null;
  googleRedirectUri: string;
}

interface FileSearchStoreItem {
  name: string;
  displayName: string;
  activeDocumentsCount: number;
  pendingDocumentsCount: number;
  failedDocumentsCount: number;
  sizeBytes: number;
}

interface FileSearchDocItem {
  name: string;
  displayName: string;
  mimeType: string;
  sizeBytes: number;
  state: string;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SettingsClient({
  initialData,
  driveConnectedBanner,
  driveErrorBanner,
  googleRedirectUri,
}: SettingsClientProps) {
  const [spendCap, setSpendCap] = useState<number>(
    initialData.monthlySpendCapUsd
  );
  const [geminiSpendCap, setGeminiSpendCap] = useState<number>(
    initialData.monthlyGeminiSpendCapUsd
  );
  const [offlineMode, setOfflineMode] = useState<boolean>(
    initialData.offlineDemoMode
  );
  const [weights, setWeights] = useState<ScorecardWeights>(
    initialData.defaultWeights
  );
  const [folderId, setFolderId] = useState<string>(
    initialData.googleDriveFolderId
  );
  const [driveConnected, setDriveConnected] = useState<boolean>(
    initialData.googleDriveConnected
  );
  const [fileSearchConfig, setFileSearchConfig] = useState<FileSearchConfig>(
    initialData.fileSearchConfig
  );
  const [directoryBuilderUrl, setDirectoryBuilderUrl] = useState<string>(
    initialData.directoryBuilderUrl || "http://localhost:5173"
  );
  const [dpConnected, setDpConnected] = useState<boolean>(
    initialData.directoryPlaysConnected
  );
  const [dpKeySource, setDpKeySource] = useState<"settings" | "env" | "none">(
    initialData.directoryPlaysKeySource
  );
  const [dpKeyPreview, setDpKeyPreview] = useState<string | null>(
    initialData.directoryPlaysKeyPreview
  );
  const [dpKeyInput, setDpKeyInput] = useState<string>("");
  const [dpBusy, setDpBusy] = useState<boolean>(false);
  const [fsStores, setFsStores] = useState<FileSearchStoreItem[]>([]);
  const [fsActiveStore, setFsActiveStore] =
    useState<FileSearchStoreItem | null>(null);
  const [fsDocs, setFsDocs] = useState<FileSearchDocItem[]>([]);
  const [fsDocsExpanded, setFsDocsExpanded] = useState(false);
  const [fsLoading, setFsLoading] = useState(false);
  const [fsUploading, setFsUploading] = useState(false);
  const [newStoreName, setNewStoreName] = useState("Niche Directory Playbook");
  const [cacheStats, setCacheStats] = useState(initialData.cacheStats);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(driveErrorBanner || null);

  async function refreshFileSearchStatus(includeDocs = fsDocsExpanded) {
    if (!initialData.envStatus.geminiConfigured) return;
    setFsLoading(true);
    try {
      const res = await fetch(
        `/api/integrations/file-search${includeDocs ? "?includeDocs=1" : ""}`
      );
      const json = await res.json();
      if (res.ok) {
        if (json.config) setFileSearchConfig(json.config);
        setFsStores(json.stores ?? []);
        setFsActiveStore(json.activeStore ?? null);
        if (includeDocs) {
          setFsDocs(json.documents ?? []);
        }
      }
    } catch {
      // ignore initial background status errors
    } finally {
      setFsLoading(false);
    }
  }

  useEffect(() => {
    void refreshFileSearchStatus(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const weightTotal =
    weights[1] + weights[2] + weights[3] + weights[4] + weights[5] + weights[6];

  async function handleSave() {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monthlySpendCapUsd: Number(spendCap),
          monthlyGeminiSpendCapUsd: Number(geminiSpendCap),
          offlineDemoMode: offlineMode,
          defaultWeights: weights,
          googleDriveFolderId: folderId,
          fileSearchConfig,
          directoryBuilderUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      if (typeof json.monthlySpendCapUsd === "number") {
        setSpendCap(json.monthlySpendCapUsd);
      }
      if (typeof json.monthlyGeminiSpendCapUsd === "number") {
        setGeminiSpendCap(json.monthlyGeminiSpendCapUsd);
      }
      setWeights(json.defaultWeights);
      setCacheStats(json.cacheStats);
      if (json.fileSearchConfig) {
        setFileSearchConfig(json.fileSearchConfig);
      }
      if (json.directoryBuilderUrl) {
        setDirectoryBuilderUrl(json.directoryBuilderUrl);
      }
      setMessage("Settings saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePurge(action: "purge_expired" | "purge_all") {
    setMessage(null);
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    if (res.ok) {
      setCacheStats(json.cacheStats);
      setMessage(`Cleared ${json.removed} cached API entries.`);
    }
  }

  async function handleDisconnectDrive() {
    const res = await fetch("/api/integrations/google/disconnect", {
      method: "POST",
    });
    if (res.ok) {
      setDriveConnected(false);
      setMessage("Disconnected Google Drive.");
    }
  }

  async function handleSaveDirectoryPlaysKey() {
    if (!dpKeyInput.trim()) {
      setError(
        "Paste your DirectoryPlays dp_... API key or SKILL.md prompt link first."
      );
      return;
    }
    setDpBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/integrations/directoryplays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_key",
          apiKey: dpKeyInput.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save API key.");
      setDpConnected(Boolean(json.connected));
      setDpKeySource(json.source ?? "settings");
      setDpKeyPreview(json.maskedPreview ?? null);
      setDpKeyInput("");
      const sampleNote = json.testResult?.sampleTitle
        ? ` Verified live connection (sample: "${json.testResult.sampleTitle}").`
        : " Connection verified.";
      setMessage(`DirectoryPlays API key encrypted & saved.${sampleNote}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to verify and save DirectoryPlays API key."
      );
    } finally {
      setDpBusy(false);
    }
  }

  async function handleTestDirectoryPlaysKey() {
    setDpBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/integrations/directoryplays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test_key",
          apiKey: dpKeyInput.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Connection test failed.");
      setMessage(
        `DirectoryPlays API connected cleanly${json.sampleTitle ? ` (sample play: "${json.sampleTitle}")` : ""}.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "DirectoryPlays connection test failed."
      );
    } finally {
      setDpBusy(false);
    }
  }

  async function handleClearDirectoryPlaysKey() {
    setDpBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/integrations/directoryplays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear_key" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to disconnect.");
      setDpConnected(Boolean(json.connected));
      setDpKeySource(json.source ?? "none");
      setDpKeyPreview(json.maskedPreview ?? null);
      setMessage("Removed saved DirectoryPlays API key.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to clear DirectoryPlays key."
      );
    } finally {
      setDpBusy(false);
    }
  }

  async function handleCreateFileSearchStore() {
    setFsLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/integrations/file-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_store",
          displayName: newStoreName.trim() || "Niche Directory Playbook",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create store.");
      if (json.config) setFileSearchConfig(json.config);
      if (json.stores) setFsStores(json.stores);
      setFsActiveStore(json.activeStore ?? null);
      setFsDocs([]);
      setMessage(
        `Created and connected File Search Store "${json.activeStore?.displayName ?? newStoreName}".`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create store."
      );
    } finally {
      setFsLoading(false);
    }
  }

  async function handleSelectFileSearchStore(storeName: string) {
    if (!storeName) {
      const res = await fetch("/api/integrations/file-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "disconnect_store" }),
      });
      const json = await res.json();
      if (res.ok) {
        if (json.config) setFileSearchConfig(json.config);
        setFsActiveStore(null);
        setFsDocs([]);
        setMessage("Disconnected File Search Store from Concept Validator.");
      }
      return;
    }

    setFsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/integrations/file-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "select_store", storeName }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to select store.");
      if (json.config) setFileSearchConfig(json.config);
      setFsActiveStore(json.activeStore ?? null);
      setFsDocs(json.documents ?? []);
      setMessage(
        `Connected File Search Store "${json.activeStore?.displayName ?? storeName}".`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to select store."
      );
    } finally {
      setFsLoading(false);
    }
  }

  async function handleUploadPlaybookFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    if (!fileSearchConfig.storeName) {
      setError("Create or select a File Search Store first.");
      return;
    }

    setFsUploading(true);
    setError(null);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.set("storeName", fileSearchConfig.storeName);
      for (const file of Array.from(fileList)) {
        formData.append("files", file);
      }

      const res = await fetch("/api/integrations/file-search", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed.");

      if (json.activeStore) setFsActiveStore(json.activeStore);
      if (json.documents) setFsDocs(json.documents);

      const uploadedCount = (json.uploaded ?? []).length;
      const failedList = (json.failed ?? []) as {
        fileName: string;
        error: string;
      }[];
      if (failedList.length > 0) {
        setError(
          `${uploadedCount} uploaded, ${failedList.length} failed (${failedList[0].fileName}: ${failedList[0].error}).`
        );
      } else {
        setMessage(
          `Uploaded ${uploadedCount} file${uploadedCount === 1 ? "" : "s"} to "${fileSearchConfig.storeDisplayName || "File Search Store"}".`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setFsUploading(false);
    }
  }

  async function handleDeletePlaybookDoc(documentName: string) {
    setFsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/integrations/file-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_document", documentName }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to remove document.");
      setFsActiveStore(json.activeStore ?? null);
      setFsDocs(json.documents ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove document."
      );
    } finally {
      setFsLoading(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 px-3.5 py-5 sm:space-y-6 sm:px-6 sm:py-8">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">
            Operator Settings
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            API readiness, DataForSEO spend guardrails, 30-day cache controls,
            default weights, Knowledge Base, and Directory Builder handoff.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-800 disabled:opacity-60 sm:min-h-0 sm:w-auto lg:hidden"
        >
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save All Settings"}
        </button>
      </div>

      {driveConnectedBanner && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          Google Drive connected! You can now export any Investor Memo as a native
          Google Doc.
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* 2-Column Layout: Left Sticky Section Rail + Right Content Stack */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:col-span-3 lg:self-start">
          {/* Quick Section Navigator */}
          <nav
            aria-label="Settings sections"
            className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs"
          >
            <div className="mb-2 px-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              Settings Sections
            </div>
            <div className="no-scrollbar flex max-w-full flex-nowrap gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
              {[
                { href: "#spend-guardrails", label: "1. Spend & Offline Mode" },
                { href: "#default-weights", label: "2. Default Weights" },
                { href: "#google-drive", label: "3. Google Drive Export" },
                { href: "#directory-kb", label: "4. Directory Knowledge Base" },
                { href: "#directory-builder", label: "5. Directory Builder URL" },
                { href: "#directory-plays", label: "6. DirectoryPlays API" },
              ].map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-blue-50 hover:text-blue-800 lg:whitespace-normal"
                >
                  {item.label}
                </a>
              ))}
            </div>
          </nav>

          {/* Compact System Readiness Card (matches Niche-Directory-Builder APIs status) */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="mb-2.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              API &amp; Storage Readiness
            </div>
            <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 lg:grid-cols-1">
              {[
                {
                  label: "Gemini API",
                  ok: initialData.envStatus.geminiConfigured,
                },
                {
                  label: "DataForSEO",
                  ok: initialData.envStatus.dataforseoConfigured,
                },
                {
                  label: "Google OAuth Env",
                  ok: initialData.envStatus.googleOauthConfigured,
                },
                {
                  label: "DirectoryPlays API",
                  ok: dpConnected,
                },
                {
                  label: initialData.envStatus.tursoRemote
                    ? "Turso Cloud DB"
                    : "Local libSQL DB",
                  ok: true,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
                >
                  <span className="flex min-w-0 items-center gap-1.5 font-medium text-slate-700">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        item.ok ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span
                    className={`shrink-0 text-[10px] font-semibold ${
                      item.ok ? "text-emerald-700" : "text-slate-400"
                    }`}
                  >
                    {item.ok ? "Ready" : "Not Set"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Persistent Desktop Save CTA */}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="hidden w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-60 lg:inline-flex"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save All Settings"}
          </button>
        </aside>

        {/* Right Content Stack */}
        <div className="min-w-0 space-y-5 lg:col-span-9">
          {/* Active Founder Profile Shortcut */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-2xs sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                <UserCircle2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="break-words text-sm font-semibold text-slate-900">
                  Active Founder Profile: {initialData.activeProfileLabel}
                </div>
                <div className="text-xs text-slate-500">
                  {initialData.savedProfilesCount} saved{" "}
                  {initialData.savedProfilesCount === 1 ? "profile" : "profiles"} ·{" "}
                  {initialData.founderProfile.time_budget_hours_wk} hrs/wk · $
                  {initialData.founderProfile.capital_budget_usd.toLocaleString()}{" "}
                  test capital
                </div>
              </div>
            </div>
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Manage Profiles
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Section 1: Research Spend Guardrails & Offline Mode */}
          <section
            id="spend-guardrails"
            className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
          >
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">
              1. API Spend Guardrails, Cache &amp; Offline Demo Mode
            </h2>
            <p className="text-xs text-slate-500">
              Arctic Shift is free; DataForSEO &amp; Gemini calls cache for 30
              days in Turso so identical repeat runs cost $0.00.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-lg bg-slate-100 px-3 py-1.5 text-left text-xs sm:text-right">
              <div className="text-slate-500">Month-to-Date DataForSEO</div>
              <div className="font-semibold text-slate-900">
                ${cacheStats.monthlyDataForSeoSpendUsd.toFixed(4)} / $
                {Number(spendCap).toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg bg-violet-50 px-3 py-1.5 text-left text-xs sm:text-right">
              <div className="text-violet-700">Month-to-Date Gemini</div>
              <div className="font-semibold text-violet-950">
                ${cacheStats.monthlyGeminiSpendUsd.toFixed(4)} / $
                {Number(geminiSpendCap).toFixed(2)}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="min-w-0">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Monthly DataForSEO Spend Cap (USD)
            </label>
            <input
              type="number"
              min={0}
              step={0.5}
              value={spendCap}
              onChange={(e) => setSpendCap(Number(e.target.value) || 0)}
              className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="min-w-0">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Monthly Gemini Spend Cap (USD)
            </label>
            <input
              type="number"
              min={0}
              step={1}
              value={geminiSpendCap}
              onChange={(e) => setGeminiSpendCap(Number(e.target.value) || 0)}
              className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <label className="flex min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3 sm:col-span-2">
            <input
              type="checkbox"
              checked={offlineMode}
              onChange={(e) => setOfflineMode(e.target.checked)}
              className="h-4 w-4 shrink-0 rounded border-amber-400 text-amber-700"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-sm font-medium text-amber-950">
                <ShieldAlert className="h-4 w-4 text-amber-700" />
                Offline Demo Mode ($0 API Calls)
              </div>
              <div className="text-xs text-amber-800">
                Uses deterministic fixtures across all 7 pillars for demos and
                dry-run testing.
              </div>
            </div>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
          <div className="flex min-w-0 items-center gap-2 text-slate-700">
            <Database className="h-4 w-4 shrink-0 text-slate-500" />
            <span className="min-w-0 break-words">
              <strong>{cacheStats.activeEntries}</strong> active cached responses (
              {cacheStats.dataforseoEntries} DataForSEO ·{" "}
              {cacheStats.geminiEntries} Gemini ·{" "}
              {cacheStats.arcticShiftEntries} Arctic Shift)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handlePurge("purge_expired")}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
            >
              Purge Expired
            </button>
            <button
              type="button"
              onClick={() => handlePurge("purge_all")}
              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 font-medium text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All Cache
            </button>
          </div>
        </div>
      </section>

      {/* Section 2: Default Scorecard Weights */}
      <section
        id="default-weights"
        className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              2. Default Pillar Scorecard Weights
            </h2>
            <p className="text-xs text-slate-500">
              Applied to new concepts (auto-normalized to 100% on save; can also
              be tuned per concept).
            </p>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              Math.abs(weightTotal - 100) < 0.1
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-800"
            }`}
          >
            Total: {weightTotal}%
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {([1, 2, 3, 4, 5, 6] as const).map((num) => (
            <div
              key={num}
              className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
            >
              <label className="mb-1 block text-xs font-medium text-slate-700">
                P{num}: {PILLAR_TITLES[num]}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={weights[num]}
                  onChange={(e) =>
                    setWeights({
                      ...weights,
                      [num]: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-20 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm"
                />
                <span className="text-xs text-slate-500">%</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 3: Google Docs / Drive Export */}
      <section
        id="google-drive"
        className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <FileText className="h-4 w-4 text-blue-700" />
              3. Google Docs / Drive Export
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Separate OAuth connection (`drive.file` scope only) to export any
              Investor Memo as a native editable Google Doc.
            </p>
          </div>

          {driveConnected ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Connected
              </span>
              <button
                type="button"
                onClick={handleDisconnectDrive}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Unplug className="h-3.5 w-3.5" />
                Disconnect
              </button>
            </div>
          ) : initialData.envStatus.googleOauthConfigured ? (
            <a
              href="/api/integrations/google/connect"
              className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100"
            >
              Connect Google Drive
            </a>
          ) : (
            <span
              title="Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in environment variables first"
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-400"
            >
              Connect Google Drive (Env Not Set)
            </span>
          )}
        </div>

        {!initialData.envStatus.googleOauthConfigured && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
            Add <code className="font-mono font-semibold">GOOGLE_CLIENT_ID</code>{" "}
            and{" "}
            <code className="font-mono font-semibold">GOOGLE_CLIENT_SECRET</code>{" "}
            to your deployment environment variables, then redeploy. In Google
            Cloud Console, register this Authorized Redirect URI:{" "}
            <code className="mt-1 block break-all rounded bg-white/80 px-2 py-1 font-mono text-[11px] text-slate-800">
              {googleRedirectUri}
            </code>
          </div>
        )}

        <div className="mt-4">
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Optional Target Google Drive Folder ID
          </label>
          <input
            type="text"
            value={folderId}
            onChange={(e) => setFolderId(e.target.value)}
            placeholder="Leave blank to save in Drive root, or paste folder ID from Drive URL"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </section>

      {/* Section 4: Directory Knowledge Base (Gemini File Search) */}
      <section
        id="directory-kb"
        className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <BookOpen className="h-4 w-4 text-indigo-700" />
              4. Directory Knowledge Base (Gemini File Search)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Connect a Gemini File Search Store holding your exported Gemini
              Notebook sources or Briefing Docs so Niche Directory Discovery
              (and optionally Directory Pillar runs) can query them with
              citations.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void refreshFileSearchStatus(true)}
            disabled={fsLoading || !initialData.envStatus.geminiConfigured}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${fsLoading ? "animate-spin" : ""}`}
            />
            Refresh Store
          </button>
        </div>

        {!initialData.envStatus.geminiConfigured ? (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
            Configure <code className="font-mono font-semibold">GEMINI_API_KEY</code>{" "}
            first to create and query Gemini File Search Stores.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Select or Create Store */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Active File Search Store
                </label>
                <select
                  value={fileSearchConfig.storeName}
                  onChange={(e) =>
                    void handleSelectFileSearchStore(e.target.value)
                  }
                  disabled={fsLoading}
                  className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="">(None connected)</option>
                  {fsStores.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.displayName} ({s.activeDocumentsCount} docs)
                    </option>
                  ))}
                  {fileSearchConfig.storeName &&
                    !fsStores.some(
                      (s) => s.name === fileSearchConfig.storeName
                    ) && (
                      <option value={fileSearchConfig.storeName}>
                        {fileSearchConfig.storeDisplayName ||
                          fileSearchConfig.storeName}
                      </option>
                    )}
                </select>
              </div>

              <div className="min-w-0">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Or Create New Store
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newStoreName}
                    onChange={(e) => setNewStoreName(e.target.value)}
                    placeholder="Niche Directory Playbook"
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCreateFileSearchStore()}
                    disabled={fsLoading}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-700 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create
                  </button>
                </div>
              </div>
            </div>

            {/* Active Store Summary & Upload */}
            {fileSearchConfig.storeName && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="break-words font-semibold text-indigo-950">
                      {fsActiveStore?.displayName ||
                        fileSearchConfig.storeDisplayName ||
                        "Connected Store"}
                    </div>
                    <div className="mt-0.5 break-all font-mono text-[11px] text-indigo-800">
                      {fileSearchConfig.storeName}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-emerald-800 ring-1 ring-emerald-200">
                      {fsActiveStore?.activeDocumentsCount ?? 0} active
                    </span>
                    {(fsActiveStore?.pendingDocumentsCount ?? 0) > 0 && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900">
                        {fsActiveStore?.pendingDocumentsCount} indexing
                      </span>
                    )}
                    {(fsActiveStore?.failedDocumentsCount ?? 0) > 0 && (
                      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-red-800">
                        {fsActiveStore?.failedDocumentsCount} failed
                      </span>
                    )}
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-slate-700 ring-1 ring-slate-200">
                      {formatBytes(fsActiveStore?.sizeBytes ?? 0)}
                    </span>
                  </div>
                </div>

                {/* Browser Upload */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-indigo-200/70 pt-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900">
                      Upload Briefing Docs or Source Files
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Supports <code>.md</code>, <code>.txt</code>,{" "}
                      <code>.pdf</code>, <code>.docx</code>, <code>.csv</code>,{" "}
                      <code>.json</code>. Best for small batches (&lt;4 MB total
                      per upload).
                    </div>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-50">
                    {fsUploading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Uploading &amp; Indexing...
                      </>
                    ) : (
                      <>
                        <FolderUp className="h-3.5 w-3.5" />
                        Upload Files
                      </>
                    )}
                    <input
                      type="file"
                      multiple
                      disabled={fsUploading}
                      accept=".pdf,.md,.markdown,.txt,.docx,.doc,.csv,.json,.html,.htm"
                      onChange={(e) => {
                        void handleUploadPlaybookFiles(e.target.files);
                        e.target.value = "";
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>

                {/* Expandable Doc List */}
                <div className="mt-3 border-t border-indigo-200/70 pt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !fsDocsExpanded;
                      setFsDocsExpanded(next);
                      if (next) void refreshFileSearchStatus(true);
                    }}
                    className="text-[11px] font-semibold text-indigo-800 hover:underline"
                  >
                    {fsDocsExpanded
                      ? "Hide indexed documents"
                      : "Inspect indexed documents"}
                  </button>

                  {fsDocsExpanded && (
                    <div className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-md border border-indigo-200/80 bg-white p-2">
                      {fsDocs.length === 0 ? (
                        <div className="py-2 text-center text-[11px] text-slate-500">
                          No documents indexed in this store yet.
                        </div>
                      ) : (
                        fsDocs.map((doc) => (
                          <div
                            key={doc.name}
                            className="flex items-center justify-between gap-2 rounded px-2 py-1 text-[11px] hover:bg-slate-50"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="block truncate font-medium text-slate-800">
                                {doc.displayName}
                              </span>
                              <span className="text-slate-400">
                                {formatBytes(doc.sizeBytes)} ·{" "}
                                {doc.state.replace("STATE_", "")}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void handleDeletePlaybookDoc(doc.name)
                              }
                              title="Delete document from store"
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Usage Toggles */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex min-w-0 cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
                <input
                  type="checkbox"
                  checked={fileSearchConfig.useInDirectoryDiscovery}
                  onChange={(e) =>
                    setFileSearchConfig({
                      ...fileSearchConfig,
                      useInDirectoryDiscovery: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-700"
                />
                <div className="min-w-0 break-words">
                  <div className="font-semibold text-slate-900">
                    Use in Niche Directory Discovery
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Auto-attach File Search when running Discovery with the
                    Niche Directory angle.
                  </div>
                </div>
              </label>

              <label className="flex min-w-0 cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
                <input
                  type="checkbox"
                  checked={fileSearchConfig.useInDirectoryPillars}
                  onChange={(e) =>
                    setFileSearchConfig({
                      ...fileSearchConfig,
                      useInDirectoryPillars: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-700"
                />
                <div className="min-w-0 break-words">
                  <div className="font-semibold text-slate-900">
                    Use in Directory Pillar Runs &amp; Challenger
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Optional: also query this store during Pillars 1–7 and
                    Devil&apos;s Advocate chat for{" "}
                    <code>marketplace_directory</code> concepts.
                  </div>
                </div>
              </label>
            </div>

            {/* Bulk CLI Sync Instructions for 145+ Sources */}
            <div className="min-w-0 max-w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-900 p-3.5 text-xs text-slate-100">
              <div className="flex items-center gap-1.5 font-semibold text-white">
                <Terminal className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                <span>Bulk Sync for 145+ Sources (Local CLI Script)</span>
              </div>
              <p className="mt-1 break-words text-[11px] leading-relaxed text-slate-300">
                Export or place your Gemini Notebook sources (PDF, Markdown,
                TXT, DOCX, or Briefing Docs) into a local folder, then run this
                idempotent sync script to upload and index all files in batches
                without hitting browser/Vercel upload limits:
              </p>
              <pre className="mt-2 max-w-full overflow-x-auto rounded bg-slate-950 px-3 py-2 font-mono text-[11px] text-emerald-300">
                {`npm run playbook:sync -- --dir "C:\\path\\to\\notebook-sources"`}
              </pre>
              <p className="mt-1.5 break-words text-[11px] text-slate-400">
                Add <code className="break-words">--dry-run</code> to preview skipped/queued files, or{" "}
                <code className="break-words">--create &quot;Niche Directory Playbook&quot;</code> if
                you haven&apos;t created a store yet.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Section 5: Niche Directory Builder Handoff */}
      <section
        id="directory-builder"
        className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Workflow className="h-4 w-4 text-emerald-700" />
              5. Niche Directory Builder Handoff URL
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Target URL for <strong>Niche-Directory-Builder</strong> when
              launching validated directory blueprints from Pillar 7 or the
              Investor Memo (default local Vite dev server or your deployed
              Vercel URL).
            </p>
          </div>
          {directoryBuilderUrl.trim().startsWith("http") && (
            <a
              href={directoryBuilderUrl.trim()}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              Open Builder
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        <div className="mt-4">
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Directory Builder App URL
          </label>
          <input
            type="url"
            value={directoryBuilderUrl}
            onChange={(e) => setDirectoryBuilderUrl(e.target.value)}
            placeholder="http://localhost:5173"
            className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
          />
          <p className="mt-1.5 text-[11px] text-slate-500">
            Supports <code>http://</code> and <code>https://</code> URLs. You
            can also adjust this right inside the Export to Directory Builder
            modal.
          </p>
        </div>
      </section>

      {/* Section 6: DirectoryPlays Agent API */}
      <section
        id="directory-plays"
        className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <KeyRound className="h-4 w-4 text-sky-700" />
              6. DirectoryPlays Agent API (<code>dp_...</code>)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Connect your private DirectoryPlays coding-agent token to browse
              all 1,490 plays inside <strong>Concept Discovery</strong> and
              automatically upgrade CSV imports with full play briefs (30-day
              Turso cache protects your 60 full plays/day quota).
            </p>
          </div>
          <Link
            href="/discover?mode=directoryplays"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
          >
            Scout Plays
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 space-y-3">
          {dpConnected && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
              <div className="flex min-w-0 items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                <div className="min-w-0">
                  <span className="font-semibold">Connected</span>{" "}
                  {dpKeyPreview && (
                    <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px] text-emerald-950">
                      {dpKeyPreview}
                    </code>
                  )}{" "}
                  <span className="text-[11px] text-emerald-800">
                    (
                    {dpKeySource === "settings"
                      ? "AES-256-GCM encrypted in Turso"
                      : "from DIRECTORYPLAYS_API_KEY env"}
                    )
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={dpBusy}
                  onClick={() => void handleTestDirectoryPlaysKey()}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-60"
                >
                  {dpBusy ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" />
                  )}
                  Test Connection
                </button>
                {dpKeySource === "settings" && (
                  <button
                    type="button"
                    disabled={dpBusy}
                    onClick={() => void handleClearDirectoryPlaysKey()}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                  >
                    <Unplug className="h-3 w-3" />
                    Disconnect
                  </button>
                )}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {dpConnected
                ? "Replace Saved DirectoryPlays Key"
                : "DirectoryPlays Private Key or SKILL.md Prompt"}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="password"
                value={dpKeyInput}
                onChange={(e) => setDpKeyInput(e.target.value)}
                placeholder="dp_... or paste 'Fetch https://directoryplays.com/a/dp_.../SKILL.md ...'"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 sm:text-sm"
              />
              <button
                type="button"
                disabled={dpBusy || !dpKeyInput.trim()}
                onClick={() => void handleSaveDirectoryPlaysKey()}
                className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50 sm:min-h-0"
              >
                {dpBusy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  <>
                    <KeyRound className="h-3.5 w-3.5" />
                    Save &amp; Test Key
                  </>
                )}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              Find this on{" "}
              <a
                href="https://directoryplays.com/plays/"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-blue-700 underline"
              >
                directoryplays.com/plays/
              </a>{" "}
              under <strong>Use this database in Claude Code</strong> →{" "}
              <em>Copy key only</em> (or paste the full prompt—the{" "}
              <code>dp_...</code> token is extracted automatically and never
              sent back to the browser).
            </p>
          </div>
        </div>
      </section>
        </div>
      </div>
    </div>
  );
}
