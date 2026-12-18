import { describe, expect, it } from "vitest";
import type { HydratedConcept } from "@/lib/concepts";
import { filterPortfolioConcepts } from "@/lib/portfolio-search";
import { DEFAULT_SCORECARD_WEIGHTS } from "@/lib/types";

function makeConcept(overrides: Partial<HydratedConcept>): HydratedConcept {
  return {
    id: "c1",
    slug: "sample-concept",
    title: "Sample Concept",
    status: "in_progress",
    founderDesignation: null,
    businessArchetype: "ai_saas",
    parentConceptId: null,
    forkReason: null,
    rawIntakeText: "Initial raw intake note",
    brief: {
      target_customer: "Independent physical therapy clinics",
      core_problem_hypothesis: "Losing billed visits to payer denial ceilings",
      delivery_mechanism: "Automated EHR guardrails",
      monetization_model: "Monthly SaaS subscription",
      founder_background: "Healthcare ops",
    },
    goals: null,
    modelRevision: 1,
    pivotHistory: [],
    founderOverrideText: null,
    scorecardWeights: DEFAULT_SCORECARD_WEIGHTS,
    aiBaselineScore: 72,
    adjustedScore: 72,
    aiVerdict: "GO",
    founderVerdict: null,
    founderConvictionMemo: null,
    shareToken: "tok",
    shareEnabled: false,
    googleDocUrl: null,
    createdAt: 1000,
    updatedAt: 2000,
    scorecard: {
      ai_baseline_score: 72,
      adjusted_score: 72,
      ai_verdict: "GO",
      adjusted_verdict: "GO",
      active_fatal_flags: 0,
      total_scored_weight: 100,
      breakdown: [],
    },
    pillars: [],
    ...overrides,
  };
}

describe("filterPortfolioConcepts", () => {
  const ptClinic = makeConcept({
    id: "1",
    title: "PT Clinic Prior-Auth Guard",
    status: "in_progress",
    founderDesignation: "promising",
    businessArchetype: "b2b_ops_mso",
  });

  const complianceDir = makeConcept({
    id: "2",
    title: "California HVAC Permit Directory",
    status: "backlog",
    founderDesignation: "rejected",
    businessArchetype: "marketplace_directory",
    rawIntakeText: "Regional contractors need fast municipal permit lookups.",
    brief: {
      target_customer: "Residential HVAC contractors",
      core_problem_hypothesis: "Permit turnaround delays stall installs",
      delivery_mechanism: "Searchable directory and alert feed",
      monetization_model: "Annual directory membership",
      founder_background: "Local SEO",
    },
  });

  const dentalSaas = makeConcept({
    id: "3",
    title: "Dental Recall AI",
    status: "go",
    founderDesignation: "approved",
    businessArchetype: "ai_saas",
    rawIntakeText: "Automated hygiene recall SMS for DSOs.",
    brief: {
      target_customer: "Multi-site dental practices",
      core_problem_hypothesis: "Unbooked hygiene chairs leak recurring revenue",
      delivery_mechanism: "Two-way SMS workflow",
      monetization_model: "Per-location subscription",
      founder_background: "SaaS engineering",
    },
  });

  const all = [ptClinic, complianceDir, dentalSaas];

  it("returns all concepts matching status when search is empty or whitespace", () => {
    expect(filterPortfolioConcepts(all, "all", "")).toHaveLength(3);
    expect(filterPortfolioConcepts(all, "all", "   ")).toHaveLength(3);
    expect(filterPortfolioConcepts(all, "backlog", "")).toEqual([complianceDir]);
  });

  it("matches case-insensitively across title, archetype label, brief, and raw intake", () => {
    expect(filterPortfolioConcepts(all, "all", "prior-auth")).toEqual([ptClinic]);
    expect(filterPortfolioConcepts(all, "all", "hvac")).toEqual([complianceDir]);
    expect(filterPortfolioConcepts(all, "all", "hygiene")).toEqual([dentalSaas]);
    expect(filterPortfolioConcepts(all, "all", "marketplace")).toEqual([
      complianceDir,
    ]);
  });

  it("requires all whitespace-separated keyword tokens to match", () => {
    expect(filterPortfolioConcepts(all, "all", "california permit")).toEqual([
      complianceDir,
    ]);
    expect(filterPortfolioConcepts(all, "all", "california dental")).toEqual([]);
  });

  it("combines status tab filter and keyword query", () => {
    expect(filterPortfolioConcepts(all, "in_progress", "permit")).toEqual([]);
    expect(filterPortfolioConcepts(all, "backlog", "permit")).toEqual([
      complianceDir,
    ]);
  });

  it("filters by founder designation and undesignated state", () => {
    const unreviewed = makeConcept({
      id: "4",
      title: "Unreviewed Concept",
      status: "backlog",
      founderDesignation: null,
    });
    const list = [...all, unreviewed];

    expect(filterPortfolioConcepts(list, "all", "", "promising")).toEqual([
      ptClinic,
    ]);
    expect(filterPortfolioConcepts(list, "all", "", "approved")).toEqual([
      dentalSaas,
    ]);
    expect(filterPortfolioConcepts(list, "all", "", "rejected")).toEqual([
      complianceDir,
    ]);
    expect(filterPortfolioConcepts(list, "all", "", "undesignated")).toEqual([
      unreviewed,
    ]);
    expect(filterPortfolioConcepts(list, "all", "rejected")).toEqual([
      complianceDir,
    ]);
  });
});
