"use client";

import { useState, useEffect } from "react";
import {
  DollarSign,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { readApiJson } from "@/lib/http";
import {
  MAX_ARCTIC_SHIFT_QUERIES,
  MAX_ARCTIC_SHIFT_SUBREDDITS,
  type PillarDefinition,
} from "@/lib/pillars/definitions";
import type { PillarQueryPlan } from "@/lib/types";

interface QueryPreviewPanelProps {
  conceptId: string;
  def: PillarDefinition;
  initialContext: string;
  initialPlan: PillarQueryPlan | null;
  hasSynthesis: boolean;
  hasEvidence?: boolean;
  isStale?: boolean;
  offlineDemoMode: boolean;
  queuedBuyerTerm?: { term: string; nonce: number } | null;
  onSaveContext: (ctx: string) => Promise<void>;
  onReevaluateExisting?: () => Promise<void>;
  onRunComplete: (payload: {
    concept: unknown;
    actualDataForSeoCost: number;
    offlineModeUsed: boolean;
  }) => void;
  onError: (msg: string) => void;
}

function listToCsv(items?: string[]): string {
  return (items ?? []).join(", ");
}

function csvToList(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function QueryPreviewPanel({
  conceptId,
  def,
  initialContext,
  initialPlan,
  hasSynthesis,
  hasEvidence = false,
  isStale = false,
  offlineDemoMode,
  queuedBuyerTerm,
  onSaveContext,
  onReevaluateExisting,
  onRunComplete,
  onError,
}: QueryPreviewPanelProps) {
  const [founderContext, setFounderContext] = useState(initialContext);
  const [plan, setPlan] = useState<PillarQueryPlan | null>(initialPlan);
  const [subredditsText, setSubredditsText] = useState(
    listToCsv(initialPlan?.subreddits)
  );
  const [redditQueriesText, setRedditQueriesText] = useState(
    listToCsv(initialPlan?.reddit_queries)
  );
  const [lookback, setLookback] = useState<"1y" | "2y" | "all">(
    initialPlan?.reddit_lookback || "2y"
  );
  const [serpText, setSerpText] = useState(listToCsv(initialPlan?.serp_queries));
  const [keywordsText, setKeywordsText] = useState(
    listToCsv(initialPlan?.keyword_seeds)
  );
  const [competitorsText, setCompetitorsText] = useState(
    listToCsv(initialPlan?.competitor_names)
  );
  const [anglesText, setAnglesText] = useState(
    (initialPlan?.web_grounding_angles ?? []).join("\n")
  );
  const [forceRefresh, setForceRefresh] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [running, setRunning] = useState(false);
  const [contextDirty, setContextDirty] = useState(false);

  useEffect(() => {
    setFounderContext(initialContext);
    setPlan(initialPlan);
    setSubredditsText(listToCsv(initialPlan?.subreddits));
    setRedditQueriesText(listToCsv(initialPlan?.reddit_queries));
    setLookback(initialPlan?.reddit_lookback || "2y");
    setSerpText(listToCsv(initialPlan?.serp_queries));
    setKeywordsText(listToCsv(initialPlan?.keyword_seeds));
    setCompetitorsText(listToCsv(initialPlan?.competitor_names));
    setAnglesText((initialPlan?.web_grounding_angles ?? []).join("\n"));
    setContextDirty(false);
    setForceRefresh(false);
  }, [def.number, initialContext, initialPlan]);

  useEffect(() => {
    if (!queuedBuyerTerm || def.number !== 4) return;
    const term = queuedBuyerTerm.term.trim();
    if (!term) return;

    const currentSerps = csvToList(serpText);
    const hasSerp = currentSerps.some(
      (s) => s.toLowerCase() === term.toLowerCase()
    );
    const nextSerps = hasSerp ? currentSerps : [...currentSerps, term];
    setSerpText(listToCsv(nextSerps));

    const currentKws = csvToList(keywordsText);
    const hasKw = currentKws.some((k) => k.toLowerCase() === term.toLowerCase());
    const nextKws = hasKw ? currentKws : [...currentKws, term];
    setKeywordsText(listToCsv(nextKws));

    if (!plan) {
      setPlan({
        serp_queries: nextSerps,
        keyword_seeds: nextKws,
        estimated_dataforseo_cost_usd: 0,
        cached_calls_count: 0,
        live_calls_count: 0,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queuedBuyerTerm?.nonce]);

  async function handlePlanQueries() {
    setPlanning(true);
    onError("");
    try {
      const res = await fetch(
        `/api/concepts/${conceptId}/pillars/${def.number}/plan-queries`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ founderContextInput: founderContext }),
        }
      );
      const json = await readApiJson<{ queryPlan: PillarQueryPlan }>(
        res,
        "Failed to plan queries."
      );
      const next = json.queryPlan;
      setPlan(next);
      setSubredditsText(listToCsv(next.subreddits));
      setRedditQueriesText(listToCsv(next.reddit_queries));
      setLookback(next.reddit_lookback || "2y");
      setSerpText(listToCsv(next.serp_queries));
      setKeywordsText(listToCsv(next.keyword_seeds));
      setCompetitorsText(listToCsv(next.competitor_names));
      setAnglesText((next.web_grounding_angles ?? []).join("\n"));
      setContextDirty(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Query planning failed.");
    } finally {
      setPlanning(false);
    }
  }

  async function handleRunPillar() {
    setRunning(true);
    onError("");
    try {
      const queryPlanOverride: Partial<PillarQueryPlan> | undefined =
        def.usesExternalResearch && plan
          ? {
              subreddits: def.usesArcticShift
                ? csvToList(subredditsText)
                : undefined,
              reddit_queries: def.usesArcticShift
                ? csvToList(redditQueriesText)
                : undefined,
              reddit_lookback: def.usesArcticShift ? lookback : undefined,
              serp_queries:
                def.number === 4 ? csvToList(serpText) : undefined,
              keyword_seeds: def.usesDataForSeo
                ? csvToList(keywordsText)
                : undefined,
              competitor_names:
                def.number === 4 || def.number === 5
                  ? csvToList(competitorsText)
                  : undefined,
              web_grounding_angles: def.usesGeminiGrounding
                ? anglesText
                    .split("\n")
                    .map((s) => s.trim())
                    .filter(Boolean)
                : undefined,
            }
          : undefined;

      const res = await fetch(
        `/api/concepts/${conceptId}/pillars/${def.number}/run`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            founderContextInput: founderContext,
            queryPlanOverride,
            forceRefresh,
          }),
        }
      );
      const json = await readApiJson<{
        concept: unknown;
        actualDataForSeoCost: number;
        offlineModeUsed: boolean;
      }>(res, "Pillar run failed.");
      setContextDirty(false);
      onRunComplete(json);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to run pillar.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
      {/* Founder Pre-Run Hypothesis / Private Context */}
      <div className="min-w-0">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold text-violet-900">
            Your Hypothesis &amp; Private Context for Pillar {def.number}{" "}
            <span className="font-normal text-slate-500">
              (Optional — injected into query planning &amp; AI synthesis)
            </span>
          </label>
          {contextDirty && (
            <button
              type="button"
              onClick={async () => {
                await onSaveContext(founderContext);
                setContextDirty(false);
              }}
              className="text-xs font-medium text-violet-700 hover:underline"
            >
              Save context now
            </button>
          )}
        </div>
        <textarea
          rows={2}
          value={founderContext}
          onChange={(e) => {
            setFounderContext(e.target.value);
            setContextDirty(true);
          }}
          placeholder={def.founderPromptPlaceholder}
          className="w-full rounded-lg border border-violet-200 bg-violet-50/30 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:outline-none"
        />
      </div>

      {/* Editable Query Preview (for Research Pillars 2-6) */}
      {def.usesExternalResearch && (
        <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Search className="h-4 w-4 shrink-0 text-slate-600" />
              <span className="text-xs font-semibold text-slate-800">
                Editable Research Query Preview
              </span>
              {def.usesArcticShift && (
                <span className="max-w-full break-words rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">
                  Arctic Shift ($0)
                </span>
              )}
              {def.usesRedditGroundingFallback && (
                <span className="max-w-full break-words rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-800">
                  Web Fallback (Reddit)
                </span>
              )}
              {def.usesDataForSeo && (
                <span className="inline-flex max-w-full flex-wrap items-center gap-0.5 break-words rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-800">
                  <DollarSign className="h-3 w-3 shrink-0" />
                  {offlineDemoMode
                    ? "Offline ($0)"
                    : plan
                      ? `Est. $${plan.estimated_dataforseo_cost_usd.toFixed(3)} (${plan.cached_calls_count} cached)`
                      : "DataForSEO"}
                </span>
              )}
              {def.usesGeminiGrounding && (
                <span className="max-w-full break-words rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-800">
                  Live Web Research (Gemini)
                </span>
              )}
              {def.number === 4 && plan?.buyer_language_grounded && (
                <span className="max-w-full break-words rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                  Grounded in Pillar 3 Buyer Language
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handlePlanQueries}
              disabled={planning || running}
              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 sm:min-h-0 sm:w-auto sm:px-2.5 sm:py-1"
            >
              {planning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-blue-700" />
              )}
              {plan ? "Regenerate Queries" : "Preview Queries & Cost"}
            </button>
          </div>

          {plan ? (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {def.usesArcticShift &&
                (() => {
                  const enteredSubs = csvToList(subredditsText);
                  const enteredQueries = csvToList(redditQueriesText);
                  const hasLongQuery = enteredQueries
                    .slice(0, MAX_ARCTIC_SHIFT_QUERIES)
                    .some((q) => q.split(/\s+/).filter(Boolean).length >= 4);

                  return (
                    <>
                      <div className="min-w-0">
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Target Subreddits (up to {MAX_ARCTIC_SHIFT_SUBREDDITS} per run, comma-separated, without r/)
                        </label>
                        <input
                          type="text"
                          value={subredditsText}
                          onChange={(e) => setSubredditsText(e.target.value)}
                          className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        {enteredSubs.length === 0 && (
                          <p className="mt-1 text-[11px] text-amber-700">
                            Add at least 1 subreddit — Arctic Shift requires a subreddit filter for keyword searches.
                          </p>
                        )}
                        {enteredSubs.length > MAX_ARCTIC_SHIFT_SUBREDDITS && (
                          <p className="mt-1 text-[11px] text-amber-700">
                            Only the first {MAX_ARCTIC_SHIFT_SUBREDDITS} subreddits run per Pillar 3 check — put your top communities first.
                          </p>
                        )}
                      </div>
                      <div className="min-w-0">
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Reddit Search Terms (1–2 word phrases work best, up to {MAX_ARCTIC_SHIFT_QUERIES} per run)
                        </label>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            value={redditQueriesText}
                            onChange={(e) => setRedditQueriesText(e.target.value)}
                            className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:flex-1"
                          />
                          <select
                            value={lookback}
                            onChange={(e) =>
                              setLookback(e.target.value as "1y" | "2y" | "all")
                            }
                            className="w-full min-w-0 max-w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs sm:w-auto"
                          >
                            <option value="1y">1 yr</option>
                            <option value="2y">2 yrs</option>
                            <option value="all">All</option>
                          </select>
                        </div>
                        {enteredQueries.length > MAX_ARCTIC_SHIFT_QUERIES && (
                          <p className="mt-1 text-[11px] text-amber-700">
                            Only the first {MAX_ARCTIC_SHIFT_QUERIES} search phrases run per Pillar 3 check — put your highest-signal terms first.
                          </p>
                        )}
                        {hasLongQuery && (
                          <p className="mt-1 text-[11px] text-amber-700">
                            Tip: 1–2 word phrases (e.g., &ldquo;cdl school&rdquo;) return far more matches than long sentences.
                          </p>
                        )}
                      </div>
                    </>
                  );
                })()}

              {def.number === 4 && (
                <div className="min-w-0 sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    3 Customer Google Searches (1: Problem/Workaround, 2: Solution Shopping, 3: Competitor Alternative — comma-separated)
                  </label>
                  <input
                    type="text"
                    value={serpText}
                    onChange={(e) => setSerpText(e.target.value)}
                    className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  {csvToList(serpText).length > 3 && (
                    <p className="mt-1 text-[11px] text-amber-700">
                      Only the first 3 Google Search queries run per Pillar 4 check — remove one above if you want to test the newly added phrase.
                    </p>
                  )}
                </div>
              )}

              {def.usesDataForSeo && (
                <div className="min-w-0">
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Keywords to Check (Search Volume &amp; Cost Per Click / CPC, comma-separated)
                  </label>
                  <input
                    type="text"
                    value={keywordsText}
                    onChange={(e) => setKeywordsText(e.target.value)}
                    className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}

              {(def.number === 4 || def.number === 5) && (
                <div className="min-w-0">
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Named Competitors to Check (Reviews / Pricing)
                  </label>
                  <input
                    type="text"
                    value={competitorsText}
                    onChange={(e) => setCompetitorsText(e.target.value)}
                    className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}

              {def.usesGeminiGrounding && (
                <div className="min-w-0 sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Live Web Research Questions (one per line)
                  </label>
                  <textarea
                    rows={2}
                    value={anglesText}
                    onChange={(e) => setAnglesText(e.target.value)}
                    className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="mt-2 space-y-1.5 text-xs text-slate-500">
              {isStale && (
                <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-amber-900">
                  Saved queries were cleared because the business model or goals changed. Click{" "}
                  <strong>Preview Queries &amp; Cost</strong> or{" "}
                  <strong>Re-Run Pillar {def.number}</strong> to generate fresh queries for the updated model.
                </p>
              )}
              <p>
                Click <strong>Preview Queries &amp; Cost</strong> to inspect and
                tweak the exact Reddit &amp; Google Search queries first, or click{" "}
                <strong>Run Pillar {def.number}</strong> to plan &amp; execute in
                one step.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {def.usesExternalResearch ? (
          <label className="flex min-w-0 cursor-pointer items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={forceRefresh}
              onChange={(e) => setForceRefresh(e.target.checked)}
              className="h-3.5 w-3.5 shrink-0 rounded border-slate-300"
            />
            <span className="min-w-0 break-words">
              Bypass 30-day API cache (force fresh fetch)
            </span>
          </label>
        ) : (
          <span className="min-w-0 text-xs text-slate-500">
            Synthesizes Concept Brief, Founder Profile, and carry-forward pillar
            judgment ($0 DataForSEO).
          </span>
        )}

        <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
          {hasEvidence && hasSynthesis && def.usesExternalResearch && onReevaluateExisting && (
            <button
              type="button"
              disabled={running || planning}
              onClick={onReevaluateExisting}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-60 sm:min-h-0 sm:w-auto"
            >
              Re-Score Existing Evidence ($0)
            </button>
          )}
          <button
            type="button"
            onClick={handleRunPillar}
            disabled={running || planning}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-60 sm:min-h-0 sm:w-auto"
          >
            {running ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Running Pillar {def.number}...
              </>
            ) : hasSynthesis ? (
              <>
                <RefreshCw className="h-4 w-4" />
                Re-Run Pillar {def.number}
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Run Pillar {def.number}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
