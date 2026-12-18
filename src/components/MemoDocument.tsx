import {
  AlertOctagon,
  AlertTriangle,
  CalendarCheck2,
  ExternalLink,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import type { HydratedConcept } from "@/lib/concepts";
import { getDesignationMeta } from "@/lib/designations";
import { formatConceptGoalsForDisplay } from "@/lib/model-adaptation";
import { ARCHETYPE_LABELS, PILLAR_TITLES } from "@/lib/pillars/definitions";
import type {
  MonetizationPlayMode,
  Pillar7Synthesis,
  VerdictValue,
} from "@/lib/types";

const PLAY_MODE_LABELS: Record<MonetizationPlayMode, string> = {
  game_1_traffic: "Game 1 — Traffic & Ads",
  game_2_leadgen: "Game 2 — Lead-Gen & Listings",
  digital_guide_led: "Digital-Guide-Led",
  hybrid: "Hybrid Stack",
  direct_product: "Direct Product",
};

interface MemoDocumentProps {
  concept: HydratedConcept;
  isPublicShare?: boolean;
}

function verdictBadgeClass(v: VerdictValue | null) {
  if (v === "GO")
    return "border-emerald-300 bg-emerald-50 text-emerald-900";
  if (v === "PIVOT")
    return "border-amber-300 bg-amber-50 text-amber-900";
  if (v === "NO-GO") return "border-red-300 bg-red-50 text-red-900";
  return "border-slate-200 bg-slate-50 text-slate-600";
}

export function MemoDocument({
  concept,
  isPublicShare = false,
}: MemoDocumentProps) {
  const sc = concept.scorecard;
  const dateStr = new Date(concept.updatedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <article className="mx-auto w-full min-w-0 max-w-4xl rounded-xl border border-slate-200 bg-white p-4 break-words shadow-xs sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
      {/* Executive Header */}
      <header className="min-w-0 border-b-2 border-slate-900 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">
          <span>
            Concept Validator ·{" "}
            {isPublicShare ? "Shared Read-Only Memo" : "Investment Memo"}
          </span>
          <span>Updated {dateStr}</span>
        </div>
        <h1 className="mt-2 break-words text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
          {concept.title}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="max-w-full break-words rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-800">
            {ARCHETYPE_LABELS[concept.businessArchetype]}
          </span>
          {concept.modelRevision > 1 && (
            <span className="rounded bg-blue-100 px-2 py-0.5 font-semibold text-blue-900">
              Rev {concept.modelRevision}
            </span>
          )}
          {concept.founderVerdict && (
            <span
              className={`max-w-full break-words rounded-full border px-2.5 py-0.5 font-bold ${verdictBadgeClass(
                concept.founderVerdict
              )}`}
            >
              Official Founder Call: {concept.founderVerdict}
            </span>
          )}
          {(() => {
            const meta = getDesignationMeta(concept.founderDesignation);
            if (!meta) return null;
            return (
              <span
                className={`max-w-full break-words rounded-full border px-2.5 py-0.5 font-semibold ${meta.badgeClass}`}
              >
                Designation: {meta.label}
              </span>
            );
          })()}
        </div>
      </header>

      {/* Dual Score Readout */}
      <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
          <div className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
            AI Evidence Baseline
          </div>
          <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {sc.total_scored_weight > 0 ? `${sc.ai_baseline_score}/100` : "—"}
            </span>
            {sc.total_scored_weight > 0 && (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${verdictBadgeClass(
                  sc.ai_verdict
                )}`}
              >
                {sc.ai_verdict}
              </span>
            )}
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-violet-200 bg-violet-50/50 p-4">
          <div className="text-[11px] font-semibold tracking-wide text-violet-800 uppercase">
            Founder-Adjusted Score
          </div>
          <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-violet-950">
              {sc.total_scored_weight > 0 ? `${sc.adjusted_score}/100` : "—"}
            </span>
            {sc.total_scored_weight > 0 && (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${verdictBadgeClass(
                  sc.adjusted_verdict
                )}`}
              >
                {sc.adjusted_verdict}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Founder Conviction Memo */}
      {concept.founderConvictionMemo && (
        <section className="mt-6 min-w-0 rounded-lg border-l-4 border-violet-600 bg-violet-50/40 p-4">
          <h2 className="text-xs font-bold tracking-wide text-violet-950 uppercase">
            Founder Conviction Memo
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-slate-800 [overflow-wrap:anywhere]">
            {concept.founderConvictionMemo}
          </p>
        </section>
      )}

      {/* Step 0 Concept Brief */}
      <section className="mt-8 min-w-0">
        <h2 className="border-b border-slate-200 pb-1.5 text-base font-bold text-slate-900">
          Step 0: Concept Brief
        </h2>
        {concept.brief ? (
          <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div className="min-w-0 rounded-lg bg-slate-50 p-3">
              <dt className="text-xs font-semibold text-slate-500">
                Target Customer
              </dt>
              <dd className="mt-0.5 break-words text-slate-800 [overflow-wrap:anywhere]">
                {concept.brief.target_customer}
              </dd>
            </div>
            <div className="min-w-0 rounded-lg bg-slate-50 p-3">
              <dt className="text-xs font-semibold text-slate-500">
                Monetization Model
              </dt>
              <dd className="mt-0.5 break-words text-slate-800 [overflow-wrap:anywhere]">
                {concept.brief.monetization_model}
              </dd>
            </div>
            <div className="min-w-0 rounded-lg bg-slate-50 p-3 sm:col-span-2">
              <dt className="text-xs font-semibold text-slate-500">
                Core Problem Hypothesis
              </dt>
              <dd className="mt-0.5 break-words text-slate-800 [overflow-wrap:anywhere]">
                {concept.brief.core_problem_hypothesis}
              </dd>
            </div>
            <div className="min-w-0 rounded-lg bg-slate-50 p-3">
              <dt className="text-xs font-semibold text-slate-500">
                Delivery Mechanism
              </dt>
              <dd className="mt-0.5 break-words text-slate-800 [overflow-wrap:anywhere]">
                {concept.brief.delivery_mechanism}
              </dd>
            </div>
            <div className="min-w-0 rounded-lg bg-slate-50 p-3">
              <dt className="text-xs font-semibold text-slate-500">
                Founder Background
              </dt>
              <dd className="mt-0.5 break-words text-slate-800 [overflow-wrap:anywhere]">
                {concept.brief.founder_background}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-2 text-sm text-slate-500">
            Concept Brief not yet completed.
          </p>
        )}

        {(() => {
          const goalItems = formatConceptGoalsForDisplay(concept.goals);
          if (goalItems.length === 0) return null;
          return (
            <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50/40 p-3 text-xs">
              <div className="mb-1.5 font-bold tracking-wide text-blue-950 uppercase">
                Concept Goals &amp; Flexibility Overrides
              </div>
              <ul className="space-y-1 text-slate-800">
                {goalItems.map((item) => (
                  <li key={item.label} className="break-words [overflow-wrap:anywhere]">
                    <strong>{item.label}:</strong> {item.value}
                  </li>
                ))}
              </ul>
            </div>
          );
        })()}
      </section>

      {/* Business Model Evolution (Pivot History) */}
      {concept.pivotHistory.length > 0 && (
        <section className="mt-6 min-w-0 print-break-inside-avoid">
          <h2 className="border-b border-slate-200 pb-1.5 text-base font-bold text-slate-900">
            Business Model Evolution
          </h2>
          <div className="mt-3 space-y-2 text-xs">
            {concept.pivotHistory.map((entry) => (
              <div
                key={entry.id}
                className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3 break-words"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    Rev {entry.revision}
                    {entry.trigger_pillar
                      ? ` · Triggered from Pillar ${entry.trigger_pillar}`
                      : ""}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {new Date(entry.created_at).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                </div>
                <p className="mt-1 text-slate-800 [overflow-wrap:anywhere]">
                  <strong>Reason:</strong> {entry.reason}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600 [overflow-wrap:anywhere]">
                  {entry.changes_summary}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Weighted Scorecard Summary */}
      <section className="mt-8 min-w-0 print-break-inside-avoid">
        <h2 className="border-b border-slate-200 pb-1.5 text-base font-bold text-slate-900">
          Weighted Evaluation Scorecard
        </h2>

        {/* Mobile Stacked Cards */}
        <div className="mt-3 space-y-2 sm:hidden print:hidden">
          {sc.breakdown.map((row) => (
            <div
              key={row.pillar_number}
              className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 break-words font-semibold text-slate-900">
                  P{row.pillar_number}: {row.title}
                  {row.is_stale && (
                    <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                      Prior Model
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-[11px] font-medium text-slate-600">
                  {row.active_fatal_flags > 0
                    ? `${row.active_fatal_flags} Fatal`
                    : row.active_warning_flags > 0
                      ? `${row.active_warning_flags} Warn`
                      : row.mitigated_flags > 0
                        ? `${row.mitigated_flags} Mitigated`
                        : "Clear"}
                </span>
              </div>
              {row.override_reason && (
                <div className="mt-0.5 break-words text-[11px] text-violet-700">
                  Override: {row.override_reason}
                </div>
              )}
              <div className="mt-2 grid grid-cols-2 gap-2 text-center text-[11px]">
                <div className="min-w-0 rounded bg-white px-2 py-1.5 ring-1 ring-slate-200">
                  <div className="text-[10px] text-slate-500">Weight</div>
                  <div className="font-medium">{row.weight}%</div>
                </div>
                <div className="min-w-0 rounded bg-white px-2 py-1.5 ring-1 ring-slate-200">
                  <div className="text-[10px] text-slate-500">AI Score</div>
                  <div className="font-medium">{row.ai_score ?? "—"}</div>
                </div>
                <div className="min-w-0 rounded bg-violet-50/50 px-2 py-1.5 ring-1 ring-violet-200">
                  <div className="text-[10px] text-violet-700">Override</div>
                  <div className="font-medium text-violet-800">
                    {row.founder_score_override ?? "—"}
                  </div>
                </div>
                <div className="min-w-0 rounded bg-white px-2 py-1.5 ring-1 ring-slate-300">
                  <div className="text-[10px] text-slate-500">Effective</div>
                  <div className="font-bold text-slate-900">
                    {row.effective_score ?? "—"}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 hidden w-full max-w-full overflow-x-auto sm:block print:block">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-semibold">Pillar</th>
                <th className="px-2 py-2 text-center font-semibold">Weight</th>
                <th className="px-2 py-2 text-center font-semibold">
                  AI Score
                </th>
                <th className="px-2 py-2 text-center font-semibold">
                  Override
                </th>
                <th className="px-2 py-2 text-center font-semibold">
                  Effective
                </th>
                <th className="py-2 pl-2 text-right font-semibold">Flags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sc.breakdown.map((row) => (
                <tr key={row.pillar_number}>
                  <td className="py-2 pr-3 font-medium text-slate-900">
                    P{row.pillar_number}: {row.title}
                    {row.is_stale && (
                      <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                        Prior Model
                      </span>
                    )}
                    {row.override_reason && (
                      <div className="text-[11px] font-normal text-violet-700">
                        Override reason: {row.override_reason}
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-2 text-center text-slate-600">
                    {row.weight}%
                  </td>
                  <td className="px-2 py-2 text-center text-slate-600">
                    {row.ai_score ?? "—"}
                  </td>
                  <td className="px-2 py-2 text-center font-medium text-violet-700">
                    {row.founder_score_override ?? "—"}
                  </td>
                  <td className="px-2 py-2 text-center font-bold text-slate-900">
                    {row.effective_score ?? "—"}
                  </td>
                  <td className="py-2 pl-2 text-right">
                    {row.active_fatal_flags > 0
                      ? `${row.active_fatal_flags} Fatal`
                      : row.active_warning_flags > 0
                        ? `${row.active_warning_flags} Warn`
                        : row.mitigated_flags > 0
                          ? `${row.mitigated_flags} Mitigated`
                          : "Clear"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pillars 1-7 Narrative & Evidence */}
      <div className="mt-10 space-y-8">
        {concept.pillars.map((p) => {
          const hasContent =
            Boolean(p.synthesis) ||
            Boolean(p.operatorTakeawayMd) ||
            p.evidence.length > 0 ||
            p.redFlags.length > 0;
          if (!hasContent) return null;

          const p7 = p.pillarNumber === 7 ? (p.synthesis as Pillar7Synthesis | null) : null;
          const fieldNotes = p.evidence.filter(
            (e) => e.source_type === "founder_field_note"
          );
          const externalItems = p.evidence
            .filter((e) => e.source_type !== "founder_field_note")
            .slice(0, 8);

          return (
            <section
              key={p.pillarNumber}
              className="min-w-0 border-t border-slate-200 pt-6"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="min-w-0 break-words text-lg font-bold text-slate-900">
                  Pillar {p.pillarNumber}: {PILLAR_TITLES[p.pillarNumber]}
                </h2>
                {p.pillarNumber <= 6 && (
                  <div className="text-xs text-slate-600">
                    AI: <strong>{p.aiScore ?? "—"}/100</strong>
                    {p.founderScoreOverride !== null && (
                      <span className="ml-2 font-semibold text-violet-800">
                        · Founder Override: {p.founderScoreOverride}/100
                      </span>
                    )}
                  </div>
                )}
              </div>

              {p.founderContextInput && (
                <p className="mt-2 rounded-md bg-violet-50/50 px-3 py-2 text-xs break-words text-violet-950 [overflow-wrap:anywhere]">
                  <strong>Founder Pre-Run Hypothesis:</strong>{" "}
                  {p.founderContextInput}
                </p>
              )}

              {p.operatorTakeawayMd && (
                <div className="mt-3 rounded-lg border border-violet-200 bg-violet-50/40 p-3.5 text-sm text-slate-800">
                  <div className="mb-1 text-xs font-bold text-violet-900 uppercase">
                    Founder Takeaway
                  </div>
                  <p className="break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {p.operatorTakeawayMd}
                  </p>
                </div>
              )}

              {p.synthesis && (
                <div className="mt-3 min-w-0 space-y-3">
                  <h3 className="text-sm font-bold break-words text-slate-900">
                    {p.synthesis.headline}
                  </h3>
                  <p className="text-sm leading-relaxed break-words text-slate-700 [overflow-wrap:anywhere]">
                    {p.synthesis.summary}
                  </p>

                  {p.pillarNumber === 4 &&
                    p.synthesis.market_service_snapshot && (
                      <div className="min-w-0 rounded-lg border border-blue-200 bg-blue-50/40 p-3.5 text-xs break-words print-break-inside-avoid">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 uppercase">
                            Market Service Diagnosis:
                          </span>
                          <span className="rounded-full border border-blue-300 bg-white px-2 py-0.5 font-semibold text-blue-900">
                            {
                              p.synthesis.market_service_snapshot
                                .service_balance_label
                            }
                          </span>
                          <span className="text-slate-600 capitalize">
                            · Crowding:{" "}
                            {p.synthesis.market_service_snapshot.crowding_level}
                          </span>
                        </div>
                        <p className="mt-1.5 leading-relaxed text-slate-700">
                          {
                            p.synthesis.market_service_snapshot
                              .diagnosis_summary
                          }
                        </p>
                        <p className="mt-1 leading-relaxed text-slate-700">
                          <strong>Google AI / AI Recommendations:</strong>{" "}
                          {
                            p.synthesis.market_service_snapshot
                              .ai_answer_summary
                          }
                        </p>
                        {p.synthesis.market_service_snapshot.queries_tested
                          ?.length > 0 && (
                          <ul className="mt-2 space-y-0.5 text-[11px] text-slate-700">
                            {p.synthesis.market_service_snapshot.queries_tested.map(
                              (q, qIdx) => (
                                <li key={qIdx}>
                                  • &ldquo;{q.query}&rdquo; — {q.paid_ad_count}{" "}
                                  ads · AI Overview:{" "}
                                  {q.has_ai_overview ? "Yes" : "No"}
                                  {typeof q.has_local_pack === "boolean"
                                    ? ` · Maps Pack: ${q.has_local_pack ? "Yes" : "No"}`
                                    : ""}
                                  {typeof q.low_dr_count === "number"
                                    ? ` · Low-DR ≤25: ${q.low_dr_count}`
                                    : ""}
                                  {typeof q.strong_low_dr_count === "number"
                                    ? ` · DR ≤15 Top 5: ${q.strong_low_dr_count}`
                                    : ""}
                                  {typeof q.list_directory_count === "number"
                                    ? ` · Dir/List: ${q.list_directory_count}/10`
                                    : ""}{" "}
                                  · {q.forum_count} forums (
                                  {q.dominant_result_type})
                                </li>
                              )
                            )}
                          </ul>
                        )}
                        {p.synthesis.market_service_snapshot
                          .non_aggregator_advertisers &&
                          p.synthesis.market_service_snapshot
                            .non_aggregator_advertisers.length > 0 && (
                            <p className="mt-1.5 text-[11px] text-slate-700">
                              <strong>Direct Google Ads Prospects:</strong>{" "}
                              {p.synthesis.market_service_snapshot.non_aggregator_advertisers.join(
                                ", "
                              )}
                            </p>
                          )}
                      </div>
                    )}

                  {p.pillarNumber === 5 &&
                    p.synthesis.monetization_likelihood && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3.5 text-xs print-break-inside-avoid">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 uppercase">
                            Monetization Likelihood:
                          </span>
                          <span className="rounded-full border border-emerald-300 bg-white px-2 py-0.5 font-semibold text-emerald-900">
                            {p.synthesis.monetization_likelihood.overall_label}
                          </span>
                          {p.synthesis.monetization_likelihood
                            .monetization_play && (
                            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-900">
                              {PLAY_MODE_LABELS[
                                p.synthesis.monetization_likelihood
                                  .monetization_play
                              ] ??
                                p.synthesis.monetization_likelihood
                                  .monetization_play}
                            </span>
                          )}
                          <span className="text-slate-600">
                            · Lead Model:{" "}
                            <strong>
                              {
                                p.synthesis.monetization_likelihood
                                  .recommended_primary_model
                              }
                            </strong>
                          </span>
                        </div>
                        <p className="mt-1.5 leading-relaxed text-slate-700">
                          {p.synthesis.monetization_likelihood.summary}
                        </p>
                        {p.synthesis.monetization_likelihood.channels?.length >
                          0 && (
                          <ul className="mt-2 space-y-1 text-[11px] text-slate-700">
                            {p.synthesis.monetization_likelihood.channels.map(
                              (ch, chIdx) => (
                                <li key={chIdx}>
                                  • <strong>{ch.label}</strong> (
                                  {ch.likelihood.toUpperCase()} ·{" "}
                                  {ch.estimated_monthly_potential}):{" "}
                                  {ch.rationale}{" "}
                                  <span className="text-amber-900">
                                    [Watch: {ch.key_blocker}]
                                  </span>
                                </li>
                              )
                            )}
                          </ul>
                        )}
                      </div>
                    )}

                  {p.synthesis.key_findings?.map((sec, idx) => (
                    <div key={idx} className="min-w-0 pl-1">
                      <h4 className="text-xs font-bold text-slate-800">
                        {sec.heading}
                      </h4>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed break-words text-slate-700 [overflow-wrap:anywhere]">
                        {(sec.bullets ?? []).map((b, bIdx) => (
                          <li key={bIdx}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

              {/* Pillar 7 Failure Audit & 14-Day Real-World Test Plan */}
              {p7?.pre_mortem && p7.pre_mortem.length > 0 && (
                <div className="mt-4 min-w-0 space-y-2 print-break-inside-avoid">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold text-red-900 uppercase">
                    <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
                    18-Month Failure Risk Audit (&ldquo;How Could This Fail?&rdquo;)
                  </h3>
                  {p7.pre_mortem.map((fm) => (
                    <div
                      key={fm.rank}
                      className="min-w-0 rounded-lg border border-red-200 bg-red-50/30 p-3 text-xs break-words"
                    >
                      <div className="font-semibold text-slate-900">
                        #{fm.rank} {fm.failure_mode} ({fm.likelihood.toUpperCase()})
                        {fm.from_founder_override && (
                          <span className="ml-2 rounded bg-violet-100 px-1.5 py-0.5 text-[10px] text-violet-900">
                            Tests Founder Override
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-slate-700">
                        <strong>Assumption:</strong> {fm.trigger_assumption}
                      </p>
                      <p className="mt-0.5 text-slate-700">
                        <strong>Test:</strong> {fm.mitigation_experiment}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {p7?.smoke_test_plan && p7.smoke_test_plan.length > 0 && (
                <div className="mt-4 min-w-0 space-y-2 print-break-inside-avoid">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold text-blue-900 uppercase">
                    <CalendarCheck2 className="h-3.5 w-3.5 shrink-0" />
                    14-Day Real-World Test Plan (Before Building)
                  </h3>
                  {p7.smoke_test_plan.map((step, idx) => (
                    <div
                      key={idx}
                      className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs break-words"
                    >
                      <div className="font-semibold text-blue-900">
                        {step.day_range}: {step.action}
                      </div>
                      <div className="mt-1 text-slate-700">
                        <strong>Pass:</strong> {step.success_metric} ·{" "}
                        <strong>Kill Signal:</strong> {step.kill_signal}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Red Flags */}
              {p.redFlags.length > 0 && (
                <div className="mt-4 min-w-0 space-y-1.5">
                  <h4 className="text-xs font-bold text-slate-700 uppercase">
                    Red Flags &amp; Founder Dispositions
                  </h4>
                  {p.redFlags.map((rf) => (
                    <div
                      key={rf.id}
                      className="flex min-w-0 items-start gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    >
                      {rf.severity === "fatal" ? (
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                      )}
                      <div className="min-w-0 break-words [overflow-wrap:anywhere]">
                        <span className="font-semibold text-slate-900">
                          [{rf.severity.toUpperCase()} ·{" "}
                          {rf.disposition.toUpperCase()}] {rf.title}:
                        </span>{" "}
                        <span className="text-slate-700">{rf.detail}</span>
                        {rf.founder_note && (
                          <div className="mt-0.5 text-violet-900">
                            <strong>Founder Note:</strong> {rf.founder_note}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Founder Field Notes */}
              {fieldNotes.length > 0 && (
                <div className="mt-4 min-w-0 space-y-1.5">
                  <h4 className="flex items-center gap-1 text-xs font-bold text-violet-900 uppercase">
                    <UserCheck className="h-3.5 w-3.5 shrink-0" />
                    Founder Field Notes
                  </h4>
                  <ul className="space-y-1 text-xs text-slate-800">
                    {fieldNotes.map((note) => (
                      <li
                        key={note.id}
                        className="min-w-0 rounded-md border border-violet-200 bg-violet-50/40 px-3 py-2 break-words [overflow-wrap:anywhere]"
                      >
                        <span className="font-medium">{note.source_label}:</span>{" "}
                        {note.quote_or_fact}
                        {note.source_url && (
                          <a
                            href={note.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="ml-1.5 inline-flex items-center gap-0.5 text-blue-700 hover:underline"
                          >
                            Link
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Supporting External Citations */}
              {externalItems.length > 0 && (
                <div className="mt-4 min-w-0">
                  <h4 className="text-xs font-bold text-slate-600 uppercase">
                    Supporting External Sources ({externalItems.length})
                  </h4>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                    {externalItems.map((item) => (
                      <li key={item.id} className="leading-snug break-words [overflow-wrap:anywhere]">
                        • {item.quote_or_fact}{" "}
                        {item.source_url ? (
                          <a
                            href={item.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex max-w-full items-center gap-0.5 font-medium break-words text-blue-700 hover:underline"
                          >
                            [{item.source_label}]
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-slate-500">
                            [{item.source_label}]
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </article>
  );
}
