"use client";

import { Bot, Plus, Search, Sparkles } from "lucide-react";
import type { MarketServiceBalance, MarketServiceSnapshot } from "@/lib/types";

interface MarketServiceCardProps {
  snapshot: MarketServiceSnapshot;
  onUseBuyerTerm?: (term: string) => void;
}

const BALANCE_STYLES: Record<
  MarketServiceBalance,
  { badgeCls: string; borderCls: string }
> = {
  under_served: {
    badgeCls: "border-emerald-300 bg-emerald-50 text-emerald-900",
    borderCls: "border-emerald-200",
  },
  split_market: {
    badgeCls: "border-blue-300 bg-blue-50 text-blue-900",
    borderCls: "border-blue-200",
  },
  over_served: {
    badgeCls: "border-amber-300 bg-amber-50 text-amber-900",
    borderCls: "border-amber-200",
  },
  ai_commoditized_or_low_demand: {
    badgeCls: "border-red-300 bg-red-50 text-red-900",
    borderCls: "border-red-200",
  },
};

const INTENT_LABELS: Record<
  "problem_workaround" | "solution_shopping" | "alternative_switching",
  string
> = {
  problem_workaround: "Problem / Workaround",
  solution_shopping: "Solution Search",
  alternative_switching: "Alternative / Switching",
};

export function MarketServiceCard({
  snapshot,
  onUseBuyerTerm,
}: MarketServiceCardProps) {
  const style =
    BALANCE_STYLES[snapshot.service_balance] ?? BALANCE_STYLES.split_market;
  const queries = snapshot.queries_tested ?? [];
  const totalQueries = queries.length;
  const aiOverviewCount = queries.filter((q) => q.has_ai_overview).length;
  const hasMapsData = queries.some((q) => typeof q.has_local_pack === "boolean");
  const localPackCount = queries.filter((q) => q.has_local_pack).length;
  const hasLowDrData = queries.some((q) => typeof q.low_dr_count === "number");
  const totalLowDr = queries.reduce((sum, q) => sum + (q.low_dr_count || 0), 0);
  const hasStrongLowDrData = queries.some(
    (q) => typeof q.strong_low_dr_count === "number"
  );
  const totalStrongLowDr = queries.reduce(
    (sum, q) => sum + (q.strong_low_dr_count || 0),
    0
  );
  const hasListIntentData = queries.some(
    (q) => typeof q.list_directory_count === "number"
  );
  const passingListIntentCount = queries.filter(
    (q) => (q.list_directory_count ?? 0) >= 3
  ).length;
  const totalForums = queries.reduce((sum, q) => sum + (q.forum_count || 0), 0);
  const avgAds =
    totalQueries > 0
      ? (
          queries.reduce((sum, q) => sum + (q.paid_ad_count || 0), 0) /
          totalQueries
        ).toFixed(1)
      : "0.0";

  return (
    <div
      className={`min-w-0 space-y-4 rounded-xl border bg-white p-4 shadow-2xs sm:p-5 ${style.borderCls}`}
    >
      {/* Header & Diagnosis Badges */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
            <Search className="h-3.5 w-3.5 shrink-0 text-blue-700" />
            Search &amp; AI Market-Service Snapshot
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span
              className={`max-w-full break-words rounded-full border px-2.5 py-0.5 text-xs font-bold ${style.badgeCls}`}
            >
              {snapshot.service_balance_label}
            </span>
            <span className="max-w-full break-words rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 capitalize">
              Crowding: {snapshot.crowding_level}
            </span>
          </div>
        </div>

        {totalQueries > 0 && (
          <div className="flex max-w-full flex-wrap gap-1.5 text-[11px]">
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-medium text-slate-700">
              AI Overviews: <strong>{aiOverviewCount}/{totalQueries}</strong>
            </span>
            {hasMapsData && (
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-medium text-slate-700">
                Maps Pack: <strong>{localPackCount}/{totalQueries}</strong>
              </span>
            )}
            {hasLowDrData && (
              <span
                className={`rounded-md border px-2 py-1 font-medium ${
                  totalLowDr > 0
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
                title="Page 1 organic sites with Domain Authority (DR) <= 25 ('Mom & Pop' SERP proof)"
              >
                Low-DR ≤25: <strong>{totalLowDr}</strong>
              </span>
            )}
            {hasStrongLowDrData && (
              <span
                className={`rounded-md border px-2 py-1 font-medium ${
                  totalStrongLowDr > 0
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
                title="Non-UGC organic sites in Top 5 with DR <= 15 (strong side-door proof)"
              >
                DR ≤15 Top 5: <strong>{totalStrongLowDr}</strong>
              </span>
            )}
            {hasListIntentData && (
              <span
                className={`rounded-md border px-2 py-1 font-medium ${
                  passingListIntentCount > 0
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
                title="Queries where >= 3 of Top 10 results are list/directory pages"
              >
                Dir Intent (≥3/10):{" "}
                <strong>
                  {passingListIntentCount}/{totalQueries}
                </strong>
              </span>
            )}
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-medium text-slate-700">
              Avg Paid Ads: <strong>{avgAds}</strong>
            </span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-medium text-slate-700">
              Page 1 Forums: <strong>{totalForums}</strong>
            </span>
          </div>
        )}
      </div>

      {/* Plain-English Diagnosis + What AI Currently Recommends */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs break-words">
          <div className="mb-1 font-bold text-slate-900">
            Why This Diagnosis
          </div>
          <p className="leading-relaxed text-slate-700">
            {snapshot.diagnosis_summary}
          </p>
        </div>

        <div className="min-w-0 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 text-xs break-words">
          <div className="mb-1 flex items-center gap-1.5 font-bold text-indigo-950">
            <Bot className="h-3.5 w-3.5 shrink-0 text-indigo-700" />
            <span>What Google AI &amp; AI Assistants Recommend Today</span>
          </div>
          <p className="leading-relaxed text-slate-700">
            {snapshot.ai_answer_summary}
          </p>
        </div>
      </div>

      {/* Per-Query Breakdown (Desktop Table + Mobile Cards) */}
      {queries.length > 0 && (
        <div className="min-w-0">
          <div className="mb-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
            Customer Search Angles Tested ({queries.length})
          </div>

          <div className="space-y-2 sm:hidden">
            {queries.map((q, idx) => (
              <div
                key={idx}
                className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs break-words"
              >
                <div className="font-semibold text-slate-900">
                  &ldquo;{q.query}&rdquo;
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                  <span className="rounded bg-white px-1.5 py-0.5 font-medium ring-1 ring-slate-200">
                    {INTENT_LABELS[q.intent]}
                  </span>
                  <span>Ads: {q.paid_ad_count}</span>
                  <span>·</span>
                  <span>AI Overview: {q.has_ai_overview ? "Yes" : "No"}</span>
                  {typeof q.has_local_pack === "boolean" && (
                    <>
                      <span>·</span>
                      <span>Maps: {q.has_local_pack ? "Yes" : "No"}</span>
                    </>
                  )}
                  {typeof q.low_dr_count === "number" && (
                    <>
                      <span>·</span>
                      <span>Low-DR ≤25: {q.low_dr_count}</span>
                    </>
                  )}
                  {typeof q.strong_low_dr_count === "number" && (
                    <>
                      <span>·</span>
                      <span>DR ≤15 (T5): {q.strong_low_dr_count}</span>
                    </>
                  )}
                  {typeof q.list_directory_count === "number" && (
                    <>
                      <span>·</span>
                      <span>Dir/List: {q.list_directory_count}/10</span>
                    </>
                  )}
                  <span>·</span>
                  <span>Forums: {q.forum_count}</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-600">
                  Page 1 dominated by: <strong>{q.dominant_result_type}</strong>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden w-full max-w-full overflow-x-auto rounded-lg border border-slate-200 sm:block">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500">
                  <th className="px-3 py-2 font-semibold">Buyer Query</th>
                  <th className="px-2.5 py-2 font-semibold">Search Angle</th>
                  <th className="px-2 py-2 text-center font-semibold">Ads</th>
                  <th className="px-2 py-2 text-center font-semibold">
                    AI Overview
                  </th>
                  {hasMapsData && (
                    <th className="px-2 py-2 text-center font-semibold">
                      Maps
                    </th>
                  )}
                  {hasLowDrData && (
                    <th
                      className="px-2 py-2 text-center font-semibold"
                      title="Page 1 organic sites with DR <= 25"
                    >
                      DR ≤25
                    </th>
                  )}
                  {hasStrongLowDrData && (
                    <th
                      className="px-2 py-2 text-center font-semibold"
                      title="Non-UGC Top-5 organic sites with DR <= 15"
                    >
                      DR ≤15 (T5)
                    </th>
                  )}
                  {hasListIntentData && (
                    <th
                      className="px-2 py-2 text-center font-semibold"
                      title="List/directory pages in Top 10"
                    >
                      Dir/List
                    </th>
                  )}
                  <th className="px-2 py-2 text-center font-semibold">
                    Forums
                  </th>
                  <th className="px-3 py-2 font-semibold">Page 1 Mix</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {queries.map((q, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2 font-medium text-slate-900">
                      &ldquo;{q.query}&rdquo;
                    </td>
                    <td className="px-2.5 py-2 whitespace-nowrap text-slate-600">
                      {INTENT_LABELS[q.intent]}
                    </td>
                    <td className="px-2 py-2 text-center font-semibold text-slate-800">
                      {q.paid_ad_count}
                    </td>
                    <td className="px-2 py-2 text-center">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          q.has_ai_overview
                            ? "bg-indigo-50 text-indigo-800"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {q.has_ai_overview ? "Yes" : "No"}
                      </span>
                    </td>
                    {hasMapsData && (
                      <td className="px-2 py-2 text-center">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            q.has_local_pack
                              ? "bg-amber-50 text-amber-800"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {typeof q.has_local_pack === "boolean"
                            ? q.has_local_pack
                              ? "Yes"
                              : "No"
                            : "—"}
                        </span>
                      </td>
                    )}
                    {hasLowDrData && (
                      <td className="px-2 py-2 text-center font-semibold">
                        <span
                          className={
                            (q.low_dr_count ?? 0) > 0
                              ? "text-emerald-800"
                              : "text-slate-600"
                          }
                        >
                          {typeof q.low_dr_count === "number"
                            ? q.low_dr_count
                            : "—"}
                        </span>
                      </td>
                    )}
                    {hasStrongLowDrData && (
                      <td className="px-2 py-2 text-center font-semibold">
                        <span
                          className={
                            (q.strong_low_dr_count ?? 0) > 0
                              ? "text-emerald-800"
                              : "text-slate-600"
                          }
                        >
                          {typeof q.strong_low_dr_count === "number"
                            ? q.strong_low_dr_count
                            : "—"}
                        </span>
                      </td>
                    )}
                    {hasListIntentData && (
                      <td className="px-2 py-2 text-center font-semibold">
                        <span
                          className={
                            (q.list_directory_count ?? 0) >= 3
                              ? "text-emerald-800"
                              : "text-slate-600"
                          }
                        >
                          {typeof q.list_directory_count === "number"
                            ? `${q.list_directory_count}/10`
                            : "—"}
                        </span>
                      </td>
                    )}
                    <td className="px-2 py-2 text-center font-semibold text-slate-800">
                      {q.forum_count}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {q.dominant_result_type}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Discovered Real Customer Search Terms (from Google Related Searches & PAA) */}
      {snapshot.discovered_buyer_terms &&
        snapshot.discovered_buyer_terms.length > 0 && (
          <div className="border-t border-slate-100 pt-3">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-600 uppercase">
                <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                Real Buyer Terms Surfaced by Google
              </span>
              {onUseBuyerTerm && (
                <span className="text-[11px] text-slate-500">
                  Click any term to add it to Pillar 4 queries &amp; re-test
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {snapshot.discovered_buyer_terms.map((term, idx) =>
                onUseBuyerTerm ? (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onUseBuyerTerm(term)}
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-[11px] font-medium whitespace-normal break-words text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-900"
                    title="Add this phrase to Pillar 4 Google Search queries"
                  >
                    <Plus className="h-3 w-3 shrink-0 text-blue-600" />
                    <span className="min-w-0 break-words">{term}</span>
                  </button>
                ) : (
                  <span
                    key={idx}
                    className="max-w-full rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium break-words text-slate-700"
                  >
                    {term}
                  </span>
                )
              )}
            </div>
          </div>
        )}

      {/* Non-Aggregator Google Ads Buyers (Sponsor / Featured-Listing Prospects) */}
      {snapshot.non_aggregator_advertisers &&
        snapshot.non_aggregator_advertisers.length > 0 && (
          <div className="min-w-0 border-t border-slate-100 pt-3">
            <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-slate-600 uppercase">
              Direct Google Ads Advertisers (Sponsor Prospects)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {snapshot.non_aggregator_advertisers.map((domain) => (
                <span
                  key={domain}
                  className="max-w-full rounded-full border border-emerald-200 bg-emerald-50/70 px-2.5 py-0.5 text-[11px] font-medium break-words text-emerald-900"
                >
                  {domain}
                </span>
              ))}
            </div>
          </div>
        )}
    </div>
  );
}
