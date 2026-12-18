"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  CircleDot,
  FileText,
  GitBranch,
  HelpCircle,
  History,
  MessageSquareWarning,
  RefreshCw,
  Save,
  ShieldAlert,
  Split,
  Star,
  Workflow,
} from "lucide-react";
import { ConceptGoalsEditor } from "@/components/ConceptGoalsEditor";
import { DirectoryHandoffModal } from "@/components/DirectoryHandoffModal";
import { useDevice } from "@/components/DeviceProvider";
import type { HydratedConcept, HydratedPillar } from "@/lib/concepts";
import {
  FOUNDER_DESIGNATIONS,
  getDesignationMeta,
} from "@/lib/designations";
import { readApiJson } from "@/lib/http";
import {
  buildChannelPivotPreset,
  diffConceptModel,
} from "@/lib/model-adaptation";
import {
  ARCHETYPE_LABELS,
  PILLAR_DEFINITIONS,
  PILLAR_TITLES,
  getPillarDefinition,
} from "@/lib/pillars/definitions";
import type {
  BusinessArchetype,
  ConceptBrief,
  ConceptGoals,
  ConceptStatus,
  DataGapItem,
  FlagDisposition,
  FounderConviction,
  FounderDesignation,
  FounderProfileStore,
  Pillar7Synthesis,
  RedFlagItem,
  ScorecardWeights,
  VerdictValue,
  WedgeCandidate,
} from "@/lib/types";
import {
  AdaptBusinessModelModal,
  type AdaptModalPreset,
} from "./AdaptBusinessModelModal";
import { QueryPreviewPanel } from "./QueryPreviewPanel";
import { EvidenceTabsPanel } from "./EvidenceTabsPanel";
import { FounderJudgmentPanel } from "./FounderJudgmentPanel";
import { MarketServiceCard } from "./MarketServiceCard";
import { MonetizationLikelihoodCard } from "./MonetizationLikelihoodCard";
import { Pillar7Panel } from "./Pillar7Panel";
import { ChallengerDrawer } from "./ChallengerDrawer";

interface WorkspaceClientProps {
  initialConcept: HydratedConcept;
  offlineDemoMode: boolean;
  profileStore: FounderProfileStore;
  initialPillar?: number;
}

const ORIGIN_BADGE: Record<
  "external_evidence" | "founder_assumption" | "mixed",
  { label: string; cls: string }
> = {
  external_evidence: {
    label: "External Evidence",
    cls: "border-blue-200 bg-blue-50 text-blue-800",
  },
  founder_assumption: {
    label: "Founder Assumption",
    cls: "border-violet-200 bg-violet-50 text-violet-900",
  },
  mixed: {
    label: "Evidence + Founder Judgment",
    cls: "border-amber-200 bg-amber-50 text-amber-900",
  },
};

const STEP_MANUAL_ANCHORS: Record<number, string> = {
  0: "step-0-concept-intake-framing-concepts-new",
  1: "pillar-1-founder-market-fit-15",
  2: "pillar-2-market-timing-why-now-10",
  3: "pillar-3-real-customer-pain-forum-research-core-needs-25",
  4: "pillar-4-competition-standout-advantage-15",
  5: "pillar-5-financial-viability-build-approach-20",
  6: "pillar-6-customer-growth-retention-platform-risk-15",
  7: "pillar-7-failure-audit-scorecard-final-call-0-decision-gate",
};

function statusLabel(status: ConceptStatus): string {
  const map: Record<ConceptStatus, string> = {
    backlog: "Backlog",
    in_progress: "In Progress",
    go: "GO",
    pivot: "PIVOT",
    no_go: "NO-GO",
  };
  return map[status] || status;
}

function statusPillCls(status: ConceptStatus): string {
  switch (status) {
    case "go":
      return "bg-emerald-100 text-emerald-900";
    case "pivot":
      return "bg-amber-100 text-amber-900";
    case "no_go":
      return "bg-red-100 text-red-900";
    case "backlog":
      return "bg-slate-100 text-slate-700";
    default:
      return "bg-blue-100 text-blue-900";
  }
}

function DesignationIcon({
  designation,
  className = "h-3 w-3",
}: {
  designation: FounderDesignation;
  className?: string;
}) {
  switch (designation) {
    case "promising":
      return <Star className={className} />;
    case "approved":
      return <CheckCircle2 className={className} />;
    case "rejected":
      return <Ban className={className} />;
  }
}

export function WorkspaceClient({
  initialConcept,
  offlineDemoMode,
  profileStore,
  initialPillar = 1,
}: WorkspaceClientProps) {
  const router = useRouter();
  const { isMobile } = useDevice();
  const [concept, setConcept] = useState<HydratedConcept>(initialConcept);
  const [activeStep, setActiveStep] = useState<number>(
    initialPillar >= 0 && initialPillar <= 7 ? initialPillar : 1
  );
  const [challengerOpen, setChallengerOpen] = useState(false);
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [adaptModalOpen, setAdaptModalOpen] = useState(false);
  const [adaptModalMode, setAdaptModalMode] = useState<"in_place" | "fork">("in_place");
  const [adaptModalIntent, setAdaptModalIntent] = useState("");
  const [adaptModalPreset, setAdaptModalPreset] = useState<AdaptModalPreset | null>(null);
  const [clearOverrideOnRerun, setClearOverrideOnRerun] = useState(false);
  const [showPivotHistory, setShowPivotHistory] = useState(false);
  const [step0Reason, setStep0Reason] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [toastMsg, setToastMsg] = useState("");
  const [forkedLink, setForkedLink] = useState<{
    id: string;
    title: string;
  } | null>(null);

  // Step 0 inline edit state
  const [editTitle, setEditTitle] = useState(initialConcept.title);
  const [editStatus, setEditStatus] = useState<ConceptStatus>(
    initialConcept.status
  );
  const [editDesignation, setEditDesignation] =
    useState<FounderDesignation | null>(initialConcept.founderDesignation);
  const [editArchetype, setEditArchetype] = useState<BusinessArchetype>(
    initialConcept.businessArchetype
  );
  const [editBrief, setEditBrief] = useState<ConceptBrief>(
    initialConcept.brief ?? {
      target_customer: "",
      core_problem_hypothesis: "",
      delivery_mechanism: "",
      monetization_model: "",
      founder_background: "",
    }
  );
  const [editOverrideText, setEditOverrideText] = useState(
    initialConcept.founderOverrideText ?? ""
  );
  const [editGoals, setEditGoals] = useState<ConceptGoals | null>(
    initialConcept.goals
  );
  const [savingBrief, setSavingBrief] = useState(false);

  // Inline note drafts for red flags & data gaps
  const [flagNotes, setFlagNotes] = useState<Record<string, string>>({});
  const [gapNotes, setGapNotes] = useState<Record<string, string>>({});
  const [queuedBuyerTerm, setQueuedBuyerTerm] = useState<{
    term: string;
    nonce: number;
  } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const activePillar: HydratedPillar | null =
    activeStep >= 1
      ? concept.pillars.find((p) => p.pillarNumber === activeStep) ?? null
      : null;

  const completedPillarsCount = concept.pillars.filter(
    (p) => p.status === "reviewed" || p.status === "draft"
  ).length;
  const reviewedPillarsCount = concept.pillars.filter(
    (p) => p.status === "reviewed"
  ).length;
  const progressPct = Math.round((completedPillarsCount / 7) * 100);
  const activeManualHref = `/manual#${STEP_MANUAL_ANCHORS[activeStep] ?? "part-3-pillar-by-pillar-theory-operator-guide"}`;

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? "" : cur));
    }, 5000);
  }

  function syncStep0FromConcept(next: HydratedConcept) {
    setEditTitle(next.title);
    setEditStatus(next.status);
    setEditDesignation(next.founderDesignation);
    setEditArchetype(next.businessArchetype);
    setEditBrief(
      next.brief ?? {
        target_customer: "",
        core_problem_hypothesis: "",
        delivery_mechanism: "",
        monetization_model: "",
        founder_background: "",
      }
    );
    setEditOverrideText(next.founderOverrideText ?? "");
    setEditGoals(next.goals);
    setStep0Reason("");
  }

  const activeInheritedProfile =
    profileStore.profiles.find((p) => p.id === editBrief.founder_profile_id) ??
    profileStore.profiles.find((p) => p.id === profileStore.activeProfileId) ??
    profileStore.profiles[0];

  const step0Diff = diffConceptModel(
    {
      title: concept.title,
      businessArchetype: concept.businessArchetype,
      brief: concept.brief,
      goals: concept.goals,
      founderOverrideText: concept.founderOverrideText,
    },
    {
      title: editTitle,
      businessArchetype: editArchetype,
      brief: editBrief,
      goals: editGoals,
      founderOverrideText: editOverrideText || null,
    }
  );
  const step0ImpactedRunPillars = step0Diff.recommendedAffectedPillars.filter(
    (num) => {
      const p = concept.pillars.find((x) => x.pillarNumber === num);
      return p && (p.synthesis !== null || p.aiScore !== null);
    }
  );

  function openAdaptModal(options?: {
    mode?: "in_place" | "fork";
    intent?: string;
    preset?: AdaptModalPreset | null;
  }) {
    setAdaptModalMode(options?.mode ?? "in_place");
    setAdaptModalIntent(options?.intent ?? "");
    setAdaptModalPreset(options?.preset ?? null);
    setAdaptModalOpen(true);
  }

  async function handleRunPillarAction(
    pillarNumber: number,
    options: {
      reuseExistingEvidence?: boolean;
      regenerateQueries?: boolean;
      clearPriorScoreOverride?: boolean;
    }
  ) {
    setBusyAction(true);
    setErrorMsg("");
    try {
      const res = await fetch(
        `/api/concepts/${concept.id}/pillars/${pillarNumber}/run`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            founderContextInput:
              concept.pillars.find((p) => p.pillarNumber === pillarNumber)
                ?.founderContextInput ?? undefined,
            reuseExistingEvidence: Boolean(options.reuseExistingEvidence),
            regenerateQueries: Boolean(options.regenerateQueries),
            clearPriorScoreOverride: Boolean(options.clearPriorScoreOverride),
          }),
        }
      );
      const json = await readApiJson<{
        concept: HydratedConcept;
        actualDataForSeoCost: number;
        offlineModeUsed: boolean;
      }>(res, `Failed to re-evaluate Pillar ${pillarNumber}.`);
      setConcept(json.concept);
      syncStep0FromConcept(json.concept);
      setClearOverrideOnRerun(false);
      const costStr = options.reuseExistingEvidence
        ? "Existing evidence reused ($0 DataForSEO)"
        : json.offlineModeUsed
          ? "Offline Demo ($0)"
          : `DataForSEO $${Number(json.actualDataForSeoCost || 0).toFixed(3)}`;
      showToast(`Pillar ${pillarNumber} updated (${costStr}).`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : `Failed to re-evaluate Pillar ${pillarNumber}.`
      );
    } finally {
      setBusyAction(false);
    }
  }

  async function patchConcept(body: Record<string, unknown>) {
    setErrorMsg("");
    const res = await fetch(`/api/concepts/${concept.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    let json: { concept: HydratedConcept };
    try {
      json = await readApiJson<{ concept: HydratedConcept }>(
        res,
        "Failed to update concept."
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to update concept.";
      setErrorMsg(msg);
      throw err;
    }
    const next = json.concept;
    setConcept(next);
    syncStep0FromConcept(next);
    return next;
  }

  async function patchPillarJudgment(
    pillarNumber: number,
    body: Record<string, unknown>
  ) {
    setErrorMsg("");
    const res = await fetch(
      `/api/concepts/${concept.id}/pillars/${pillarNumber}/judgment`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    );
    let json: { concept: HydratedConcept };
    try {
      json = await readApiJson<{ concept: HydratedConcept }>(
        res,
        "Failed to save pillar judgment."
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to save pillar judgment.";
      setErrorMsg(msg);
      throw err;
    }
    const next = json.concept;
    setConcept(next);
    return next;
  }

  async function handleSaveStep0() {
    setSavingBrief(true);
    try {
      await patchConcept({
        title: editTitle,
        status: editStatus,
        founderDesignation: editDesignation,
        businessArchetype: editArchetype,
        brief: editBrief,
        goals: editGoals,
        founderOverrideText: editOverrideText || null,
        adaptationReason: step0Reason.trim() || undefined,
      });
      showToast(
        step0Diff.hasMaterialChange && step0ImpactedRunPillars.length > 0
          ? `Brief saved (Rev ${concept.modelRevision + 1}). Flagged Pillar${
              step0ImpactedRunPillars.length === 1 ? "" : "s"
            } ${step0ImpactedRunPillars.join(", ")} for re-check.`
          : "Concept brief saved."
      );
    } finally {
      setSavingBrief(false);
    }
  }

  async function handleQuickDesignation(next: FounderDesignation | null) {
    setBusyAction(true);
    try {
      await patchConcept({ founderDesignation: next });
      const meta = getDesignationMeta(next);
      showToast(
        meta ? `Marked as ${meta.label}.` : "Cleared concept designation."
      );
    } finally {
      setBusyAction(false);
    }
  }

  async function handleAdoptWedge(wedge: WedgeCandidate) {
    setBusyAction(true);
    try {
      const nextBrief: ConceptBrief = {
        ...(concept.brief ?? editBrief),
        target_customer: wedge.target_customer,
        delivery_mechanism: wedge.delivery_and_monetization,
        monetization_model: wedge.delivery_and_monetization,
      };
      await patchConcept({
        title: wedge.name,
        brief: nextBrief,
        adaptationReason: `Adopted Wedge "${wedge.name}" during Pillar 1 Focus & Scope Check`,
      });
      showToast(`Adopted "${wedge.name}" as the primary concept focus.`);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleForkWedgeToBacklog(wedge: WedgeCandidate) {
    setBusyAction(true);
    setErrorMsg("");
    try {
      const res = await fetch(`/api/concepts/${concept.id}/fork`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "wedge_split",
          title: wedge.name,
          status: "backlog",
          briefOverride: {
            target_customer: wedge.target_customer,
            delivery_mechanism: wedge.delivery_and_monetization,
          },
          rawIntakeNote: `Split from "${concept.title}" during Pillar 1 Focus & Scope Check. Why distinct: ${wedge.why_distinct}`,
        }),
      });
      const json = await readApiJson<{ concept: HydratedConcept }>(
        res,
        "Failed to save wedge."
      );
      const forked = json.concept;
      setForkedLink({ id: forked.id, title: forked.title });
      showToast(`Saved "${forked.title}" to Portfolio Backlog.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to fork wedge."
      );
    } finally {
      setBusyAction(false);
    }
  }

  async function handleForkPivot(suggestion?: string) {
    setBusyAction(true);
    setErrorMsg("");
    try {
      const res = await fetch(`/api/concepts/${concept.id}/fork`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "pivot_v2",
          title: `${concept.title} (Pivot v2)`,
          status: "in_progress",
          briefOverride: suggestion
            ? {
                core_problem_hypothesis: `${
                  concept.brief?.core_problem_hypothesis ?? ""
                }\n\nPivot Direction: ${suggestion}`.trim(),
              }
            : undefined,
          rawIntakeNote: suggestion
            ? `Pivot v2 forked from "${concept.title}". Pivot thesis: ${suggestion}`
            : undefined,
        }),
      });
      const json = await readApiJson<{ concept: HydratedConcept }>(
        res,
        "Failed to fork pivot."
      );
      const forked = json.concept;
      router.push(`/concepts/${forked.id}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to fork pivot."
      );
    } finally {
      setBusyAction(false);
    }
  }

  async function updateRedFlag(
    flag: RedFlagItem,
    disposition: FlagDisposition,
    noteOverride?: string
  ) {
    if (!activePillar) return;
    const note =
      noteOverride !== undefined
        ? noteOverride
        : (flagNotes[flag.id] ?? flag.founder_note ?? "");
    const nextFlags = activePillar.redFlags.map((f) =>
      f.id === flag.id
        ? { ...f, disposition, founder_note: note.trim() || undefined }
        : f
    );
    await patchPillarJudgment(activePillar.pillarNumber, {
      redFlags: nextFlags,
    });
    showToast(`Red flag marked "${disposition}". Scorecard updated.`);
  }

  async function updateDataGap(
    gap: DataGapItem,
    disposition: FlagDisposition,
    noteOverride?: string
  ) {
    if (!activePillar) return;
    const note =
      noteOverride !== undefined
        ? noteOverride
        : (gapNotes[gap.id] ?? gap.founder_note ?? "");
    const nextGaps = activePillar.dataGaps.map((g) =>
      g.id === gap.id
        ? { ...g, disposition, founder_note: note.trim() || undefined }
        : g
    );
    await patchPillarJudgment(activePillar.pillarNumber, {
      dataGaps: nextGaps,
    });
    showToast(`Data gap marked "${disposition}".`);
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-3.5rem)] w-full max-w-[1440px] flex-col lg:flex-row">
      {/* MOBILE HEADER + STICKY HORIZONTAL STEPPER */}
      {isMobile ? (
        <>
          {/* Compact Concept Identity Header */}
          <div className="w-full min-w-0 border-b border-slate-200 bg-white px-3.5 py-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h1 className="break-words text-sm font-bold leading-snug text-slate-900">
                  {concept.title}
                </h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                  <span>{ARCHETYPE_LABELS[concept.businessArchetype]}</span>
                  {concept.modelRevision > 1 && (
                    <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-900">
                      Rev {concept.modelRevision}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusPillCls(
                    concept.status
                  )}`}
                >
                  {statusLabel(concept.status)}
                </span>
                {concept.founderDesignation &&
                  (() => {
                    const meta = getDesignationMeta(concept.founderDesignation);
                    if (!meta) return null;
                    return (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                      >
                        <DesignationIcon
                          designation={concept.founderDesignation}
                          className="h-2.5 w-2.5"
                        />
                        {meta.label}
                      </span>
                    );
                  })()}
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Founder designation">
              {FOUNDER_DESIGNATIONS.map((item) => {
                const active = concept.founderDesignation === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    disabled={busyAction}
                    aria-pressed={active}
                    onClick={() =>
                      handleQuickDesignation(active ? null : item.value)
                    }
                    className={`inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-md border px-2 py-1 text-[11px] transition disabled:opacity-60 ${
                      active ? item.activeButtonClass : item.idleButtonClass
                    }`}
                  >
                    <DesignationIcon designation={item.value} className="h-3 w-3 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px]">
                  <span className="text-slate-500">AI: </span>
                  <strong className="text-slate-900">
                    {concept.scorecard.total_scored_weight > 0
                      ? concept.scorecard.ai_baseline_score
                      : "—"}
                  </strong>
                </div>
                <div className="rounded-md border border-violet-200 bg-violet-50/70 px-2.5 py-1 text-[11px]">
                  <span className="text-violet-800">Adj: </span>
                  <strong className="text-violet-950">
                    {concept.scorecard.total_scored_weight > 0
                      ? concept.scorecard.adjusted_score
                      : "—"}
                  </strong>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <Link
                  href={`/concepts/${concept.id}/memo`}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Memo
                </Link>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => openAdaptModal({ mode: "in_place" })}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-900 hover:bg-blue-100 disabled:opacity-60"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Adapt
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => openAdaptModal({ mode: "fork" })}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  Fork
                </button>
              </div>
            </div>
          </div>

          {/* Sticky Horizontal Stepper Strip */}
          <div className="sticky top-14 z-20 w-full min-w-0 max-w-full border-b border-slate-200 bg-white/95 px-3.5 py-2 backdrop-blur">
            <nav
              aria-label="Concept Pillars"
              className="no-scrollbar flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto"
            >
              <button
                type="button"
                onClick={() => setActiveStep(0)}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs transition ${
                  activeStep === 0
                    ? "bg-blue-700 font-semibold text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${
                    activeStep === 0 ? "text-blue-100" : "text-emerald-600"
                  }`}
                />
                <span>0. Brief</span>
              </button>

              {PILLAR_DEFINITIONS.map((def) => {
                const p = concept.pillars.find(
                  (item) => item.pillarNumber === def.number
                );
                const effScore =
                  p?.founderScoreOverride ?? p?.aiScore ?? null;
                const activeFatals =
                  p?.redFlags.filter(
                    (f) => f.severity === "fatal" && f.disposition === "active"
                  ).length ?? 0;

                return (
                  <button
                    key={def.number}
                    type="button"
                    onClick={() => setActiveStep(def.number)}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs transition ${
                      activeStep === def.number
                        ? "bg-blue-700 font-semibold text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {p?.status === "reviewed" ? (
                      <CheckCircle2
                        className={`h-3.5 w-3.5 shrink-0 ${
                          activeStep === def.number
                            ? "text-emerald-200"
                            : "text-emerald-600"
                        }`}
                      />
                    ) : p?.status === "draft" ? (
                      <CircleDot
                        className={`h-3.5 w-3.5 shrink-0 ${
                          activeStep === def.number
                            ? "text-blue-100"
                            : "text-blue-600"
                        }`}
                      />
                    ) : (
                      <Circle
                        className={`h-3.5 w-3.5 shrink-0 ${
                          activeStep === def.number
                            ? "text-blue-200"
                            : "text-slate-400"
                        }`}
                      />
                    )}
                    <span>
                      {def.number}. {def.shortTitle}
                    </span>
                    {p?.isStale && (
                      <span
                        className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] leading-none font-bold text-amber-950"
                        title="Evaluated under a prior business model"
                      >
                        *
                      </span>
                    )}
                    {activeFatals > 0 && (
                      <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] leading-none font-bold text-white">
                        !
                      </span>
                    )}
                    {def.number <= 6 && effScore !== null && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold ${
                          activeStep === def.number
                            ? "bg-blue-900/60 text-white"
                            : "bg-white text-slate-700"
                        }`}
                      >
                        {effScore}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </>
      ) : (
        /* DESKTOP ZONE 1: Left Pillar Stepper Rail */
        <aside className="w-full shrink-0 border-b border-slate-200 bg-white lg:w-72 lg:border-r lg:border-b-0">
          <div className="sticky top-14 flex flex-col gap-4 p-4 lg:max-h-[calc(100vh-3.5rem)] lg:overflow-y-auto">
            {/* Concept Identity Header */}
            <div className="space-y-2 border-b border-slate-100 pb-3">
              <div className="flex items-start justify-between gap-2">
                <h1 className="text-sm font-bold leading-snug text-slate-900">
                  {concept.title}
                </h1>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusPillCls(
                    concept.status
                  )}`}
                >
                  {statusLabel(concept.status)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                <span>{ARCHETYPE_LABELS[concept.businessArchetype]}</span>
                {concept.modelRevision > 1 && (
                  <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-900">
                    Rev {concept.modelRevision}
                  </span>
                )}
              </div>

              {/* Quick Founder Designation */}
              <div
                className="flex items-center gap-1 pt-1"
                role="group"
                aria-label="Founder designation"
              >
                {FOUNDER_DESIGNATIONS.map((item) => {
                  const active = concept.founderDesignation === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      disabled={busyAction}
                      aria-pressed={active}
                      title={
                        active
                          ? `Clear ${item.label} designation`
                          : item.shortDescription
                      }
                      onClick={() =>
                        handleQuickDesignation(active ? null : item.value)
                      }
                      className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10px] transition disabled:opacity-60 ${
                        active ? item.activeButtonClass : item.idleButtonClass
                      }`}
                    >
                      <DesignationIcon
                        designation={item.value}
                        className="h-2.5 w-2.5 shrink-0"
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Validation Progress Bar (mirrors Niche-Directory-Builder Playbook Progress) */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700">
                    Validation Progress
                  </span>
                  <span className="font-bold text-blue-700">
                    {completedPillarsCount}/7
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="mt-1 text-[10px] text-slate-500">
                  {reviewedPillarsCount} reviewed · {completedPillarsCount} run
                </div>
              </div>

              {/* Dual Score Mini-Bar */}
              <div className="grid grid-cols-2 gap-1.5 pt-1 text-center">
                <div className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5">
                  <div className="text-[10px] font-medium text-slate-500">
                    AI Baseline
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {concept.scorecard.total_scored_weight > 0
                      ? concept.scorecard.ai_baseline_score
                      : "—"}
                  </div>
                </div>
                <div className="rounded-md border border-violet-200 bg-violet-50/70 px-2 py-1.5">
                  <div className="text-[10px] font-medium text-violet-800">
                    Founder Adj.
                  </div>
                  <div className="text-sm font-bold text-violet-950">
                    {concept.scorecard.total_scored_weight > 0
                      ? concept.scorecard.adjusted_score
                      : "—"}
                  </div>
                </div>
              </div>
            </div>

            {/* Stepper Navigation (Non-Blocking) */}
            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => setActiveStep(0)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                  activeStep === 0
                    ? "bg-blue-50 font-semibold text-blue-900 ring-1 ring-blue-200"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>0. Concept Brief</span>
                </span>
                <span className="text-[10px] text-slate-400">Edit</span>
              </button>

              {PILLAR_DEFINITIONS.map((def) => {
                const p = concept.pillars.find(
                  (item) => item.pillarNumber === def.number
                );
                const effScore =
                  p?.founderScoreOverride ?? p?.aiScore ?? null;
                const isOverridden =
                  p?.founderScoreOverride !== null &&
                  p?.founderScoreOverride !== undefined;
                const activeFatals =
                  p?.redFlags.filter(
                    (f) => f.severity === "fatal" && f.disposition === "active"
                  ).length ?? 0;
                const activeWarns =
                  p?.redFlags.filter(
                    (f) =>
                      f.severity === "warning" && f.disposition === "active"
                  ).length ?? 0;

                return (
                  <button
                    key={def.number}
                    type="button"
                    onClick={() => setActiveStep(def.number)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition ${
                      activeStep === def.number
                        ? "bg-blue-50 font-semibold text-blue-900 ring-1 ring-blue-200"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {p?.status === "reviewed" ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      ) : p?.status === "draft" ? (
                        <CircleDot className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                      ) : (
                        <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                      )}
                      <span className="truncate">
                        {def.number}. {def.shortTitle}
                      </span>
                    </span>

                    <span className="flex shrink-0 items-center gap-1">
                      {p?.isStale && (
                        <span
                          className="rounded bg-amber-100 px-1 py-0.5 text-[10px] font-bold text-amber-900"
                          title="Evaluated under a prior business model"
                        >
                          Old
                        </span>
                      )}
                      {activeFatals > 0 && (
                        <span
                          className="rounded bg-red-100 px-1 py-0.5 text-[10px] font-bold text-red-800"
                          title={`${activeFatals} active fatal flag(s)`}
                        >
                          !
                        </span>
                      )}
                      {activeFatals === 0 && activeWarns > 0 && (
                        <span
                          className="rounded bg-amber-100 px-1 py-0.5 text-[10px] font-semibold text-amber-800"
                          title={`${activeWarns} active warning(s)`}
                        >
                          {activeWarns}
                        </span>
                      )}
                      {def.number <= 6 && effScore !== null && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            isOverridden
                              ? "bg-violet-100 text-violet-900"
                              : "bg-slate-100 text-slate-700"
                          }`}
                          title={
                            isOverridden
                              ? `Founder Override (AI was ${p?.aiScore})`
                              : "AI Evidence Score"
                          }
                        >
                          {effScore}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Contextual Manual Quick Access (mirrors Niche-Directory-Builder Sidebar) */}
            <Link
              href={activeManualHref}
              className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/60 px-3 py-2 text-xs font-semibold text-indigo-900 transition hover:bg-indigo-100"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <BookOpen className="h-3.5 w-3.5 shrink-0 text-indigo-700" />
                <span className="truncate">
                  {activeStep === 0 ? "Step 0 Guide" : `Pillar ${activeStep} Manual`}
                </span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
            </Link>

            {/* Secondary Actions */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              {concept.businessArchetype === "marketplace_directory" && (
                <button
                  type="button"
                  onClick={() => setHandoffOpen(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-800"
                >
                  <Workflow className="h-3.5 w-3.5" />
                  Export to Directory Builder
                </button>
              )}
              <button
                type="button"
                disabled={busyAction}
                onClick={() => openAdaptModal({ mode: "in_place" })}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-100 disabled:opacity-60"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Adapt Model &amp; Goals
              </button>
              <Link
                href={`/concepts/${concept.id}/memo`}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <FileText className="h-3.5 w-3.5" />
                Investor Memo &amp; Exports
              </Link>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => openAdaptModal({ mode: "fork" })}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
              >
                <GitBranch className="h-3.5 w-3.5" />
                Fork Variant (Keep Research)
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* ZONE 2: Center Evidence & Judgment Canvas */}
      <main className="w-full min-w-0 flex-1 bg-slate-50/50 p-3.5 sm:p-6">
        <div className="mx-auto w-full min-w-0 max-w-4xl space-y-4 sm:space-y-5">
          {/* Active Step Header */}
          <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-start sm:gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold tracking-wide text-blue-700 uppercase">
                {activeStep === 0
                  ? "Step 0 · Framing"
                  : `Pillar ${activeStep} of 7`}
              </div>
              <h2 className="mt-0.5 break-words text-lg font-bold text-slate-900 sm:text-xl">
                {PILLAR_TITLES[activeStep]}
              </h2>
              {activeStep >= 1 && (
                <p className="mt-0.5 text-xs text-slate-600">
                  {getPillarDefinition(activeStep).subtitle}
                </p>
              )}
            </div>

            <div className="flex w-full max-w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
              {activeStep >= 1 && (
                <button
                  type="button"
                  onClick={() => openAdaptModal({ mode: "in_place" })}
                  className="inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs font-semibold text-blue-900 shadow-2xs transition hover:bg-blue-100 sm:min-h-0"
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                  Adapt Model
                </button>
              )}
              <Link
                href={activeManualHref}
                className="inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-semibold text-indigo-800 shadow-2xs transition hover:bg-indigo-100 sm:min-h-0"
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                {activeStep === 0 ? "Step 0 Guide" : `Pillar ${activeStep} Manual`}
              </Link>
              {activeStep >= 1 && (
                <button
                  type="button"
                  onClick={() => setChallengerOpen((v) => !v)}
                  className={`inline-flex min-h-[40px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium shadow-2xs transition sm:min-h-0 sm:flex-none ${
                    challengerOpen
                      ? "border-amber-300 bg-amber-50 text-amber-900"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <MessageSquareWarning className="h-4 w-4 shrink-0 text-amber-700" />
                  {challengerOpen
                    ? "Hide Devil's Advocate"
                    : "Open Devil's Advocate"}
                </button>
              )}
            </div>
          </div>

          {/* Alerts / Toasts */}
          {errorMsg && (
            <div className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              <span className="min-w-0 flex-1 break-words">{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg("")}
                className="shrink-0 font-semibold hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {toastMsg && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
              <span className="min-w-0 break-words">{toastMsg}</span>
              {forkedLink && (
                <Link
                  href={`/concepts/${forkedLink.id}`}
                  className="underline hover:text-emerald-700"
                >
                  Open &ldquo;{forkedLink.title}&rdquo; &rarr;
                </Link>
              )}
            </div>
          )}

          {/* STEP 0: Concept Brief & Archetype Inline Editor */}
          {activeStep === 0 && (
            <div className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="min-w-0 sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Concept Title
                  </label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Business Model Type (Shapes Pillar 5 Build Advice)
                  </label>
                  <select
                    value={editArchetype}
                    onChange={(e) =>
                      setEditArchetype(e.target.value as BusinessArchetype)
                    }
                    className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {Object.entries(ARCHETYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Portfolio Status
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) =>
                      setEditStatus(e.target.value as ConceptStatus)
                    }
                    className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="backlog">Backlog</option>
                    <option value="in_progress">In Progress</option>
                    <option value="go">GO</option>
                    <option value="pivot">PIVOT</option>
                    <option value="no_go">NO-GO</option>
                  </select>
                </div>
                <div className="min-w-0 sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Founder Designation (Optional Triage)
                  </label>
                  <select
                    value={editDesignation ?? ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditDesignation(
                        val ? (val as FounderDesignation) : null
                      );
                    }}
                    className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="">Unreviewed (No designation)</option>
                    {FOUNDER_DESIGNATIONS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label} — {item.shortDescription}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-3 border-t border-slate-100 pt-4">
                {(
                  [
                    { key: "target_customer", label: "Target Customer" },
                    {
                      key: "core_problem_hypothesis",
                      label: "Core Problem Hypothesis",
                    },
                    { key: "delivery_mechanism", label: "Delivery Mechanism" },
                    { key: "monetization_model", label: "Monetization Model" },
                    {
                      key: "founder_background",
                      label: "Concept-Specific Founder Background",
                    },
                  ] as const
                ).map((field) => (
                  <div key={field.key}>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      {field.label}
                    </label>
                    <textarea
                      rows={2}
                      value={editBrief[field.key]}
                      onChange={(e) =>
                        setEditBrief({
                          ...editBrief,
                          [field.key]: e.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                ))}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-violet-900">
                    Concept-Level Founder Overrides &amp; Constraints (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={editOverrideText}
                    onChange={(e) => setEditOverrideText(e.target.value)}
                    placeholder="Override global Founder Profile constraints for this specific idea (e.g., partner will handle cold outbound, $10k dedicated budget)..."
                    className="w-full rounded-lg border border-violet-200 bg-violet-50/30 px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                {/* Linked Founder Profile Preset */}
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Linked Founder Profile Preset
                  </label>
                  <select
                    value={editBrief.founder_profile_id ?? activeInheritedProfile.id}
                    onChange={(e) =>
                      setEditBrief({
                        ...editBrief,
                        founder_profile_id: e.target.value,
                      })
                    }
                    className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {profileStore.profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                        {p.id === profileStore.activeProfileId
                          ? " (Active Default)"
                          : ""}{" "}
                        — {p.time_budget_hours_wk}h/wk, $
                        {p.capital_budget_usd.toLocaleString()}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Concept Goals & Monetization Flexibility */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <h3 className="mb-3 text-xs font-bold tracking-wide text-slate-700 uppercase">
                    Concept Goals &amp; Profile Overrides
                  </h3>
                  <ConceptGoalsEditor
                    value={editGoals}
                    onChange={setEditGoals}
                    inheritedProfile={activeInheritedProfile}
                    compact
                  />
                </div>

                {/* Live Impact Notice when editing Step 0 midstream */}
                {step0Diff.hasMaterialChange && (
                  <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs">
                    <div className="font-semibold text-amber-950">
                      Model Changed — Saving will advance to Rev{" "}
                      {concept.modelRevision + 1}
                    </div>
                    <p className="text-[11px] text-amber-900">
                      {step0Diff.changesSummary}
                      {step0ImpactedRunPillars.length > 0
                        ? ` · Will flag Pillar${
                            step0ImpactedRunPillars.length === 1 ? "" : "s"
                          } ${step0ImpactedRunPillars.join(", ")} for re-check.`
                        : ""}
                    </p>
                    <input
                      type="text"
                      value={step0Reason}
                      onChange={(e) => setStep0Reason(e.target.value)}
                      placeholder="Optional 1-line reason for this shift (recorded in Evolution Log)..."
                      className="w-full min-w-0 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                )}

                {/* Collapsible Business Model Evolution Log */}
                {concept.pivotHistory.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-white">
                    <button
                      type="button"
                      onClick={() => setShowPivotHistory((v) => !v)}
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <History className="h-3.5 w-3.5 text-blue-700" />
                        Business Model Evolution Log ({concept.pivotHistory.length}{" "}
                        revision{concept.pivotHistory.length === 1 ? "" : "s"})
                      </span>
                      {showPivotHistory ? (
                        <ChevronUp className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      )}
                    </button>
                    {showPivotHistory && (
                      <div className="space-y-2 border-t border-slate-200 p-3.5 text-xs">
                        {[...concept.pivotHistory].reverse().map((entry) => (
                          <div
                            key={entry.id}
                            className="rounded-lg border border-slate-200 bg-slate-50/60 p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900">
                                Rev {entry.revision}
                                {entry.trigger_pillar
                                  ? ` · From Pillar ${entry.trigger_pillar}`
                                  : ""}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {new Date(entry.created_at).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-800">
                              <strong>Reason:</strong> {entry.reason}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-600">
                              {entry.changes_summary}
                            </p>
                            {entry.affected_pillars.length > 0 && (
                              <p className="mt-0.5 text-[11px] text-amber-800">
                                Impacted Pillars:{" "}
                                {entry.affected_pillars
                                  .map((n) => `P${n}`)
                                  .join(", ")}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <button
                  type="button"
                  disabled={savingBrief}
                  onClick={handleSaveStep0}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 sm:min-h-0 sm:w-auto"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingBrief ? "Saving..." : "Save Brief"}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStep(1)}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 sm:min-h-0 sm:w-auto"
                >
                  Continue to Pillar 1
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* PILLARS 1-7 */}
          {activeStep >= 1 && activePillar && (
            <>
              {/* Stale Pillar Action Banner */}
              {activePillar.isStale && (
                <div className="min-w-0 space-y-2.5 rounded-xl border-2 border-amber-300 bg-amber-50/80 p-4 text-xs shadow-2xs">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-amber-950">
                        Evaluated under prior model (Rev{" "}
                        {activePillar.evaluatedModelRevision ?? 1} &rarr; Rev{" "}
                        {concept.modelRevision})
                      </div>
                      {activePillar.staleReason && (
                        <p className="mt-0.5 break-words text-amber-900">
                          {activePillar.staleReason}
                        </p>
                      )}
                    </div>
                  </div>

                  {activePillar.founderScoreOverride !== null && (
                    <label className="flex cursor-pointer items-center gap-2 rounded-md border border-amber-200 bg-white/80 px-2.5 py-1.5 text-[11px] text-amber-950">
                      <input
                        type="checkbox"
                        checked={clearOverrideOnRerun}
                        onChange={(e) =>
                          setClearOverrideOnRerun(e.target.checked)
                        }
                        className="h-3.5 w-3.5 shrink-0 rounded border-amber-400"
                      />
                      <span>
                        Clear prior score override (
                        {activePillar.founderScoreOverride}/100) when re-running
                        (unchecked preserves your override)
                      </span>
                    </label>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        handleRunPillarAction(activeStep, {
                          regenerateQueries: true,
                          clearPriorScoreOverride: clearOverrideOnRerun,
                        })
                      }
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 sm:min-h-0"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Regenerate Queries &amp; Re-Run
                    </button>
                    {activePillar.evidence.length > 0 && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          handleRunPillarAction(activeStep, {
                            reuseExistingEvidence: true,
                            clearPriorScoreOverride: clearOverrideOnRerun,
                          })
                        }
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-400 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-100 disabled:opacity-60 sm:min-h-0"
                      >
                        Re-Evaluate Existing Evidence ($0)
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={async () => {
                        setBusyAction(true);
                        try {
                          await patchPillarJudgment(activeStep, {
                            acknowledgeStale: true,
                          });
                          showToast(
                            `Pillar ${activeStep} marked still valid for Rev ${concept.modelRevision}.`
                          );
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:min-h-0"
                    >
                      Mark Still Valid
                    </button>
                  </div>
                </div>
              )}

              {/* Pre-Run Founder Context + Editable Query Preview + Run Trigger */}
              <QueryPreviewPanel
                conceptId={concept.id}
                def={getPillarDefinition(activeStep)}
                initialContext={activePillar.founderContextInput ?? ""}
                initialPlan={
                  activePillar.isStale && !activePillar.proposedQueries
                    ? null
                    : (activePillar.proposedQueries ??
                      activePillar.executedQueries)
                }
                hasSynthesis={Boolean(activePillar.synthesis)}
                hasEvidence={activePillar.evidence.length > 0}
                isStale={activePillar.isStale}
                offlineDemoMode={offlineDemoMode}
                queuedBuyerTerm={activeStep === 4 ? queuedBuyerTerm : null}
                onSaveContext={async (ctx) => {
                  await patchPillarJudgment(activeStep, {
                    founderContextInput: ctx,
                  });
                  showToast("Founder context saved.");
                }}
                onReevaluateExisting={() =>
                  handleRunPillarAction(activeStep, {
                    reuseExistingEvidence: true,
                    clearPriorScoreOverride: clearOverrideOnRerun,
                  })
                }
                onRunComplete={(payload) => {
                  const nextConcept = payload.concept as HydratedConcept;
                  setConcept(nextConcept);
                  const costStr = payload.offlineModeUsed
                    ? "Offline Demo ($0)"
                    : `DataForSEO $${Number(payload.actualDataForSeoCost || 0).toFixed(3)}`;
                  showToast(`Pillar ${activeStep} completed (${costStr}).`);
                }}
                onError={(msg) => setErrorMsg(msg)}
              />

              {/* Pillar 1 Focus & Scope Check Banner */}
              {activeStep === 1 &&
                activePillar.synthesis?.wedge_split_detected &&
                activePillar.synthesis.wedge_candidates &&
                activePillar.synthesis.wedge_candidates.length > 0 && (
                  <div className="min-w-0 rounded-xl border-2 border-amber-300 bg-amber-50/60 p-4 shadow-2xs sm:p-5">
                    <div className="flex items-start gap-2.5">
                      <Split className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" />
                      <div className="min-w-0">
                        <h3 className="break-words text-sm font-bold text-amber-950">
                          Focus &amp; Scope Check: Multiple Distinct Businesses
                          Detected
                        </h3>
                        <p className="mt-0.5 text-xs text-amber-900">
                          Trying to validate two different buyers or business
                          models in one run muddies your scores. Pick one
                          primary focus now and save the others to your
                          Portfolio Backlog to test separately later.
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {activePillar.synthesis.wedge_candidates.map((w) => (
                        <div
                          key={w.id}
                          className={`flex min-w-0 flex-col justify-between rounded-lg border bg-white p-3.5 text-xs break-words ${
                            w.recommended
                              ? "border-amber-400 ring-1 ring-amber-200"
                              : "border-slate-200"
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900">
                                {w.name}
                              </span>
                              {w.recommended && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                  Recommended Primary
                                </span>
                              )}
                            </div>
                            <p className="text-slate-700">
                              <strong>Buyer:</strong> {w.target_customer}
                            </p>
                            <p className="text-slate-700">
                              <strong>Delivery:</strong>{" "}
                              {w.delivery_and_monetization}
                            </p>
                            <p className="text-slate-500">{w.why_distinct}</p>
                          </div>

                          <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2.5">
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => handleAdoptWedge(w)}
                              className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                            >
                              Adopt as Primary Focus
                            </button>
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => handleForkWedgeToBacklog(w)}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                            >
                              Save to Backlog
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* Pillar 7 Specialized Panel */}
              {activeStep === 7 && (
                <Pillar7Panel
                  concept={concept}
                  synthesis={
                    (activePillar.synthesis as Pillar7Synthesis | null) ?? null
                  }
                  onJumpToPillar={(num) => setActiveStep(num)}
                  onSaveWeights={async (weights: ScorecardWeights) => {
                    await patchConcept({ scorecardWeights: weights });
                    showToast("Scorecard weights normalized and saved.");
                  }}
                  onSaveFinalDecision={async (
                    verdict: VerdictValue,
                    convictionMemo: string
                  ) => {
                    await patchConcept({
                      founderVerdict: verdict,
                      founderConvictionMemo: convictionMemo,
                    });
                    showToast(
                      `Official Founder Call (${verdict}) recorded.`
                    );
                  }}
                  onAdaptSuggestion={(suggestion) =>
                    openAdaptModal({
                      mode: "in_place",
                      intent: suggestion,
                      preset: { reason: suggestion },
                    })
                  }
                  onForkPivot={(suggestion) => {
                    if (suggestion) {
                      openAdaptModal({
                        mode: "fork",
                        intent: suggestion,
                        preset: { reason: suggestion },
                      });
                    } else {
                      openAdaptModal({ mode: "fork" });
                    }
                  }}
                />
              )}

              {/* Pillar 4 Search & AI Market-Service Snapshot */}
              {activeStep === 4 &&
                activePillar.synthesis?.market_service_snapshot && (
                  <MarketServiceCard
                    snapshot={activePillar.synthesis.market_service_snapshot}
                    onUseBuyerTerm={(term) => {
                      setQueuedBuyerTerm({ term, nonce: Date.now() });
                      showToast(
                        `Added "${term}" to Pillar 4 queries — adjust to 3 phrases and click Re-Run Pillar 4 to test it.`
                      );
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  />
                )}

              {/* Pillar 5 Monetization Likelihood Advisory */}
              {activeStep === 5 &&
                activePillar.synthesis?.monetization_likelihood && (
                  <MonetizationLikelihoodCard
                    snapshot={activePillar.synthesis.monetization_likelihood}
                    onPivotToModel={({ channel }) => {
                      const preset = buildChannelPivotPreset({
                        channel,
                        snapshot: activePillar.synthesis!.monetization_likelihood!,
                        currentArchetype: concept.businessArchetype,
                      });
                      openAdaptModal({
                        mode: "in_place",
                        intent: preset.intent,
                        preset: {
                          archetype: preset.suggestedArchetype,
                          monetizationModel: preset.monetizationModel,
                          goalsPatch: preset.goalsPatch,
                          reason: preset.reason,
                        },
                      });
                    }}
                  />
                )}

              {/* Structured AI Synthesis Card */}
              {activePillar.synthesis && (
                <div className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 break-words shadow-2xs sm:p-5">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {activePillar.synthesis.headline}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700 [overflow-wrap:anywhere]">
                      {activePillar.synthesis.summary}
                    </p>
                  </div>

                  {activePillar.synthesis.key_findings &&
                    activePillar.synthesis.key_findings.length > 0 && (
                      <div className="space-y-3 border-t border-slate-100 pt-4">
                        {activePillar.synthesis.key_findings.map(
                          (section, idx) => {
                            const origin =
                              ORIGIN_BADGE[section.external_vs_founder] ??
                              ORIGIN_BADGE.mixed;
                            return (
                              <div
                                key={idx}
                                className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 sm:p-4"
                              >
                                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                  <h4 className="min-w-0 text-xs font-bold text-slate-900">
                                    {section.heading}
                                  </h4>
                                  <span
                                    className={`max-w-full rounded-full border px-2 py-0.5 text-[10px] font-semibold ${origin.cls}`}
                                  >
                                    {origin.label}
                                  </span>
                                </div>
                                <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700 [overflow-wrap:anywhere]">
                                  {(section.bullets ?? []).map((b, bIdx) => (
                                    <li key={bIdx}>{b}</li>
                                  ))}
                                </ul>
                              </div>
                            );
                          }
                        )}
                      </div>
                    )}
                </div>
              )}

              {/* Red Flags & [DATA GAP] Dispositions */}
              {(activePillar.redFlags.length > 0 ||
                activePillar.dataGaps.length > 0) && (
                <div className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Red Flags &amp; Data Gaps — Founder Dispositions
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      Mitigating or dismissing a fatal flag updates the
                      Founder-Adjusted score
                    </span>
                  </div>

                  {/* Red Flags */}
                  {activePillar.redFlags.length > 0 && (
                    <div className="space-y-3">
                      {activePillar.redFlags.map((flag, idx) => {
                        const isFatal = flag.severity === "fatal";
                        const noteVal =
                          flagNotes[flag.id] ?? flag.founder_note ?? "";
                        return (
                          <div
                            key={flag.id}
                            className={`min-w-0 rounded-lg border p-3.5 text-xs ${
                              flag.disposition !== "active"
                                ? "border-emerald-200 bg-emerald-50/30"
                                : isFatal
                                  ? "border-red-300 bg-red-50/40"
                                  : "border-amber-200 bg-amber-50/40"
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex min-w-0 flex-wrap items-center gap-2">
                                {isFatal ? (
                                  <ShieldAlert className="h-4 w-4 shrink-0 text-red-700" />
                                ) : (
                                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                                )}
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                  Red Flag #{idx + 1}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                    isFatal
                                      ? "bg-red-100 text-red-900"
                                      : "bg-amber-100 text-amber-900"
                                  }`}
                                >
                                  {flag.severity}
                                </span>
                                <span className="min-w-0 break-words font-semibold text-slate-900">
                                  {flag.title}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1">
                                {(
                                  ["active", "mitigated", "dismissed"] as const
                                ).map((disp) => (
                                  <button
                                    key={disp}
                                    type="button"
                                    onClick={() => updateRedFlag(flag, disp)}
                                    className={`rounded px-2 py-0.5 text-[11px] font-medium capitalize transition ${
                                      flag.disposition === disp
                                        ? disp === "active"
                                          ? "bg-slate-900 text-white"
                                          : "bg-emerald-700 text-white"
                                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                                    }`}
                                  >
                                    {disp}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <p className="mt-1.5 leading-relaxed break-words text-slate-700 [overflow-wrap:anywhere]">
                              {flag.detail}
                            </p>

                            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                              <input
                                type="text"
                                value={noteVal}
                                onChange={(e) =>
                                  setFlagNotes({
                                    ...flagNotes,
                                    [flag.id]: e.target.value,
                                  })
                                }
                                placeholder="Founder mitigation plan or why you disagree with this flag..."
                                className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 sm:py-1"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateRedFlag(
                                    flag,
                                    flag.disposition,
                                    noteVal
                                  )
                                }
                                className="min-h-[38px] shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 sm:px-2.5 sm:py-1 sm:text-[11px]"
                              >
                                Save Note
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Data Gaps */}
                  {activePillar.dataGaps.length > 0 && (
                    <div className="space-y-3 border-t border-slate-100 pt-3">
                      <div className="text-xs font-semibold text-slate-700">
                        Explicit [DATA GAP] Items (Missing Public Data)
                      </div>
                      {activePillar.dataGaps.map((gap, idx) => {
                        const noteVal =
                          gapNotes[gap.id] ?? gap.founder_note ?? "";
                        return (
                          <div
                            key={gap.id}
                            className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex min-w-0 flex-wrap items-center gap-2">
                                <HelpCircle className="h-4 w-4 shrink-0 text-slate-500" />
                                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800">
                                  DATA GAP #{idx + 1}
                                </span>
                                <span className="min-w-0 break-words font-semibold text-slate-900">
                                  {gap.topic}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1">
                                {(
                                  ["active", "mitigated", "dismissed"] as const
                                ).map((disp) => (
                                  <button
                                    key={disp}
                                    type="button"
                                    onClick={() => updateDataGap(gap, disp)}
                                    className={`rounded px-2 py-0.5 text-[11px] font-medium capitalize transition ${
                                      gap.disposition === disp
                                        ? disp === "active"
                                          ? "bg-slate-900 text-white"
                                          : "bg-emerald-700 text-white"
                                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                                    }`}
                                  >
                                    {disp}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <p className="mt-1.5 break-words text-slate-700 [overflow-wrap:anywhere]">
                              {gap.reason}
                            </p>
                            <p className="mt-1 break-words text-slate-600 [overflow-wrap:anywhere]">
                              <strong>Suggested Manual Check:</strong>{" "}
                              {gap.suggested_manual_check}
                            </p>
                            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                              <input
                                type="text"
                                value={noteVal}
                                onChange={(e) =>
                                  setGapNotes({
                                    ...gapNotes,
                                    [gap.id]: e.target.value,
                                  })
                                }
                                placeholder="Log manual check result or founder note..."
                                className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 sm:py-1"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateDataGap(gap, gap.disposition, noteVal)
                                }
                                className="min-h-[38px] shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 sm:px-2.5 sm:py-1 sm:text-[11px]"
                              >
                                Save Note
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Founder Judgment & Pillar Call Panel (for Pillars 1-6) */}
              {activeStep >= 1 && activeStep <= 6 && (
                <FounderJudgmentPanel
                  pillarNumber={activeStep}
                  aiScore={activePillar.aiScore}
                  aiRationale={
                    activePillar.synthesis?.ai_score_rationale ?? null
                  }
                  initialTakeaway={activePillar.operatorTakeawayMd ?? ""}
                  initialConviction={activePillar.founderConviction}
                  initialOverride={activePillar.founderScoreOverride}
                  initialOverrideReason={activePillar.overrideReason ?? ""}
                  status={activePillar.status}
                  isStale={activePillar.isStale}
                  onSaveJudgment={async (payload: {
                    operatorTakeawayMd: string;
                    founderConviction: FounderConviction;
                    founderScoreOverride: number | null;
                    overrideReason: string | null;
                    status?: "draft" | "reviewed";
                  }) => {
                    await patchPillarJudgment(activeStep, payload);
                    showToast(`Pillar ${activeStep} founder judgment saved.`);
                  }}
                  onGoNext={() => {
                    if (activeStep < 7) setActiveStep(activeStep + 1);
                  }}
                />
              )}

              {/* Raw Evidence & Founder Field Notes Panel */}
              <EvidenceTabsPanel
                evidence={activePillar.evidence}
                onAddFieldNote={async (note) => {
                  await patchPillarJudgment(activeStep, {
                    addFieldNote: note,
                  });
                  showToast("Founder field note added to evidence.");
                }}
                onRemoveEvidence={async (evidenceId) => {
                  await patchPillarJudgment(activeStep, {
                    removeEvidenceId: evidenceId,
                  });
                  showToast("Field note removed.");
                }}
              />

              {/* Desktop & Mobile Prev / Next Pillar Footer (matches Niche-Directory-Builder StageWorkspace) */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 pt-4 sm:gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setActiveStep(Math.max(0, activeStep - 1));
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="inline-flex min-h-[42px] min-w-[120px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 sm:min-w-0 sm:flex-none"
                >
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                  {activeStep === 1 ? "Step 0: Brief" : `Pillar ${activeStep - 1}`}
                </button>
                {activeStep < 7 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveStep(activeStep + 1);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="inline-flex min-h-[42px] min-w-[120px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 sm:min-h-0 sm:min-w-0 sm:flex-none"
                  >
                    Next: Pillar {activeStep + 1}
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                  </button>
                ) : (
                  <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto sm:flex-none">
                    {concept.businessArchetype === "marketplace_directory" && (
                      <button
                        type="button"
                        onClick={() => setHandoffOpen(true)}
                        className="inline-flex min-h-[42px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 sm:min-h-0 sm:flex-none"
                      >
                        <Workflow className="h-3.5 w-3.5 shrink-0" />
                        Directory Builder
                      </button>
                    )}
                    <Link
                      href={`/concepts/${concept.id}/memo`}
                      className="inline-flex min-h-[42px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 sm:min-h-0 sm:flex-none"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      Investor Memo
                    </Link>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </main>

      {/* ZONE 3: Collapsible Right AI Challenger Drawer */}
      <ChallengerDrawer
        conceptId={concept.id}
        pillarNumber={activeStep >= 1 ? activeStep : 1}
        open={challengerOpen && activeStep >= 1}
        onClose={() => setChallengerOpen(false)}
      />

      <DirectoryHandoffModal
        isOpen={handoffOpen}
        onClose={() => setHandoffOpen(false)}
        conceptId={concept.id}
        conceptTitle={concept.title}
      />

      <AdaptBusinessModelModal
        isOpen={adaptModalOpen}
        onClose={() => setAdaptModalOpen(false)}
        concept={concept}
        profileStore={profileStore}
        initialMode={adaptModalMode}
        triggerPillar={activeStep >= 1 ? activeStep : null}
        initialIntent={adaptModalIntent}
        initialPreset={adaptModalPreset}
        onAdapted={(updated, msg) => {
          setConcept(updated);
          syncStep0FromConcept(updated);
          showToast(msg);
        }}
        onForked={(forked) => {
          router.push(`/concepts/${forked.id}`);
        }}
      />
    </div>
  );
}
