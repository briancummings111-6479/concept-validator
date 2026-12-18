import {
  DEFAULT_SCORECARD_WEIGHTS,
  type ComputedScorecard,
  type RedFlagItem,
  type ScorecardBreakdown,
  type ScorecardWeights,
  type VerdictValue,
} from "./types";
import { PILLAR_TITLES } from "./pillars/definitions";

export interface PillarScoreInput {
  pillarNumber: number;
  aiScore: number | null;
  founderScoreOverride: number | null;
  overrideReason: string | null;
  redFlags: RedFlagItem[];
  isStale?: boolean;
}

export function normalizeWeights(
  weights?: Partial<ScorecardWeights> | null
): ScorecardWeights {
  const merged: ScorecardWeights = {
    1: Number(weights?.[1] ?? DEFAULT_SCORECARD_WEIGHTS[1]),
    2: Number(weights?.[2] ?? DEFAULT_SCORECARD_WEIGHTS[2]),
    3: Number(weights?.[3] ?? DEFAULT_SCORECARD_WEIGHTS[3]),
    4: Number(weights?.[4] ?? DEFAULT_SCORECARD_WEIGHTS[4]),
    5: Number(weights?.[5] ?? DEFAULT_SCORECARD_WEIGHTS[5]),
    6: Number(weights?.[6] ?? DEFAULT_SCORECARD_WEIGHTS[6]),
  };
  const sum = merged[1] + merged[2] + merged[3] + merged[4] + merged[5] + merged[6];
  if (sum <= 0) return { ...DEFAULT_SCORECARD_WEIGHTS };
  if (Math.abs(sum - 100) < 0.01) return merged;

  return {
    1: Number(((merged[1] / sum) * 100).toFixed(2)),
    2: Number(((merged[2] / sum) * 100).toFixed(2)),
    3: Number(((merged[3] / sum) * 100).toFixed(2)),
    4: Number(((merged[4] / sum) * 100).toFixed(2)),
    5: Number(((merged[5] / sum) * 100).toFixed(2)),
    6: Number(((merged[6] / sum) * 100).toFixed(2)),
  };
}

export function determineVerdict(
  score: number,
  activeFatalFlags: number
): VerdictValue {
  if (activeFatalFlags > 0 || score < 55) {
    return "NO-GO";
  }
  if (score >= 75) {
    return "GO";
  }
  return "PIVOT";
}

export function computeWeightedScorecard(
  pillars: PillarScoreInput[],
  rawWeights?: Partial<ScorecardWeights> | null
): ComputedScorecard {
  const weights = normalizeWeights(rawWeights);
  const byNum = new Map<number, PillarScoreInput>();
  for (const p of pillars) {
    if (p.pillarNumber >= 1 && p.pillarNumber <= 6) {
      byNum.set(p.pillarNumber, p);
    }
  }

  let aiWeightedSum = 0;
  let aiWeightTotal = 0;
  let adjWeightedSum = 0;
  let adjWeightTotal = 0;
  let totalRawFatalFlags = 0;
  let totalActiveFatalFlags = 0;

  const breakdown: ScorecardBreakdown[] = [];

  for (const num of [1, 2, 3, 4, 5, 6] as const) {
    const row = byNum.get(num);
    const weight = weights[num];
    const aiScore = row?.aiScore ?? null;
    const override = row?.founderScoreOverride ?? null;
    const effective = override ?? aiScore;
    const flags = row?.redFlags ?? [];

    const rawFatal = flags.filter((f) => f.severity === "fatal").length;
    const activeFatal = flags.filter(
      (f) => f.severity === "fatal" && f.disposition === "active"
    ).length;
    const activeWarning = flags.filter(
      (f) => f.severity === "warning" && f.disposition === "active"
    ).length;
    const mitigated = flags.filter((f) => f.disposition !== "active").length;

    totalRawFatalFlags += rawFatal;
    totalActiveFatalFlags += activeFatal;

    if (aiScore !== null && Number.isFinite(aiScore)) {
      aiWeightedSum += aiScore * weight;
      aiWeightTotal += weight;
    }
    if (effective !== null && Number.isFinite(effective)) {
      adjWeightedSum += effective * weight;
      adjWeightTotal += weight;
    }

    breakdown.push({
      pillar_number: num,
      title: PILLAR_TITLES[num],
      weight,
      ai_score: aiScore,
      founder_score_override: override,
      effective_score: effective,
      override_reason: row?.overrideReason ?? null,
      active_fatal_flags: activeFatal,
      active_warning_flags: activeWarning,
      mitigated_flags: mitigated,
      is_stale: Boolean(row?.isStale),
    });
  }

  const aiBaselineScore =
    aiWeightTotal > 0 ? Math.round((aiWeightedSum / aiWeightTotal) * 10) / 10 : 0;
  const adjustedScore =
    adjWeightTotal > 0
      ? Math.round((adjWeightedSum / adjWeightTotal) * 10) / 10
      : 0;

  return {
    ai_baseline_score: aiBaselineScore,
    adjusted_score: adjustedScore,
    ai_verdict: determineVerdict(aiBaselineScore, totalRawFatalFlags),
    adjusted_verdict: determineVerdict(adjustedScore, totalActiveFatalFlags),
    active_fatal_flags: totalActiveFatalFlags,
    total_scored_weight: Math.round(adjWeightTotal),
    breakdown,
  };
}
