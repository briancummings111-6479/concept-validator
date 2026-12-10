import { describe, expect, it } from "vitest";
import {
  computeWeightedScorecard,
  determineVerdict,
  normalizeWeights,
} from "@/lib/scoring";
import type { RedFlagItem } from "@/lib/types";

describe("scoring engine", () => {
  it("normalizes arbitrary positive weights to sum to 100", () => {
    const w = normalizeWeights({ 1: 2, 2: 2, 3: 2, 4: 2, 5: 1, 6: 1 });
    const sum = w[1] + w[2] + w[3] + w[4] + w[5] + w[6];
    expect(sum).toBeCloseTo(100, 1);
    expect(w[1]).toBe(20);
    expect(w[5]).toBe(10);
  });

  it("enforces verdict thresholds and active fatal flag NO-GO rule", () => {
    expect(determineVerdict(80, 0)).toBe("GO");
    expect(determineVerdict(74.9, 0)).toBe("PIVOT");
    expect(determineVerdict(55, 0)).toBe("PIVOT");
    expect(determineVerdict(54.9, 0)).toBe("NO-GO");
    expect(determineVerdict(95, 1)).toBe("NO-GO");
  });

  it("tracks AI baseline separately from Founder-Adjusted score and mitigated fatal flags", () => {
    const fatalMitigated: RedFlagItem = {
      id: "rf-1",
      title: "Cold outbound mismatch",
      detail: "Clinic owners require direct sales.",
      severity: "fatal",
      disposition: "mitigated",
      founder_note: "Partner handles regional clinic intros.",
    };

    const result = computeWeightedScorecard([
      {
        pillarNumber: 1,
        aiScore: 60,
        founderScoreOverride: 82,
        overrideReason: "Co-founder brings 18 warm clinic relationships",
        redFlags: [fatalMitigated],
      },
      {
        pillarNumber: 2,
        aiScore: 78,
        founderScoreOverride: null,
        overrideReason: null,
        redFlags: [],
      },
      {
        pillarNumber: 3,
        aiScore: 84,
        founderScoreOverride: null,
        overrideReason: null,
        redFlags: [],
      },
      {
        pillarNumber: 4,
        aiScore: 76,
        founderScoreOverride: null,
        overrideReason: null,
        redFlags: [],
      },
      {
        pillarNumber: 5,
        aiScore: 80,
        founderScoreOverride: null,
        overrideReason: null,
        redFlags: [],
      },
      {
        pillarNumber: 6,
        aiScore: 72,
        founderScoreOverride: 80,
        overrideReason: "Confirmed billing partner referral pilot",
        redFlags: [],
      },
    ]);

    // AI baseline sees raw fatal flag -> NO-GO even though numeric baseline is 76
    expect(result.ai_baseline_score).toBe(76);
    expect(result.ai_verdict).toBe("NO-GO");

    // Founder-adjusted sees mitigated fatal flag + overrides -> GO with higher score
    expect(result.active_fatal_flags).toBe(0);
    expect(result.adjusted_score).toBe(80.5);
    expect(result.adjusted_verdict).toBe("GO");
  });
});
