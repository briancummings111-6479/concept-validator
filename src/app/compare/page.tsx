import Link from "next/link";
import { ArrowLeft, ExternalLink, Scale } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { getConceptsByIds, listAllConcepts } from "@/lib/concepts";
import { ARCHETYPE_LABELS, PILLAR_TITLES } from "@/lib/pillars/definitions";
import { getOfflineDemoMode } from "@/lib/settings";
import type { VerdictValue } from "@/lib/types";

export const dynamic = "force-dynamic";

function verdictBadge(v: VerdictValue | null) {
  if (v === "GO") return "bg-emerald-100 text-emerald-900";
  if (v === "PIVOT") return "bg-amber-100 text-amber-900";
  if (v === "NO-GO") return "bg-red-100 text-red-900";
  return "bg-slate-100 text-slate-600";
}

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  const sp = await searchParams;
  const ids = (sp.ids ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const [offlineDemoMode, selected, allConcepts] = await Promise.all([
    getOfflineDemoMode(),
    ids.length > 0 ? getConceptsByIds(ids) : Promise.resolve([]),
    ids.length === 0 ? listAllConcepts() : Promise.resolve([]),
  ]);

  const items = selected.length > 0 ? selected : allConcepts.slice(0, 4);

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Portfolio
            </Link>
            <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold text-slate-900">
              <Scale className="h-6 w-6 text-blue-700" />
              Side-by-Side Concept Comparison
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              Compare external evidence baselines, founder-adjusted scores,
              active fatal flags, and 10X wedges across concepts.
            </p>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <p className="text-sm text-slate-600">
              No concepts available to compare yet. Create or select concepts
              from the Portfolio Dashboard.
            </p>
            <Link
              href="/"
              className="mt-4 inline-block rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
            >
              Go to Portfolio
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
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
                {/* Official Founder Call */}
                <tr>
                  <td className="bg-slate-50/50 px-4 py-3 font-semibold text-slate-700">
                    Official Founder Call
                  </td>
                  {items.map((c) => (
                    <td
                      key={c.id}
                      className="border-l border-slate-200 px-4 py-3"
                    >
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

                {/* AI Baseline vs Founder Adjusted */}
                <tr>
                  <td className="bg-slate-50/50 px-4 py-3 font-semibold text-slate-700">
                    AI Baseline / Founder Adj.
                  </td>
                  {items.map((c) => (
                    <td
                      key={c.id}
                      className="border-l border-slate-200 px-4 py-3"
                    >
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

                {/* Active Fatal & Warning Flags */}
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

                {/* Target Customer */}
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

                {/* Pillars 1-6 Effective Scores */}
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

                {/* Pillar 4 10X Wedge Headline */}
                <tr>
                  <td className="bg-slate-50/50 px-4 py-3 font-semibold text-slate-700">
                    10X Wedge (Pillar 4)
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

                {/* Founder Conviction Memo */}
                <tr>
                  <td className="bg-slate-50/50 px-4 py-3 font-semibold text-slate-700">
                    Founder Conviction Note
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
    </div>
  );
}
