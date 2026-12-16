"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  ExternalLink,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Zap,
} from "lucide-react";
import { DirectoryPlaysImporter } from "@/components/DirectoryPlaysImporter";
import type {
  DirectoryPlaysPlay,
  DirectoryPlaysRecommendation,
} from "@/lib/directoryplays-parser";
import { readApiJson } from "@/lib/http";
import type { DirectoryBuilderPlayMode } from "@/lib/types";

interface ScoutPlayItem {
  play: DirectoryPlaysPlay;
  recommendation: DirectoryPlaysRecommendation;
  existingConceptId: string | null;
  existingConceptTitle: string | null;
}

interface FilterState {
  q: string;
  kind: string;
  confidence: string;
  proof: string;
  maxDr: string;
  minVisits: string;
  minSearches: string;
}

const DEFAULT_FILTERS: FilterState = {
  q: "",
  kind: "",
  confidence: "proven",
  proof: "sells",
  maxDr: "20",
  minVisits: "",
  minSearches: "",
};

const PLAY_MODE_LABELS: Record<DirectoryBuilderPlayMode, string> = {
  game_1_traffic: "Game 1 · Traffic & Affiliates",
  game_2_leadgen: "Game 2 · Lead-Gen & Featured",
  digital_guide_led: "Digital-Guide-Led",
  hybrid: "Hybrid Stack",
};

const PRESETS: Array<{
  id: string;
  label: string;
  subtitle: string;
  filters: Partial<FilterState>;
}> = [
  {
    id: "game_1_traffic",
    label: "Game 1 · Traffic & Ads",
    subtitle: "Proven · Ads proof · DR ≤ 20 · 2k+ visits",
    filters: {
      q: "",
      kind: "",
      confidence: "proven",
      proof: "ads",
      maxDr: "20",
      minVisits: "2000",
      minSearches: "",
    },
  },
  {
    id: "game_2_featured",
    label: "Game 2 · Featured Spots",
    subtitle: "Proven · Proof site sells featured listings",
    filters: {
      q: "",
      kind: "",
      confidence: "proven",
      proof: "featured",
      maxDr: "",
      minVisits: "",
      minSearches: "",
    },
  },
  {
    id: "game_2_leads",
    label: "Game 2 · Direct Lead-Gen",
    subtitle: "Proven · Proof site monetizes leads",
    filters: {
      q: "",
      kind: "",
      confidence: "proven",
      proof: "leads",
      maxDr: "",
      minVisits: "",
      minSearches: "",
    },
  },
  {
    id: "digital_guide_led",
    label: "Digital Guide-Led (Products)",
    subtitle: "Proof site sells PDFs / guides / reports",
    filters: {
      q: "",
      kind: "",
      confidence: "",
      proof: "product",
      maxDr: "",
      minVisits: "",
      minSearches: "",
    },
  },
  {
    id: "paid_plan",
    label: "Paid Plan / Pro Access",
    subtitle: "Proven · Proof site sells subscriptions",
    filters: {
      q: "",
      kind: "",
      confidence: "proven",
      proof: "subscription",
      maxDr: "",
      minVisits: "",
      minSearches: "",
    },
  },
  {
    id: "easy_wins",
    label: "Easy Wins (DR ≤ 10)",
    subtitle: "Proven · Charges for something · DR ≤ 10",
    filters: {
      q: "",
      kind: "",
      confidence: "proven",
      proof: "sells",
      maxDr: "10",
      minVisits: "",
      minSearches: "",
    },
  },
];

const PROOF_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "Any monetization" },
  { value: "any", label: "Makes money today (any)" },
  { value: "sells", label: "Charges for something (direct)" },
  { value: "featured", label: "Featured spots" },
  { value: "leads", label: "Lead gen" },
  { value: "product", label: "Digital products" },
  { value: "subscription", label: "Paid plan / subscription" },
  { value: "listing_fee", label: "Paid listing fee" },
  { value: "affiliate", label: "Affiliate links" },
  { value: "prem", label: "Premium ads (Mediavine/Raptive)" },
  { value: "ads", label: "Display ads (any)" },
  { value: "jobs", label: "Paid job posts" },
  { value: "simsells", label: "A similar site charges" },
];

interface DirectoryPlaysScoutProps {
  selectedProfileId: string;
  selectedProfileLabel: string;
  selectedProfileSkills: string;
  directoryPlaysConnected: boolean;
  directoryPlaysKeyPreview: string | null;
}

export function DirectoryPlaysScout({
  selectedProfileId,
  selectedProfileLabel,
  selectedProfileSkills,
  directoryPlaysConnected,
  directoryPlaysKeyPreview,
}: DirectoryPlaysScoutProps) {
  const router = useRouter();
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [activePresetId, setActivePresetId] = useState<string>("easy_wins");
  const [offset, setOffset] = useState(0);
  const [items, setItems] = useState<ScoutPlayItem[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const [fullBriefBySlug, setFullBriefBySlug] = useState<
    Record<string, { play: DirectoryPlaysPlay; fromCache: boolean }>
  >({});
  const [loadingSlug, setLoadingSlug] = useState<string | null>(null);
  const [importingKey, setImportingKey] = useState<string | null>(null);

  const fetchPlays = useCallback(
    async (
      nextFilters: FilterState,
      nextOffset: number,
      forceRefresh = false
    ) => {
      if (!directoryPlaysConnected) return;
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          action: "list",
          limit: "25",
          offset: String(nextOffset),
        });
        if (nextFilters.q.trim()) params.set("q", nextFilters.q.trim());
        if (nextFilters.kind) params.set("kind", nextFilters.kind);
        if (nextFilters.confidence) {
          params.set("confidence", nextFilters.confidence);
        }
        if (nextFilters.proof) params.set("proof", nextFilters.proof);
        if (nextFilters.maxDr.trim()) {
          params.set("max_dr", nextFilters.maxDr.trim());
        }
        if (nextFilters.minVisits.trim()) {
          params.set("min_visits", nextFilters.minVisits.trim());
        }
        if (nextFilters.minSearches.trim()) {
          params.set("min_searches", nextFilters.minSearches.trim());
        }
        if (forceRefresh) params.set("forceRefresh", "1");

        const res = await fetch(
          `/api/integrations/directoryplays?${params.toString()}`
        );
        const json = await readApiJson<{
          items: ScoutPlayItem[];
          total: number | null;
          fromCache: boolean;
        }>(res, "Failed to query DirectoryPlays API.");

        setItems(json.items ?? []);
        setTotal(json.total ?? null);
        setFromCache(Boolean(json.fromCache));
        setOffset(nextOffset);
        setHasSearched(true);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load plays from DirectoryPlays."
        );
      } finally {
        setLoading(false);
      }
    },
    [directoryPlaysConnected]
  );

  useEffect(() => {
    if (directoryPlaysConnected && !hasSearched) {
      void fetchPlays(DEFAULT_FILTERS, 0, false);
    }
  }, [directoryPlaysConnected, hasSearched, fetchPlays]);

  function handleApplyPreset(preset: (typeof PRESETS)[number]) {
    const next: FilterState = {
      q: preset.filters.q ?? "",
      kind: preset.filters.kind ?? "",
      confidence: preset.filters.confidence ?? "",
      proof: preset.filters.proof ?? "",
      maxDr: preset.filters.maxDr ?? "",
      minVisits: preset.filters.minVisits ?? "",
      minSearches: preset.filters.minSearches ?? "",
    };
    setActivePresetId(preset.id);
    setFilters(next);
    setExpandedSlug(null);
    void fetchPlays(next, 0, false);
  }

  async function handleToggleFullBrief(play: DirectoryPlaysPlay) {
    const slug = play.id || play.title;
    if (expandedSlug === slug) {
      setExpandedSlug(null);
      return;
    }
    setExpandedSlug(slug);
    if (fullBriefBySlug[slug] || !play.id) return;

    setLoadingSlug(slug);
    setError(null);
    try {
      const res = await fetch(
        `/api/integrations/directoryplays?action=play&id=${encodeURIComponent(play.id)}`
      );
      const json = await readApiJson<{
        play: DirectoryPlaysPlay;
        fromCache: boolean;
      }>(res, "Failed to load full DirectoryPlays brief.");
      setFullBriefBySlug((prev) => ({
        ...prev,
        [slug]: { play: json.play, fromCache: Boolean(json.fromCache) },
      }));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load full DirectoryPlays brief."
      );
    } finally {
      setLoadingSlug(null);
    }
  }

  async function handlePromotePlay(
    item: ScoutPlayItem,
    status: "in_progress" | "backlog"
  ) {
    const slug = item.play.id || item.play.title;
    const key = `${slug}:${status}`;
    setImportingKey(key);
    setError(null);
    setStatusBanner(null);
    try {
      const fullCached = fullBriefBySlug[slug]?.play;
      const res = await fetch("/api/integrations/directoryplays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import_play",
          play: fullCached ?? item.play,
          playId: item.play.id,
          status,
          profileId: selectedProfileId,
          fetchFullIfConnected: !fullCached,
        }),
      });
      const json = await readApiJson<{
        status: "created" | "duplicate";
        concept: { id: string; title: string };
        seededPillars: number[];
        upgradedFromApi: boolean;
        fromApiCache: boolean;
        duplicateReason?: string;
      }>(res, "Failed to import play into Concept Validator.");

      setItems((prev) =>
        prev.map((it) =>
          (it.play.id || it.play.title) === slug
            ? {
                ...it,
                existingConceptId: json.concept.id,
                existingConceptTitle: json.concept.title,
              }
            : it
        )
      );

      if (status === "in_progress") {
        router.push(`/concepts/${json.concept.id}`);
        return;
      }

      if (json.status === "duplicate") {
        setStatusBanner(
          `"${json.concept.title}" is already in your portfolio (${json.duplicateReason || "duplicate skipped"}).`
        );
      } else {
        setStatusBanner(
          `Saved "${json.concept.title}" to Portfolio Backlog with Pillars ${json.seededPillars.join(", ")} pre-seeded${json.fromApiCache ? " (from 30d cache)" : ""}.`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to promote play."
      );
    } finally {
      setImportingKey(null);
    }
  }

  if (!directoryPlaysConnected) {
    return (
      <div className="space-y-5">
        <div className="rounded-xl border border-sky-200 bg-white p-5 shadow-2xs sm:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-sky-700" />
                <h2 className="text-base font-semibold text-slate-900">
                  Connect Your DirectoryPlays Agent API Key
                </h2>
              </div>
              <p className="max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm">
                Add your private <code>dp_...</code> key in Settings to filter
                all <strong>1,490 DirectoryPlays niches</strong> right here by
                monetization play mode and promote winners straight into
                pre-seeded 7-pillar validation dossiers. Your key is stored with{" "}
                <strong>AES-256-GCM encryption</strong> and full play briefs
                cache for 30 days.
              </p>
            </div>
            <Link
              href="/settings#directory-plays"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-800 sm:text-sm"
            >
              <KeyRound className="h-4 w-4" />
              Connect API Key in Settings
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <DirectoryPlaysImporter
          selectedProfileId={selectedProfileId}
          selectedProfileSkills={selectedProfileSkills}
          directoryPlaysConnected={false}
          defaultExpanded={true}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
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
        {/* Left Rail: Presets & API Filters */}
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:col-span-4 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
          <div className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <Database className="h-3.5 w-3.5 text-sky-700" />
                DirectoryPlays Connected
              </div>
              <Link
                href="/settings#directory-plays"
                className="text-[11px] font-medium text-sky-700 hover:underline"
              >
                {directoryPlaysKeyPreview || "Settings"}
              </Link>
            </div>

            <div className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              Imported concepts bind to profile:{" "}
              <strong className="text-slate-900">{selectedProfileLabel}</strong>
            </div>

            {/* Play Mode Presets */}
            <div className="border-t border-slate-100 pt-3.5">
              <div className="mb-2 text-xs font-semibold text-slate-800">
                1. Play Mode Presets (Proof-First)
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {PRESETS.map((preset) => {
                  const active = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                        active
                          ? "border-sky-600 bg-sky-50/70 ring-1 ring-sky-200"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-900">
                        {preset.label}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {preset.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Granular API Filters */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setActivePresetId("");
                void fetchPlays(filters, 0, false);
              }}
              className="space-y-3 border-t border-slate-100 pt-3.5"
            >
              <div className="text-xs font-semibold text-slate-800">
                2. Custom Database Filters
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Keyword (title or main search)
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={filters.q}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, q: e.target.value }))
                    }
                    placeholder="e.g., pet, clinic, camp, golf..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Confidence
                  </label>
                  <select
                    value={filters.confidence}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        confidence: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="">Any</option>
                    <option value="proven">Proven (1k+ visits)</option>
                    <option value="promising">Promising</option>
                    <option value="bet">Bet</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Kind of Site
                  </label>
                  <select
                    value={filters.kind}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, kind: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="">Any kind</option>
                    <option value="local">Local places</option>
                    <option value="online">Online</option>
                    <option value="jobs">Job boards</option>
                    <option value="events">Events</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Proof-Site Monetization
                </label>
                <select
                  value={filters.proof}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, proof: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  {PROOF_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Max DR
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={filters.maxDr}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, maxDr: e.target.value }))
                    }
                    placeholder="20"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Min Visits
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={filters.minVisits}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        minVisits: e.target.value,
                      }))
                    }
                    placeholder="1000"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Min MSV
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={filters.minSearches}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        minSearches: e.target.value,
                      }))
                    }
                    placeholder="1000"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60 sm:min-h-0"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Searching...
                    </>
                  ) : (
                    <>
                      <Search className="h-3.5 w-3.5" />
                      Search Plays
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  title="Force fresh fetch (bypass 24h list cache)"
                  onClick={() => void fetchPlays(filters, offset, true)}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          </div>
        </aside>

        {/* Right Canvas: Play Results */}
        <section className="min-w-0 space-y-4 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-2xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-900">
                {loading
                  ? "Querying DirectoryPlays..."
                  : `Showing ${items.length} play${items.length === 1 ? "" : "s"}${total !== null ? ` of ${total.toLocaleString()}` : ""}`}
              </span>
              {!loading && fromCache && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                  Cached (0 quota)
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={loading || offset === 0}
                onClick={() =>
                  void fetchPlays(filters, Math.max(0, offset - 25), false)
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ArrowLeft className="h-3 w-3" />
                Prev
              </button>
              <span className="px-1 text-[11px] text-slate-500">
                Page {Math.floor(offset / 25) + 1}
              </span>
              <button
                type="button"
                disabled={loading || items.length < 25}
                onClick={() => void fetchPlays(filters, offset + 25, false)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Next
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>

          {!loading && items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <Database className="mx-auto h-7 w-7 text-slate-400" />
              <h3 className="mt-2 text-sm font-semibold text-slate-900">
                No matching DirectoryPlays found
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Try clearing a filter (like Max DR or Min Visits) or choosing
                another Play Mode preset on the left.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const { play, recommendation: rec } = item;
                const slug = play.id || play.title;
                const isExpanded = expandedSlug === slug;
                const fullEntry = fullBriefBySlug[slug];
                const fullPlay = fullEntry?.play;
                const isLoadingFull = loadingSlug === slug;

                return (
                  <article
                    key={slug}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-semibold text-slate-900 sm:text-base">
                            {play.title}
                          </h3>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {play.confidence} · {play.kind}
                          </span>
                          {play.grewFast && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-900">
                              <Zap className="h-2.5 w-2.5" />
                              Grew Fast
                            </span>
                          )}
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-800 ring-1 ring-indigo-200">
                            {PLAY_MODE_LABELS[rec.monetizationPlay]}
                          </span>
                          {rec.sensitiveTopicNoAds && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                              <ShieldAlert className="h-2.5 w-2.5" />
                              YMYL No-Ads
                            </span>
                          )}
                          {item.existingConceptId && (
                            <Link
                              href={`/concepts/${item.existingConceptId}`}
                              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
                            >
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              In Portfolio →
                            </Link>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span>
                            <strong className="text-slate-800">
                              Main search:
                            </strong>{" "}
                            &ldquo;{play.mainSearch}&rdquo; (
                            {play.monthlySearches !== null
                              ? `${play.monthlySearches.toLocaleString()}/mo`
                              : "?"}
                            )
                          </span>
                          {play.proofSite && (
                            <span>
                              <strong className="text-slate-800">Proof:</strong>{" "}
                              {play.proofSite} · DR {play.proofSiteDr ?? "?"} ·{" "}
                              {play.proofSiteVisits !== null
                                ? `${play.proofSiteVisits.toLocaleString()} visits/mo`
                                : "N/A"}
                              {play.proofSiteAgeMonths !== null
                                ? ` · ${play.proofSiteAgeMonths} mo`
                                : ""}
                            </span>
                          )}
                          {play.lowestDrOnPageOne !== null && (
                            <span>
                              <strong className="text-slate-800">
                                Lowest P1 DR:
                              </strong>{" "}
                              {play.lowestDrOnPageOne}
                            </span>
                          )}
                        </div>

                        {play.moneyProofDetails && (
                          <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/50 px-2.5 py-1.5 text-[11px] text-emerald-950">
                            <strong>Observed Proof:</strong>{" "}
                            {play.moneyProofDetails}
                          </div>
                        )}

                        <p className="text-[11px] text-slate-500">
                          {rec.rationale}
                        </p>
                      </div>

                      {play.link && (
                        <a
                          href={play.link}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                        >
                          DirectoryPlays
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    {/* Action Footer */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        disabled={!play.id || isLoadingFull}
                        onClick={() => void handleToggleFullBrief(play)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 disabled:opacity-40"
                      >
                        {isLoadingFull ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                        {isExpanded
                          ? "Hide Full Brief"
                          : "Preview Full Brief (30d Cached)"}
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        {item.existingConceptId ? (
                          <Link
                            href={`/concepts/${item.existingConceptId}`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            Open Existing Dossier
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={Boolean(importingKey)}
                              onClick={() =>
                                void handlePromotePlay(item, "backlog")
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                            >
                              {importingKey === `${slug}:backlog` ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <BookmarkPlus className="h-3.5 w-3.5" />
                              )}
                              Save to Backlog
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(importingKey)}
                              onClick={() =>
                                void handlePromotePlay(item, "in_progress")
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                            >
                              {importingKey === `${slug}:in_progress` ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="h-3.5 w-3.5" />
                              )}
                              Validate Now
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Expanded Full Play Brief Preview */}
                    {isExpanded && fullPlay && (
                      <div className="mt-3 space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold tracking-wide text-slate-600 uppercase">
                            Full DirectoryPlays Research Brief
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {fullEntry.fromCache
                              ? "Served from 30-day Turso cache (0 quota)"
                              : "Freshly fetched & cached 30 days"}
                          </span>
                        </div>
                        {fullPlay.pitch && (
                          <p className="text-slate-800">{fullPlay.pitch}</p>
                        )}
                        {fullPlay.gap && (
                          <div>
                            <strong className="text-slate-900">
                              Where today&apos;s sites fall short:
                            </strong>{" "}
                            <span className="text-slate-700">
                              {fullPlay.gap}
                            </span>
                          </div>
                        )}
                        {fullPlay.angle && (
                          <div>
                            <strong className="text-slate-900">
                              Proposed angle:
                            </strong>{" "}
                            <span className="text-slate-700">
                              {fullPlay.angle}
                            </span>
                          </div>
                        )}
                        {fullPlay.listingFields &&
                          fullPlay.listingFields.length > 0 && (
                            <div>
                              <strong className="text-slate-900">
                                Candidate Sweaty Data fields:
                              </strong>{" "}
                              <span className="text-slate-700">
                                {fullPlay.listingFields.join(", ")}
                              </span>
                            </div>
                          )}
                        {fullPlay.dataSources && (
                          <div>
                            <strong className="text-slate-900">
                              Data sources:
                            </strong>{" "}
                            <span className="text-slate-700">
                              {fullPlay.dataSources}
                            </span>
                          </div>
                        )}
                        {(fullPlay.catchText || fullPlay.riskText) && (
                          <div className="rounded border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-amber-950">
                            <strong>Watchouts:</strong>{" "}
                            {[fullPlay.catchText, fullPlay.riskText]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        )}
                        {fullPlay.altSites && fullPlay.altSites.length > 0 && (
                          <div>
                            <strong className="text-slate-900">
                              Other directories / nearby niches:
                            </strong>{" "}
                            <span className="text-slate-700">
                              {fullPlay.altSites
                                .slice(0, 5)
                                .map(
                                  (a) =>
                                    `${a.domain} (DR ${a.dr ?? "?"}, ${a.traffic !== null ? `${a.traffic.toLocaleString()}/mo` : "N/A"})`
                                )
                                .join(" · ")}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
