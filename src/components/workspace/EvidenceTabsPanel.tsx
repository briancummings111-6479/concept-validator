"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Plus,
  Trash2,
  UserCheck,
} from "lucide-react";
import { useDevice } from "@/components/DeviceProvider";
import type { EvidenceItem, EvidenceSourceType } from "@/lib/types";

interface EvidenceTabsPanelProps {
  evidence: EvidenceItem[];
  onAddFieldNote: (note: {
    quote_or_fact: string;
    source_label?: string;
    source_url?: string;
  }) => Promise<void>;
  onRemoveEvidence: (evidenceId: string) => Promise<void>;
}

const SOURCE_BADGES: Record<
  EvidenceSourceType,
  { label: string; cls: string }
> = {
  founder_field_note: {
    label: "Founder Field Note",
    cls: "bg-violet-100 text-violet-900 border-violet-200",
  },
  arctic_shift_reddit: {
    label: "Reddit (Arctic Shift)",
    cls: "bg-orange-50 text-orange-800 border-orange-200",
  },
  dataforseo_serp: {
    label: "Google Search & Authority",
    cls: "bg-blue-50 text-blue-800 border-blue-200",
  },
  dataforseo_metrics: {
    label: "Search Volume & Ad Cost (CPC)",
    cls: "bg-sky-50 text-sky-800 border-sky-200",
  },
  gemini_web_grounding: {
    label: "Live Web Research",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  notebook_playbook: {
    label: "Directory Playbook",
    cls: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
};

export function EvidenceTabsPanel({
  evidence,
  onAddFieldNote,
  onRemoveEvidence,
}: EvidenceTabsPanelProps) {
  const { isMobile } = useDevice();
  const [expanded, setExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<"all" | EvidenceSourceType>("all");
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [noteLabel, setNoteLabel] = useState("");
  const [noteUrl, setNoteUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const filtered =
    activeTab === "all"
      ? evidence
      : evidence.filter((e) => e.source_type === activeTab);

  async function handleAddNote() {
    if (!noteText.trim()) return;
    setSubmitting(true);
    try {
      await onAddFieldNote({
        quote_or_fact: noteText.trim(),
        source_label: noteLabel.trim() || "Founder Field Note",
        source_url: noteUrl.trim() || undefined,
      });
      setNoteText("");
      setNoteLabel("");
      setNoteUrl("");
      setShowNoteForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  const tabs: { key: "all" | EvidenceSourceType; label: string }[] = [
    { key: "all", label: `All (${evidence.length})` },
    {
      key: "founder_field_note",
      label: `Founder Notes (${
        evidence.filter((e) => e.source_type === "founder_field_note").length
      })`,
    },
    {
      key: "arctic_shift_reddit",
      label: `Reddit (${
        evidence.filter((e) => e.source_type === "arctic_shift_reddit").length
      })`,
    },
    {
      key: "dataforseo_serp",
      label: `Search Results (${
        evidence.filter((e) => e.source_type === "dataforseo_serp").length
      })`,
    },
    {
      key: "dataforseo_metrics",
      label: `Keywords & Ad Cost (CPC) (${
        evidence.filter((e) => e.source_type === "dataforseo_metrics").length
      })`,
    },
    {
      key: "gemini_web_grounding",
      label: `Web Research (${
        evidence.filter((e) => e.source_type === "gemini_web_grounding").length
      })`,
    },
    ...(evidence.some((e) => e.source_type === "notebook_playbook")
      ? [
          {
            key: "notebook_playbook" as const,
            label: `Playbook (${
              evidence.filter((e) => e.source_type === "notebook_playbook").length
            })`,
          },
        ]
      : []),
  ];

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5 sm:py-3.5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex min-w-0 items-center gap-2 text-left text-sm font-semibold text-slate-900"
        >
          {expanded ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
          )}
          Raw Evidence &amp; Founder Field Notes ({evidence.length})
        </button>

        <button
          type="button"
          onClick={() => {
            setExpanded(true);
            setShowNoteForm((v) => !v);
          }}
          className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-md border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-800 hover:bg-violet-100 sm:min-h-0 sm:w-auto sm:px-2.5 sm:py-1"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Founder Field Note
        </button>
      </div>

      {expanded && (
        <div className="min-w-0 p-4 sm:p-5">
          {showNoteForm && (
            <div className="mb-4 min-w-0 space-y-2.5 rounded-lg border border-violet-200 bg-violet-50/50 p-3.5 sm:p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-950">
                <UserCheck className="h-4 w-4 shrink-0 text-violet-700" />
                <span className="min-w-0 break-words">
                  Log Private Evidence (Customer Call, Off-Menu Pricing, Industry
                  Contact)
                </span>
              </div>
              <textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Example: Spoke with 2 clinic owners in Kansas City — both pay $450/mo for billing add-ons and still track authorizations in Excel."
                className="w-full min-w-0 rounded-md border border-violet-200 bg-white px-3 py-2 text-xs text-slate-900"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={noteLabel}
                  onChange={(e) => setNoteLabel(e.target.value)}
                  placeholder="Source label (e.g., Customer Discovery Call #2)"
                  className="w-full min-w-0 rounded-md border border-violet-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="url"
                  value={noteUrl}
                  onChange={(e) => setNoteUrl(e.target.value)}
                  placeholder="Optional supporting URL (https://...)"
                  className="w-full min-w-0 rounded-md border border-violet-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNoteForm(false)}
                  className="rounded-md px-3 py-1 text-xs text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting || !noteText.trim()}
                  onClick={handleAddNote}
                  className="rounded-md bg-violet-700 px-3 py-1 text-xs font-medium text-white hover:bg-violet-800 disabled:opacity-50"
                >
                  {submitting ? "Saving..." : "Save Field Note"}
                </button>
              </div>
            </div>
          )}

          {/* Filter Pills */}
          <div className="min-w-0 max-w-full">
            <div
              className={
                isMobile
                  ? "no-scrollbar -mx-4 mb-3 flex flex-nowrap gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
                  : "mb-3 flex flex-wrap gap-1.5"
              }
            >
              {tabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-medium transition sm:px-2.5 sm:py-1 ${
                    activeTab === t.key
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">
              No evidence items in this tab yet. Run this pillar or add a Founder
              Field Note.
            </p>
          ) : (
            <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
              {filtered.map((item) => {
                const badge = SOURCE_BADGES[item.source_type];
                return (
                  <div
                    key={item.id}
                    className={`min-w-0 rounded-lg border p-3 text-xs ${
                      item.source_type === "founder_field_note"
                        ? "border-violet-200 bg-violet-50/40"
                        : "border-slate-200 bg-slate-50/50"
                    }`}
                  >
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <span className="min-w-0 break-words font-medium text-slate-600">
                          {item.source_label}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {item.source_url && (
                          <a
                            href={item.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
                          >
                            Source
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        {item.source_type === "founder_field_note" && (
                          <button
                            type="button"
                            onClick={() => onRemoveEvidence(item.id)}
                            className="text-slate-400 hover:text-red-600"
                            title="Remove field note"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="leading-relaxed break-words text-slate-800 [overflow-wrap:anywhere]">
                      {item.quote_or_fact}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
