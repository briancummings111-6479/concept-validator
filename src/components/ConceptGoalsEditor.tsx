"use client";

import { RotateCcw } from "lucide-react";
import {
  BILLING_MODEL_OPTIONS,
  INCOME_GOAL_OPTIONS,
  PAYBACK_HORIZON_OPTIONS,
  getOptionLabel,
} from "@/lib/discovery-options";
import {
  SALES_KEY_LABELS,
  getEffectiveMonetizationFlexibility,
  sanitizeConceptGoals,
} from "@/lib/model-adaptation";
import type {
  BillingModelKey,
  ConceptGoals,
  FounderProfile,
  IncomeGoalOption,
  MonetizationFlexibility,
  PaybackHorizonOption,
  SalesWillingnessProfile,
} from "@/lib/types";

interface ConceptGoalsEditorProps {
  value: ConceptGoals | null;
  onChange: (next: ConceptGoals | null) => void;
  inheritedProfile: FounderProfile;
  compact?: boolean;
}

const SALES_KEYS: (keyof SalesWillingnessProfile)[] = [
  "passive_affiliate_ads",
  "inbound_self_serve",
  "warm_network_outreach",
  "cold_outbound_sales",
  "high_touch_enterprise",
];

export function ConceptGoalsEditor({
  value,
  onChange,
  inheritedProfile,
  compact = false,
}: ConceptGoalsEditorProps) {
  const flexibility = getEffectiveMonetizationFlexibility(value);
  const inheritedPrefs = inheritedProfile.discovery_preferences;
  const activeBillingModels =
    value?.target_billing_models && value.target_billing_models.length > 0
      ? value.target_billing_models
      : inheritedPrefs.preferred_billing_models;
  const billingOverridden = Boolean(
    value?.target_billing_models && value.target_billing_models.length > 0
  );

  function update(patch: Partial<ConceptGoals>) {
    const merged: ConceptGoals = {
      ...(value ?? {}),
      ...patch,
    };
    onChange(sanitizeConceptGoals(merged));
  }

  function handleToggleBillingModel(key: BillingModelKey) {
    const current = [...activeBillingModels];
    const exists = current.includes(key);
    let next: BillingModelKey[];
    if (exists) {
      if (current.length <= 1) return; // keep at least one selected
      next = current.filter((k) => k !== key);
    } else {
      next = [...current, key];
    }
    update({ target_billing_models: next });
  }

  function handleToggleSalesKey(key: keyof SalesWillingnessProfile) {
    const inheritedVal = inheritedProfile.sales_willingness[key];
    const currentOverride = value?.sales_willingness_overrides?.[key];
    const effectiveVal =
      typeof currentOverride === "boolean" ? currentOverride : inheritedVal;
    const nextVal = !effectiveVal;

    const nextOverrides: Partial<SalesWillingnessProfile> = {
      ...(value?.sales_willingness_overrides ?? {}),
    };
    if (nextVal === inheritedVal) {
      delete nextOverrides[key];
    } else {
      nextOverrides[key] = nextVal;
    }

    update({
      sales_willingness_overrides:
        Object.keys(nextOverrides).length > 0 ? nextOverrides : null,
    });
  }

  function setFlexibility(nextFlex: MonetizationFlexibility) {
    update({ monetization_flexibility: nextFlex });
  }

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      {/* Monetization Flexibility Toggle */}
      <div className="min-w-0">
        <div className="mb-1.5 text-xs font-semibold text-slate-700">
          Monetization Flexibility Stance
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setFlexibility("open_to_evidence")}
            className={`min-h-[40px] rounded-lg border px-3 py-2 text-left text-xs transition sm:min-h-0 ${
              flexibility === "open_to_evidence"
                ? "border-emerald-500 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-200"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <div className="font-semibold">Open to Evidence (Default)</div>
            <div className="mt-0.5 text-[11px] opacity-80">
              AI tests your stated model AND flags stronger alternatives (e.g., ads, affiliates, guides).
            </div>
          </button>
          <button
            type="button"
            onClick={() => setFlexibility("committed")}
            className={`min-h-[40px] rounded-lg border px-3 py-2 text-left text-xs transition sm:min-h-0 ${
              flexibility === "committed"
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <div className="font-semibold">Committed to Stated Model</div>
            <div className="mt-0.5 text-[11px] opacity-80">
              Evaluates strictly against the monetization model written in your Concept Brief.
            </div>
          </button>
        </div>
      </div>

      {/* Income Goal & Payback Horizon Overrides */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Income Goal{" "}
            <span className="font-normal text-slate-500">
              {value?.income_goal ? "(Concept Override)" : "(Inherited)"}
            </span>
          </label>
          <select
            value={value?.income_goal ?? ""}
            onChange={(e) => {
              const raw = e.target.value;
              update({
                income_goal: raw ? (raw as IncomeGoalOption) : null,
              });
            }}
            className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          >
            <option value="">
              Inherit from Profile (
              {getOptionLabel(INCOME_GOAL_OPTIONS, inheritedPrefs.income_goal)})
            </option>
            {INCOME_GOAL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Payback Horizon{" "}
            <span className="font-normal text-slate-500">
              {value?.payback_horizon ? "(Concept Override)" : "(Inherited)"}
            </span>
          </label>
          <select
            value={value?.payback_horizon ?? ""}
            onChange={(e) => {
              const raw = e.target.value;
              update({
                payback_horizon: raw ? (raw as PaybackHorizonOption) : null,
              });
            }}
            className="w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          >
            <option value="">
              Inherit from Profile (
              {getOptionLabel(
                PAYBACK_HORIZON_OPTIONS,
                inheritedPrefs.payback_horizon
              )}
              )
            </option>
            {PAYBACK_HORIZON_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Target Billing / Monetization Models */}
      <div className="min-w-0">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">
            Target Billing / Revenue Models{" "}
            <span className="font-normal text-slate-500">
              {billingOverridden ? "(Concept Override)" : "(Inherited from Profile)"}
            </span>
          </span>
          {billingOverridden && (
            <button
              type="button"
              onClick={() => update({ target_billing_models: null })}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
            >
              <RotateCcw className="h-3 w-3" />
              Reset to Profile
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {BILLING_MODEL_OPTIONS.map((opt) => {
            const active = activeBillingModels.includes(opt.key);
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => handleToggleBillingModel(opt.key)}
                className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-left text-xs transition sm:min-h-0 ${
                  active
                    ? billingOverridden
                      ? "border-violet-400 bg-violet-50 font-medium text-violet-950"
                      : "border-blue-300 bg-blue-50/70 font-medium text-blue-950"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <div>{opt.label}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sales Willingness Overrides */}
      <div className="min-w-0">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">
            Sales &amp; Distribution Channels (Concept Overrides)
          </span>
          {value?.sales_willingness_overrides &&
            Object.keys(value.sales_willingness_overrides).length > 0 && (
              <button
                type="button"
                onClick={() => update({ sales_willingness_overrides: null })}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
              >
                <RotateCcw className="h-3 w-3" />
                Reset to Profile
              </button>
            )}
        </div>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {SALES_KEYS.map((key) => {
            const inheritedVal = inheritedProfile.sales_willingness[key];
            const overrideVal = value?.sales_willingness_overrides?.[key];
            const isOverridden = typeof overrideVal === "boolean";
            const checked = isOverridden ? overrideVal : inheritedVal;
            return (
              <label
                key={key}
                className={`flex min-h-[36px] cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs sm:min-h-0 ${
                  isOverridden
                    ? "border-violet-300 bg-violet-50/60 text-violet-950"
                    : "border-slate-200 bg-slate-50/60 text-slate-700"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => handleToggleSalesKey(key)}
                  className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-violet-700"
                />
                <span className="min-w-0 flex-1 break-words">
                  {SALES_KEY_LABELS[key]}
                </span>
                {isOverridden && (
                  <span className="shrink-0 rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-900">
                    Override
                  </span>
                )}
              </label>
            );
          })}
        </div>
      </div>

      {/* Custom Goal Statement */}
      <div className="min-w-0">
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Concept-Specific Goal Statement{" "}
          <span className="font-normal text-slate-500">(Optional)</span>
        </label>
        <input
          type="text"
          value={value?.custom_goal_statement ?? ""}
          onChange={(e) =>
            update({ custom_goal_statement: e.target.value })
          }
          placeholder="e.g., Aim for $1,500/mo passive via Display Ads + affiliates within 12 months"
          className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
        />
      </div>
    </div>
  );
}
