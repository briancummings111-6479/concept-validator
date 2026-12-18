"use client";

import {
  AlertTriangle,
  ArrowRightLeft,
  BadgeDollarSign,
  TrendingUp,
} from "lucide-react";
import type {
  MonetizationChannelAssessment,
  MonetizationLikelihoodLevel,
  MonetizationLikelihoodSnapshot,
  MonetizationPlayMode,
} from "@/lib/types";

const PLAY_MODE_LABELS: Record<MonetizationPlayMode, string> = {
  game_1_traffic: "Game 1 — Traffic & Ads",
  game_2_leadgen: "Game 2 — Lead-Gen & Listings",
  digital_guide_led: "Digital-Guide-Led",
  hybrid: "Hybrid Stack",
  direct_product: "Direct Product",
};

interface MonetizationLikelihoodCardProps {
  snapshot: MonetizationLikelihoodSnapshot;
  onPivotToModel?: (selection: {
    channel?: MonetizationChannelAssessment;
    useRecommended?: boolean;
  }) => void;
}

const LEVEL_STYLES: Record<
  MonetizationLikelihoodLevel,
  { badgeCls: string; borderCls: string; label: string }
> = {
  high: {
    badgeCls: "border-emerald-300 bg-emerald-50 text-emerald-900",
    borderCls: "border-emerald-200",
    label: "High Likelihood",
  },
  medium: {
    badgeCls: "border-amber-300 bg-amber-50 text-amber-900",
    borderCls: "border-amber-200",
    label: "Moderate Likelihood",
  },
  low: {
    badgeCls: "border-red-300 bg-red-50 text-red-900",
    borderCls: "border-red-200",
    label: "Low Likelihood",
  },
};

export function MonetizationLikelihoodCard({
  snapshot,
  onPivotToModel,
}: MonetizationLikelihoodCardProps) {
  const overallStyle =
    LEVEL_STYLES[snapshot.overall_likelihood] ?? LEVEL_STYLES.medium;
  const channels = snapshot.channels ?? [];

  return (
    <div
      className={`min-w-0 space-y-4 rounded-xl border bg-white p-4 shadow-2xs sm:p-5 ${overallStyle.borderCls}`}
    >
      {/* Header & Overall Likelihood */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
            <BadgeDollarSign className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
            Monetization Likelihood Advisory
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span
              className={`max-w-full break-words rounded-full border px-2.5 py-0.5 text-xs font-bold ${overallStyle.badgeCls}`}
            >
              {snapshot.overall_label}
            </span>
            {snapshot.monetization_play && (
              <span className="max-w-full break-words rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-900">
                {PLAY_MODE_LABELS[snapshot.monetization_play] ??
                  snapshot.monetization_play}
              </span>
            )}
          </div>
        </div>

        <div
          className={`min-w-0 max-w-full rounded-lg border px-3 py-1.5 text-xs break-words ${
            snapshot.recommends_model_shift
              ? "border-emerald-300 bg-emerald-50/70"
              : "border-slate-200 bg-slate-50"
          }`}
        >
          <div className="flex items-center gap-1 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
            <TrendingUp className="h-3 w-3 shrink-0 text-blue-700" />
            Recommended Primary Model
          </div>
          <div className="mt-0.5 font-semibold text-slate-900">
            {snapshot.recommended_primary_model}
          </div>
          {onPivotToModel && (
            <button
              type="button"
              onClick={() => onPivotToModel({ useRecommended: true })}
              className={`mt-1.5 inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                snapshot.recommends_model_shift
                  ? "bg-emerald-700 text-white hover:bg-emerald-800"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <ArrowRightLeft className="h-3 w-3 shrink-0" />
              {snapshot.recommends_model_shift
                ? "Shift Concept to Recommended Model"
                : "Adopt This Model"}
            </button>
          )}
        </div>
      </div>

      {/* Plain-English Summary */}
      <p className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed break-words text-slate-700">
        {snapshot.summary}
      </p>

      {/* Channel-by-Channel Breakdown */}
      {channels.length > 0 && (
        <div className="min-w-0">
          <div className="mb-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
            Revenue Stream Breakdown ({channels.length})
          </div>
          <div
            className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
              channels.length === 3 ? "lg:grid-cols-3" : ""
            }`}
          >
            {channels.map((ch, idx) => {
              const st = LEVEL_STYLES[ch.likelihood] ?? LEVEL_STYLES.medium;
              return (
                <div
                  key={`${ch.channel}-${idx}`}
                  className="flex min-w-0 flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 text-xs break-words"
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-1.5">
                      <span className="min-w-0 break-words font-bold text-slate-900">
                        {ch.label}
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.badgeCls}`}
                      >
                        {st.label}
                      </span>
                    </div>

                    <div className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800">
                      Est. Monthly: {ch.estimated_monthly_potential}
                    </div>

                    <p className="leading-relaxed text-slate-700">
                      {ch.rationale}
                    </p>
                  </div>

                  <div className="mt-2.5 space-y-2 border-t border-slate-200/80 pt-2">
                    <div className="flex items-start gap-1.5 text-[11px] text-amber-900">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                      <span className="min-w-0 break-words">
                        <strong>Watch:</strong> {ch.key_blocker}
                      </span>
                    </div>
                    {onPivotToModel && (
                      <button
                        type="button"
                        onClick={() => onPivotToModel({ channel: ch })}
                        className="inline-flex min-h-[34px] w-full items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-900 sm:min-h-0"
                      >
                        <ArrowRightLeft className="h-3 w-3 shrink-0" />
                        Shift to This Model
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
