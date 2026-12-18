"use client";

import Link from "next/link";
import { ArrowLeft, ExternalLink, Scale } from "lucide-react";
import { useDevice } from "@/components/DeviceProvider";
import type { HydratedConcept } from "@/lib/concepts";
import { getDesignationMeta } from "@/lib/designations";
import { formatConceptGoalsForDisplay } from "@/lib/model-adaptation";
import { ARCHETYPE_LABELS, PILLAR_TITLES } from "@/lib/pillars/definitions";
import type { VerdictValue } from "@/lib/types";

interface CompareClientProps {
  items: HydratedConcept[];
}

function verdictBadge(v: VerdictValue | null) {
  if (v === "GO") return "bg-emerald-100 text-emerald-900";
  if (v === "PIVOT") return "bg-amber-100 text-amber-900";
  if (v === "NO-GO") return "bg-red-100 text-red-900";
  return "bg-slate-100 text-slate-600";
}

export function CompareClient({ items }: CompareClientProps) {
  const { isMobile } = useDevice();

  return (
    <main className="mx-auto w-full max-w-[1440px] px-3.5 py-5 sm:px-6 sm:py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
        <div className="min-w-0">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Portfolio
          </Link>
          <h1 className="mt-1 flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl">
            <Scale className="h-5 w-5 shrink-0 text-blue-700 sm:h-6 sm:w-6" />
            Side-by-Side Concept Comparison
          </h1>
          <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
            Compare external evidence baselines, founder-adjusted scores, active
            fatal flags, and standout advantages across concepts.
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center sm:p-10">
          <p className="text-sm text-slate-600">
            No concepts available to compare yet. Create or select concepts from
            the Portfolio Dashboard.
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex min-h-[42px] items-center rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
          >
            Go to Portfolio
          </Link>
        </div>
      ) : isMobile ? (
        /* Mobile-Optimized Dimension Cards */
        <div className="space-y-4">
          {/* Concept Headers Strip */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {items.map((c) => (
              <div
                key={c.id}
                className="flex min-w-0 items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="min-w-0">
                  <Link
                    href={`/concepts/${c.id}`}
                    className="block truncate text-sm font-bold text-slate-900 hover:text-blue-700"
                  >
                    {c.title}
                  </Link>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {ARCHETYPE_LABELS[c.businessArchetype]}
                    </span>
                    {c.forkReason === "model_pivot" && (
                      <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-900">
                        Model Pivot
                      </span>
                    )}
                    {c.modelRevision > 1 && (
                      <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-900">
                        Rev {c.modelRevision}
                      </span>
                    )}
                    {c.founderVerdict && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${verdictBadge(
                          c.founderVerdict
                        )}`}
                      >
                        {c.founderVerdict}
                      </span>
                    )}
                    {(() => {
                      const meta = getDesignationMeta(c.founderDesignation);
                      if (!meta) return null;
                      return (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      );
                    })()}
                  </div>
                </div>
                <Link
                  href={`/concepts/${c.id}/memo`}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-slate-50"
                >
                  Memo
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            ))}
          </div>

          {/* Scores & Flags */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <h2 className="mb-3 text-xs font-bold tracking-wide text-slate-500 uppercase">
              Baseline vs. Founder-Adjusted &amp; Flags
            </h2>
            <div className="space-y-2.5">
              {items.map((c) => {
                const activeFatals = c.scorecard.active_fatal_flags;
                const activeWarns = c.scorecard.breakdown.reduce(
                  (acc, r) => acc + r.active_warning_flags,
                  0
                );
                return (
                  <div
                    key={c.id}
                    className="min-w-0 rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-semibold text-slate-900">
                        {c.title}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          activeFatals > 0
                            ? "bg-red-100 text-red-900"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {activeFatals} Fatal · {activeWarns} Warn
                      </span>
                    </div>
                    {c.scorecard.total_scored_weight > 0 ? (
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <div className="min-w-0 rounded border border-slate-200 bg-white px-2.5 py-1.5">
                          <div className="text-[10px] text-slate-500">
                            AI Baseline
                          </div>
                          <div className="text-sm font-bold text-slate-900">
                            {c.scorecard.ai_baseline_score}{" "}
                            <span className="text-[10px] font-medium text-slate-500">
                              ({c.scorecard.ai_verdict})
                            </span>
                          </div>
                        </div>
                        <div className="min-w-0 rounded border border-violet-200 bg-violet-50/60 px-2.5 py-1.5">
                          <div className="text-[10px] text-violet-700">
                            Founder Adj.
                          </div>
                          <div className="text-sm font-bold text-violet-950">
                            {c.scorecard.adjusted_score}{" "}
                            <span className="text-[10px] font-medium text-violet-700">
                              ({c.scorecard.adjusted_verdict})
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1 text-[11px] text-slate-400">
                        Not scored yet
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Pillar 1-6 Breakdown */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <h2 className="mb-3 text-xs font-bold tracking-wide text-slate-500 uppercase">
              Pillars 1–6 Scores
            </h2>
            <div className="space-y-3">
              {[1, 2, 3, 4, 5, 6].map((num) => (
                <div
                  key={num}
                  className="rounded-lg border border-slate-100 bg-slate-50/60 p-3 text-xs"
                >
                  <div className="mb-2 font-semibold text-slate-800">
                    P{num}: {PILLAR_TITLES[num]}
                  </div>
                  <div className="space-y-1.5">
                    {items.map((c) => {
                      const row = c.scorecard.breakdown.find(
                        (r) => r.pillar_number === num
                      );
                      return (
                        <div
                          key={c.id}
                          className="flex min-w-0 items-center justify-between gap-2"
                        >
                          <span className="min-w-0 truncate text-slate-600">
                            {c.title}
                          </span>
                          {row?.effective_score !== null &&
                          row?.effective_score !== undefined ? (
                            <Link
                              href={`/concepts/${c.id}?pillar=${num}`}
                              className="shrink-0 font-bold text-slate-900 hover:underline"
                            >
                              <span
                                className={`rounded px-1.5 py-0.5 ${
                                  row.founder_score_override !== null
                                    ? "bg-violet-100 text-violet-900"
                                    : "bg-white text-slate-900 ring-1 ring-slate-200"
                                }`}
                              >
                                {row.effective_score}/100
                              </span>
                            </Link>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Target Customer & Standout Advantage */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <h2 className="mb-3 text-xs font-bold tracking-wide text-slate-500 uppercase">
              Customer, Standout Advantage &amp; Decision Note
            </h2>
            <div className="space-y-3">
              {items.map((c) => {
                const p4 = c.pillars.find((p) => p.pillarNumber === 4);
                return (
                  <div
                    key={c.id}
                    className="min-w-0 space-y-1.5 break-words rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs"
                  >
                    <div className="font-semibold text-slate-900">
                      {c.title}
                    </div>
                    <p className="text-slate-700">
                      <span className="font-semibold text-slate-500">
                        Buyer:
                      </span>{" "}
                      {c.brief?.target_customer || "—"}
                    </p>
                    <p className="text-slate-700">
                      <span className="font-semibold text-slate-500">
                        Monetization &amp; Goals:
                      </span>{" "}
                      {c.brief?.monetization_model || "—"}
                    </p>
                    <p className="text-slate-700">
                      <span className="font-semibold text-slate-500">
                        Standout Advantage:
                      </span>{" "}
                      {p4?.synthesis?.headline || "Not run yet"}
                    </p>
                    {c.founderConvictionMemo && (
                      <p className="text-violet-950">
                        <span className="font-semibold text-violet-800">
                          Conviction:
                        </span>{" "}
                        {c.founderConvictionMemo}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        /* Desktop Side-by-Side Table */
        <div className="w-full max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="w-48 px-4 py-3 font-semibold text-slate-600">
                  Evaluation Dimension
                </th>
                {items.map((c) => (
                  <th
                    key={c.id}
                    className="min-w-[210px] border-l border-slate-200 px-4 py-3 align-top"
                  >
                    <Link
                      href={`/concepts/${c.id}`}
                      className="text-sm font-bold text-slate-900 hover:text-blue-700 hover:underline"
                    >
                      {c.title}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        {ARCHETYPE_LABELS[c.businessArchetype]}
                      </span>
                      {c.forkReason === "model_pivot" && (
                        <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-900">
                          Model Pivot
                        </span>
                      )}
                      {c.modelRevision > 1 && (
                        <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-900">
                          Rev {c.modelRevision}
                        </span>
                      )}
                      {(() => {
                        const meta = getDesignationMeta(c.founderDesignation);
                        if (!meta) return null;
                        return (
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        );
                      })()}
                      <Link
                        href={`/concepts/${c.id}/memo`}
                        className="inline-flex items-center gap-0.5 text-[10px] font-medium text-blue-700 hover:underline"
                      >
                        Memo
                        <ExternalLink className="h-2.5 w-2.5" />
                      </Link>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="bg-slate-50/50 px-4 py-3 font-semibold text-slate-700">
                  Official Founder Call
                </td>
                {items.map((c) => (
                  <td key={c.id} className="border-l border-slate-200 px-4 py-3">
                    {c.founderVerdict ? (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${verdictBadge(
                          c.founderVerdict
                        )}`}
                      >
                        {c.founderVerdict}
                      </span>
                    ) : (
                      <span className="text-slate-400">Undecided</span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="bg-slate-50/50 px-4 py-3 font-semibold text-slate-700">
                  AI Baseline / Founder Adj.
                </td>
                {items.map((c) => (
                  <td key={c.id} className="border-l border-slate-200 px-4 py-3">
                    {c.scorecard.total_scored_weight > 0 ? (
                      <div className="flex items-center gap-3">
                        <div>
                          <div className="text-[10px] text-slate-500">
                            AI Baseline
                          </div>
                          <div className="text-base font-bold text-slate-800">
                            {c.scorecard.ai_baseline_score}
                            <span className="ml-1 text-[10px] font-semibold text-slate-500">
                              ({c.scorecard.ai_verdict})
                            </span>
                          </div>
                        </div>
                        <div className="h-7 w-px bg-slate-200" />
                        <div>
                          <div className="text-[10px] text-violet-700">
                            Founder Adj.
                          </div>
                          <div className="text-base font-bold text-violet-950">
                            {c.scorecard.adjusted_score}
                            <span className="ml-1 text-[10px] font-semibold text-violet-700">
                              ({c.scorecard.adjusted_verdict})
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-400">Not scored yet</span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="bg-slate-50/50 px-4 py-3 font-semibold text-slate-700">
                  Active Flags
                </td>
                {items.map((c) => {
                  const activeFatals = c.scorecard.active_fatal_flags;
                  const activeWarns = c.scorecard.breakdown.reduce(
                    (acc, r) => acc + r.active_warning_flags,
                    0
                  );
                  const mitigated = c.scorecard.breakdown.reduce(
                    (acc, r) => acc + r.mitigated_flags,
                    0
                  );
                  return (
                    <td
                      key={c.id}
                      className="border-l border-slate-200 px-4 py-3"
                    >
                      <div className="flex flex-wrap gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 font-semibold ${
                            activeFatals > 0
                              ? "bg-red-100 text-red-900"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {activeFatals} Fatal
                        </span>
                        {activeWarns > 0 && (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">
                            {activeWarns} Warn
                          </span>
                        )}
                        {mitigated > 0 && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                            {mitigated} Mitigated
                          </span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="bg-slate-50/50 px-4 py-3 font-semibold text-slate-700">
                  Target Customer
                </td>
                {items.map((c) => (
                  <td
                    key={c.id}
                    className="border-l border-slate-200 px-4 py-3 align-top text-slate-700"
                  >
                    {c.brief?.target_customer || (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="bg-slate-50/50 px-4 py-3 font-semibold text-slate-700">
                  Monetization Model &amp; Goals
                </td>
                {items.map((c) => {
                  const goalItems = formatConceptGoalsForDisplay(c.goals);
                  return (
                    <td
                      key={c.id}
                      className="border-l border-slate-200 px-4 py-3 align-top text-slate-700"
                    >
                      <div>
                        {c.brief?.monetization_model || (
                          <span className="text-slate-400">—</span>
                        )}
                      </div>
                      {goalItems.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {goalItems.slice(0, 3).map((g) => (
                            <span
                              key={g.label}
                              className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-900"
                            >
                              {g.value}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>

              {[1, 2, 3, 4, 5, 6].map((num) => (
                <tr key={num}>
                  <td className="bg-slate-50/50 px-4 py-2.5 font-medium text-slate-700">
                    P{num}: {PILLAR_TITLES[num]}
                  </td>
                  {items.map((c) => {
                    const row = c.scorecard.breakdown.find(
                      (r) => r.pillar_number === num
                    );
                    return (
                      <td
                        key={c.id}
                        className="border-l border-slate-200 px-4 py-2.5"
                      >
                        {row?.effective_score !== null &&
                        row?.effective_score !== undefined ? (
                          <Link
                            href={`/concepts/${c.id}?pillar=${num}`}
                            className="inline-flex items-center gap-1.5 hover:underline"
                          >
                            <span
                              className={`rounded px-1.5 py-0.5 font-bold ${
                                row.founder_score_override !== null
                                  ? "bg-violet-100 text-violet-900"
                                  : "bg-slate-100 text-slate-900"
                              }`}
                            >
                              {row.effective_score}/100
                            </span>
                            {row.founder_score_override !== null && (
                              <span className="text-[10px] text-slate-500">
                                (AI: {row.ai_score ?? "—"})
                              </span>
                            )}
                          </Link>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}

              <tr>
                <td className="bg-slate-50/50 px-4 py-3 font-semibold text-slate-700">
                  Standout Advantage (Pillar 4)
                </td>
                {items.map((c) => {
                  const p4 = c.pillars.find((p) => p.pillarNumber === 4);
                  return (
                    <td
                      key={c.id}
                      className="border-l border-slate-200 px-4 py-3 align-top text-slate-700"
                    >
                      {p4?.synthesis?.headline || (
                        <span className="text-slate-400">Not run yet</span>
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="bg-slate-50/50 px-4 py-3 font-semibold text-slate-700">
                  Founder Decision Note
                </td>
                {items.map((c) => (
                  <td
                    key={c.id}
                    className="border-l border-slate-200 px-4 py-3 align-top text-slate-700"
                  >
                    {c.founderConvictionMemo || (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
