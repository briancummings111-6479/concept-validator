"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  Columns3,
  FileText,
  GitBranch,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useDevice } from "@/components/DeviceProvider";
import type { HydratedConcept } from "@/lib/concepts";
import {
  FOUNDER_DESIGNATIONS,
  getDesignationMeta,
} from "@/lib/designations";
import { ARCHETYPE_LABELS } from "@/lib/pillars/definitions";
import {
  filterPortfolioConcepts,
  type DesignationFilter,
} from "@/lib/portfolio-search";
import type { ConceptStatus, FounderDesignation } from "@/lib/types";
import { DEMO_CONCEPT_BRIEF } from "@/lib/clients/fixtures";

interface PortfolioClientProps {
  initialConcepts: HydratedConcept[];
  monthlySpendUsd: number;
  monthlyCapUsd: number;
  monthlyGeminiSpendUsd?: number;
  monthlyGeminiCapUsd?: number;
  offlineDemoMode: boolean;
}

const STATUS_TABS: { key: "all" | ConceptStatus; label: string }[] = [
  { key: "all", label: "All Concepts" },
  { key: "in_progress", label: "In Progress" },
  { key: "backlog", label: "Backlog" },
  { key: "go", label: "GO" },
  { key: "pivot", label: "PIVOT" },
  { key: "no_go", label: "NO-GO" },
];

function statusBadge(status: ConceptStatus) {
  switch (status) {
    case "go":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    case "pivot":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "no_go":
      return "bg-red-50 text-red-800 border-red-200";
    case "backlog":
      return "bg-slate-100 text-slate-700 border-slate-200";
    default:
      return "bg-blue-50 text-blue-800 border-blue-200";
  }
}

function DesignationIcon({
  designation,
  className = "h-3.5 w-3.5",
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

export function PortfolioClient({
  initialConcepts,
  monthlySpendUsd,
  monthlyCapUsd,
  monthlyGeminiSpendUsd = 0,
  monthlyGeminiCapUsd = 20,
  offlineDemoMode,
}: PortfolioClientProps) {
  const router = useRouter();
  const { isMobile } = useDevice();
  const [items, setItems] = useState<HydratedConcept[]>(initialConcepts);
  const [filter, setFilter] = useState<"all" | ConceptStatus>("all");
  const [designationFilter, setDesignationFilter] =
    useState<DesignationFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [creatingDemo, setCreatingDemo] = useState(false);
  const [savingDesignations, setSavingDesignations] = useState<
    Record<string, boolean>
  >({});
  const [designationError, setDesignationError] = useState<string | null>(null);

  const trimmedQuery = searchQuery.trim();
  const statusScopedItems = useMemo(
    () =>
      filter === "all" ? items : items.filter((c) => c.status === filter),
    [items, filter]
  );
  const filtered = useMemo(
    () =>
      filterPortfolioConcepts(items, filter, searchQuery, designationFilter),
    [items, filter, searchQuery, designationFilter]
  );

  function toggleCompare(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  }

  async function handleDelete(id: string, title: string) {
    if (!confirm(`Delete "${title}" and all pillar research?`)) return;
    const res = await fetch(`/api/concepts/${id}`, { method: "DELETE" });
    if (res.ok) {
      setItems((prev) => prev.filter((c) => c.id !== id));
      setSelectedIds((prev) => prev.filter((x) => x !== id));
    }
  }

  async function handleSetDesignation(
    id: string,
    nextDesignation: FounderDesignation | null
  ) {
    setDesignationError(null);
    const previous =
      items.find((c) => c.id === id)?.founderDesignation ?? null;
    if (previous === nextDesignation) return;

    setItems((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, founderDesignation: nextDesignation } : c
      )
    );
    setSavingDesignations((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await fetch(`/api/concepts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ founderDesignation: nextDesignation }),
      });
      const json = (await res.json()) as {
        concept?: HydratedConcept;
        error?: string;
      };
      if (!res.ok || !json.concept) {
        throw new Error(json.error || "Failed to update concept designation.");
      }
      setItems((prev) =>
        prev.map((c) => (c.id === id ? json.concept! : c))
      );
    } catch (err) {
      setItems((prev) =>
        prev.map((c) =>
          c.id === id ? { ...c, founderDesignation: previous } : c
        )
      );
      setDesignationError(
        err instanceof Error
          ? err.message
          : "Failed to update concept designation."
      );
    } finally {
      setSavingDesignations((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  }

  async function handleCreateDemoConcept() {
    setCreatingDemo(true);
    try {
      const res = await fetch("/api/concepts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "PT Clinic Prior-Auth & Denial Guard",
          businessArchetype: "b2b_ops_mso",
          status: "in_progress",
          rawIntakeText:
            "API-first Prior-Auth & Denial Prevention guard for independent physical therapy clinics losing 12-18% of billed visits to unmonitored payer authorization ceilings.",
          brief: DEMO_CONCEPT_BRIEF,
        }),
      });
      const json = (await res.json()) as { concept?: HydratedConcept };
      if (res.ok && json.concept) {
        router.push(`/concepts/${json.concept.id}`);
      }
    } finally {
      setCreatingDemo(false);
    }
  }

  const spendPct =
    monthlyCapUsd > 0
      ? Math.min(100, Math.round((monthlySpendUsd / monthlyCapUsd) * 100))
      : 0;
  const geminiSpendPct =
    monthlyGeminiCapUsd > 0
      ? Math.min(
          100,
          Math.round((monthlyGeminiSpendUsd / monthlyGeminiCapUsd) * 100)
        )
      : 0;

  const hasMobileCompareBar = isMobile && selectedIds.length >= 1;

  return (
    <div
      className={`mx-auto w-full max-w-[1320px] space-y-5 px-3.5 py-5 sm:space-y-6 sm:px-6 sm:py-8 ${
        hasMobileCompareBar ? "pb-24" : ""
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            Concept Portfolio
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
            Evaluate business ideas across 7 evidence-backed pillars while
            recording your own founder judgment at every checkpoint.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          {/* Spend Pill */}
          <Link
            href="/settings"
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs shadow-2xs hover:border-slate-300 sm:w-auto"
          >
            <div className="space-y-1.5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                  <span className="text-slate-500">DataForSEO Month Spend</span>
                  <span className="font-semibold text-slate-900">
                    ${monthlySpendUsd.toFixed(3)} / ${monthlyCapUsd.toFixed(2)}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 sm:w-52">
                  <div
                    className={`h-full rounded-full ${
                      spendPct >= 85 ? "bg-red-500" : "bg-blue-600"
                    }`}
                    style={{ width: `${spendPct}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                  <span className="text-slate-500">Gemini Month Spend</span>
                  <span className="font-semibold text-slate-900">
                    ${monthlyGeminiSpendUsd.toFixed(3)} / $
                    {monthlyGeminiCapUsd.toFixed(2)}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 sm:w-52">
                  <div
                    className={`h-full rounded-full ${
                      geminiSpendPct >= 85 ? "bg-red-500" : "bg-violet-600"
                    }`}
                    style={{ width: `${geminiSpendPct}%` }}
                  />
                </div>
              </div>
            </div>
          </Link>

          {!isMobile && selectedIds.length >= 2 && (
            <Link
              href={`/compare?ids=${selectedIds.join(",")}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-300 bg-violet-50 px-3.5 py-2 text-sm font-medium text-violet-900 hover:bg-violet-100"
            >
              <Columns3 className="h-4 w-4" />
              Compare ({selectedIds.length})
            </Link>
          )}

          {!isMobile && (
            <Link
              href="/concepts/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" />
              New Concept
            </Link>
          )}
        </div>
      </div>

      {/* Filter Tabs & Keyword Search */}
      <div className="min-w-0 max-w-full">
        <div className="flex flex-col justify-between gap-2.5 border-b border-slate-200 pb-3 md:flex-row md:items-center md:gap-3">
          <div className="min-w-0 max-w-full md:flex-1">
            <div
              className={
                isMobile
                  ? "no-scrollbar -mx-3.5 flex flex-nowrap items-center gap-2 overflow-x-auto px-3.5 pb-1 sm:mx-0 sm:px-0"
                  : "flex flex-wrap items-center gap-1.5"
              }
            >
            {STATUS_TABS.map((tab) => {
              const count =
                tab.key === "all"
                  ? items.length
                  : items.filter((c) => c.status === tab.key).length;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition sm:py-1 ${
                    filter === tab.key
                      ? "bg-slate-900 text-white"
                      : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}{" "}
                  <span
                    className={
                      filter === tab.key ? "text-slate-300" : "text-slate-400"
                    }
                  >
                    ({count})
                  </span>
                </button>
              );
            })}
            </div>
          </div>

          <div className="relative w-full shrink-0 md:w-48 lg:w-72 xl:w-80">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              role="searchbox"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && searchQuery) {
                  setSearchQuery("");
                }
              }}
              placeholder="Search concepts..."
              aria-label="Search existing portfolio concepts"
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-8 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear concept search"
                title="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="min-w-0 max-w-full">
            <div
              className={
                isMobile
                  ? "no-scrollbar -mx-3.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto px-3.5 pb-1 sm:mx-0 sm:px-0"
                  : "flex flex-wrap items-center gap-1.5"
              }
            >
            <span className="mr-1 shrink-0 text-[11px] font-medium text-slate-500">
              Designation:
            </span>
            <button
              type="button"
              onClick={() => setDesignationFilter("all")}
              className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                designationFilter === "all"
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
              }`}
            >
              All{" "}
              <span
                className={
                  designationFilter === "all"
                    ? "text-slate-300"
                    : "text-slate-400"
                }
              >
                ({statusScopedItems.length})
              </span>
            </button>
            {FOUNDER_DESIGNATIONS.map((item) => {
              const count = statusScopedItems.filter(
                (c) => c.founderDesignation === item.value
              ).length;
              const active = designationFilter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setDesignationFilter(item.value)}
                  title={item.shortDescription}
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    active ? item.activeButtonClass : item.idleButtonClass
                  }`}
                >
                  <DesignationIcon
                    designation={item.value}
                    className="h-3 w-3 shrink-0"
                  />
                  {item.label}
                  <span className="opacity-70">({count})</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setDesignationFilter("undesignated")}
              className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                designationFilter === "undesignated"
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
              }`}
            >
              Unreviewed{" "}
              <span
                className={
                  designationFilter === "undesignated"
                    ? "text-slate-300"
                    : "text-slate-400"
                }
              >
                (
                {
                  statusScopedItems.filter((c) => c.founderDesignation === null)
                    .length
                }
                )
              </span>
            </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 sm:text-xs">
            {trimmedQuery && (
              <span>
                Showing{" "}
                <span className="font-medium text-slate-700">
                  {filtered.length}
                </span>{" "}
                {filtered.length === 1 ? "concept" : "concepts"} matching
                &ldquo;{trimmedQuery}&rdquo;
              </span>
            )}
            <p>Select 2–4 concepts to compare side-by-side.</p>
          </div>
        </div>
      </div>

      {designationError && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
          <span className="min-w-0 break-words">{designationError}</span>
          <button
            type="button"
            onClick={() => setDesignationError(null)}
            className="rounded p-0.5 hover:bg-red-100"
            aria-label="Dismiss error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Concept Cards / Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <h2 className="text-base font-semibold text-slate-900">
            {items.length === 0
              ? "No business concepts yet"
              : trimmedQuery
                ? `No concepts match "${trimmedQuery}"`
                : designationFilter !== "all"
                  ? "No concepts match the active status and designation filters"
                  : "No concepts match this status filter"}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            {trimmedQuery || designationFilter !== "all" ? (
              <>
                Adjust your keyword search or filter pills to view other saved
                portfolio concepts.
              </>
            ) : (
              <>
                Start a Step 0 Brain-Dump to frame a new idea, or load a sample
                concept to test all 7 pillars immediately
                {offlineDemoMode ? " in $0 Offline Demo Mode." : "."}
              </>
            )}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {trimmedQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <X className="h-4 w-4" />
                Clear Search
              </button>
            )}
            {(designationFilter !== "all" || filter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setFilter("all");
                  setDesignationFilter("all");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Show All Concepts ({items.length})
              </button>
            )}
            <Link
              href="/discover"
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-300 bg-violet-50 px-4 py-2 text-sm font-medium text-violet-900 hover:bg-violet-100"
            >
              <Sparkles className="h-4 w-4 text-violet-700" />
              Discover Concepts
            </Link>
            <Link
              href="/concepts/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" />
              Start Step 0 Intake
            </Link>
            {items.length === 0 && (
              <button
                type="button"
                onClick={handleCreateDemoConcept}
                disabled={creatingDemo}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Sparkles className="h-4 w-4 text-amber-600" />
                {creatingDemo ? "Loading..." : "Load Sample Concept"}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((concept) => {
            const reviewedCount = concept.pillars.filter(
              (p) => p.status === "reviewed"
            ).length;
            const draftedCount = concept.pillars.filter(
              (p) => p.status === "draft" || p.status === "reviewed"
            ).length;
            const activeFlags = concept.pillars.reduce(
              (acc, p) =>
                acc + p.redFlags.filter((f) => f.disposition === "active").length,
              0
            );
            const hasOverrides = concept.pillars.some(
              (p) => p.founderScoreOverride !== null
            );
            const checked = selectedIds.includes(concept.id);
            const designationMeta = getDesignationMeta(
              concept.founderDesignation
            );
            const isRejected = concept.founderDesignation === "rejected";

            return (
              <div
                key={concept.id}
                className={`flex min-w-0 flex-col justify-between rounded-xl border p-4 shadow-2xs transition sm:p-5 ${
                  checked
                    ? "border-violet-400 bg-white ring-2 ring-violet-100"
                    : isRejected
                      ? "border-slate-200 bg-slate-50/70 opacity-80 hover:border-slate-300 hover:opacity-100"
                      : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCompare(concept.id)}
                          className="h-4 w-4 rounded border-slate-300 text-violet-700"
                        />
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${statusBadge(
                            concept.status
                          )}`}
                        >
                          {concept.status.replace("_", " ")}
                        </span>
                      </label>
                      {designationMeta && concept.founderDesignation && (
                        <span
                          title={designationMeta.shortDescription}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${designationMeta.badgeClass}`}
                        >
                          <DesignationIcon
                            designation={concept.founderDesignation}
                            className="h-3 w-3 shrink-0"
                          />
                          {designationMeta.label}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDelete(concept.id, concept.title)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Delete concept"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <Link
                    href={`/concepts/${concept.id}`}
                    className="mt-3 block break-words text-base font-semibold text-slate-900 hover:text-blue-700"
                  >
                    {concept.title}
                  </Link>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{ARCHETYPE_LABELS[concept.businessArchetype]}</span>
                    {concept.forkReason && (
                      <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                        <GitBranch className="h-3 w-3" />
                        {concept.forkReason === "wedge_split"
                          ? "Split Focus"
                          : concept.forkReason === "model_pivot"
                            ? "Model Pivot"
                            : "Pivot v2"}
                      </span>
                    )}
                    {concept.modelRevision > 1 && (
                      <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-900">
                        Rev {concept.modelRevision}
                      </span>
                    )}
                  </div>

                  {concept.brief?.core_problem_hypothesis && (
                    <p className="mt-2.5 line-clamp-2 break-words text-xs leading-relaxed text-slate-600">
                      {concept.brief.core_problem_hypothesis}
                    </p>
                  )}

                  {/* Metrics Row */}
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-center">
                    <div className="min-w-0">
                      <div className="text-[10px] font-medium text-slate-500 uppercase">
                        AI Base
                      </div>
                      <div className="text-sm font-semibold text-slate-900">
                        {concept.scorecard.total_scored_weight > 0
                          ? concept.scorecard.ai_baseline_score
                          : "—"}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-medium text-violet-700 uppercase">
                        {hasOverrides ? "Adjusted" : "Score"}
                      </div>
                      <div className="text-sm font-semibold text-violet-900">
                        {concept.scorecard.total_scored_weight > 0
                          ? concept.scorecard.adjusted_score
                          : "—"}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-medium text-slate-500 uppercase">
                        Pillars
                      </div>
                      <div className="text-sm font-semibold text-slate-900">
                        {draftedCount}/7
                      </div>
                    </div>
                  </div>
                  {/* Quick Founder Designation */}
                  <div
                    className="mt-3 flex flex-wrap items-center gap-1.5"
                    role="group"
                    aria-label={`Designate ${concept.title}`}
                  >
                    {FOUNDER_DESIGNATIONS.map((item) => {
                      const active =
                        concept.founderDesignation === item.value;
                      return (
                        <button
                          key={item.value}
                          type="button"
                          disabled={Boolean(savingDesignations[concept.id])}
                          aria-pressed={active}
                          title={
                            active
                              ? `Clear ${item.label} designation`
                              : item.shortDescription
                          }
                          onClick={() =>
                            handleSetDesignation(
                              concept.id,
                              active ? null : item.value
                            )
                          }
                          className={`inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] transition disabled:opacity-60 sm:py-1 ${
                            active
                              ? item.activeButtonClass
                              : item.idleButtonClass
                          }`}
                        >
                          <DesignationIcon
                            designation={item.value}
                            className="h-3 w-3 shrink-0"
                          />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2 text-xs">
                    {activeFlags > 0 ? (
                      <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {activeFlags} open flag{activeFlags > 1 ? "s" : ""}
                      </span>
                    ) : (
                      <span className="text-slate-400">
                        {reviewedCount}/7 reviewed
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/concepts/${concept.id}/memo`}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 sm:px-2.5 sm:py-1"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Memo
                    </Link>
                    <Link
                      href={`/concepts/${concept.id}`}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 sm:min-h-0 sm:px-2.5 sm:py-1"
                    >
                      Open
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Mobile Sticky Compare Selection Bar */}
      {hasMobileCompareBar && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:bg-slate-100"
                title="Clear selection"
              >
                <X className="h-4 w-4" />
              </button>
              <span className="text-xs font-medium text-slate-700">
                {selectedIds.length} selected
                {selectedIds.length === 1 ? " (pick 1 more)" : ""}
              </span>
            </div>

            {selectedIds.length >= 2 ? (
              <Link
                href={`/compare?ids=${selectedIds.join(",")}`}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-violet-700 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-violet-800"
              >
                <Columns3 className="h-4 w-4" />
                Compare ({selectedIds.length})
              </Link>
            ) : (
              <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-400">
                Compare
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
