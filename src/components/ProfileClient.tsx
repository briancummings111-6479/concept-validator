"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Compass,
  CopyPlus,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Star,
  Trash2,
  UserCircle2,
  X,
} from "lucide-react";
import { useDevice } from "@/components/DeviceProvider";
import {
  BILLING_MODEL_OPTIONS,
  BUYER_TYPE_OPTIONS,
  COMPLIANCE_TOLERANCE_OPTIONS,
  GEOGRAPHIC_SCOPE_OPTIONS,
  INCOME_GOAL_OPTIONS,
  NETWORK_USAGE_OPTIONS,
  PAYBACK_HORIZON_OPTIONS,
  PRODUCT_SHAPE_OPTIONS,
  URGENCY_TOLERANCE_OPTIONS,
  computeDiscoveryReadiness,
  sanitizeDiscoveryPreferences,
} from "@/lib/discovery-options";
import {
  DEFAULT_DISCOVERY_PREFERENCES,
  DEFAULT_FOUNDER_PROFILE,
  type BillingModelKey,
  type BuyerTypeKey,
  type ComplianceToleranceOption,
  type DiscoveryPreferences,
  type FounderProfile,
  type FounderProfileStore,
  type GeographicScopeOption,
  type IncomeGoalOption,
  type NetworkUsageOption,
  type PaybackHorizonOption,
  type ProductShapeKey,
  type SavedFounderProfile,
  type UrgencyToleranceOption,
} from "@/lib/types";

interface ProfileClientProps {
  initialStore: FounderProfileStore;
  initialProfileId?: string;
}

const SALES_OPTIONS: {
  key: keyof FounderProfile["sales_willingness"];
  label: string;
  desc: string;
}[] = [
  {
    key: "passive_affiliate_ads",
    label: "Passive Affiliate & Display Ads",
    desc: "Zero outbound sales calls; traffic & content monetization.",
  },
  {
    key: "inbound_self_serve",
    label: "Inbound Self-Serve Checkout",
    desc: "Stripe self-serve subscriptions, trials, or automated claims.",
  },
  {
    key: "warm_network_outreach",
    label: "Warm Network & B2B Partnerships",
    desc: "Intros via existing relationships, consultants, or channel partners.",
  },
  {
    key: "cold_outbound_sales",
    label: "Cold Outbound Sales (Email / Phone)",
    desc: "Active prospecting and cold calling small business owners.",
  },
  {
    key: "high_touch_enterprise",
    label: "High-Touch Enterprise Sales",
    desc: "Multi-month procurement cycles, custom security reviews, demos.",
  },
];

function extractBaseProfile(saved: SavedFounderProfile): FounderProfile {
  return {
    name: saved.name,
    skills_summary: saved.skills_summary,
    domain_networks: saved.domain_networks,
    time_budget_hours_wk: saved.time_budget_hours_wk,
    capital_budget_usd: saved.capital_budget_usd,
    sales_willingness: { ...saved.sales_willingness },
    hard_constraints: saved.hard_constraints,
    discovery_preferences: sanitizeDiscoveryPreferences(
      saved.discovery_preferences
    ),
  };
}

function toggleListValue<T extends string>(list: T[], value: T): T[] {
  if (list.includes(value)) {
    // Keep at least one option active so saved state matches UI 1:1
    if (list.length <= 1) return list;
    return list.filter((item) => item !== value);
  }
  return [...list, value];
}

function countEnabledChannels(profile: FounderProfile): number {
  return Object.values(profile.sales_willingness).filter(Boolean).length;
}

export function ProfileClient({
  initialStore,
  initialProfileId,
}: ProfileClientProps) {
  const { isMobile } = useDevice();
  const [store, setStore] = useState<FounderProfileStore>(initialStore);

  const initialSelected =
    (initialProfileId
      ? initialStore.profiles.find((p) => p.id === initialProfileId)
      : null) ??
    initialStore.profiles.find((p) => p.id === initialStore.activeProfileId) ??
    initialStore.profiles[0];

  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelected.id
  );
  const [label, setLabel] = useState<string>(initialSelected.label);
  const [draft, setDraft] = useState<FounderProfile>(
    extractBaseProfile(initialSelected)
  );
  const [makeActiveOnCreate, setMakeActiveOnCreate] = useState<boolean>(true);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameInput, setRenameInput] = useState<string>("");
  const [showSaveAsNewPrompt, setShowSaveAsNewPrompt] =
    useState<boolean>(false);
  const [saveAsNewName, setSaveAsNewName] = useState<string>("");
  const [saveAsNewActive, setSaveAsNewActive] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedProfile = selectedId
    ? store.profiles.find((p) => p.id === selectedId) ?? null
    : null;
  const isNewDraft = selectedId === null;
  const isSelectedActive = Boolean(
    selectedId && selectedId === store.activeProfileId
  );

  function loadProfileIntoEditor(profile: SavedFounderProfile) {
    setSelectedId(profile.id);
    setLabel(profile.label);
    setDraft(extractBaseProfile(profile));
    setConfirmDeleteId(null);
    setShowSaveAsNewPrompt(false);
    setSaveAsNewName("");
    setMessage(null);
    setError(null);
  }

  function startNewBlankProfile() {
    setSelectedId(null);
    setLabel("");
    setDraft({
      ...DEFAULT_FOUNDER_PROFILE,
      name: draft.name || DEFAULT_FOUNDER_PROFILE.name,
      sales_willingness: { ...DEFAULT_FOUNDER_PROFILE.sales_willingness },
      discovery_preferences: sanitizeDiscoveryPreferences(
        DEFAULT_DISCOVERY_PREFERENCES
      ),
    });
    setMakeActiveOnCreate(true);
    setConfirmDeleteId(null);
    setRenamingId(null);
    setShowSaveAsNewPrompt(false);
    setSaveAsNewName("");
    setMessage(null);
    setError(null);
  }

  function startInlineRename(profile: SavedFounderProfile) {
    setRenamingId(profile.id);
    setRenameInput(profile.label);
    setMessage(null);
    setError(null);
  }

  function cancelInlineRename() {
    setRenamingId(null);
    setRenameInput("");
  }

  async function handleInlineRenameSubmit(profileId: string) {
    const cleanName = renameInput.trim();
    if (!cleanName) {
      setError("Please enter a name for the saved profile.");
      return;
    }
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/profiles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "rename",
          id: profileId,
          label: cleanName,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to rename profile.");
      setStore(json.store);
      if (selectedId === profileId) {
        setLabel(json.saved.label);
      }
      setRenamingId(null);
      setRenameInput("");
      setMessage(`Renamed saved profile to "${json.saved.label}".`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to rename profile."
      );
    } finally {
      setBusy(false);
    }
  }

  function openSaveAsNewPrompt() {
    const currentEditedLabel = label.trim();
    const isUnchanged =
      selectedProfile &&
      currentEditedLabel.toLowerCase() === selectedProfile.label.toLowerCase();
    setSaveAsNewName(isUnchanged ? "" : currentEditedLabel);
    setSaveAsNewActive(true);
    setShowSaveAsNewPrompt(true);
    setError(null);
    setMessage(null);
  }

  function updateDiscoveryPrefs(patch: Partial<DiscoveryPreferences>) {
    setDraft((prev) => ({
      ...prev,
      discovery_preferences: {
        ...prev.discovery_preferences,
        ...patch,
      },
    }));
  }

  const discoveryReadiness = computeDiscoveryReadiness(
    draft.discovery_preferences
  );

  async function handleSaveExisting() {
    if (!selectedId) return;
    const cleanLabel = label.trim();
    if (!cleanLabel) {
      setError("Please enter a Saved Profile Name before saving.");
      return;
    }
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/profiles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          id: selectedId,
          label: cleanLabel,
          profile: draft,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save profile.");
      setStore(json.store);
      setLabel(json.saved.label);
      setDraft(extractBaseProfile(json.saved));
      setShowSaveAsNewPrompt(false);
      setMessage(`Saved "${json.saved.label}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAsNew(
    explicitName?: string,
    setAsActiveOverride?: boolean
  ) {
    const candidateLabel = (explicitName ?? label).trim();
    if (!candidateLabel) {
      setError("Please enter a name for the new saved profile.");
      return;
    }

    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: candidateLabel,
          profile: draft,
          setAsActive:
            setAsActiveOverride ?? (isNewDraft ? makeActiveOnCreate : false),
        }),
      });
      const json = await res.json();
      if (!res.ok)
        throw new Error(json.error || "Failed to create saved profile.");
      setStore(json.store);
      setSelectedId(json.saved.id);
      setLabel(json.saved.label);
      setDraft(extractBaseProfile(json.saved));
      setShowSaveAsNewPrompt(false);
      setSaveAsNewName("");
      setMessage(
        `Created saved profile "${json.saved.label}"${
          json.store.activeProfileId === json.saved.id
            ? " and set as active default."
            : "."
        }`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create saved profile."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSetActive(profileId: string) {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/profiles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_active",
          id: profileId,
        }),
      });
      const json = await res.json();
      if (!res.ok)
        throw new Error(json.error || "Failed to switch active profile.");
      setStore(json.store);
      const target = (json.store as FounderProfileStore).profiles.find(
        (p) => p.id === profileId
      );
      if (target) {
        setMessage(`"${target.label}" is now your active default profile.`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to switch active profile."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(profileId: string) {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch(
        `/api/profiles?id=${encodeURIComponent(profileId)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete profile.");
      const nextStore = json.store as FounderProfileStore;
      setStore(nextStore);
      setConfirmDeleteId(null);
      if (selectedId === profileId) {
        const fallback =
          nextStore.profiles.find((p) => p.id === nextStore.activeProfileId) ??
          nextStore.profiles[0];
        setSelectedId(fallback.id);
        setLabel(fallback.label);
        setDraft(extractBaseProfile(fallback));
      }
      setMessage("Saved profile deleted.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete profile."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 px-3.5 py-5 sm:space-y-6 sm:px-6 sm:py-8">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">
            Founder Profiles
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            Save and switch between founder setups (e.g., solo builder vs.
            partnered venture). Your active default pre-fills Step 0 and
            calibrates Pillars 1 &amp; 6—and you can pick any saved profile per
            concept.
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <Link
            href="/discover"
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3.5 py-2 text-sm font-medium text-violet-800 hover:bg-violet-100 sm:min-h-0 sm:w-auto"
          >
            <Compass className="h-4 w-4" />
            Concept Discovery
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={startNewBlankProfile}
            disabled={busy}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-medium text-blue-800 hover:bg-blue-100 disabled:opacity-60 sm:min-h-0 sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            New Profile
          </button>
        </div>
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
        {/* Left Sidebar / Mobile Horizontal Strip: Saved Profiles Switcher */}
        <aside className="min-w-0 space-y-2.5 lg:sticky lg:top-20 lg:col-span-4 lg:self-start lg:space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-1 px-1">
            <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Saved Profiles ({store.profiles.length})
            </h2>
            <span className="text-[11px] text-slate-400">
              {isMobile ? "Swipe & tap" : "Click to load"}
            </span>
          </div>

          <div className="min-w-0 max-w-full">
            <div
              className={
                isMobile
                  ? "no-scrollbar -mx-3.5 flex flex-nowrap gap-2.5 overflow-x-auto px-3.5 pb-1 sm:mx-0 sm:px-0"
                  : "space-y-2.5"
              }
            >
            {store.profiles.map((item) => {
              const isActive = item.id === store.activeProfileId;
              const isSelected = item.id === selectedId;
              const isRenaming = renamingId === item.id;
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (!isRenaming) loadProfileIntoEditor(item);
                  }}
                  onKeyDown={(e) => {
                    if (isRenaming) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      loadProfileIntoEditor(item);
                    }
                  }}
                  className={`cursor-pointer rounded-xl border transition ${
                    isMobile
                      ? "w-[240px] shrink-0 p-3.5"
                      : "p-4"
                  } ${
                    isSelected
                      ? "border-blue-600 bg-white ring-2 ring-blue-100"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <div
                          className="space-y-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            autoFocus
                            value={renameInput}
                            onChange={(e) => setRenameInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleInlineRenameSubmit(item.id);
                              } else if (e.key === "Escape") {
                                e.preventDefault();
                                cancelInlineRename();
                              }
                            }}
                            placeholder="e.g., Directory Websites"
                            aria-label="Rename saved profile"
                            className="w-full rounded-md border border-blue-400 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy || !renameInput.trim()}
                              onClick={() => handleInlineRenameSubmit(item.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                            >
                              <Check className="h-3 w-3" />
                              Save Name
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={cancelInlineRename}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                            >
                              <X className="h-3 w-3" />
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <UserCircle2 className="h-4 w-4 shrink-0 text-slate-400" />
                            <span className="truncate text-sm font-semibold text-slate-900">
                              {item.label}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-xs text-slate-500">
                            {item.name}
                          </div>
                        </>
                      )}
                    </div>
                    {isActive && !isRenaming && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                        <Star className="h-3 w-3 fill-emerald-600 text-emerald-600" />
                        Active
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500">
                    <span>{item.time_budget_hours_wk} hrs/wk</span>
                    <span>·</span>
                    <span>${item.capital_budget_usd.toLocaleString()}</span>
                    <span>·</span>
                    <span>{countEnabledChannels(item)}/5 sales</span>
                    <span>·</span>
                    <span className="text-violet-700">
                      Discovery{" "}
                      {
                        computeDiscoveryReadiness(
                          sanitizeDiscoveryPreferences(
                            item.discovery_preferences
                          )
                        ).filledCount
                      }
                      /6
                    </span>
                  </div>

                  {!isRenaming && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={(e) => {
                          e.stopPropagation();
                          startInlineRename(item);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-blue-700 disabled:opacity-50"
                      >
                        <Pencil className="h-3 w-3" />
                        Rename
                      </button>

                      {!isActive && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSetActive(item.id);
                          }}
                          className="text-xs font-medium text-blue-700 hover:text-blue-900 disabled:opacity-50"
                        >
                          Set as Active Default
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {isNewDraft && (
              <div
                className={`rounded-xl border border-dashed border-blue-400 bg-blue-50/50 p-4 text-xs text-blue-900 ${
                  isMobile ? "w-[240px] shrink-0" : ""
                }`}
              >
                <div className="font-semibold">New Unsaved Profile</div>
                <div className="mt-0.5 text-blue-700">
                  Fill out the editor on the right and click Create Profile to
                  save it.
                </div>
              </div>
            )}
          </div>
          </div>
        </aside>

        {/* Right Panel: Selected Profile Editor */}
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="break-words text-base font-semibold text-slate-900">
                  {isNewDraft
                    ? "Create New Founder Profile"
                    : `Editing: ${selectedProfile?.label ?? "Profile"}`}
                </h2>
                {isSelectedActive && (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                    Active Default
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {isNewDraft
                  ? "Give this setup a descriptive profile name (e.g., Niche Directory Portfolio) so you can reuse it in Discovery and Step 0."
                  : "Jump to any section below, make edits, and save from either the top or bottom bar."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isNewDraft && !isSelectedActive && selectedId && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSetActive(selectedId)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                >
                  <Star className="h-3.5 w-3.5" />
                  Set Active
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={
                  isNewDraft
                    ? () => handleSaveAsNew(label, makeActiveOnCreate)
                    : handleSaveExisting
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-800 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {busy
                  ? "Saving..."
                  : isNewDraft
                    ? "Create Profile"
                    : "Save Changes"}
              </button>
            </div>
          </div>

          {/* Quick Section Jump Pills */}
          <nav
            aria-label="Profile editor sections"
            className="no-scrollbar mb-5 flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50/80 p-1.5 sm:flex-wrap"
          >
            {[
              { href: "#profile-basics", label: "Basics" },
              { href: "#profile-sales", label: "Sales Willingness" },
              { href: "#disc-1", label: "1. Financial" },
              { href: "#disc-2", label: "2. Domains" },
              { href: "#disc-3", label: "3. Risk" },
              { href: "#disc-4", label: "4. Shapes" },
              { href: "#disc-5", label: "5. Buyers & Geo" },
              { href: "#disc-6", label: "6. Pain Radar" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="shrink-0 whitespace-nowrap rounded-md bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200 transition hover:bg-blue-50 hover:text-blue-800 hover:ring-blue-200"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div id="profile-basics" className="grid grid-cols-1 scroll-mt-20 gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Saved Profile Name *
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g., Directory Websites Search, Solo AI Builder"
                className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="min-w-0">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Founder / Team Name
              </label>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="e.g., Brian Cummings"
                className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="min-w-0">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Time Budget (hrs/wk)
              </label>
              <input
                type="number"
                min={0}
                max={168}
                value={draft.time_budget_hours_wk}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    time_budget_hours_wk: Number(e.target.value) || 0,
                  })
                }
                className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="min-w-0">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Test Capital ($)
              </label>
              <input
                type="number"
                min={0}
                step={250}
                value={draft.capital_budget_usd}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    capital_budget_usd: Number(e.target.value) || 0,
                  })
                }
                className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Skills &amp; Unfair Advantages
              </label>
              <textarea
                rows={3}
                value={draft.skills_summary}
                onChange={(e) =>
                  setDraft({ ...draft, skills_summary: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Domain Networks &amp; Audience Access
              </label>
              <textarea
                rows={2}
                value={draft.domain_networks}
                onChange={(e) =>
                  setDraft({ ...draft, domain_networks: e.target.value })
                }
                placeholder="e.g., Workforce development directors, regional small business owners, healthcare clinic ops..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Operating Constraints &amp; Guardrails
              </label>
              <textarea
                rows={2}
                value={draft.hard_constraints}
                onChange={(e) =>
                  setDraft({ ...draft, hard_constraints: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div id="profile-sales" className="mt-5 scroll-mt-20 border-t border-slate-100 pt-4">
            <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-600 uppercase">
              Sales &amp; Operating Willingness Profile
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {SALES_OPTIONS.map((opt) => (
                <label
                  key={opt.key}
                  className="flex min-w-0 cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={draft.sales_willingness[opt.key]}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        sales_willingness: {
                          ...draft.sales_willingness,
                          [opt.key]: e.target.checked,
                        },
                      })
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700"
                  />
                  <div className="min-w-0 break-words">
                    <div className="text-xs font-medium text-slate-900">
                      {opt.label}
                    </div>
                    <div className="text-[11px] text-slate-500">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Concept Discovery Preferences (6 Dimensions) */}
          <div className="mt-6 space-y-5 border-t border-slate-200 pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Concept Discovery Preferences
                  </h3>
                  <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[11px] font-medium text-violet-800">
                    {discoveryReadiness.filledCount}/
                    {discoveryReadiness.totalChecks} areas customized
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Guides the AI on{" "}
                  <Link
                    href="/discover"
                    className="font-medium text-blue-700 hover:underline"
                  >
                    Concept Discovery
                  </Link>{" "}
                  and calibrates Pillar 1 &amp; 6 fit checks so suggestions match
                  your real energy, boundaries, and risk tolerance—not just
                  resume keywords.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraft((prev) => ({
                    ...prev,
                    sales_willingness: {
                      ...prev.sales_willingness,
                      passive_affiliate_ads: true,
                      inbound_self_serve: true,
                      cold_outbound_sales: false,
                      high_touch_enterprise: false,
                    },
                    discovery_preferences: {
                      ...prev.discovery_preferences,
                      income_goal: "side_cashflow",
                      payback_horizon: "balanced",
                      preferred_billing_models: [
                        "ads_affiliate_listings",
                        "one_time_purchase",
                      ],
                      urgency_tolerance: "async_only",
                      compliance_tolerance: "light_compliance_ok",
                      preferred_product_shapes: [
                        "niche_directory",
                        "digital_toolkit",
                      ],
                      preferred_buyer_types: [
                        "prosumer_hobbyist",
                        "smb_trades_ops",
                      ],
                      geographic_scope: "any",
                    },
                  }));
                  setMessage(
                    "Applied recommended Niche Directory defaults to this draft (your name & domains were kept). Review and click Save Changes or Save as New Profile."
                  );
                }}
                className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-left text-xs font-semibold text-indigo-800 hover:bg-indigo-100 sm:shrink-0"
                title="Pre-checks the recommended Sales Willingness, Financial, Risk, Product Shape, and Buyer settings for Niche Directory Discovery without overwriting your domains."
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>Apply Niche Directory Defaults</span>
              </button>
            </div>

            {/* 1. Financial Target & Payback Horizon */}
            <div id="disc-1" className="scroll-mt-20 space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <h4 className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                1. Financial Target &amp; Payback Horizon
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Target Outcome / Income Goal
                  </label>
                  <select
                    value={draft.discovery_preferences.income_goal}
                    onChange={(e) =>
                      updateDiscoveryPrefs({
                        income_goal: e.target.value as IncomeGoalOption,
                      })
                    }
                    className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {INCOME_GOAL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Time-to-First-Dollar Horizon
                  </label>
                  <select
                    value={draft.discovery_preferences.payback_horizon}
                    onChange={(e) =>
                      updateDiscoveryPrefs({
                        payback_horizon: e.target.value as PaybackHorizonOption,
                      })
                    }
                    className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {PAYBACK_HORIZON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                  <label className="text-xs font-medium text-slate-700">
                    Preferred Billing Models
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Keep at least 1 selected
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {BILLING_MODEL_OPTIONS.map((opt) => {
                    const checked =
                      draft.discovery_preferences.preferred_billing_models.includes(
                        opt.key
                      );
                    return (
                      <label
                        key={opt.key}
                        className={`flex min-w-0 cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition ${
                          checked
                            ? "border-blue-300 bg-blue-50/40"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            updateDiscoveryPrefs({
                              preferred_billing_models:
                                toggleListValue<BillingModelKey>(
                                  draft.discovery_preferences
                                    .preferred_billing_models,
                                  opt.key
                                ),
                            })
                          }
                          className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700"
                        />
                        <div className="min-w-0 break-words">
                          <div className="text-xs font-medium text-slate-900">
                            {opt.label}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {opt.desc}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 2. Domain Energy, Retired Domains & Day-Job Boundaries */}
            <div id="disc-2" className="scroll-mt-20 space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <h4 className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                2. Domain Energy, Retired Domains &amp; Day-Job Boundaries
              </h4>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Energized Domains &amp; Personal Interests (Lean Into)
                </label>
                <textarea
                  rows={2}
                  value={draft.discovery_preferences.energized_domains}
                  onChange={(e) =>
                    updateDiscoveryPrefs({ energized_domains: e.target.value })
                  }
                  placeholder="e.g., RV travel & trip planning, small trades/contractor tools, programmatic data tools, California small business guides..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Retired / Low-Interest Domains (Skip)
                  </label>
                  <textarea
                    rows={2}
                    value={draft.discovery_preferences.retired_or_avoid_domains}
                    onChange={(e) =>
                      updateDiscoveryPrefs({
                        retired_or_avoid_domains: e.target.value,
                      })
                    }
                    placeholder="e.g., Done with e-commerce coaching, don't want another generic blog..."
                    className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 sm:text-sm"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Day-Job Off-Limits / Conflict Boundaries
                  </label>
                  <textarea
                    rows={2}
                    value={draft.discovery_preferences.day_job_off_limits}
                    onChange={(e) =>
                      updateDiscoveryPrefs({ day_job_off_limits: e.target.value })
                    }
                    placeholder="e.g., Do not sell to California charter schools or county workforce boards due to employer conflict..."
                    className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 sm:text-sm"
                  />
                </div>
              </div>
            </div>

            {/* 3. Daytime Interruption & Compliance Risk Tolerance */}
            <div id="disc-3" className="scroll-mt-20 space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <h4 className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                3. Daytime Interruption &amp; Compliance Risk Tolerance
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Urgency / Support Interruption Tolerance
                  </label>
                  <select
                    value={draft.discovery_preferences.urgency_tolerance}
                    onChange={(e) =>
                      updateDiscoveryPrefs({
                        urgency_tolerance: e.target
                          .value as UrgencyToleranceOption,
                      })
                    }
                    className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {URGENCY_TOLERANCE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 break-words text-[11px] text-slate-500">
                    {
                      URGENCY_TOLERANCE_OPTIONS.find(
                        (o) =>
                          o.value ===
                          draft.discovery_preferences.urgency_tolerance
                      )?.desc
                    }
                  </p>
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Regulatory &amp; Sensitive Data Tolerance
                  </label>
                  <select
                    value={draft.discovery_preferences.compliance_tolerance}
                    onChange={(e) =>
                      updateDiscoveryPrefs({
                        compliance_tolerance: e.target
                          .value as ComplianceToleranceOption,
                      })
                    }
                    className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {COMPLIANCE_TOLERANCE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {
                      COMPLIANCE_TOLERANCE_OPTIONS.find(
                        (o) =>
                          o.value ===
                          draft.discovery_preferences.compliance_tolerance
                      )?.desc
                    }
                  </p>
                </div>
              </div>
            </div>

            {/* 4. Preferred Product Shapes & Distribution */}
            <div id="disc-4" className="scroll-mt-20 space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <h4 className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                4. Preferred Product Shapes &amp; Network Usage
              </h4>
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                  <label className="text-xs font-medium text-slate-700">
                    Product Shapes You Want AI to Propose
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Keep at least 1 selected
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PRODUCT_SHAPE_OPTIONS.map((opt) => {
                    const checked =
                      draft.discovery_preferences.preferred_product_shapes.includes(
                        opt.key
                      );
                    return (
                      <label
                        key={opt.key}
                        className={`flex min-w-0 cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition ${
                          checked
                            ? "border-blue-300 bg-blue-50/40"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            updateDiscoveryPrefs({
                              preferred_product_shapes:
                                toggleListValue<ProductShapeKey>(
                                  draft.discovery_preferences
                                    .preferred_product_shapes,
                                  opt.key
                                ),
                            })
                          }
                          className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700"
                        />
                        <div className="min-w-0 break-words">
                          <div className="text-xs font-medium text-slate-900">
                            {opt.label}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {opt.desc}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  How Should AI Treat Your Listed Domain Networks?
                </label>
                <select
                  value={draft.discovery_preferences.network_usage_mode}
                  onChange={(e) =>
                    updateDiscoveryPrefs({
                      network_usage_mode: e.target.value as NetworkUsageOption,
                    })
                  }
                  className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {NETWORK_USAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  {
                    NETWORK_USAGE_OPTIONS.find(
                      (o) =>
                        o.value ===
                        draft.discovery_preferences.network_usage_mode
                    )?.desc
                  }
                </p>
              </div>
            </div>

            {/* 5. Buyer Type & Geographic Leverage */}
            <div id="disc-5" className="scroll-mt-20 space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <h4 className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                5. Buyer Type &amp; Geographic Leverage
              </h4>
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                  <label className="text-xs font-medium text-slate-700">
                    Preferred Customer / Buyer Types
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Keep at least 1 selected
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {BUYER_TYPE_OPTIONS.map((opt) => {
                    const checked =
                      draft.discovery_preferences.preferred_buyer_types.includes(
                        opt.key
                      );
                    return (
                      <label
                        key={opt.key}
                        className={`flex min-w-0 cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition ${
                          checked
                            ? "border-blue-300 bg-blue-50/40"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            updateDiscoveryPrefs({
                              preferred_buyer_types:
                                toggleListValue<BuyerTypeKey>(
                                  draft.discovery_preferences
                                    .preferred_buyer_types,
                                  opt.key
                                ),
                            })
                          }
                          className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700"
                        />
                        <div className="min-w-0 break-words">
                          <div className="text-xs font-medium text-slate-900">
                            {opt.label}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {opt.desc}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Geographic Scope
                </label>
                <select
                  value={draft.discovery_preferences.geographic_scope}
                  onChange={(e) =>
                    updateDiscoveryPrefs({
                      geographic_scope: e.target.value as GeographicScopeOption,
                    })
                  }
                  className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {GEOGRAPHIC_SCOPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  {
                    GEOGRAPHIC_SCOPE_OPTIONS.find(
                      (o) =>
                        o.value === draft.discovery_preferences.geographic_scope
                    )?.desc
                  }
                </p>
              </div>
            </div>

            {/* 6. Personal Pain Radar & Anti-Portfolio */}
            <div id="disc-6" className="scroll-mt-20 space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <h4 className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                6. Personal Pain Radar &amp; Anti-Portfolio
              </h4>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Observed Pain Radar (Ugly Spreadsheets, Messy Portals, or
                  Recurring Questions You&apos;ve Seen Firsthand)
                </label>
                <textarea
                  rows={3}
                  value={draft.discovery_preferences.observed_pain_radar}
                  onChange={(e) =>
                    updateDiscoveryPrefs({
                      observed_pain_radar: e.target.value,
                    })
                  }
                  placeholder="e.g., Small trades checking California license renewals manually; RV travelers stitching together campground cell-coverage & big-rig access across 5 websites; local owners lost in state permit PDFs..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Anti-Portfolio (Ideas, Niches, or Models Already Tried or
                  Ruled Out)
                </label>
                <textarea
                  rows={2}
                  value={draft.discovery_preferences.anti_portfolio}
                  onChange={(e) =>
                    updateDiscoveryPrefs({ anti_portfolio: e.target.value })
                  }
                  placeholder="e.g., No full practice-management suites, no generic AI wrappers, exclude niche directories I already track in Directory Scout..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 sm:text-sm"
                />
              </div>
            </div>
          </div>

          {isNewDraft && (
            <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={makeActiveOnCreate}
                onChange={(e) => setMakeActiveOnCreate(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              Set this new profile as my Active Default right away
            </label>
          )}

          {/* Bottom Profile Name & Action Footer */}
          <div className="mt-6 space-y-4 border-t border-slate-200 pt-5">
            {showSaveAsNewPrompt ? (
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-slate-900">
                      Save Current Settings as a New Profile
                    </h4>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Name this profile to reflect these settings so you can
                      reuse it anytime in Concept Discovery and Step 0.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSaveAsNewPrompt(false);
                      setSaveAsNewName("");
                    }}
                    className="rounded-md p-1 text-slate-500 hover:bg-blue-100 hover:text-slate-700"
                    aria-label="Close save as new profile prompt"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      New Profile Name *
                    </label>
                    <input
                      type="text"
                      autoFocus
                      value={saveAsNewName}
                      onChange={(e) => setSaveAsNewName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSaveAsNew(saveAsNewName, saveAsNewActive);
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          setShowSaveAsNewPrompt(false);
                        }
                      }}
                      placeholder="e.g., Directory Websites Discovery"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={saveAsNewActive}
                        onChange={(e) => setSaveAsNewActive(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-700"
                      />
                      Set as Active Default right away
                    </label>

                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setShowSaveAsNewPrompt(false);
                          setSaveAsNewName("");
                        }}
                        className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busy || !saveAsNewName.trim()}
                        onClick={() =>
                          handleSaveAsNew(saveAsNewName, saveAsNewActive)
                        }
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-800 disabled:opacity-60 sm:min-h-0"
                      >
                        <CopyPlus className="h-3.5 w-3.5" />
                        {busy ? "Saving..." : "Save New Profile"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                  <label
                    htmlFor="bottom-profile-name"
                    className="shrink-0 text-xs font-semibold text-slate-700"
                  >
                    Saved Profile Name
                  </label>
                  <input
                    id="bottom-profile-name"
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="e.g., Directory Websites Discovery"
                    className="w-full min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  {isNewDraft
                    ? "Name this new profile before clicking Create Profile."
                    : "Edit this name to rename the current profile on Save Changes, or click Save as New Profile to save a separate named copy."}
                </p>
              </div>
            )}

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div>
                {!isNewDraft && selectedId && store.profiles.length > 1 && (
                  <>
                    {confirmDeleteId === selectedId ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-red-700">
                          Delete this saved profile?
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDelete(selectedId)}
                          className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(selectedId)}
                        className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 sm:min-h-0 sm:w-auto"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete Profile
                      </button>
                    )}
                  </>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
                {!isNewDraft && !showSaveAsNewPrompt && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={openSaveAsNewPrompt}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:min-h-0 sm:w-auto"
                  >
                    <CopyPlus className="h-4 w-4" />
                    Save as New Profile
                  </button>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={
                    isNewDraft
                      ? () => handleSaveAsNew(label, makeActiveOnCreate)
                      : handleSaveExisting
                  }
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-800 disabled:opacity-60 sm:min-h-0 sm:w-auto"
                >
                  <Save className="h-4 w-4" />
                  {busy
                    ? "Saving..."
                    : isNewDraft
                      ? "Create Profile"
                      : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
