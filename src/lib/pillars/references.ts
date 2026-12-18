import type {
  ConceptBrief,
  DataGapItem,
  EvidenceItem,
  EvidenceSourceType,
  ModelPivotEntry,
  Pillar7Synthesis,
  PillarSummaryForCarryForward,
  PillarSynthesis,
  RedFlagItem,
} from "@/lib/types";

const EVIDENCE_SOURCE_LABELS: Record<EvidenceSourceType, string> = {
  founder_field_note: "Founder Field Note",
  arctic_shift_reddit: "Reddit (Arctic Shift)",
  dataforseo_serp: "Google Search & Authority",
  dataforseo_metrics: "Search Volume & Ad Cost (CPC)",
  gemini_web_grounding: "Live Web Research",
  notebook_playbook: "Directory Playbook",
};

export function formatEvidenceSourceLabel(
  sourceType: EvidenceSourceType
): string {
  return EVIDENCE_SOURCE_LABELS[sourceType] ?? "External Evidence";
}

function formatQuotedName(raw: string, maxLen = 100): string {
  const cleaned = raw.replace(/\s+/g, " ").replace(/"/g, "'").trim();
  if (!cleaned) return "";
  const clipped =
    cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1).trimEnd()}…` : cleaned;
  return `"${clipped}"`;
}

export function sanitizeBriefForPrompt(
  brief: ConceptBrief | null | undefined
): Omit<ConceptBrief, "founder_profile_id"> | null {
  if (!brief) return null;
  const { founder_profile_id: _omitted, ...rest } = brief;
  return rest;
}

export function sanitizeSynthesisForPrompt(
  synthesis: PillarSynthesis | Pillar7Synthesis | null | undefined
) {
  if (!synthesis) return null;
  if (!synthesis.wedge_candidates?.length) {
    return synthesis;
  }
  return {
    ...synthesis,
    wedge_candidates: synthesis.wedge_candidates.map((w, idx) => ({
      label: `Wedge #${idx + 1}`,
      name: w.name,
      target_customer: w.target_customer,
      delivery_and_monetization: w.delivery_and_monetization,
      why_distinct: w.why_distinct,
      ...(w.recommended !== undefined ? { recommended: w.recommended } : {}),
    })),
  };
}

export interface PillarReferenceContext {
  pillarNumber?: number;
  redFlags?: RedFlagItem[];
  dataGaps?: DataGapItem[];
  evidence?: EvidenceItem[];
  synthesis?: PillarSynthesis | Pillar7Synthesis | null;
}

export function formatPillarStateForChallenger(
  pillar: PillarReferenceContext | null | undefined
) {
  return {
    founderContextInput:
      (pillar as { founderContextInput?: string | null } | null | undefined)
        ?.founderContextInput ?? null,
    operatorTakeawayMd:
      (pillar as { operatorTakeawayMd?: string | null } | null | undefined)
        ?.operatorTakeawayMd ?? null,
    aiScore:
      (pillar as { aiScore?: number | null } | null | undefined)?.aiScore ??
      null,
    founderScoreOverride:
      (pillar as { founderScoreOverride?: number | null } | null | undefined)
        ?.founderScoreOverride ?? null,
    overrideReason:
      (pillar as { overrideReason?: string | null } | null | undefined)
        ?.overrideReason ?? null,
    synthesis: sanitizeSynthesisForPrompt(pillar?.synthesis),
    redFlags: (pillar?.redFlags ?? []).map((rf, idx) => ({
      label: `Red Flag #${idx + 1}`,
      title: rf.title,
      severity: rf.severity,
      disposition: rf.disposition,
      detail: rf.detail,
      ...(rf.founder_note ? { founder_note: rf.founder_note } : {}),
    })),
    dataGaps: (pillar?.dataGaps ?? []).map((dg, idx) => ({
      label: `Data Gap #${idx + 1}`,
      topic: dg.topic,
      reason: dg.reason,
      suggested_manual_check: dg.suggested_manual_check,
      disposition: dg.disposition,
      ...(dg.founder_note ? { founder_note: dg.founder_note } : {}),
    })),
    evidenceSample: (pillar?.evidence ?? []).slice(0, 12).map((ev) => ({
      source_type: formatEvidenceSourceLabel(ev.source_type),
      source_label: ev.source_label,
      quote_or_fact: ev.quote_or_fact,
      ...(ev.source_url ? { source_url: ev.source_url } : {}),
    })),
  };
}

export function formatCarryForwardForPrompt(
  carryForward: PillarSummaryForCarryForward[]
) {
  return carryForward.map((p) => ({
    pillar_number: p.pillar_number,
    title: p.title,
    status: p.status,
    ai_score: p.ai_score,
    founder_score_override: p.founder_score_override,
    override_reason: p.override_reason,
    founder_conviction: p.founder_conviction,
    founder_context_input: p.founder_context_input,
    operator_takeaway_md: p.operator_takeaway_md,
    active_red_flags: p.active_red_flags.map((rf, idx) => ({
      label: `Pillar ${p.pillar_number} Red Flag #${idx + 1}`,
      title: rf.title,
      severity: rf.severity,
      disposition: rf.disposition,
      detail: rf.detail,
      ...(rf.founder_note ? { founder_note: rf.founder_note } : {}),
    })),
    mitigated_or_dismissed_flags: p.mitigated_or_dismissed_flags.map(
      (rf, idx) => ({
        label: `Pillar ${p.pillar_number} Mitigated/Dismissed Flag #${idx + 1}`,
        title: rf.title,
        severity: rf.severity,
        disposition: rf.disposition,
        detail: rf.detail,
        ...(rf.founder_note ? { founder_note: rf.founder_note } : {}),
      })
    ),
    founder_field_notes: p.founder_field_notes.map((ev) => ({
      source_type: formatEvidenceSourceLabel(ev.source_type),
      source_label: ev.source_label,
      quote_or_fact: ev.quote_or_fact,
      ...(ev.source_url ? { source_url: ev.source_url } : {}),
    })),
    headline: p.headline,
    summary: p.summary,
    ...(p.evaluated_under_prior_model
      ? {
          evaluated_under_prior_model: true,
          stale_reason: p.stale_reason ?? "Business model or goals changed after this pillar ran.",
        }
      : {}),
  }));
}

export function formatPivotHistoryForPrompt(
  pivotHistory: ModelPivotEntry[] | null | undefined
) {
  if (!pivotHistory || pivotHistory.length === 0) return [];
  return pivotHistory.slice(-5).map((entry) => ({
    revision: `Rev ${entry.revision}`,
    date: new Date(entry.created_at).toISOString().slice(0, 10),
    trigger_pillar:
      entry.trigger_pillar !== null ? `Pillar ${entry.trigger_pillar}` : "Step 0 / Manual",
    reason: entry.reason,
    changes_summary: entry.changes_summary,
    affected_pillars: entry.affected_pillars.map((n) => `Pillar ${n}`),
  }));
}

export function formatEvidenceBundleForPrompt(evidence: EvidenceItem[]) {
  return evidence.map((ev) => ({
    source_type: formatEvidenceSourceLabel(ev.source_type),
    source_label: ev.source_label,
    quote_or_fact: ev.quote_or_fact,
    ...(ev.source_url ? { source_url: ev.source_url } : {}),
    ...(ev.metadata ? { metadata: ev.metadata } : {}),
    created_at: ev.created_at,
  }));
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function shouldCapitalizeFallback(segment: string, matchOffset: number): boolean {
  const before = segment.slice(0, matchOffset);
  if (before.trim().length === 0) return true;
  return /(?:^|[\n.!?])\s*(?:[-*+]\s+)?[*_]*$/.test(before);
}

function fallbackLabelForOpaqueCode(code: string, capitalize: boolean): string {
  const lower = code.toLowerCase();
  const article = capitalize ? "The" : "the";

  if (lower.startsWith("rf-")) {
    return `${article} Red Flag`;
  }
  if (lower.startsWith("dg-warn-")) {
    return `${article} External Research Source Notice`;
  }
  if (lower.startsWith("dg-")) {
    return `${article} Data Gap`;
  }
  if (lower.startsWith("dfs-kw-")) {
    return `${article} Keyword Search Evidence`;
  }
  if (lower.startsWith("dfs-serp-")) {
    return `${article} Google Search Evidence`;
  }
  if (lower.startsWith("gem-")) {
    return `${article} Live Web Research source`;
  }
  if (lower.startsWith("as-")) {
    return `${article} Reddit Evidence`;
  }
  if (lower.startsWith("founder-note-")) {
    return `${article} Founder Field Note`;
  }
  return `${article} item`;
}

const OPAQUE_INTERNAL_CODE_PATTERN =
  "(?:rf-(?:[0-9a-f]{6,12}|p\\d+-\\d+)|dg-(?:warn-[0-9a-f]{6,12}|[0-9a-f]{6,12}|p\\d+-\\d+)|dfs-(?:kw|serp|serp-snap|serp-aio|serp-terms)-[0-9a-f]{6,12}|gem-(?:web|kb|cite)-[0-9a-f]{6,12}|as-(?:post|cmt)-[a-z0-9]{5,12}|founder-note-[0-9a-f]{6,12}|demo-(?:reddit|g)-[a-z0-9-]+)";

const FALLBACK_OPAQUE_CODE_RE = new RegExp(
  `(?<![a-zA-Z0-9_./-])(?:\`(${OPAQUE_INTERNAL_CODE_PATTERN})\`|(${OPAQUE_INTERNAL_CODE_PATTERN}))(?![a-zA-Z0-9_-])`,
  "gi"
);

function buildReferenceLookupMap(
  pillar?: PillarReferenceContext | null,
  allPillars?: PillarReferenceContext[] | null
): Map<string, string> {
  const map = new Map<string, string>();

  const registerPillar = (
    p: PillarReferenceContext,
    prefixWithPillarNumber: boolean
  ) => {
    const pPrefix =
      prefixWithPillarNumber && typeof p.pillarNumber === "number"
        ? `Pillar ${p.pillarNumber} `
        : "";

    (p.redFlags ?? []).forEach((rf, idx) => {
      if (!rf.id) return;
      const quoted = formatQuotedName(rf.title);
      map.set(
        rf.id,
        quoted
          ? `${pPrefix}Red Flag #${idx + 1} (${quoted})`
          : `${pPrefix}Red Flag #${idx + 1}`
      );
    });

    (p.dataGaps ?? []).forEach((dg, idx) => {
      if (!dg.id) return;
      const quoted = formatQuotedName(dg.topic);
      map.set(
        dg.id,
        quoted
          ? `${pPrefix}Data Gap #${idx + 1} (${quoted})`
          : `${pPrefix}Data Gap #${idx + 1}`
      );
    });

    (p.evidence ?? []).forEach((ev) => {
      if (!ev.id) return;
      const sourceKind = formatEvidenceSourceLabel(ev.source_type);
      const quoted = formatQuotedName(ev.source_label);
      map.set(
        ev.id,
        quoted ? `${pPrefix}${sourceKind} (${quoted})` : `${pPrefix}${sourceKind}`
      );
    });

    (p.synthesis?.wedge_candidates ?? []).forEach((w, idx) => {
      if (!w.id) return;
      const quoted = formatQuotedName(w.name);
      map.set(
        w.id,
        quoted
          ? `${pPrefix}Wedge #${idx + 1} (${quoted})`
          : `${pPrefix}Wedge #${idx + 1}`
      );
    });
  };

  for (const other of allPillars ?? []) {
    if (
      pillar &&
      typeof pillar.pillarNumber === "number" &&
      other.pillarNumber === pillar.pillarNumber
    ) {
      continue;
    }
    registerPillar(other, true);
  }

  if (pillar) {
    registerPillar(pillar, false);
  }

  return map;
}

export function humanizePillarReferences(
  text: string,
  options?: {
    pillar?: PillarReferenceContext | null;
    allPillars?: PillarReferenceContext[] | null;
  }
): string {
  if (!text) return text;

  const lookup = buildReferenceLookupMap(options?.pillar, options?.allPillars);
  const knownIds = Array.from(lookup.keys()).sort(
    (a, b) => b.length - a.length
  );

  const exactIdRegex =
    knownIds.length > 0
      ? new RegExp(
          `(?<![a-zA-Z0-9_./-])(?:\`(${knownIds.map(escapeRegex).join("|")})\`|(${knownIds.map(escapeRegex).join("|")}))(?![a-zA-Z0-9_-])`,
          "g"
        )
      : null;

  // Split by URLs so URL paths/query params are never mutated
  const urlSplitRe = /(https?:\/\/[^\s)>\]"']+)/gi;
  const parts = text.split(urlSplitRe);

  return parts
    .map((segment, idx) => {
      // Odd indices are captured URLs
      if (idx % 2 === 1) return segment;

      let out = segment;
      if (exactIdRegex) {
        out = out.replace(exactIdRegex, (_full, backticked, bare) => {
          const matchedId = (backticked || bare) as string;
          return lookup.get(matchedId) ?? matchedId;
        });
      }

      out = out.replace(
        FALLBACK_OPAQUE_CODE_RE,
        (_full, backticked, bare, offset: number) => {
          const code = (backticked || bare) as string;
          const cap = shouldCapitalizeFallback(out, offset);
          return fallbackLabelForOpaqueCode(code, cap);
        }
      );

      return out;
    })
    .join("");
}
