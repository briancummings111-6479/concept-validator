import type {
  ComputedScorecard,
  ConceptBrief,
  ConceptGoals,
  DataGapItem,
  EvidenceItem,
  ModelPivotEntry,
  MonetizationPlayMode,
  Pillar7Synthesis,
  PillarSynthesis,
  RedFlagItem,
} from "@/lib/types";
import { ARCHETYPE_LABELS, PILLAR_TITLES } from "@/lib/pillars/definitions";
import { getDesignationMeta } from "@/lib/designations";
import { formatConceptGoalsForDisplay } from "@/lib/model-adaptation";
import type { BusinessArchetype, FounderDesignation } from "@/lib/types";

const PLAY_MODE_LABELS: Record<MonetizationPlayMode, string> = {
  game_1_traffic: "Game 1 — Traffic & Ads",
  game_2_leadgen: "Game 2 — Lead-Gen & Listings",
  digital_guide_led: "Digital-Guide-Led",
  hybrid: "Hybrid Stack",
  direct_product: "Direct Product",
};

export interface MemoConceptData {
  id: string;
  title: string;
  status: string;
  founderDesignation?: FounderDesignation | null;
  businessArchetype: BusinessArchetype;
  brief: ConceptBrief | null;
  goals?: ConceptGoals | null;
  modelRevision?: number;
  pivotHistory?: ModelPivotEntry[];
  founderOverrideText: string | null;
  founderVerdict: string | null;
  founderConvictionMemo: string | null;
  scorecard: ComputedScorecard;
  updatedAt: number;
  pillars: {
    pillarNumber: number;
    status: string;
    founderContextInput: string | null;
    operatorTakeawayMd: string | null;
    founderConviction: string | null;
    aiScore: number | null;
    founderScoreOverride: number | null;
    overrideReason: string | null;
    synthesis: PillarSynthesis | Pillar7Synthesis | null;
    evidence: EvidenceItem[];
    redFlags: RedFlagItem[];
    dataGaps: DataGapItem[];
    isStale?: boolean;
    staleReason?: string | null;
  }[];
}

export function renderMemoMarkdown(data: MemoConceptData): string {
  const lines: string[] = [];
  const dateStr = new Date(data.updatedAt).toISOString().slice(0, 10);

  lines.push(`# Investment Validation Memo: ${data.title}`);
  lines.push("");
  lines.push(
    `**Archetype:** ${ARCHETYPE_LABELS[data.businessArchetype] || data.businessArchetype}${
      data.modelRevision && data.modelRevision > 1
        ? ` (Rev ${data.modelRevision})`
        : ""
    }  `
  );
  lines.push(`**Last Updated:** ${dateStr}  `);
  lines.push(
    `**AI Evidence Baseline:** ${data.scorecard.ai_baseline_score}/100 (${data.scorecard.ai_verdict})  `
  );
  lines.push(
    `**Founder-Adjusted Score:** ${data.scorecard.adjusted_score}/100 (${data.scorecard.adjusted_verdict})  `
  );
  if (data.founderVerdict) {
    lines.push(`**Founder Final Call:** **${data.founderVerdict}**`);
  }
  const designationMeta = getDesignationMeta(data.founderDesignation);
  if (designationMeta) {
    lines.push(`**Founder Designation:** ${designationMeta.label}  `);
  }
  lines.push("");

  if (data.founderConvictionMemo) {
    lines.push("## Founder Conviction Memo");
    lines.push(data.founderConvictionMemo.trim());
    lines.push("");
  }

  lines.push("## Step 0: Concept Brief");
  if (data.brief) {
    lines.push(`- **Target Customer:** ${data.brief.target_customer}`);
    lines.push(`- **Core Problem Hypothesis:** ${data.brief.core_problem_hypothesis}`);
    lines.push(`- **Delivery Mechanism:** ${data.brief.delivery_mechanism}`);
    lines.push(`- **Monetization Model:** ${data.brief.monetization_model}`);
    lines.push(`- **Founder Background:** ${data.brief.founder_background}`);
  } else {
    lines.push("_Concept Brief not yet completed._");
  }
  const goalItems = formatConceptGoalsForDisplay(data.goals);
  if (goalItems.length > 0) {
    lines.push("");
    lines.push("### Concept Goals & Flexibility Overrides");
    for (const item of goalItems) {
      lines.push(`- **${item.label}:** ${item.value}`);
    }
  }
  lines.push("");

  if (data.pivotHistory && data.pivotHistory.length > 0) {
    lines.push("## Business Model Evolution (Pivot History)");
    for (const entry of data.pivotHistory) {
      const entryDate = new Date(entry.created_at).toISOString().slice(0, 10);
      lines.push(
        `- **Rev ${entry.revision} (${entryDate}${
          entry.trigger_pillar ? ` · Trigger: Pillar ${entry.trigger_pillar}` : ""
        }):** ${entry.reason} — *${entry.changes_summary}*${
          entry.affected_pillars.length > 0
            ? ` (Impacted: ${entry.affected_pillars.map((n) => `P${n}`).join(", ")})`
            : ""
        }`
      );
    }
    lines.push("");
  }

  lines.push("## Weighted Scorecard Summary");
  lines.push(
    "| Pillar | Weight | AI Score | Founder Override | Effective | Active Flags |"
  );
  lines.push("| :--- | :---: | :---: | :---: | :---: | :---: |");
  for (const row of data.scorecard.breakdown) {
    const flagsLabel =
      row.active_fatal_flags > 0
        ? `${row.active_fatal_flags} Fatal, ${row.active_warning_flags} Warn`
        : row.active_warning_flags > 0
          ? `${row.active_warning_flags} Warn`
          : row.mitigated_flags > 0
            ? `${row.mitigated_flags} Mitigated`
            : "None";
    lines.push(
      `| P${row.pillar_number}: ${row.title}${row.is_stale ? " *(Prior Model)*" : ""} | ${row.weight}% | ${row.ai_score ?? "—"} | ${row.founder_score_override ?? "—"} | **${row.effective_score ?? "—"}** | ${flagsLabel} |`
    );
  }
  lines.push("");

  for (const p of data.pillars) {
    lines.push(`---`);
    lines.push(`## Pillar ${p.pillarNumber}: ${PILLAR_TITLES[p.pillarNumber]}`);
    const scoreLine =
      p.pillarNumber <= 6
        ? `AI Score: ${p.aiScore ?? "—"}/100${
            p.founderScoreOverride !== null
              ? ` · Founder Override: ${p.founderScoreOverride}/100 (${p.overrideReason || "no rationale recorded"})`
              : ""
          }`
        : "Final Synthesis";
    lines.push(
      `*${scoreLine}${p.founderConviction ? ` · Founder Pulse: ${p.founderConviction}` : ""}${
        p.isStale ? ` · Evaluated under prior model` : ""
      }*`
    );
    lines.push("");

    if (p.founderContextInput) {
      lines.push(`> **Founder Pre-Run Hypothesis / Context:** ${p.founderContextInput}`);
      lines.push("");
    }

    if (p.operatorTakeawayMd) {
      lines.push(`### Founder Takeaway`);
      lines.push(p.operatorTakeawayMd.trim());
      lines.push("");
    }

    if (p.synthesis) {
      lines.push(`### ${p.synthesis.headline}`);
      lines.push(p.synthesis.summary);
      lines.push("");

      if (p.pillarNumber === 4 && p.synthesis.market_service_snapshot) {
        const snap = p.synthesis.market_service_snapshot;
        lines.push(`#### Market Service Diagnosis`);
        lines.push(
          `- **Verdict:** ${snap.service_balance_label} (Crowding: ${snap.crowding_level})`
        );
        lines.push(`- **Why:** ${snap.diagnosis_summary}`);
        lines.push(`- **Google AI & AI Recommendations:** ${snap.ai_answer_summary}`);
        if (snap.queries_tested?.length) {
          for (const q of snap.queries_tested) {
            const mapsPart =
              typeof q.has_local_pack === "boolean"
                ? ` · Maps Pack: ${q.has_local_pack ? "Yes" : "No"}`
                : "";
            const lowDrPart =
              typeof q.low_dr_count === "number"
                ? ` · Low-DR ≤25: ${q.low_dr_count}`
                : "";
            const strongLowDrPart =
              typeof q.strong_low_dr_count === "number"
                ? ` · DR ≤15 Top 5: ${q.strong_low_dr_count}`
                : "";
            const listDirPart =
              typeof q.list_directory_count === "number"
                ? ` · Dir/List: ${q.list_directory_count}/10`
                : "";
            lines.push(
              `- **Query "${q.query}":** ${q.paid_ad_count} Paid Ads · AI Overview: ${
                q.has_ai_overview ? "Yes" : "No"
              }${mapsPart}${lowDrPart}${strongLowDrPart}${listDirPart} · ${q.forum_count} Page 1 Forums · Mix: ${q.dominant_result_type}`
            );
          }
        }
        if (snap.discovered_buyer_terms?.length) {
          lines.push(
            `- **Discovered Buyer Terms:** ${snap.discovered_buyer_terms.join(", ")}`
          );
        }
        if (snap.non_aggregator_advertisers?.length) {
          lines.push(
            `- **Direct Google Ads Prospects:** ${snap.non_aggregator_advertisers.join(", ")}`
          );
        }
        lines.push("");
      }

      if (p.pillarNumber === 5 && p.synthesis.monetization_likelihood) {
        const ml = p.synthesis.monetization_likelihood;
        lines.push(`#### Monetization Likelihood Advisory`);
        lines.push(
          `- **Overall Verdict:** ${ml.overall_label} (${ml.overall_likelihood.toUpperCase()})${
            ml.monetization_play
              ? ` · **Play Mode:** ${PLAY_MODE_LABELS[ml.monetization_play] ?? ml.monetization_play}`
              : ""
          }`
        );
        lines.push(`- **Recommended Primary Model:** ${ml.recommended_primary_model}`);
        lines.push(`- **Summary:** ${ml.summary}`);
        for (const ch of ml.channels ?? []) {
          lines.push(
            `- **${ch.label} (${ch.likelihood.toUpperCase()} · ${ch.estimated_monthly_potential}):** ${ch.rationale} *Watch:* ${ch.key_blocker}`
          );
        }
        lines.push("");
      }

      for (const section of p.synthesis.key_findings ?? []) {
        lines.push(`#### ${section.heading}`);
        for (const bullet of section.bullets ?? []) {
          lines.push(`- ${bullet}`);
        }
        lines.push("");
      }

      if (p.pillarNumber === 7) {
        const p7 = p.synthesis as Pillar7Synthesis;
        if (p7.pre_mortem?.length) {
          lines.push("### 18-Month Failure Risk Audit");
          for (const fm of p7.pre_mortem) {
            lines.push(
              `${fm.rank}. **${fm.failure_mode}** (${fm.likelihood.toUpperCase()}${
                fm.from_founder_override ? " · Tests Founder Override" : ""
              }) — *Assumption:* ${fm.trigger_assumption} | *Test:* ${fm.mitigation_experiment}`
            );
          }
          lines.push("");
        }
        if (p7.smoke_test_plan?.length) {
          lines.push("### 14-Day Real-World Test Plan (Before Building)");
          for (const step of p7.smoke_test_plan) {
            lines.push(
              `- **${step.day_range}:** ${step.action}  \n  *Pass:* ${step.success_metric} · *Kill Signal:* ${step.kill_signal}`
            );
          }
          lines.push("");
        }
        if (p7.pivot_suggestions?.length) {
          lines.push("### Alternative Directions Worth Testing");
          for (const piv of p7.pivot_suggestions) {
            lines.push(`- ${piv}`);
          }
          lines.push("");
        }
      }
    }

    if (p.redFlags.length > 0) {
      lines.push("### Red Flags & Dispositions");
      for (const rf of p.redFlags) {
        lines.push(
          `- **[${rf.severity.toUpperCase()} · ${rf.disposition.toUpperCase()}] ${rf.title}:** ${rf.detail}${
            rf.founder_note ? ` — *Founder Note:* ${rf.founder_note}` : ""
          }`
        );
      }
      lines.push("");
    }

    if (p.dataGaps.length > 0) {
      lines.push("### Data Gaps");
      for (const dg of p.dataGaps) {
        lines.push(
          `- **[DATA GAP · ${dg.disposition.toUpperCase()}] ${dg.topic}:** ${dg.reason} (*Manual Check:* ${dg.suggested_manual_check})${
            dg.founder_note ? ` — *Founder Note:* ${dg.founder_note}` : ""
          }`
        );
      }
      lines.push("");
    }

    const fieldNotes = p.evidence.filter(
      (e) => e.source_type === "founder_field_note"
    );
    const externalItems = p.evidence
      .filter((e) => e.source_type !== "founder_field_note")
      .slice(0, 8);

    if (fieldNotes.length > 0) {
      lines.push("### Founder Field Notes");
      for (const note of fieldNotes) {
        lines.push(
          `- ${note.quote_or_fact}${note.source_url ? ` ([source](${note.source_url}))` : ""}`
        );
      }
      lines.push("");
    }

    if (externalItems.length > 0) {
      lines.push("### Supporting External Evidence (Sample)");
      for (const item of externalItems) {
        const citation = item.source_url
          ? `[${item.source_label}](${item.source_url})`
          : item.source_label;
        lines.push(`- ${item.quote_or_fact} — ${citation}`);
      }
      lines.push("");
    }
  }

  return lines.join("\n");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderMemoHtmlForGoogleDoc(data: MemoConceptData): string {
  const md = renderMemoMarkdown(data);
  const htmlBlocks: string[] = [];
  const lines = md.split("\n");
  let inList = false;

  const closeList = () => {
    if (inList) {
      htmlBlocks.push("</ul>");
      inList = false;
    }
  };

  const formatInline = (str: string) =>
    escapeHtml(str)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(
        /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g,
        '<a href="$2">$1</a>'
      );

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }
    if (line === "---") {
      closeList();
      htmlBlocks.push("<hr />");
      continue;
    }
    if (line.startsWith("# ")) {
      closeList();
      htmlBlocks.push(`<h1>${formatInline(line.slice(2))}</h1>`);
      continue;
    }
    if (line.startsWith("## ")) {
      closeList();
      htmlBlocks.push(`<h2>${formatInline(line.slice(3))}</h2>`);
      continue;
    }
    if (line.startsWith("### ")) {
      closeList();
      htmlBlocks.push(`<h3>${formatInline(line.slice(4))}</h3>`);
      continue;
    }
    if (line.startsWith("#### ")) {
      closeList();
      htmlBlocks.push(`<h4>${formatInline(line.slice(5))}</h4>`);
      continue;
    }
    if (line.startsWith("> ")) {
      closeList();
      htmlBlocks.push(`<blockquote>${formatInline(line.slice(2))}</blockquote>`);
      continue;
    }
    if (line.startsWith("- ") || /^\d+\.\s/.test(line)) {
      if (!inList) {
        htmlBlocks.push("<ul>");
        inList = true;
      }
      const content = line.replace(/^(-\s|\d+\.\s)/, "");
      htmlBlocks.push(`<li>${formatInline(content)}</li>`);
      continue;
    }
    if (line.startsWith("|")) {
      closeList();
      htmlBlocks.push(`<p style="font-family:monospace;font-size:10pt;">${escapeHtml(line)}</p>`);
      continue;
    }
    closeList();
    htmlBlocks.push(`<p>${formatInline(line)}</p>`);
  }
  closeList();

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: Arial, sans-serif; color: #1f2937; line-height: 1.5; max-width: 820px; margin: 0 auto; }
    h1 { color: #111827; border-bottom: 2px solid #e5e7eb; padding-bottom: 6px; }
    h2 { color: #1e3a8a; margin-top: 22px; }
    h3 { color: #374151; margin-top: 14px; }
    blockquote { border-left: 3px solid #6366f1; padding-left: 12px; color: #4b5563; margin: 10px 0; }
    hr { border: 0; border-top: 1px solid #d1d5db; margin: 18px 0; }
  </style>
</head>
<body>${htmlBlocks.join("\n")}</body>
</html>`;
}
