"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Database,
  ExternalLink,
  FileEdit,
  Globe,
  History,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { useDevice } from "@/components/DeviceProvider";
import { DirectoryPlaysScout } from "@/components/DirectoryPlaysScout";
import {
  COMPLIANCE_TOLERANCE_OPTIONS,
  DISCOVERY_STRATEGY_OPTIONS,
  GEOGRAPHIC_SCOPE_OPTIONS,
  INCOME_GOAL_OPTIONS,
  PRODUCT_SHAPE_LABELS,
  URGENCY_TOLERANCE_OPTIONS,
  computeDiscoveryReadiness,
  getOptionLabel,
  sanitizeDiscoveryPreferences,
} from "@/lib/discovery-options";
import { ARCHETYPE_LABELS } from "@/lib/pillars/definitions";
import type {
  DiscoveredConceptIdea,
  DiscoverySession,
  DiscoveryStore,
  DiscoveryStrategyMode,
  FileSearchConfig,
  FounderProfileStore,
} from "@/lib/types";

interface DiscoveryClientProps {
  profileStore: FounderProfileStore;
  initialDiscoveryStore: DiscoveryStore;
  existingConceptCount: number;
  offlineDemoMode: boolean;
  fileSearchConfig?: FileSearchConfig;
  directoryPlaysConnected?: boolean;
  directoryPlaysKeyPreview?: string | null;
  initialMode?: "ai" | "directoryplays";
}

const DISMISS_REASON_CHIPS = [
  "Wrong industry",
  "Too complex / high support",
  "Already crowded",
  "Low personal interest",
  "Off-limits / conflict",
];

function formatRelativeDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return "";
  }
}

async function readApiJson<T>(res: Response): Promise<T> {
  const raw = await res.text();
  if (!raw.trim()) {
    throw new Error(
      res.status === 504
        ? "The discovery request timed out before finishing. Try running with 4 concepts or unchecking live Google Search grounding."
        : `Server returned an empty response (HTTP ${res.status}).`
    );
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    if (res.status === 504 || /timed out|timeout/i.test(raw)) {
      throw new Error(
        "The discovery request timed out before finishing. Try running with 4 concepts or unchecking live Google Search grounding."
      );
    }
    throw new Error(
      `Server returned a non-JSON response (HTTP ${res.status}). Please retry in a moment.`
    );
  }
}

export function DiscoveryClient({
  profileStore,
  initialDiscoveryStore,
  existingConceptCount,
  offlineDemoMode,
  fileSearchConfig,
  directoryPlaysConnected = false,
  directoryPlaysKeyPreview = null,
  initialMode = "ai",
}: DiscoveryClientProps) {
  const router = useRouter();
  const { isMobile } = useDevice();

  const [discoverMode, setDiscoverMode] = useState<"ai" | "directoryplays">(
    initialMode
  );
  const [store, setStore] = useState<DiscoveryStore>(initialDiscoveryStore);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    profileStore.activeProfileId
  );
  const [strategy, setStrategy] = useState<DiscoveryStrategyMode>("balanced");
  const [focusPrompt, setFocusPrompt] = useState<string>("");
  const [ideaCount, setIdeaCount] = useState<number>(4);
  const [excludeExisting, setExcludeExisting] = useState<boolean>(true);
  const [useWebGrounding, setUseWebGrounding] = useState<boolean>(
    !offlineDemoMode
  );
  const hasFileSearchStore = Boolean(fileSearchConfig?.storeName?.trim());
  const [useFileSearch, setUseFileSearch] = useState<boolean>(
    Boolean(
      hasFileSearchStore &&
        (fileSearchConfig?.useInDirectoryDiscovery ?? true)
    )
  );

  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    initialDiscoveryStore.sessions[0]?.id ?? null
  );
  const [running, setRunning] = useState<boolean>(false);
  const [busyIdeaId, setBusyIdeaId] = useState<string | null>(null);
  const [expandedBriefIds, setExpandedBriefIds] = useState<string[]>([]);
  const [dismissingIdeaId, setDismissingIdeaId] = useState<string | null>(null);
  const [dismissReasonInput, setDismissReasonInput] = useState<string>("");
  const [showDismissedMemory, setShowDismissedMemory] = useState<boolean>(false);
  const [showCitations, setShowCitations] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedProfile =
    profileStore.profiles.find((p) => p.id === selectedProfileId) ??
    profileStore.profiles[0];
  const prefs = sanitizeDiscoveryPreferences(
    selectedProfile.discovery_preferences
  );
  const readiness = computeDiscoveryReadiness(prefs);

  const activeSession: DiscoverySession | null =
    (activeSessionId
      ? store.sessions.find((s) => s.id === activeSessionId)
      : null) ??
    store.sessions[0] ??
    null;

  const visibleIdeas = activeSession
    ? activeSession.ideas.filter((idea) => !idea.dismissed)
    : [];
  const dismissedInSessionCount = activeSession
    ? activeSession.ideas.filter((idea) => idea.dismissed).length
    : 0;

  const enabledSalesLabels = [
    selectedProfile.sales_willingness.passive_affiliate_ads && "Ads/Affiliates",
    selectedProfile.sales_willingness.inbound_self_serve && "Inbound Self-Serve",
    selectedProfile.sales_willingness.warm_network_outreach && "Warm Outreach",
    selectedProfile.sales_willingness.cold_outbound_sales && "Cold Outbound",
    selectedProfile.sales_willingness.high_touch_enterprise && "Enterprise",
  ].filter(Boolean) as string[];

  function toggleBriefPreview(ideaId: string) {
    setExpandedBriefIds((prev) =>
      prev.includes(ideaId)
        ? prev.filter((id) => id !== ideaId)
        : [...prev, ideaId]
    );
  }

  async function handleRunDiscovery() {
    setRunning(true);
    setError(null);
    setStatusBanner(null);
    setDismissingIdeaId(null);
    try {
      const res = await fetch("/api/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileId: selectedProfile.id,
          strategy,
          focusPrompt: focusPrompt.trim(),
          ideaCount,
          excludeExistingPortfolio: excludeExisting,
          useWebGrounding: offlineDemoMode ? false : useWebGrounding,
          useFileSearch:
            !offlineDemoMode &&
            hasFileSearchStore &&
            strategy === "niche_directory"
              ? useFileSearch
              : false,
        }),
      });
      const json = await readApiJson<{
        session?: DiscoverySession;
        store?: DiscoveryStore;
        error?: string;
      }>(res);
      if (!res.ok || !json.session || !json.store) {
        throw new Error(json.error || "Failed to generate concept ideas.");
      }
      setStore(json.store);
      setActiveSessionId(json.session.id);
      setExpandedBriefIds([]);
      setShowCitations(false);
      setStatusBanner(
        `Generated ${json.session.ideas.length} single-wedge concept${
          json.session.ideas.length === 1 ? "" : "s"
        } using "${selectedProfile.label}".`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to run concept discovery."
      );
    } finally {
      setRunning(false);
    }
  }

  async function handlePromoteIdea(
    sessionId: string,
    idea: DiscoveredConceptIdea,
    targetStatus: "in_progress" | "backlog"
  ) {
    setBusyIdeaId(idea.id);
    setError(null);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/discover", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "promote",
          sessionId,
          ideaId: idea.id,
          status: targetStatus,
        }),
      });
      const json = await readApiJson<{
        concept?: { id: string; title: string };
        store?: DiscoveryStore;
        error?: string;
      }>(res);
      if (!res.ok || !json.concept || !json.store) {
        throw new Error(json.error || "Failed to save concept to portfolio.");
      }
      setStore(json.store);
      if (targetStatus === "in_progress") {
        router.push(`/concepts/${json.concept.id}`);
      } else {
        setStatusBanner(`Saved "${json.concept.title}" to your Portfolio Backlog.`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save discovered idea."
      );
    } finally {
      setBusyIdeaId(null);
    }
  }

  async function handleConfirmDismiss(
    sessionId: string,
    ideaId: string,
    reasonText?: string
  ) {
    setBusyIdeaId(ideaId);
    setError(null);
    try {
      const res = await fetch("/api/discover", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "dismiss",
          sessionId,
          ideaId,
          reason: (reasonText ?? dismissReasonInput).trim() || "Not a fit",
        }),
      });
      const json = await readApiJson<{
        store?: DiscoveryStore;
        error?: string;
      }>(res);
      if (!res.ok || !json.store) {
        throw new Error(json.error || "Failed to dismiss concept.");
      }
      setStore(json.store);
      setDismissingIdeaId(null);
      setDismissReasonInput("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to dismiss idea.");
    } finally {
      setBusyIdeaId(null);
    }
  }

  async function handleRestoreDismissed(dismissedId: string) {
    setError(null);
    try {
      const res = await fetch("/api/discover", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "restore_dismissed",
          dismissedId,
        }),
      });
      const json = await readApiJson<{
        store?: DiscoveryStore;
        error?: string;
      }>(res);
      if (!res.ok || !json.store) {
        throw new Error(json.error || "Failed to restore idea.");
      }
      setStore(json.store);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to restore idea.");
    }
  }

  async function handleDeleteSession(sessionId: string) {
    setError(null);
    try {
      const res = await fetch(
        `/api/discover?sessionId=${encodeURIComponent(sessionId)}`,
        { method: "DELETE" }
      );
      const json = await readApiJson<{
        store?: DiscoveryStore;
        error?: string;
      }>(res);
      if (!res.ok || !json.store) {
        throw new Error(json.error || "Failed to delete discovery run.");
      }
      setStore(json.store);
      if (activeSessionId === sessionId) {
        setActiveSessionId(json.store.sessions[0]?.id ?? null);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete discovery run."
      );
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-5 px-3.5 py-5 sm:space-y-6 sm:px-6 sm:py-8">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              Concept Discovery
            </h1>
            <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-800">
              Single-Wedge Scout
            </span>
          </div>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-600 sm:text-sm">
            Discover targeted, single-focus business concepts grounded in your
            Founder Profile and Discovery Preferences—strictly avoiding bloated
            feature mashups, off-limits domains, and disabled sales channels.
          </p>
        </div>

        <Link
          href={`/profile?profile=${encodeURIComponent(selectedProfile.id)}`}
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 sm:w-auto sm:text-sm"
        >
          <SlidersHorizontal className="h-4 w-4 text-blue-700" />
          Edit / Rename Profile
        </Link>
      </div>

      {/* Discovery Source Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setDiscoverMode("ai")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
            discoverMode === "ai"
              ? "bg-slate-900 text-white shadow-xs"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Sparkles className="h-4 w-4" />
          AI Single-Wedge Scout
        </button>
        <button
          type="button"
          onClick={() => setDiscoverMode("directoryplays")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
            discoverMode === "directoryplays"
              ? "bg-sky-700 text-white shadow-xs"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Database className="h-4 w-4" />
          Scout DirectoryPlays (1,490 Plays)
          {directoryPlaysConnected && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                discoverMode === "directoryplays"
                  ? "bg-white/20 text-white"
                  : "bg-emerald-50 text-emerald-700"
              }`}
            >
              Connected
            </span>
          )}
        </button>
      </div>

      {discoverMode === "directoryplays" ? (
        <DirectoryPlaysScout
          selectedProfileId={selectedProfile.id}
          selectedProfileLabel={selectedProfile.label}
          selectedProfileSkills={selectedProfile.skills_summary}
          directoryPlaysConnected={directoryPlaysConnected}
          directoryPlaysKeyPreview={directoryPlaysKeyPreview}
        />
      ) : (
        <>
          {statusBanner && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusBanner}</span>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Discovery Controls & Saved Runs */}
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:col-span-4 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
          <div className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
            {/* Profile Selector */}
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-800">
                  1. Founder Profile Preset
                </label>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="font-medium text-violet-700">
                    Discovery {readiness.filledCount}/{readiness.totalChecks}
                  </span>
                  <span className="text-slate-300">·</span>
                  <Link
                    href={`/profile?profile=${encodeURIComponent(selectedProfile.id)}`}
                    className="font-medium text-blue-700 hover:text-blue-900 hover:underline"
                  >
                    Rename / Manage
                  </Link>
                </div>
              </div>
              <select
                value={selectedProfile.id}
                onChange={(e) => setSelectedProfileId(e.target.value)}
                className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 sm:text-sm"
              >
                {profileStore.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                    {p.id === profileStore.activeProfileId ? " (Active)" : ""}
                  </option>
                ))}
              </select>

              {/* Guardrail Pills */}
              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  {selectedProfile.time_budget_hours_wk} hrs/wk
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  ${selectedProfile.capital_budget_usd.toLocaleString()} cap
                </span>
                <span className="rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-800">
                  {getOptionLabel(INCOME_GOAL_OPTIONS, prefs.income_goal).split(
                    " ("
                  )[0]}
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
                  {
                    getOptionLabel(
                      URGENCY_TOLERANCE_OPTIONS,
                      prefs.urgency_tolerance
                    ).split(" /")[0]
                  }
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
                  {
                    getOptionLabel(
                      COMPLIANCE_TOLERANCE_OPTIONS,
                      prefs.compliance_tolerance
                    ).split(" (")[0]
                  }
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
                  {
                    getOptionLabel(
                      GEOGRAPHIC_SCOPE_OPTIONS,
                      prefs.geographic_scope
                    ).split(" Only")[0]
                  }
                </span>
              </div>

              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                <strong className="text-slate-700">Sales modes:</strong>{" "}
                {enabledSalesLabels.join(", ") || "None enabled"}
              </p>

              {readiness.missingPrompts.length > 0 && (
                <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-[11px] text-amber-900">
                  <div className="font-semibold">
                    Sharpen results by completing your Profile:
                  </div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-800">
                    {readiness.missingPrompts.slice(0, 3).map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  <Link
                    href="/profile"
                    className="mt-1.5 inline-flex items-center gap-1 font-semibold text-amber-900 underline"
                  >
                    Fill in on Profile page
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              )}
            </div>

            {/* Strategy Selector */}
            <div className="border-t border-slate-100 pt-3.5">
              <label className="mb-2 block text-xs font-semibold text-slate-800">
                2. Discovery Angle
              </label>
              <div className="space-y-2">
                {DISCOVERY_STRATEGY_OPTIONS.map((opt) => {
                  const selected = strategy === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setStrategy(opt.value)}
                      className={`w-full rounded-lg border p-2.5 text-left transition ${
                        selected
                          ? "border-blue-600 bg-blue-50/50 ring-1 ring-blue-200"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-900">
                        {opt.label}
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-slate-500">
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
              {strategy === "niche_directory" && (
                <Link
                  href="/manual#optimizing-settings-for-niche-directory-discovery"
                  className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-[11px] font-semibold text-indigo-900 transition hover:bg-indigo-100"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 shrink-0 text-indigo-700" />
                    Niche Directory Setup Guide
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </Link>
              )}
            </div>

            {/* Optional Focus / Spark */}
            <div className="border-t border-slate-100 pt-3.5">
              <label className="mb-1 block text-xs font-semibold text-slate-800">
                3. Optional Focus or Spark (This Run Only)
              </label>
              <textarea
                rows={2}
                value={focusPrompt}
                onChange={(e) => setFocusPrompt(e.target.value)}
                placeholder="e.g., Focus on California small trades or RV travel utilities; skip bodywork this round..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none sm:text-sm"
              />
            </div>

            {/* Idea Count & Toggles */}
            <div className="space-y-2.5 border-t border-slate-100 pt-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-800">
                  Concepts per run
                </label>
                <div className="flex items-center gap-1">
                  {[4, 6, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setIdeaCount(n)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        ideaCount === n
                          ? "bg-slate-900 text-white"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={excludeExisting}
                  onChange={(e) => setExcludeExisting(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
                />
                <span>
                  Avoid repeating portfolio ({existingConceptCount}) &amp;
                  dismissed ideas ({store.dismissed.length})
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={offlineDemoMode ? false : useWebGrounding}
                  disabled={offlineDemoMode}
                  onChange={(e) => setUseWebGrounding(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 disabled:opacity-50"
                />
                <span>
                  Live Google Search grounding ($0 DataForSEO spend)
                  {offlineDemoMode && (
                    <span className="ml-1 text-[11px] text-amber-700">
                      (Off in Demo Mode)
                    </span>
                  )}
                </span>
              </label>

              {strategy === "niche_directory" && (
                hasFileSearchStore ? (
                  <label className="flex min-w-0 cursor-pointer items-start gap-2 rounded-lg border border-indigo-200 bg-indigo-50/50 p-2 text-xs text-indigo-950">
                    <input
                      type="checkbox"
                      checked={offlineDemoMode ? false : useFileSearch}
                      disabled={offlineDemoMode}
                      onChange={(e) => setUseFileSearch(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-indigo-300 text-indigo-700 disabled:opacity-50"
                    />
                    <span className="min-w-0 break-words">
                      Query Directory Knowledge Base (
                      <strong>
                        {fileSearchConfig?.storeDisplayName ||
                          "Gemini File Search"}
                      </strong>
                      )
                    </span>
                  </label>
                ) : (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600">
                    Want Discovery to query your 145-source Directory Notebook?{" "}
                    <Link
                      href="/settings#directory-kb"
                      className="font-semibold text-blue-700 hover:underline"
                    >
                      Connect File Search Store in Settings →
                    </Link>
                  </div>
                )
              )}
            </div>

            <button
              type="button"
              onClick={handleRunDiscovery}
              disabled={running}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-60"
            >
              {running ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Scouting Single-Wedge Concepts...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Discover {ideaCount} Concepts
                </>
              )}
            </button>
          </div>

          {/* Recent Discovery Runs */}
          {store.sessions.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                  <History className="h-3.5 w-3.5" />
                  Recent Runs ({store.sessions.length})
                </h2>
              </div>
              <div className="space-y-1.5">
                {store.sessions.map((sess) => {
                  const isActive = activeSession?.id === sess.id;
                  const stratLabel =
                    DISCOVERY_STRATEGY_OPTIONS.find(
                      (o) => o.value === sess.strategy
                    )?.shortLabel ?? sess.strategy;
                  const remainingCount = sess.ideas.filter(
                    (i) => !i.dismissed
                  ).length;

                  return (
                    <div
                      key={sess.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                        isActive
                          ? "border-blue-400 bg-blue-50/50"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSessionId(sess.id);
                          setExpandedBriefIds([]);
                          setDismissingIdeaId(null);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate font-semibold text-slate-900">
                          {stratLabel} · {remainingCount}/{sess.ideas.length}{" "}
                          ideas
                        </div>
                        <div className="truncate text-[11px] text-slate-500">
                          {sess.focus_prompt || sess.profile_label} ·{" "}
                          {formatRelativeDate(sess.created_at)}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSession(sess.id)}
                        title="Delete run"
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Dismissed Memory */}
          {store.dismissed.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <button
                type="button"
                onClick={() => setShowDismissedMemory((v) => !v)}
                className="flex w-full items-center justify-between text-xs font-semibold text-slate-700"
              >
                <span>
                  Dismissed Taste Memory ({store.dismissed.length})
                </span>
                {showDismissedMemory ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>
              <p className="mt-1 text-[11px] text-slate-500">
                Future discovery runs automatically read these dismissals so AI
                stops pitching angles you already rejected.
              </p>

              {showDismissedMemory && (
                <div className="mt-3 space-y-2 border-t border-slate-100 pt-2.5">
                  {store.dismissed.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-800">
                          {item.title}
                        </div>
                        <div className="text-slate-500">
                          Reason: {item.reason}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRestoreDismissed(item.id)}
                        title="Remove from dismissed memory"
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>

        {/* Right Column: Results Feed */}
        <section className="min-w-0 space-y-4 lg:col-span-8">
          {!activeSession ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-violet-50 text-violet-700">
                <Compass className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-base font-semibold text-slate-900">
                Ready to scout targeted, single-focus concepts
              </h2>
              <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-slate-600 sm:text-sm">
                Every discovered concept is constrained to{" "}
                <strong>one clean workflow and one data boundary</strong>—so you
                won&apos;t get stitched-together resume mashups. Promote any
                strong candidate directly into the 7-Pillar Validator or Backlog
                in one click.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleRunDiscovery}
                  disabled={running}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" />
                  Run First Discovery Pass
                </button>
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  Tune Profile Preferences First
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Active Session Summary Card */}
              <div className="min-w-0 break-words rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="max-w-full break-words rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      {DISCOVERY_STRATEGY_OPTIONS.find(
                        (o) => o.value === activeSession.strategy
                      )?.label ?? activeSession.strategy}
                    </span>
                    <span className="max-w-full break-words rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                      Profile: {activeSession.profile_label}
                    </span>
                    {activeSession.offline_fixture ? (
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                        Offline Demo Fixtures
                      </span>
                    ) : (
                      <>
                        {activeSession.used_web_grounding && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                            <Globe className="h-3 w-3" />
                            Live Web Grounded
                          </span>
                        )}
                        {activeSession.used_file_search && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-800">
                            <BookOpen className="h-3 w-3" />
                            Directory Knowledge Base
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {formatRelativeDate(activeSession.created_at)}
                  </span>
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-slate-700 sm:text-sm">
                  {activeSession.search_summary}
                </p>

                {activeSession.focus_prompt && (
                  <p className="mt-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
                    <strong className="text-slate-800">Session focus:</strong>{" "}
                    {activeSession.focus_prompt}
                  </p>
                )}

                {(activeSession.citations.length > 0 ||
                  (activeSession.file_citations?.length ?? 0) > 0) && (
                  <div className="mt-3 border-t border-slate-100 pt-2.5">
                    <button
                      type="button"
                      onClick={() => setShowCitations((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      {showCitations ? "Hide" : "Show"}{" "}
                      {activeSession.citations.length +
                        (activeSession.file_citations?.length ?? 0)}{" "}
                      grounding source
                      {activeSession.citations.length +
                        (activeSession.file_citations?.length ?? 0) ===
                      1
                        ? ""
                        : "s"}
                    </button>
                    {showCitations && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(activeSession.file_citations ?? []).map((fc, idx) => (
                          <span
                            key={`${fc.fileName}-${idx}`}
                            className="inline-flex max-w-full items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-900"
                          >
                            <BookOpen className="h-3 w-3 shrink-0" />
                            <span className="min-w-0 truncate">
                              {fc.fileName}
                              {typeof fc.pageNumber === "number"
                                ? ` (p. ${fc.pageNumber})`
                                : ""}
                            </span>
                          </span>
                        ))}
                        {activeSession.citations.map((c) => (
                          <a
                            key={c.url}
                            href={c.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex max-w-full items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700 hover:border-blue-300 hover:text-blue-800"
                          >
                            <span className="min-w-0 truncate">
                              {c.domain}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Idea Cards */}
              {visibleIdeas.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                  <p className="text-sm font-medium text-slate-800">
                    All {activeSession.ideas.length} ideas in this run have been
                    dismissed.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Run a fresh discovery pass—your dismissal reasons will
                    automatically steer the next batch away from these angles.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {visibleIdeas.map((idea) => {
                    const isExpanded = expandedBriefIds.includes(idea.id);
                    const isDismissOpen = dismissingIdeaId === idea.id;
                    const isBusy = busyIdeaId === idea.id;

                    return (
                      <article
                        key={idea.id}
                        className="min-w-0 break-words rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-slate-300 sm:p-5"
                      >
                        {/* Top Badge Row */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="max-w-full break-words rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-semibold text-blue-800">
                              {PRODUCT_SHAPE_LABELS[idea.product_shape] ??
                                idea.product_shape}
                            </span>
                            <span className="max-w-full break-words rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-medium text-slate-700">
                              {ARCHETYPE_LABELS[idea.business_archetype] ??
                                idea.business_archetype}
                            </span>
                            {idea.saved_concept_id && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
                                <CheckCircle2 className="h-3 w-3" />
                                {idea.saved_status === "backlog"
                                  ? "Saved to Backlog"
                                  : "In Validation"}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-600">
                            <span className="rounded bg-slate-100 px-2 py-0.5">
                              Ceiling: {idea.estimated_monthly_ceiling}
                            </span>
                            <span className="rounded bg-slate-100 px-2 py-0.5">
                              First $: {idea.time_to_first_dollar}
                            </span>
                          </div>
                        </div>

                        {/* Title & One-Liner */}
                        <h3 className="mt-3 text-base font-semibold text-slate-900 sm:text-lg">
                          {idea.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700 sm:text-sm">
                          {idea.one_liner}
                        </p>

                        {/* 2x2 Plain-English Fit Breakdown */}
                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="min-w-0 rounded-lg border border-violet-200 bg-violet-50/40 p-3">
                            <div className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wide text-violet-900 uppercase">
                              <Target className="h-3.5 w-3.5 shrink-0" />
                              Single-Focus Scope (In &amp; Out)
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-slate-700">
                              {idea.single_wedge_focus}
                            </p>
                          </div>

                          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                            <div className="text-[11px] font-semibold tracking-wide text-slate-700 uppercase">
                              Why It Fits Your Profile
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-slate-700">
                              {idea.why_it_fits_you}
                            </p>
                          </div>

                          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                            <div className="text-[11px] font-semibold tracking-wide text-slate-700 uppercase">
                              How Customers Find It (Inbound)
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-slate-700">
                              {idea.inbound_distribution_hook}
                            </p>
                          </div>

                          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                            <div className="text-[11px] font-semibold tracking-wide text-slate-700 uppercase">
                              First 14-Day Proof Test
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-slate-700">
                              {idea.first_14_day_test}
                            </p>
                          </div>
                        </div>

                        {/* Monetization Likelihood Callout (when present) */}
                        {idea.monetization_outlook && (
                          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs text-emerald-950">
                            <strong className="font-semibold">
                              Monetization Likelihood:{" "}
                            </strong>
                            {idea.monetization_outlook}
                          </div>
                        )}

                        {/* Biggest Risk Callout */}
                        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-950">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                          <div className="min-w-0 break-words">
                            <strong className="font-semibold">
                              Biggest Risk to Check Early:{" "}
                            </strong>
                            {idea.biggest_risk}
                          </div>
                        </div>

                        {/* Optional Grounding Notes */}
                        {idea.grounding_notes &&
                          idea.grounding_notes.length > 0 && (
                            <ul className="mt-2.5 list-disc space-y-0.5 pl-4 text-[11px] text-slate-500">
                              {idea.grounding_notes.map((note, idx) => (
                                <li key={idx}>{note}</li>
                              ))}
                            </ul>
                          )}

                        {/* Expandable 5-Field Concept Brief Preview */}
                        <div className="mt-3 border-t border-slate-100 pt-2.5">
                          <button
                            type="button"
                            onClick={() => toggleBriefPreview(idea.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                          >
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                            {isExpanded
                              ? "Hide Ready-to-Validate 5-Field Brief"
                              : "Preview Ready-to-Validate 5-Field Brief"}
                          </button>

                          {isExpanded && (
                            <div className="mt-2.5 grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-800">
                                  Target Customer
                                </div>
                                <p className="mt-0.5 text-slate-600">
                                  {idea.draft_brief.target_customer}
                                </p>
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-800">
                                  Core Problem Hypothesis
                                </div>
                                <p className="mt-0.5 text-slate-600">
                                  {idea.draft_brief.core_problem_hypothesis}
                                </p>
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-800">
                                  Delivery Mechanism
                                </div>
                                <p className="mt-0.5 text-slate-600">
                                  {idea.draft_brief.delivery_mechanism}
                                </p>
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-800">
                                  Pricing &amp; Monetization
                                </div>
                                <p className="mt-0.5 text-slate-600">
                                  {idea.draft_brief.monetization_model}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Inline Dismiss Reason Picker */}
                        {isDismissOpen && (
                          <div className="mt-3 space-y-2 rounded-lg border border-red-200 bg-red-50/40 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-red-900">
                                Why skip this? (Helps AI avoid similar ideas)
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setDismissingIdeaId(null);
                                  setDismissReasonInput("");
                                }}
                                className="rounded p-0.5 text-slate-500 hover:bg-white"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {DISMISS_REASON_CHIPS.map((chip) => (
                                <button
                                  key={chip}
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleConfirmDismiss(
                                      activeSession.id,
                                      idea.id,
                                      chip
                                    )
                                  }
                                  className="rounded-full border border-red-200 bg-white px-2.5 py-1 text-[11px] font-medium text-red-800 hover:bg-red-100"
                                >
                                  {chip}
                                </button>
                              ))}
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={dismissReasonInput}
                                onChange={(e) =>
                                  setDismissReasonInput(e.target.value)
                                }
                                placeholder="Or type a custom reason..."
                                className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleConfirmDismiss(
                                    activeSession.id,
                                    idea.id
                                  )
                                }
                                className="shrink-0 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                              >
                                Dismiss
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Action Bar */}
                        <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                          {idea.saved_concept_id ? (
                            <Link
                              href={`/concepts/${idea.saved_concept_id}`}
                              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 sm:min-h-0"
                            >
                              Open in 7-Pillar Workspace
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          ) : (
                            <div
                              className={`flex gap-2 ${
                                isMobile
                                  ? "flex-col"
                                  : "flex-wrap items-center"
                              }`}
                            >
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handlePromoteIdea(
                                    activeSession.id,
                                    idea,
                                    "in_progress"
                                  )
                                }
                                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 sm:min-h-0"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <ArrowRight className="h-3.5 w-3.5" />
                                )}
                                Start Validating
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handlePromoteIdea(
                                    activeSession.id,
                                    idea,
                                    "backlog"
                                  )
                                }
                                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:min-h-0"
                              >
                                <BookmarkPlus className="h-3.5 w-3.5" />
                                Save to Backlog
                              </button>
                              <Link
                                href={`/concepts/new?discoveryId=${encodeURIComponent(
                                  activeSession.id
                                )}&ideaId=${encodeURIComponent(idea.id)}`}
                                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:min-h-0"
                              >
                                <FileEdit className="h-3.5 w-3.5" />
                                Refine in Step 0
                              </Link>
                            </div>
                          )}

                          {!idea.saved_concept_id && !isDismissOpen && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setDismissingIdeaId(idea.id);
                                setDismissReasonInput("");
                              }}
                              className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-700 sm:min-h-0"
                            >
                              <X className="h-3.5 w-3.5" />
                              Not for me
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}

                  {dismissedInSessionCount > 0 && (
                    <p className="text-center text-xs text-slate-400">
                      {dismissedInSessionCount} idea
                      {dismissedInSessionCount === 1 ? "" : "s"} dismissed from
                      this run (saved in Dismissed Taste Memory).
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
        </>
      )}
    </div>
  );
}
