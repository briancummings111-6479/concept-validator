"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  GitBranch,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { ConceptGoalsEditor } from "@/components/ConceptGoalsEditor";
import type { HydratedConcept } from "@/lib/concepts";
import { readApiJson } from "@/lib/http";
import {
  diffConceptModel,
  sanitizeConceptGoals,
} from "@/lib/model-adaptation";
import { ARCHETYPE_LABELS, PILLAR_TITLES } from "@/lib/pillars/definitions";
import type {
  BusinessArchetype,
  ConceptBrief,
  ConceptGoals,
  FounderProfileStore,
} from "@/lib/types";

export interface AdaptModalPreset {
  archetype?: BusinessArchetype;
  monetizationModel?: string;
  deliveryMechanism?: string;
  goalsPatch?: Partial<ConceptGoals>;
  reason?: string;
}

interface AdaptBusinessModelModalProps {
  isOpen: boolean;
  onClose: () => void;
  concept: HydratedConcept;
  profileStore: FounderProfileStore;
  initialMode?: "in_place" | "fork";
  triggerPillar?: number | null;
  initialIntent?: string;
  initialPreset?: AdaptModalPreset | null;
  onAdapted: (updated: HydratedConcept, message: string) => void;
  onForked: (forked: HydratedConcept) => void;
}

type ForkPillarStrategy = "full" | "evidence_only" | "fresh";

export function AdaptBusinessModelModal({
  isOpen,
  onClose,
  concept,
  profileStore,
  initialMode = "in_place",
  triggerPillar = null,
  initialIntent = "",
  initialPreset = null,
  onAdapted,
  onForked,
}: AdaptBusinessModelModalProps) {
  const [mode, setMode] = useState<"in_place" | "fork">(initialMode);
  const [intent, setIntent] = useState(initialIntent);
  const [drafting, setDrafting] = useState(false);
  const [draftNote, setDraftNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [title, setTitle] = useState(concept.title);
  const [forkTitle, setForkTitle] = useState(`${concept.title} (Model Variant)`);
  const [archetype, setArchetype] = useState<BusinessArchetype>(
    concept.businessArchetype
  );
  const [brief, setBrief] = useState<ConceptBrief>(
    concept.brief ?? {
      target_customer: "",
      core_problem_hypothesis: "",
      delivery_mechanism: "",
      monetization_model: "",
      founder_background: "",
    }
  );
  const [goals, setGoals] = useState<ConceptGoals | null>(concept.goals);
  const [overrideText, setOverrideText] = useState(
    concept.founderOverrideText ?? ""
  );
  const [reason, setReason] = useState("");
  const [clearStaleOverrides, setClearStaleOverrides] = useState(false);
  const [affectedOverride, setAffectedOverride] = useState<number[] | null>(null);
  const [forkStrategies, setForkStrategies] = useState<
    Record<number, ForkPillarStrategy>
  >({});

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setIntent(initialIntent);
    setDraftNote("");
    setError("");
    setShowAdvanced(false);
    setClearStaleOverrides(false);
    setAffectedOverride(null);

    const baseBrief: ConceptBrief = concept.brief ?? {
      target_customer: "",
      core_problem_hypothesis: "",
      delivery_mechanism: "",
      monetization_model: "",
      founder_background: "",
    };

    const nextArchetype = initialPreset?.archetype ?? concept.businessArchetype;
    const nextBrief: ConceptBrief = {
      ...baseBrief,
      ...(initialPreset?.monetizationModel
        ? { monetization_model: initialPreset.monetizationModel }
        : {}),
      ...(initialPreset?.deliveryMechanism
        ? { delivery_mechanism: initialPreset.deliveryMechanism }
        : {}),
    };
    const nextGoals = initialPreset?.goalsPatch
      ? sanitizeConceptGoals({
          ...(concept.goals ?? {}),
          ...initialPreset.goalsPatch,
        })
      : concept.goals;

    setTitle(concept.title);
    setForkTitle(`${concept.title} (Model Variant)`);
    setArchetype(nextArchetype);
    setBrief(nextBrief);
    setGoals(nextGoals);
    setOverrideText(concept.founderOverrideText ?? "");
    setReason(initialPreset?.reason ?? "");

    const initialStrategies: Record<number, ForkPillarStrategy> = {};
    for (const p of concept.pillars) {
      const hasRun = p.synthesis !== null || p.aiScore !== null;
      if (!hasRun) {
        initialStrategies[p.pillarNumber] = "fresh";
      } else if (p.pillarNumber === 2 || p.pillarNumber === 3) {
        initialStrategies[p.pillarNumber] = "full";
      } else if (p.pillarNumber === 4 && p.evidence.length > 0) {
        initialStrategies[p.pillarNumber] = "evidence_only";
      } else {
        initialStrategies[p.pillarNumber] = "fresh";
      }
    }
    setForkStrategies(initialStrategies);
  }, [isOpen, initialMode, initialIntent, initialPreset, concept]);

  const activeProfile = useMemo(() => {
    const id = brief.founder_profile_id;
    return (
      profileStore.profiles.find((p) => p.id === id) ??
      profileStore.profiles.find(
        (p) => p.id === profileStore.activeProfileId
      ) ??
      profileStore.profiles[0]
    );
  }, [brief.founder_profile_id, profileStore]);

  const diff = useMemo(
    () =>
      diffConceptModel(
        {
          title: concept.title,
          businessArchetype: concept.businessArchetype,
          brief: concept.brief,
          goals: concept.goals,
          founderOverrideText: concept.founderOverrideText,
        },
        {
          title,
          businessArchetype: archetype,
          brief,
          goals,
          founderOverrideText: overrideText || null,
        }
      ),
    [concept, title, archetype, brief, goals, overrideText]
  );

  const selectedAffected =
    affectedOverride ?? diff.recommendedAffectedPillars;

  if (!isOpen) return null;

  function toggleAffectedPillar(num: number) {
    const base = new Set(selectedAffected);
    if (base.has(num)) base.delete(num);
    else base.add(num);
    setAffectedOverride(Array.from(base).sort((a, b) => a - b));
  }

  async function handleQuickDraft() {
    if (!intent.trim()) {
      setError("Describe the shift first (e.g., \"Switch from workbook to display ads + affiliates\").");
      return;
    }
    setDrafting(true);
    setError("");
    setDraftNote("");
    try {
      const res = await fetch(`/api/concepts/${concept.id}/adapt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "draft",
          founderIntent: intent.trim(),
          triggerPillar,
        }),
      });
      const json = await readApiJson<{
        draft: {
          suggested_title: string;
          suggested_archetype: BusinessArchetype;
          suggested_brief: ConceptBrief;
          suggested_goals: ConceptGoals | null;
          reason: string;
          rationale: string;
          recommended_affected_pillars: number[];
          offline_fixture: boolean;
        };
      }>(res, "Failed to draft updated business model.");
      const d = json.draft;
      setTitle(d.suggested_title || concept.title);
      setArchetype(d.suggested_archetype);
      setBrief({
        ...d.suggested_brief,
        founder_profile_id: brief.founder_profile_id,
      });
      setGoals(d.suggested_goals);
      setReason(d.reason || intent.trim());
      setAffectedOverride(null);
      setDraftNote(d.rationale);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to draft model shift."
      );
    } finally {
      setDrafting(false);
    }
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError("");
    try {
      if (mode === "in_place") {
        const res = await fetch(`/api/concepts/${concept.id}/adapt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "apply",
            title,
            businessArchetype: archetype,
            brief,
            goals,
            founderOverrideText: overrideText.trim() || null,
            reason: reason.trim() || diff.changesSummary,
            triggerPillar,
            affectedPillars: selectedAffected,
            clearStaleOverrides,
          }),
        });
        const json = await readApiJson<{
          concept: HydratedConcept;
          pivotEntry: { revision: number } | null;
          affectedPillars: number[];
        }>(res, "Failed to adapt concept.");
        const msg = json.pivotEntry
          ? `Adapted to Rev ${json.pivotEntry.revision}. ${
              json.affectedPillars.length > 0
                ? `Flagged Pillar${json.affectedPillars.length === 1 ? "" : "s"} ${json.affectedPillars.join(", ")} for re-check.`
                : "No pillars marked outdated."
            }`
          : "Concept updated.";
        onAdapted(json.concept, msg);
        onClose();
      } else {
        const carryOverPillars = Object.entries(forkStrategies)
          .filter(([, s]) => s === "full")
          .map(([n]) => Number(n));
        const carryOverEvidenceOnlyPillars = Object.entries(forkStrategies)
          .filter(([, s]) => s === "evidence_only")
          .map(([n]) => Number(n));

        const res = await fetch(`/api/concepts/${concept.id}/fork`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "model_pivot",
            title: forkTitle.trim() || `${concept.title} (Model Variant)`,
            status: "in_progress",
            businessArchetype: archetype,
            briefOverride: brief,
            goalsOverride: goals,
            founderOverrideText: overrideText.trim() || null,
            pivotReason:
              reason.trim() ||
              intent.trim() ||
              diff.changesSummary ||
              `Forked model variant from "${concept.title}"`,
            carryOverPillars,
            carryOverEvidenceOnlyPillars,
          }),
        });
        const json = await readApiJson<{ concept: HydratedConcept }>(
          res,
          "Failed to fork model variant."
        );
        onForked(json.concept);
        onClose();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save model adaptation."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Adapt Business Model and Goals"
    >
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900">
              Adapt Business Model &amp; Goals
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Shift monetization, archetype, or concept-level goals midstream
              without losing valid research.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-w-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {/* Mode Toggle */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setMode("in_place")}
              className={`min-h-[42px] rounded-lg border px-3 py-2 text-left text-xs transition sm:min-h-0 ${
                mode === "in_place"
                  ? "border-blue-600 bg-blue-50 text-blue-950 ring-1 ring-blue-200"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <RefreshCw className="h-3.5 w-3.5" />
                Adapt In-Place (Rev {concept.modelRevision} &rarr;{" "}
                {concept.modelRevision + 1})
              </div>
              <div className="mt-0.5 text-[11px] opacity-80">
                Updates this concept, logs pivot history, and flags only impacted pillars.
              </div>
            </button>
            <button
              type="button"
              onClick={() => setMode("fork")}
              className={`min-h-[42px] rounded-lg border px-3 py-2 text-left text-xs transition sm:min-h-0 ${
                mode === "fork"
                  ? "border-violet-600 bg-violet-50 text-violet-950 ring-1 ring-violet-200"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <GitBranch className="h-3.5 w-3.5" />
                Fork Variant (Keep Research)
              </div>
              <div className="mt-0.5 text-[11px] opacity-80">
                Creates a new concept to compare side-by-side in /compare while carrying over evidence.
              </div>
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}

          {/* AI Quick-Draft Bar */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5">
            <label className="mb-1.5 block text-xs font-semibold text-indigo-950">
              Quick-Draft Shift with AI (Optional)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={intent}
                onChange={(e) => setIntent(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && intent.trim() && !drafting) {
                    handleQuickDraft();
                  }
                }}
                placeholder='e.g., "Switch from selling a $29 workbook to a free display ads + affiliate site"'
                className="min-w-0 flex-1 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs text-slate-900"
              />
              <button
                type="button"
                disabled={drafting || !intent.trim()}
                onClick={handleQuickDraft}
                className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 sm:min-h-0"
              >
                {drafting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Drafting...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Draft Updated Model
                  </>
                )}
              </button>
            </div>
            {draftNote && (
              <p className="mt-2 text-[11px] leading-relaxed text-indigo-900">
                <strong>AI Draft:</strong> {draftNote}
              </p>
            )}
          </div>

          {mode === "fork" && (
            <div className="min-w-0">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                New Variant Title
              </label>
              <input
                type="text"
                value={forkTitle}
                onChange={(e) => setForkTitle(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>
          )}

          {/* Core Model Fields */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0 sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Business Model Type (Shapes Pillar 5 Build &amp; Monetization Advice)
              </label>
              <select
                value={archetype}
                onChange={(e) =>
                  setArchetype(e.target.value as BusinessArchetype)
                }
                className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {Object.entries(ARCHETYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Monetization Model
              </label>
              <textarea
                rows={2}
                value={brief.monetization_model}
                onChange={(e) =>
                  setBrief({ ...brief, monetization_model: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Delivery Mechanism
              </label>
              <textarea
                rows={2}
                value={brief.delivery_mechanism}
                onChange={(e) =>
                  setBrief({ ...brief, delivery_mechanism: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>
          </div>

          {/* Concept Goals & Overrides */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
            <h3 className="mb-3 text-xs font-bold tracking-wide text-slate-700 uppercase">
              Concept Goals &amp; Profile Overrides
            </h3>
            <ConceptGoalsEditor
              value={goals}
              onChange={setGoals}
              inheritedProfile={activeProfile}
              compact
            />
          </div>

          {/* Collapsible Advanced Brief Fields */}
          <div className="rounded-xl border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <span>Advanced Brief &amp; Profile Fields (Title, Customer, Problem, Profile)</span>
              {showAdvanced ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>
            {showAdvanced && (
              <div className="space-y-3 border-t border-slate-200 p-3.5">
                {mode === "in_place" && (
                  <div className="min-w-0">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Concept Title
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                )}
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Target Customer
                  </label>
                  <textarea
                    rows={2}
                    value={brief.target_customer}
                    onChange={(e) =>
                      setBrief({ ...brief, target_customer: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Core Problem Hypothesis
                  </label>
                  <textarea
                    rows={2}
                    value={brief.core_problem_hypothesis}
                    onChange={(e) =>
                      setBrief({
                        ...brief,
                        core_problem_hypothesis: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Linked Founder Profile Preset
                  </label>
                  <select
                    value={brief.founder_profile_id ?? activeProfile.id}
                    onChange={(e) =>
                      setBrief({
                        ...brief,
                        founder_profile_id: e.target.value,
                      })
                    }
                    className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {profileStore.profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                        {p.id === profileStore.activeProfileId
                          ? " (Active Default)"
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Per-Concept Founder Override Note
                  </label>
                  <textarea
                    rows={2}
                    value={overrideText}
                    onChange={(e) => setOverrideText(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Reason for Audit Log */}
          <div className="min-w-0">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Why are you shifting? (Recorded in Evolution Log &amp; Memo)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Pillar 5 showed higher RPM & affiliate upside than a one-time workbook"
              className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          {/* Impact Preview (In-Place) or Carry-Over Selector (Fork) */}
          {mode === "in_place" ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 text-xs">
              <div className="font-semibold text-amber-950">
                Pillar Impact Preview
              </div>
              <p className="mt-0.5 text-[11px] text-amber-900">
                {diff.hasMaterialChange
                  ? diff.changesSummary
                  : "Change archetype, brief, goals, or overrides above to log a new revision."}
              </p>

              <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {concept.pillars.map((p) => {
                  const isChecked = selectedAffected.includes(p.pillarNumber);
                  const hasRun = p.synthesis !== null || p.aiScore !== null;
                  return (
                    <label
                      key={p.pillarNumber}
                      className={`flex min-h-[34px] cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-[11px] sm:min-h-0 ${
                        isChecked
                          ? "border-amber-300 bg-white text-amber-950"
                          : "border-slate-200 bg-slate-50/70 text-slate-600"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleAffectedPillar(p.pillarNumber)}
                        className="h-3.5 w-3.5 shrink-0 rounded border-amber-300 accent-amber-700"
                      />
                      <span className="min-w-0 flex-1 truncate font-medium">
                        P{p.pillarNumber}: {PILLAR_TITLES[p.pillarNumber]}
                      </span>
                      <span className="shrink-0 text-[10px]">
                        {isChecked
                          ? hasRun
                            ? "Flag outdated"
                            : "Reset queries"
                          : hasRun
                            ? "Keep valid"
                            : "Not run"}
                      </span>
                    </label>
                  );
                })}
              </div>

              {diff.hasMaterialChange &&
                concept.pillars.some(
                  (p) =>
                    selectedAffected.includes(p.pillarNumber) &&
                    p.founderScoreOverride !== null
                ) && (
                  <label className="mt-3 flex cursor-pointer items-center gap-2 border-t border-amber-200 pt-2.5 text-[11px] text-amber-950">
                    <input
                      type="checkbox"
                      checked={clearStaleOverrides}
                      onChange={(e) => setClearStaleOverrides(e.target.checked)}
                      className="h-3.5 w-3.5 shrink-0 rounded border-amber-400"
                    />
                    <span>
                      Also clear prior founder score overrides on impacted pillars (unchecked preserves your overrides)
                    </span>
                  </label>
                )}
            </div>
          ) : (
            <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-3.5 text-xs">
              <div className="font-semibold text-violet-950">
                Choose Existing Research to Carry Into Variant
              </div>
              <p className="mt-0.5 text-[11px] text-violet-900">
                Keep valid market timing and customer pain notes, carry raw SERP evidence for $0 re-scoring, and re-run only what changes.
              </p>
              <div className="mt-2.5 space-y-1.5">
                {concept.pillars.map((p) => {
                  const hasRun =
                    p.synthesis !== null ||
                    p.aiScore !== null ||
                    p.evidence.length > 0;
                  const strat = forkStrategies[p.pillarNumber] ?? "fresh";
                  return (
                    <div
                      key={p.pillarNumber}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="min-w-0 flex-1 truncate font-medium text-slate-800">
                        P{p.pillarNumber}: {PILLAR_TITLES[p.pillarNumber]}
                        {!hasRun && (
                          <span className="ml-1.5 font-normal text-slate-400">
                            (not run)
                          </span>
                        )}
                      </span>
                      {hasRun && (
                        <select
                          value={strat}
                          onChange={(e) =>
                            setForkStrategies({
                              ...forkStrategies,
                              [p.pillarNumber]: e.target
                                .value as ForkPillarStrategy,
                            })
                          }
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800"
                        >
                          <option value="full">Carry Full Pillar</option>
                          {p.evidence.length > 0 && (
                            <option value="evidence_only">
                              Carry Evidence Only ($0)
                            </option>
                          )}
                          <option value="fresh">Start Fresh</option>
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-xs disabled:opacity-60 sm:min-h-0 ${
              mode === "in_place"
                ? "bg-blue-700 hover:bg-blue-800"
                : "bg-violet-700 hover:bg-violet-800"
            }`}
          >
            {submitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {mode === "in_place" ? "Adapting..." : "Forking..."}
              </>
            ) : mode === "in_place" ? (
              <>
                <RefreshCw className="h-3.5 w-3.5" />
                Apply In-Place (Rev {concept.modelRevision + (diff.hasMaterialChange ? 1 : 0)})
              </>
            ) : (
              <>
                <GitBranch className="h-3.5 w-3.5" />
                Create Model Variant
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
