"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  AlertTriangle,
  CalendarCheck2,
  FileText,
  GitBranch,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Workflow,
} from "lucide-react";
import { useDevice } from "@/components/DeviceProvider";
import { DirectoryHandoffModal } from "@/components/DirectoryHandoffModal";
import type { HydratedConcept } from "@/lib/concepts";
import type {
  Pillar7Synthesis,
  ScorecardWeights,
  VerdictValue,
} from "@/lib/types";

interface Pillar7PanelProps {
  concept: HydratedConcept;
  synthesis: Pillar7Synthesis | null;
  onJumpToPillar: (num: number) => void;
  onSaveWeights: (weights: ScorecardWeights) => Promise<void>;
  onSaveFinalDecision: (
    verdict: VerdictValue,
    convictionMemo: string
  ) => Promise<void>;
  onForkPivot: (suggestion?: string) => Promise<void> | void;
  onAdaptSuggestion?: (suggestion: string) => void;
}

function verdictPillClass(v: VerdictValue | null) {
  if (v === "GO")
    return "border-emerald-300 bg-emerald-50 text-emerald-900";
  if (v === "PIVOT")
    return "border-amber-300 bg-amber-50 text-amber-900";
  if (v === "NO-GO") return "border-red-300 bg-red-50 text-red-900";
  return "border-slate-200 bg-slate-50 text-slate-600";
}

export function Pillar7Panel({
  concept,
  synthesis,
  onJumpToPillar,
  onSaveWeights,
  onSaveFinalDecision,
  onForkPivot,
  onAdaptSuggestion,
}: Pillar7PanelProps) {
  const { isMobile } = useDevice();
  const [weights, setWeights] = useState<ScorecardWeights>(
    concept.scorecardWeights
  );
  const [editingWeights, setEditingWeights] = useState(false);
  const [verdict, setVerdict] = useState<VerdictValue>(
    concept.founderVerdict ?? concept.scorecard.adjusted_verdict
  );
  const [memo, setMemo] = useState(concept.founderConvictionMemo ?? "");
  const [savingCall, setSavingCall] = useState(false);
  const [savedCall, setSavedCall] = useState(false);
  const [handoffOpen, setHandoffOpen] = useState(false);

  useEffect(() => {
    setWeights(concept.scorecardWeights);
    setVerdict(concept.founderVerdict ?? concept.scorecard.adjusted_verdict);
    setMemo(concept.founderConvictionMemo ?? "");
  }, [concept]);

  const sc = concept.scorecard;
  const stalePillars = concept.pillars.filter(
    (p) => p.pillarNumber <= 6 && p.isStale
  );

  async function handleSaveDecision() {
    setSavingCall(true);
    setSavedCall(false);
    try {
      await onSaveFinalDecision(verdict, memo);
      setSavedCall(true);
    } finally {
      setSavingCall(false);
    }
  }

  return (
    <div className="min-w-0 space-y-5">
      {/* Dual Readout: AI Evidence Baseline vs. Founder-Adjusted Score */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
          <div className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            AI Evidence Baseline
          </div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-3xl font-bold text-slate-900">
              {sc.total_scored_weight > 0 ? sc.ai_baseline_score : "—"}
              <span className="text-sm font-normal text-slate-400">/100</span>
            </div>
            <span
              className={`rounded-full border px-3 py-1 text-xs font-bold ${verdictPillClass(
                sc.total_scored_weight > 0 ? sc.ai_verdict : null
              )}`}
            >
              {sc.total_scored_weight > 0 ? sc.ai_verdict : "UNSCORED"}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Pure external evidence + unadjusted AI pillar scores &amp; raw fatal
            flags.
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-violet-200 bg-gradient-to-br from-violet-50/70 to-white p-4 shadow-2xs sm:p-5">
          <div className="text-xs font-semibold tracking-wide text-violet-800 uppercase">
            Founder-Adjusted Score
          </div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-3xl font-bold text-violet-950">
              {sc.total_scored_weight > 0 ? sc.adjusted_score : "—"}
              <span className="text-sm font-normal text-violet-400">/100</span>
            </div>
            <span
              className={`rounded-full border px-3 py-1 text-xs font-bold ${verdictPillClass(
                sc.total_scored_weight > 0 ? sc.adjusted_verdict : null
              )}`}
            >
              {sc.total_scored_weight > 0 ? sc.adjusted_verdict : "UNSCORED"}
            </span>
          </div>
          <p className="mt-2 text-xs text-violet-800">
            Reflects your pillar score overrides and mitigated/dismissed red
            flags ({sc.active_fatal_flags} active fatal flag
            {sc.active_fatal_flags === 1 ? "" : "s"}).
          </p>
        </div>
      </div>

      {/* Interactive Weighted Scorecard Table (Desktop) / Cards (Mobile) */}
      <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            Weighted Evaluation Scorecard (Pillars 1–6)
          </h3>
          <button
            type="button"
            onClick={() => setEditingWeights((v) => !v)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {editingWeights ? "Cancel Weights" : "Tune Weights"}
          </button>
        </div>

        {stalePillars.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>
                {stalePillars.length} pillar
                {stalePillars.length === 1 ? "" : "s"}
              </strong>{" "}
              evaluated under an earlier business model (Rev &lt;{" "}
              {concept.modelRevision}). Click a row below to re-evaluate or mark
              still valid.
            </span>
          </div>
        )}

        {isMobile ? (
          <div className="space-y-2.5">
            {sc.breakdown.map((row) => (
              <div
                key={row.pillar_number}
                className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onJumpToPillar(row.pillar_number)}
                      className="min-w-0 break-words text-left font-semibold text-slate-900 hover:text-blue-700 hover:underline"
                    >
                      P{row.pillar_number}: {row.title}
                    </button>
                    {row.is_stale && (
                      <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                        Prior Model
                      </span>
                    )}
                  </div>
                  {row.active_fatal_flags > 0 ? (
                    <span className="shrink-0 rounded bg-red-100 px-1.5 py-0.5 font-semibold text-red-800">
                      {row.active_fatal_flags} Fatal
                    </span>
                  ) : row.active_warning_flags > 0 ? (
                    <span className="shrink-0 rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">
                      {row.active_warning_flags} Warn
                    </span>
                  ) : row.mitigated_flags > 0 ? (
                    <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                      {row.mitigated_flags} Mitigated
                    </span>
                  ) : (
                    <span className="shrink-0 text-slate-400">Clear</span>
                  )}
                </div>

                {row.override_reason && (
                  <div className="mt-1 break-words text-[11px] text-violet-700">
                    Override: {row.override_reason}
                  </div>
                )}

                <div className="mt-2 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                  <div className="min-w-0 rounded border border-slate-200 bg-white px-2 py-1.5">
                    <div className="text-[10px] text-slate-500">Weight</div>
                    {editingWeights ? (
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={
                          weights[row.pillar_number as 1 | 2 | 3 | 4 | 5 | 6]
                        }
                        onChange={(e) =>
                          setWeights({
                            ...weights,
                            [row.pillar_number]: Math.max(
                              0,
                              Number(e.target.value) || 0
                            ),
                          })
                        }
                        className="mt-0.5 w-14 rounded border border-slate-300 px-1.5 py-0.5 text-center text-xs"
                      />
                    ) : (
                      <div className="font-semibold text-slate-800">
                        {row.weight}%
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 rounded border border-slate-200 bg-white px-2 py-1.5">
                    <div className="text-[10px] text-slate-500">AI Score</div>
                    <div className="font-semibold text-slate-700">
                      {row.ai_score ?? "—"}
                    </div>
                  </div>
                  <div className="min-w-0 rounded border border-violet-200 bg-violet-50/40 px-2 py-1.5">
                    <div className="text-[10px] text-violet-700">Override</div>
                    <div className="font-semibold text-violet-800">
                      {row.founder_score_override ?? "—"}
                    </div>
                  </div>
                  <div className="min-w-0 rounded border border-slate-300 bg-white px-2 py-1.5">
                    <div className="text-[10px] text-slate-500">Effective</div>
                    <div className="font-bold text-slate-950">
                      {row.effective_score ?? "—"}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="w-full max-w-full overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Pillar</th>
                  <th className="px-2 py-2 text-center font-medium">Weight</th>
                  <th className="px-2 py-2 text-center font-medium">AI</th>
                  <th className="px-2 py-2 text-center font-medium">
                    Override
                  </th>
                  <th className="px-2 py-2 text-center font-medium">
                    Effective
                  </th>
                  <th className="py-2 pl-2 text-right font-medium">Flags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sc.breakdown.map((row) => (
                  <tr key={row.pillar_number} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onJumpToPillar(row.pillar_number)}
                          className="font-medium text-slate-900 hover:text-blue-700 hover:underline"
                        >
                          P{row.pillar_number}: {row.title}
                        </button>
                        {row.is_stale && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                            Prior Model
                          </span>
                        )}
                      </div>
                      {row.override_reason && (
                        <div className="text-[11px] text-violet-700">
                          Override: {row.override_reason}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      {editingWeights ? (
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={
                            weights[row.pillar_number as 1 | 2 | 3 | 4 | 5 | 6]
                          }
                          onChange={(e) =>
                            setWeights({
                              ...weights,
                              [row.pillar_number]: Math.max(
                                0,
                                Number(e.target.value) || 0
                              ),
                            })
                          }
                          className="w-14 rounded border border-slate-300 px-1.5 py-0.5 text-center"
                        />
                      ) : (
                        `${row.weight}%`
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-center text-slate-600">
                      {row.ai_score ?? "—"}
                    </td>
                    <td className="px-2 py-2.5 text-center font-medium text-violet-700">
                      {row.founder_score_override ?? "—"}
                    </td>
                    <td className="px-2 py-2.5 text-center font-semibold text-slate-900">
                      {row.effective_score ?? "—"}
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      {row.active_fatal_flags > 0 ? (
                        <span className="rounded bg-red-100 px-1.5 py-0.5 font-semibold text-red-800">
                          {row.active_fatal_flags} Fatal
                        </span>
                      ) : row.active_warning_flags > 0 ? (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">
                          {row.active_warning_flags} Warn
                        </span>
                      ) : row.mitigated_flags > 0 ? (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                          {row.mitigated_flags} Mitigated
                        </span>
                      ) : (
                        <span className="text-slate-400">Clear</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {editingWeights && (
          <div className="mt-3 flex justify-end border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={async () => {
                await onSaveWeights(weights);
                setEditingWeights(false);
              }}
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              Normalize &amp; Save Weights
            </button>
          </div>
        )}
      </div>

      {/* 18-Month Failure Risk Audit */}
      {synthesis?.pre_mortem && synthesis.pre_mortem.length > 0 && (
        <div className="min-w-0 rounded-xl border border-red-200 bg-white p-4 break-words shadow-2xs sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <AlertOctagon className="h-4 w-4 shrink-0 text-red-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              18-Month Failure Risk Audit (&ldquo;How Could This Fail?&rdquo;)
            </h3>
          </div>
          <div className="space-y-3">
            {synthesis.pre_mortem.map((fm) => (
              <div
                key={fm.rank}
                className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 break-words font-semibold text-slate-900">
                    #{fm.rank} {fm.failure_mode}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {fm.from_founder_override && (
                      <span className="rounded bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-900">
                        Tests Founder Override / Assumption
                      </span>
                    )}
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        fm.likelihood === "high"
                          ? "bg-red-100 text-red-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {fm.likelihood} risk
                    </span>
                  </div>
                </div>
                <p className="mt-1.5 text-slate-700">
                  <strong>Fatal Assumption:</strong> {fm.trigger_assumption}
                </p>
                <p className="mt-1 text-slate-700">
                  <strong>Pre-Build Test:</strong> {fm.mitigation_experiment}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 14-Day Real-World Test Plan */}
      {synthesis?.smoke_test_plan && synthesis.smoke_test_plan.length > 0 && (
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 break-words shadow-2xs sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <CalendarCheck2 className="h-4 w-4 shrink-0 text-blue-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              14-Day Real-World Test Plan (Before Building)
            </h3>
          </div>
          <div className="space-y-2.5">
            {synthesis.smoke_test_plan.map((step, idx) => (
              <div
                key={idx}
                className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 text-xs"
              >
                <div className="font-semibold text-blue-900">
                  {step.day_range}
                </div>
                <p className="mt-1 text-slate-800">{step.action}</p>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="min-w-0 rounded bg-emerald-50 px-2.5 py-1.5 text-emerald-900">
                    <strong>Pass Metric:</strong> {step.success_metric}
                  </div>
                  <div className="min-w-0 rounded bg-red-50 px-2.5 py-1.5 text-red-900">
                    <strong>Kill Signal:</strong> {step.kill_signal}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pivot Suggestions */}
      {synthesis?.pivot_suggestions && synthesis.pivot_suggestions.length > 0 && (
        <div className="min-w-0 rounded-xl border border-amber-200 bg-amber-50/40 p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-amber-950">
            Alternative Directions Worth Testing
          </h3>
          <div className="mt-2.5 space-y-2">
            {synthesis.pivot_suggestions.map((piv, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white p-3 text-xs"
              >
                <p className="min-w-0 flex-1 break-words text-slate-800">{piv}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {onAdaptSuggestion && (
                    <button
                      type="button"
                      onClick={() => onAdaptSuggestion(piv)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-300 bg-blue-50 px-2.5 py-1 font-medium text-blue-900 hover:bg-blue-100"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Adapt In-Place
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onForkPivot(piv)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-100"
                  >
                    <GitBranch className="h-3.5 w-3.5" />
                    Fork Variant
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Founder Final Go / Pivot / No-Go Decision */}
      <div className="min-w-0 rounded-xl border-2 border-violet-300 bg-white p-4 shadow-xs sm:p-5">
        <h3 className="text-sm font-semibold text-slate-900">
          Your Final Founder Call &amp; Reasoning
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          The evidence informs the bet; you make the final Go / Pivot / No-Go
          call. Saving updates portfolio status and populates your Summary Memo.
        </p>

        <div className="mt-3 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
          {(["GO", "PIVOT", "NO-GO"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setVerdict(v)}
              className={`min-h-[42px] min-w-0 rounded-lg border px-2 py-2 text-xs font-bold transition sm:min-h-0 sm:px-4 ${
                verdict === v
                  ? verdictPillClass(v) + " ring-2 ring-offset-1"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {v}
            </button>
          ))}
        </div>

        <textarea
          rows={3}
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          placeholder="Write your 2–4 sentence conviction memo: Why are you greenlighting, pivoting, or killing this concept right now?"
          className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-violet-500 focus:outline-none"
        />

        <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
          <span className="text-xs text-emerald-700">
            {savedCall ? "Official founder decision saved." : ""}
          </span>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Link
              href={`/concepts/${concept.id}/memo`}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 sm:w-auto"
            >
              <FileText className="h-3.5 w-3.5" />
              Open Investor Memo
            </Link>
            <button
              type="button"
              disabled={savingCall}
              onClick={handleSaveDecision}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-violet-700 px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-violet-800 disabled:opacity-60 sm:min-h-0 sm:w-auto"
            >
              <Save className="h-3.5 w-3.5" />
              {savingCall ? "Saving..." : `Record Official ${verdict}`}
            </button>
          </div>
        </div>
      </div>

      {/* Downstream Niche-Directory-Builder Handoff */}
      {concept.businessArchetype === "marketplace_directory" && (
        <div className="min-w-0 rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 to-white p-4 shadow-2xs sm:p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-950">
                <Workflow className="h-4 w-4 shrink-0 text-emerald-700" />
                <span className="min-w-0 break-words">
                  Ready to Build? Export to Niche Directory Builder
                </span>
              </div>
              <p className="mt-0.5 break-words text-xs text-emerald-900/80">
                Package this concept&apos;s monetization stack, 1-region MVD
                scope, sweaty data schema, affiliate partners, and seed buyer
                queries into a ready-to-import{" "}
                <code className="break-words font-mono text-[11px]">
                  ConceptValidatorManifest
                </code>{" "}
                JSON.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHandoffOpen(true)}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-800 sm:min-h-0 sm:w-auto sm:shrink-0"
            >
              <Workflow className="h-3.5 w-3.5" />
              Export to Directory Builder
            </button>
          </div>

          <DirectoryHandoffModal
            isOpen={handoffOpen}
            onClose={() => setHandoffOpen(false)}
            conceptId={concept.id}
            conceptTitle={concept.title}
          />
        </div>
      )}
    </div>
  );
}
