"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Send,
  Sparkles,
} from "lucide-react";
import { ConceptGoalsEditor } from "@/components/ConceptGoalsEditor";
import { DirectoryPlaysImporter } from "@/components/DirectoryPlaysImporter";
import type { DirectoryPlaysConceptDraft } from "@/lib/directoryplays-parser";
import { ARCHETYPE_LABELS } from "@/lib/pillars/definitions";
import type {
  BusinessArchetype,
  ConceptBrief,
  ConceptGoals,
  FounderProfileStore,
} from "@/lib/types";

export interface IntakePrefill {
  title: string;
  archetype: BusinessArchetype;
  profileId?: string;
  rawNotes: string;
  brief: ConceptBrief;
}

interface IntakeClientProps {
  profileStore: FounderProfileStore;
  initialPrefill?: IntakePrefill;
  directoryPlaysConnected?: boolean;
}

export function IntakeClient({
  profileStore,
  initialPrefill,
  directoryPlaysConnected = false,
}: IntakeClientProps) {
  const router = useRouter();
  const initialProfileId =
    initialPrefill?.profileId &&
    profileStore.profiles.some((p) => p.id === initialPrefill.profileId)
      ? initialPrefill.profileId
      : profileStore.activeProfileId;

  const [selectedProfileId, setSelectedProfileId] =
    useState<string>(initialProfileId);
  const selectedProfile =
    profileStore.profiles.find((p) => p.id === selectedProfileId) ??
    profileStore.profiles[0];

  const [rawNotes, setRawNotes] = useState(initialPrefill?.rawNotes ?? "");
  const [founderOverride, setFounderOverride] = useState("");
  const [goals, setGoals] = useState<ConceptGoals | null>({
    monetization_flexibility: "open_to_evidence",
  });
  const [showGoals, setShowGoals] = useState(false);
  const [title, setTitle] = useState(initialPrefill?.title ?? "");
  const [archetype, setArchetype] = useState<BusinessArchetype>(
    initialPrefill?.archetype ?? "other"
  );
  const [brief, setBrief] = useState<ConceptBrief>(
    initialPrefill?.brief
      ? {
          ...initialPrefill.brief,
          founder_profile_id: selectedProfile.id,
        }
      : {
          target_customer: "",
          core_problem_hypothesis: "",
          delivery_mechanism: "",
          monetization_model: "",
          founder_background: selectedProfile.skills_summary,
          founder_profile_id: selectedProfile.id,
        }
  );

  function handleSelectProfile(nextId: string) {
    const prevProfile = selectedProfile;
    const nextProfile =
      profileStore.profiles.find((p) => p.id === nextId) ??
      profileStore.profiles[0];
    setSelectedProfileId(nextProfile.id);
    setBrief((curr) => ({
      ...curr,
      founder_profile_id: nextProfile.id,
      founder_background:
        !curr.founder_background.trim() ||
        curr.founder_background === prevProfile.skills_summary
          ? nextProfile.skills_summary
          : curr.founder_background,
    }));
  }

  const [history, setHistory] = useState<
    { role: "user" | "assistant"; content: string }[]
  >([]);
  const [followUpQuestions, setFollowUpQuestions] = useState<string[]>([]);
  const [replyInput, setReplyInput] = useState("");
  const [probing, setProbing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasParsedOnce, setHasParsedOnce] = useState(false);

  function handleLoadDirectoryPlaysDraft(draft: DirectoryPlaysConceptDraft) {
    setTitle(draft.title);
    setArchetype(draft.businessArchetype);
    setRawNotes(draft.rawIntakeText);
    setFounderOverride(draft.founderOverrideText);
    setBrief({
      ...draft.brief,
      founder_profile_id: selectedProfile.id,
    });
    setHasParsedOnce(true);
    setError(null);
  }

  async function runProbingPass(extraUserAnswer?: string) {
    if (!rawNotes.trim()) {
      setError("Paste a rough idea, napkin sketch, or concept notes first.");
      return;
    }
    setError(null);
    setProbing(true);

    const nextHistory = extraUserAnswer
      ? [...history, { role: "user" as const, content: extraUserAnswer }]
      : history;

    try {
      const res = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawNotes,
          history: nextHistory,
          founderOverrideText: founderOverride.trim() || null,
          founderProfileId: selectedProfileId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Intake analysis failed.");

      setHistory([
        ...nextHistory,
        { role: "assistant", content: json.assistant_reply },
      ]);
      setFollowUpQuestions(json.follow_up_questions || []);
      if (json.suggested_title && !title.trim()) {
        setTitle(json.suggested_title);
      }
      if (json.detected_archetype) {
        setArchetype(json.detected_archetype);
      }
      if (json.draft_brief) {
        setBrief({
          ...json.draft_brief,
          founder_profile_id: selectedProfileId,
        });
      }
      setReplyInput("");
      setHasParsedOnce(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to frame concept.");
    } finally {
      setProbing(false);
    }
  }

  async function handleLockAndStart(status: "in_progress" | "backlog") {
    if (!title.trim()) {
      setError("Enter a concise Concept Title before saving.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/concepts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          status,
          businessArchetype: archetype,
          rawIntakeText: rawNotes,
          brief: {
            ...brief,
            founder_profile_id: selectedProfileId,
          },
          goals,
          founderOverrideText: founderOverride.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save concept.");

      if (status === "backlog") {
        router.push("/");
      } else {
        router.push(`/concepts/${json.concept.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create concept.");
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 px-3.5 py-5 sm:space-y-6 sm:px-6 sm:py-8">
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <Link
            href="/"
            className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Portfolio
          </Link>
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">
            Step 0: Concept Intake &amp; Framing
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            Paste a rough napkin sketch. Gemini parses your notes against your
            saved Founder Profile and probes only what is vague before locking
            the 5-field Concept Brief.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <DirectoryPlaysImporter
        selectedProfileId={selectedProfile.id}
        selectedProfileSkills={selectedProfile.skills_summary}
        directoryPlaysConnected={directoryPlaysConnected}
        onLoadIntoEditor={handleLoadDirectoryPlaysDraft}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Brain Dump & Follow-Up Probing */}
        <div className="min-w-0 space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
            <label className="mb-1.5 block text-sm font-semibold text-slate-900">
              1. Rough Idea / Brain Dump
            </label>
            <p className="mb-3 text-xs text-slate-500">
              Include target customer, pain point, how you&apos;d deliver it,
              and how it makes money—rough bullets are fine.
            </p>
            <textarea
              rows={7}
              value={rawNotes}
              onChange={(e) => setRawNotes(e.target.value)}
              placeholder="Example: Independent PT clinics lose 12-18% of billed visits when payer prior authorizations expire silently. Build a lightweight Electronic Health Record (EHR) schedule/auth watcher ($399/mo) that flags at-risk visits every morning without migrating off WebPT..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />

            <div className="mt-3">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
                <label className="text-xs font-medium text-slate-700">
                  Founder Profile Preset
                </label>
                <Link
                  href="/profile"
                  className="text-[11px] font-medium text-blue-700 hover:text-blue-900"
                >
                  Manage Profiles
                </Link>
              </div>
              <select
                value={selectedProfileId}
                onChange={(e) => handleSelectProfile(e.target.value)}
                className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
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

            <div className="mt-3">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Optional Per-Concept Founder Override
              </label>
              <input
                type="text"
                value={founderOverride}
                onChange={(e) => setFounderOverride(e.target.value)}
                placeholder="Optional extra note for this concept only (e.g., partnering with an industry advisor)"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>

            <button
              type="button"
              onClick={() => runProbingPass()}
              disabled={probing}
              className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {probing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Framing Concept Brief...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {hasParsedOnce ? "Re-Parse Notes" : "Frame & Probe Gaps"}
                </>
              )}
            </button>
          </div>

          {/* Targeted Follow-Up Thread */}
          {history.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
              <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Intake Clarification
              </h2>
              <div className="mt-3 space-y-2.5 text-xs">
                {history.map((m, idx) => (
                  <div
                    key={idx}
                    className={`break-words rounded-lg p-3 ${
                      m.role === "assistant"
                        ? "border border-slate-200 bg-slate-50 text-slate-800"
                        : "bg-blue-50 text-blue-950"
                    }`}
                  >
                    <div className="mb-1 text-[10px] font-semibold uppercase opacity-70">
                      {m.role === "assistant" ? "Underwriter" : "Founder"}
                    </div>
                    {m.content}
                  </div>
                ))}
              </div>

              {followUpQuestions.length > 0 && (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3">
                  <div className="text-xs font-semibold text-amber-900">
                    Open Questions to Sharpen Brief:
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-amber-900">
                    {followUpQuestions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={replyInput}
                  onChange={(e) => setReplyInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && replyInput.trim() && !probing) {
                      runProbingPass(replyInput.trim());
                    }
                  }}
                  placeholder="Answer follow-up questions or refine..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={probing || !replyInput.trim()}
                  onClick={() => runProbingPass(replyInput.trim())}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  Refine
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Editable 5-Field Concept Brief */}
        <div className="min-w-0 lg:col-span-7">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900">
                  2. Standardized 5-Field Concept Brief
                </h2>
                <p className="text-xs text-slate-500">
                  Edit directly anytime—your wording becomes the canonical truth
                  for Pillars 1–7.
                </p>
              </div>
              {hasParsedOnce && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Drafted
                </span>
              )}
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Concept Title *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., PT Clinic Prior-Auth Guard"
                    className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Business Model Type (Shapes Pillar 5 Build Advice)
                  </label>
                  <select
                    value={archetype}
                    onChange={(e) =>
                      setArchetype(e.target.value as BusinessArchetype)
                    }
                    className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {Object.entries(ARCHETYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  1. Target Customer (Who buys &amp; uses it?)
                </label>
                <textarea
                  rows={2}
                  value={brief.target_customer}
                  onChange={(e) =>
                    setBrief({ ...brief, target_customer: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  2. Core Problem Hypothesis (What pain or friction?)
                </label>
                <textarea
                  rows={3}
                  value={brief.core_problem_hypothesis}
                  onChange={(e) =>
                    setBrief({
                      ...brief,
                      core_problem_hypothesis: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  3. Delivery Mechanism (How is it delivered?)
                </label>
                <textarea
                  rows={2}
                  value={brief.delivery_mechanism}
                  onChange={(e) =>
                    setBrief({ ...brief, delivery_mechanism: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  4. Monetization Model (Pricing &amp; revenue model)
                </label>
                <textarea
                  rows={2}
                  value={brief.monetization_model}
                  onChange={(e) =>
                    setBrief({ ...brief, monetization_model: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  5. Founder Background (Pre-filled from selected Founder Profile)
                </label>
                <textarea
                  rows={2}
                  value={brief.founder_background}
                  onChange={(e) =>
                    setBrief({ ...brief, founder_background: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {/* Collapsible Concept Goals & Monetization Flexibility */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => setShowGoals((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100/70"
                >
                  <span>
                    Concept Goals &amp; Monetization Flexibility (Optional — default: Open to Evidence)
                  </span>
                  {showGoals ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                  )}
                </button>
                {showGoals && (
                  <div className="border-t border-slate-200 p-4">
                    <ConceptGoalsEditor
                      value={goals}
                      onChange={setGoals}
                      inheritedProfile={selectedProfile}
                      compact
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:gap-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleLockAndStart("backlog")}
                  className="inline-flex min-h-[42px] w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:min-h-0 sm:w-auto"
                >
                  Save to Backlog
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleLockAndStart("in_progress")}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-800 disabled:opacity-60 sm:min-h-0 sm:w-auto"
                >
                  {saving ? "Creating..." : "Lock Brief & Open Workspace"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
