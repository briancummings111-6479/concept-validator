"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  Database,
  ExternalLink,
  FileEdit,
  FileSpreadsheet,
  Loader2,
  Search,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import {
  buildConceptDraftFromDirectoryPlay,
  parseDirectoryPlaysInput,
  recommendDirectoryPlaysConfig,
  type DirectoryPlaysConceptDraft,
  type DirectoryPlaysPlay,
} from "@/lib/directoryplays-parser";
import { readApiJson } from "@/lib/http";
import type { DirectoryBuilderPlayMode } from "@/lib/types";

const PLAY_MODE_LABELS: Record<DirectoryBuilderPlayMode, string> = {
  game_1_traffic: "Game 1 · Traffic & Affiliates",
  game_2_leadgen: "Game 2 · Lead-Gen & Featured",
  digital_guide_led: "Digital-Guide-Led",
  hybrid: "Hybrid Stack",
};

type QuickFilter = "all" | "proven" | "grew_fast" | "direct_revenue" | "ymyl_safe";

interface DirectoryPlaysImporterProps {
  selectedProfileId: string;
  selectedProfileSkills: string;
  directoryPlaysConnected: boolean;
  onLoadIntoEditor?: (draft: DirectoryPlaysConceptDraft) => void;
  defaultExpanded?: boolean;
}

export function DirectoryPlaysImporter({
  selectedProfileId,
  selectedProfileSkills,
  directoryPlaysConnected,
  onLoadIntoEditor,
  defaultExpanded = false,
}: DirectoryPlaysImporterProps) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [rawInput, setRawInput] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<{
    format: "csv" | "agent_list_json" | "full_play_json";
    plays: DirectoryPlaysPlay[];
  } | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [enrichViaApi, setEnrichViaApi] = useState<boolean>(
    directoryPlaysConnected
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<{
    message: string;
    conceptId: string;
    isDuplicate?: boolean;
  } | null>(null);

  function parseText(text: string) {
    setParseError(null);
    setActionError(null);
    setActionSuccess(null);
    try {
      const result = parseDirectoryPlaysInput(text);
      if (!result || result.plays.length === 0) {
        setParseError(
          "Could not recognize a DirectoryPlays 20-column CSV export or Agent API JSON (/api/agent/plays or /api/agent/play/{id})."
        );
        return;
      }
      setParsed(result);
      setSelectedIndex(0);
      setSearchQuery("");
      setQuickFilter("all");
      setExpanded(true);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : "Failed to parse DirectoryPlays file."
      );
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? "");
      setRawInput(content);
      parseText(content);
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  const filteredEntries = useMemo(() => {
    if (!parsed) return [];
    const q = searchQuery.trim().toLowerCase();
    return parsed.plays
      .map((play, idx) => ({
        play,
        idx,
        rec: recommendDirectoryPlaysConfig(play),
      }))
      .filter(({ play, rec }) => {
        if (
          quickFilter === "proven" &&
          play.confidence.toLowerCase() !== "proven"
        ) {
          return false;
        }
        if (quickFilter === "grew_fast" && !play.grewFast) {
          return false;
        }
        if (
          quickFilter === "direct_revenue" &&
          !play.proofCharges &&
          !/lead|featured|paid|digital|job|subscription/i.test(
            play.proofMethods.join(" ")
          )
        ) {
          return false;
        }
        if (quickFilter === "ymyl_safe" && rec.sensitiveTopicNoAds) {
          return false;
        }
        if (!q) return true;
        return (
          play.title.toLowerCase().includes(q) ||
          play.mainSearch.toLowerCase().includes(q) ||
          play.proofSite.toLowerCase().includes(q) ||
          play.moneyProofDetails.toLowerCase().includes(q)
        );
      });
  }, [parsed, searchQuery, quickFilter]);

  const activePlay = parsed?.plays[selectedIndex] ?? null;
  const activeRec = useMemo(
    () => (activePlay ? recommendDirectoryPlaysConfig(activePlay) : null),
    [activePlay]
  );

  async function handleImport(
    play: DirectoryPlaysPlay,
    status: "in_progress" | "backlog",
    allowDuplicate = false
  ) {
    setBusyAction(status);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch("/api/integrations/directoryplays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import_play",
          play,
          status,
          profileId: selectedProfileId,
          fetchFullIfConnected: directoryPlaysConnected && enrichViaApi,
          allowDuplicate,
        }),
      });
      const json = await readApiJson<{
        status: "created" | "duplicate";
        concept: { id: string; title: string };
        seededPillars: number[];
        upgradedFromApi: boolean;
        fromApiCache: boolean;
        duplicateReason?: string;
      }>(res, "Failed to import DirectoryPlays concept.");

      if (json.status === "duplicate") {
        setActionSuccess({
          message: `${json.duplicateReason || "Already in portfolio."} Open the existing dossier or import a duplicate copy.`,
          conceptId: json.concept.id,
          isDuplicate: true,
        });
        return;
      }

      if (status === "in_progress") {
        router.push(`/concepts/${json.concept.id}`);
        return;
      }

      const upgradeNote = json.upgradedFromApi
        ? ` (enriched via DirectoryPlays API${json.fromApiCache ? " cache" : ""})`
        : "";
      setActionSuccess({
        message: `Saved "${json.concept.title}" to Backlog with Pillars ${json.seededPillars.join(", ")} pre-seeded${upgradeNote}.`,
        conceptId: json.concept.id,
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to import play."
      );
    } finally {
      setBusyAction(null);
    }
  }

  function handleLoadEditor(play: DirectoryPlaysPlay) {
    if (!onLoadIntoEditor) return;
    const draft = buildConceptDraftFromDirectoryPlay(
      play,
      selectedProfileSkills,
      selectedProfileId
    );
    onLoadIntoEditor(draft);
    setExpanded(false);
  }

  return (
    <div className="min-w-0 rounded-xl border border-sky-200 bg-sky-50/40 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-800">
            <Database className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-semibold text-slate-900">
                Import from DirectoryPlays (CSV / Agent JSON)
              </span>
              {parsed && (
                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-900">
                  {parsed.plays.length} play{parsed.plays.length === 1 ? "" : "s"} loaded
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600">
              Upload a 20-column DirectoryPlays <code>.csv</code> export or paste{" "}
              <code>/api/agent/play/&#123;id&#125;</code> JSON to auto-create the
              brief and pre-seed Pillar 4 SERP queries + Pillar 5 monetization proof.
            </p>
          </div>
        </button>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/discover?mode=directoryplays"
            className="hidden items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-medium text-sky-800 hover:bg-sky-50 sm:inline-flex"
          >
            Scout Live API
            <ArrowRight className="h-3 w-3" />
          </Link>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100"
          >
            {expanded ? "Hide" : "Import CSV / JSON"}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-4 border-t border-sky-200/70 bg-white p-4 sm:p-5">
          {/* Upload + Paste Controls */}
          {!parsed ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100">
                  <Upload className="h-3.5 w-3.5" />
                  Upload .csv or .json File
                  <input
                    type="file"
                    accept=".csv,.json,text/csv,application/json"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
                <span className="text-[11px] text-slate-500">
                  Export filtered plays from{" "}
                  <a
                    href="https://directoryplays.com/plays/"
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-blue-700 underline"
                  >
                    directoryplays.com/plays/
                  </a>{" "}
                  or paste Agent API JSON below.
                </span>
              </div>

              <div>
                <textarea
                  rows={4}
                  value={rawInput}
                  onChange={(e) => setRawInput(e.target.value)}
                  placeholder='Paste DirectoryPlays CSV rows OR JSON from GET /api/agent/plays or GET /api/agent/play/{id}...'
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800 focus:border-sky-600 focus:bg-white focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    Overrides DirectoryPlays&apos; Display-Ads bias using actual
                    proof-site revenue &amp; YMYL checks.
                  </span>
                  <button
                    type="button"
                    disabled={!rawInput.trim()}
                    onClick={() => parseText(rawInput)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    Parse Plays
                  </button>
                </div>
              </div>

              {parseError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{parseError}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 font-semibold text-sky-900">
                    <FileSpreadsheet className="h-3 w-3" />
                    {parsed.format === "csv"
                      ? "DirectoryPlays CSV"
                      : parsed.format === "full_play_json"
                        ? "Full Play Brief JSON"
                        : "Agent List JSON"}
                  </span>
                  <span className="text-slate-600">
                    {parsed.plays.length} play
                    {parsed.plays.length === 1 ? "" : "s"} parsed
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setParsed(null);
                    setRawInput("");
                    setActionError(null);
                    setActionSuccess(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-3 w-3" />
                  Load Another File
                </button>
              </div>

              {/* Multi-play Picker */}
              {parsed.plays.length > 1 && (
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative min-w-0 flex-1">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter by title, keyword, proof site, or pricing..."
                        className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {(
                        [
                          { id: "all", label: "All" },
                          { id: "proven", label: "Proven" },
                          { id: "grew_fast", label: "Grew Fast" },
                          { id: "direct_revenue", label: "Direct Revenue" },
                          { id: "ymyl_safe", label: "Non-YMYL" },
                        ] as { id: QuickFilter; label: string }[]
                      ).map((chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setQuickFilter(chip.id)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                            quickFilter === chip.id
                              ? "bg-slate-900 text-white"
                              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {filteredEntries.length === 0 ? (
                      <div className="py-4 text-center text-xs text-slate-500">
                        No plays match this filter.
                      </div>
                    ) : (
                      filteredEntries.map(({ play, idx, rec }) => {
                        const isSelected = idx === selectedIndex;
                        return (
                          <button
                            key={`${play.title}-${idx}`}
                            type="button"
                            onClick={() => {
                              setSelectedIndex(idx);
                              setActionSuccess(null);
                              setActionError(null);
                            }}
                            className={`flex w-full flex-col gap-1 rounded-lg border px-3 py-2 text-left transition sm:flex-row sm:items-center sm:justify-between ${
                              isSelected
                                ? "border-sky-600 bg-sky-50/70 ring-1 ring-sky-200"
                                : "border-slate-200 bg-white hover:bg-slate-50"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-900">
                                  {play.title}
                                </span>
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                                  {play.confidence}
                                </span>
                                <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                                  {PLAY_MODE_LABELS[rec.monetizationPlay]}
                                </span>
                                {rec.sensitiveTopicNoAds && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                    <ShieldAlert className="h-2.5 w-2.5" />
                                    YMYL No-Ads
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 truncate text-[11px] text-slate-500">
                                {play.proofSite || "No proof site"} · DR{" "}
                                {play.proofSiteDr ?? "?"} ·{" "}
                                {play.proofSiteVisits !== null
                                  ? `${play.proofSiteVisits.toLocaleString()} visits/mo`
                                  : "N/A"}{" "}
                                · &ldquo;{play.mainSearch}&rdquo; (
                                {play.monthlySearches !== null
                                  ? `${play.monthlySearches.toLocaleString()}/mo`
                                  : "?"}
                                )
                              </div>
                            </div>
                            <span className="shrink-0 text-[11px] font-semibold text-sky-800">
                              {isSelected ? "Selected" : "Select →"}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* Active Play Preview & Import Actions */}
              {activePlay && activeRec && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {activePlay.title}
                        </h3>
                        <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-800">
                          {activePlay.confidence} · {activePlay.kind}
                        </span>
                        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-900">
                          {PLAY_MODE_LABELS[activeRec.monetizationPlay]}
                        </span>
                        {activeRec.sensitiveTopicNoAds && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                            <ShieldAlert className="h-3 w-3" />
                            YMYL Display Ads Suppressed
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {activeRec.rationale}
                      </p>
                    </div>
                    {activePlay.link && (
                      <a
                        href={activePlay.link}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                      >
                        Open Play
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">
                        Proof Site
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-900">
                        {activePlay.proofSite || "—"}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {activePlay.proofSiteVisits !== null
                          ? `${activePlay.proofSiteVisits.toLocaleString()} visits/mo`
                          : "Visits N/A"}{" "}
                        · DR {activePlay.proofSiteDr ?? "?"}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">
                        Search Demand
                      </div>
                      <div className="mt-0.5 truncate font-semibold text-slate-900">
                        {activePlay.mainSearch}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {activePlay.monthlySearches !== null
                          ? `${activePlay.monthlySearches.toLocaleString()} US/mo`
                          : "Volume N/A"}{" "}
                        · Lowest DR {activePlay.lowestDrOnPageOne ?? "?"}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">
                        Auto Pre-Seeds
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-900">
                        Pillars 3, 4, 5 &amp; 6
                      </div>
                      <div className="text-[11px] text-slate-500">
                        P4 SERP queries + P5 monetization proof notes
                      </div>
                    </div>
                  </div>

                  {activePlay.moneyProofDetails && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-[11px] text-emerald-950">
                      <strong className="font-semibold">
                        Observed Monetization Proof:
                      </strong>{" "}
                      {activePlay.moneyProofDetails}
                    </div>
                  )}

                  {directoryPlaysConnected &&
                    activePlay.sourceFormat !== "full_play_json" &&
                    (activePlay.id || activePlay.link) && (
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={enrichViaApi}
                          onChange={(e) => setEnrichViaApi(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-sky-700"
                        />
                        <span>
                          Enrich with full DirectoryPlays brief via connected API
                          before importing (30-day cached)
                        </span>
                      </label>
                    )}

                  {actionError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {actionError}
                    </div>
                  )}

                  {actionSuccess && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                        {actionSuccess.message}
                      </span>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/concepts/${actionSuccess.conceptId}`}
                          className="font-semibold text-emerald-900 underline"
                        >
                          Open Workspace →
                        </Link>
                        {actionSuccess.isDuplicate && (
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              void handleImport(activePlay, "in_progress", true)
                            }
                            className="rounded border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                          >
                            Import Copy Anyway
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {onLoadIntoEditor && (
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => handleLoadEditor(activePlay)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <FileEdit className="h-3.5 w-3.5" />
                        Load into Step 0 Editor
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleImport(activePlay, "backlog")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3.5 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-50 disabled:opacity-50"
                    >
                      {busyAction === "backlog" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <BookmarkPlus className="h-3.5 w-3.5" />
                      )}
                      Save to Backlog (Pre-Seeded)
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleImport(activePlay, "in_progress")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-sky-800 disabled:opacity-50"
                    >
                      {busyAction === "in_progress" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      Import &amp; Open Workspace
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
