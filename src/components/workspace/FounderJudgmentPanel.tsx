"use client";

import { useState, useEffect } from "react";
import { ArrowRight, CheckCircle2, RotateCcw, Save, Scale } from "lucide-react";
import type { FounderConviction } from "@/lib/types";

interface FounderJudgmentPanelProps {
  pillarNumber: number;
  aiScore: number | null;
  aiRationale: string | null;
  initialTakeaway: string;
  initialConviction: FounderConviction;
  initialOverride: number | null;
  initialOverrideReason: string;
  status: string;
  isStale?: boolean;
  onSaveJudgment: (payload: {
    operatorTakeawayMd: string;
    founderConviction: FounderConviction;
    founderScoreOverride: number | null;
    overrideReason: string | null;
    status?: "draft" | "reviewed";
  }) => Promise<void>;
  onGoNext: () => void;
}

export function FounderJudgmentPanel({
  pillarNumber,
  aiScore,
  aiRationale,
  initialTakeaway,
  initialConviction,
  initialOverride,
  initialOverrideReason,
  status,
  isStale = false,
  onSaveJudgment,
  onGoNext,
}: FounderJudgmentPanelProps) {
  const [takeaway, setTakeaway] = useState(initialTakeaway);
  const [conviction, setConviction] =
    useState<FounderConviction>(initialConviction);
  const [overrideEnabled, setOverrideEnabled] = useState(
    initialOverride !== null
  );
  const [overrideScore, setOverrideScore] = useState<number>(
    initialOverride ?? aiScore ?? 70
  );
  const [overrideReason, setOverrideReason] = useState(initialOverrideReason);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setTakeaway(initialTakeaway);
    setConviction(initialConviction);
    setOverrideEnabled(initialOverride !== null);
    setOverrideScore(initialOverride ?? aiScore ?? 70);
    setOverrideReason(initialOverrideReason);
    setSavedNotice(false);
  }, [
    pillarNumber,
    initialTakeaway,
    initialConviction,
    initialOverride,
    initialOverrideReason,
    aiScore,
  ]);

  async function save(markReviewed: boolean) {
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveJudgment({
        operatorTakeawayMd: takeaway,
        founderConviction: conviction,
        founderScoreOverride: overrideEnabled ? overrideScore : null,
        overrideReason: overrideEnabled ? overrideReason.trim() || null : null,
        status: markReviewed ? "reviewed" : undefined,
      });
      setSavedNotice(true);
      if (markReviewed) {
        onGoNext();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-w-0 rounded-xl border border-violet-200 bg-gradient-to-br from-violet-50/70 to-white p-4 shadow-2xs sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Scale className="h-4 w-4 shrink-0 text-violet-700" />
          <h3 className="text-sm font-semibold text-violet-950">
            Founder Judgment &amp; Pillar {pillarNumber} Call
          </h3>
          {status === "reviewed" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
              <CheckCircle2 className="h-3 w-3" />
              Reviewed
            </span>
          )}
        </div>
        <span className="min-w-0 break-words text-[11px] text-violet-700">
          Carries forward into later pillars &amp; the Pillar 7 Failure Audit
        </span>
      </div>

      {/* Conviction Pulse */}
      <div className="mb-4">
        <div className="mb-1.5 text-xs font-medium text-slate-700">
          Your Gut Pulse on Pillar {pillarNumber}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          {(
            [
              {
                val: "high",
                label: "High Conviction",
                active:
                  "border-emerald-500 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200",
              },
              {
                val: "uncertain",
                label: "Uncertain — Needs Test",
                active:
                  "border-amber-500 bg-amber-50 text-amber-900 ring-1 ring-amber-200",
              },
              {
                val: "red_flag",
                label: "Serious Concern",
                active:
                  "border-red-500 bg-red-50 text-red-900 ring-1 ring-red-200",
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.val}
              type="button"
              onClick={() =>
                setConviction(conviction === opt.val ? null : opt.val)
              }
              className={`min-h-[40px] rounded-lg border px-3 py-2 text-xs font-medium transition sm:min-h-0 sm:py-1.5 ${
                conviction === opt.val
                  ? opt.active
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Editable Founder Takeaway */}
      <div className="mb-4">
        <label className="mb-1 block text-xs font-medium text-slate-700">
          Your Takeaway / Decision Notes (Shown in Investor Memo)
        </label>
        <textarea
          rows={3}
          value={takeaway}
          onChange={(e) => setTakeaway(e.target.value)}
          placeholder="Record your candid takeaway—where you agree with the evidence, where your domain judgment differs, or what assumption must be tested next..."
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-violet-500 focus:outline-none"
        />
      </div>

      {/* AI Evidence Score vs. Founder Score Override */}
      <div className="mb-4 min-w-0 rounded-lg border border-slate-200 bg-white p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 break-words">
            <div className="text-xs font-semibold text-slate-800">
              AI Evidence Score:{" "}
              <span className="text-base text-slate-950">
                {aiScore !== null ? `${aiScore}/100` : "Not run yet"}
              </span>
            </div>
            {aiRationale && (
              <p className="mt-0.5 break-words text-xs text-slate-500">
                {aiRationale}
              </p>
            )}
          </div>

          <label className="flex min-w-0 cursor-pointer items-center gap-2 text-xs font-medium text-violet-900">
            <input
              type="checkbox"
              checked={overrideEnabled}
              onChange={(e) => {
                setOverrideEnabled(e.target.checked);
                if (e.target.checked && aiScore !== null && initialOverride === null) {
                  setOverrideScore(aiScore);
                }
              }}
              className="h-4 w-4 shrink-0 rounded border-violet-300 text-violet-700"
            />
            <span className="min-w-0 break-words">
              Override with Founder Judgment Score
            </span>
          </label>
        </div>

        {overrideEnabled && (
          <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
            {isStale && initialOverride !== null && (
              <div className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-950">
                This score override was recorded under an earlier business model.
                Review or reset it after re-evaluating this pillar.
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="range"
                min={0}
                max={100}
                value={overrideScore}
                onChange={(e) => setOverrideScore(Number(e.target.value))}
                className="min-w-[140px] flex-1 accent-violet-700"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={overrideScore}
                onChange={(e) =>
                  setOverrideScore(
                    Math.max(0, Math.min(100, Number(e.target.value) || 0))
                  )
                }
                className="w-16 shrink-0 rounded-md border border-violet-300 px-2 py-1 text-center text-sm font-semibold text-violet-950"
              />
              {aiScore !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setOverrideEnabled(false);
                    setOverrideReason("");
                  }}
                  className="inline-flex shrink-0 items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
                  title="Revert to AI score"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}
            </div>
            <input
              type="text"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Required rationale: Why does your founder judgment score this higher or lower than external evidence?"
              className="w-full min-w-0 rounded-md border border-violet-200 px-3 py-1.5 text-xs text-slate-800"
            />
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <span className="text-xs text-emerald-700">
          {savedNotice ? "Founder judgment saved." : ""}
        </span>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <button
            type="button"
            disabled={saving}
            onClick={() => save(false)}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:min-h-0 sm:w-auto"
          >
            <Save className="h-3.5 w-3.5" />
            Save Notes
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => save(true)}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-violet-700 px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-violet-800 disabled:opacity-60 sm:min-h-0 sm:w-auto"
          >
            Approve &amp; Next Pillar
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
