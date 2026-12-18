import { ARCHETYPE_LABELS } from "@/lib/pillars/definitions";
import { getDesignationMeta } from "@/lib/designations";
import type { HydratedConcept } from "@/lib/concepts";
import type { ConceptStatus, FounderDesignation } from "@/lib/types";

export type DesignationFilter = "all" | "undesignated" | FounderDesignation;

export function buildConceptSearchText(concept: HydratedConcept): string {
  const designationMeta = getDesignationMeta(concept.founderDesignation);
  const parts: Array<string | null | undefined> = [
    concept.title,
    concept.slug,
    concept.status,
    concept.status.replace("_", " "),
    concept.founderDesignation,
    designationMeta?.label,
    concept.businessArchetype,
    ARCHETYPE_LABELS[concept.businessArchetype],
    concept.rawIntakeText,
    concept.brief?.target_customer,
    concept.brief?.core_problem_hypothesis,
    concept.brief?.delivery_mechanism,
    concept.brief?.monetization_model,
    concept.brief?.founder_background,
    concept.goals?.custom_goal_statement,
    ...(concept.goals?.target_billing_models ?? []),
    ...(concept.pivotHistory ?? []).map((p) => p.reason),
    concept.founderOverrideText,
    concept.founderConvictionMemo,
    concept.aiVerdict,
    concept.founderVerdict,
  ];

  for (const pillar of concept.pillars) {
    if (pillar.synthesis?.headline) parts.push(pillar.synthesis.headline);
    if (pillar.synthesis?.summary) parts.push(pillar.synthesis.summary);
    if (pillar.operatorTakeawayMd) parts.push(pillar.operatorTakeawayMd);
    if (pillar.founderContextInput) parts.push(pillar.founderContextInput);
  }

  return parts.filter(Boolean).join(" ").toLowerCase();
}

export function filterPortfolioConcepts(
  concepts: HydratedConcept[],
  statusFilter: "all" | ConceptStatus,
  searchQuery: string,
  designationFilter: DesignationFilter = "all"
): HydratedConcept[] {
  const tokens = searchQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  return concepts.filter((concept) => {
    if (statusFilter !== "all" && concept.status !== statusFilter) {
      return false;
    }
    if (designationFilter === "undesignated") {
      if (concept.founderDesignation !== null) return false;
    } else if (designationFilter !== "all") {
      if (concept.founderDesignation !== designationFilter) return false;
    }
    if (tokens.length === 0) {
      return true;
    }
    const haystack = buildConceptSearchText(concept);
    return tokens.every((token) => haystack.includes(token));
  });
}
