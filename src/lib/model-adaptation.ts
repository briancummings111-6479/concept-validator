import {
  BILLING_MODEL_OPTIONS,
  INCOME_GOAL_OPTIONS,
  PAYBACK_HORIZON_OPTIONS,
  PRODUCT_SHAPE_OPTIONS,
  getKeyLabel,
  getOptionLabel,
} from "@/lib/discovery-options";
import { ARCHETYPE_LABELS } from "@/lib/pillars/definitions";
import type {
  BillingModelKey,
  BusinessArchetype,
  ConceptGoals,
  FounderProfile,
  IncomeGoalOption,
  ModelSnapshot,
  MonetizationChannelAssessment,
  MonetizationFlexibility,
  MonetizationLikelihoodSnapshot,
  PaybackHorizonOption,
  ProductShapeKey,
  SalesWillingnessProfile,
} from "@/lib/types";

const VALID_INCOME_GOALS = new Set<IncomeGoalOption>(
  INCOME_GOAL_OPTIONS.map((o) => o.value)
);
const VALID_PAYBACK_HORIZONS = new Set<PaybackHorizonOption>(
  PAYBACK_HORIZON_OPTIONS.map((o) => o.value)
);
const VALID_BILLING_MODELS = new Set<BillingModelKey>(
  BILLING_MODEL_OPTIONS.map((o) => o.key)
);
const VALID_PRODUCT_SHAPES = new Set<ProductShapeKey>(
  PRODUCT_SHAPE_OPTIONS.map((o) => o.key)
);
const SALES_KEYS: (keyof SalesWillingnessProfile)[] = [
  "passive_affiliate_ads",
  "inbound_self_serve",
  "warm_network_outreach",
  "cold_outbound_sales",
  "high_touch_enterprise",
];
export const SALES_KEY_LABELS: Record<keyof SalesWillingnessProfile, string> = {
  passive_affiliate_ads: "Passive Affiliate & Display Ads",
  inbound_self_serve: "Inbound Self-Serve Checkout",
  warm_network_outreach: "Warm Network & B2B Partnerships",
  cold_outbound_sales: "Cold Outbound Sales",
  high_touch_enterprise: "High-Touch Enterprise Sales",
};

export const VALID_BUSINESS_ARCHETYPES = new Set<BusinessArchetype>([
  "b2b_ops_mso",
  "ai_saas",
  "service_agency",
  "marketplace_directory",
  "info_community",
  "other",
]);

export function sanitizeConceptGoals(
  input?: Partial<ConceptGoals> | null
): ConceptGoals | null {
  if (!input || typeof input !== "object") return null;

  const out: ConceptGoals = {};

  if (
    input.monetization_flexibility === "open_to_evidence" ||
    input.monetization_flexibility === "committed"
  ) {
    out.monetization_flexibility = input.monetization_flexibility;
  }

  if (input.income_goal && VALID_INCOME_GOALS.has(input.income_goal)) {
    out.income_goal = input.income_goal;
  }

  if (
    input.payback_horizon &&
    VALID_PAYBACK_HORIZONS.has(input.payback_horizon)
  ) {
    out.payback_horizon = input.payback_horizon;
  }

  if (Array.isArray(input.target_billing_models)) {
    const valid = Array.from(
      new Set(
        input.target_billing_models.filter(
          (k): k is BillingModelKey =>
            typeof k === "string" && VALID_BILLING_MODELS.has(k as BillingModelKey)
        )
      )
    );
    if (valid.length > 0) {
      out.target_billing_models = valid;
    }
  }

  if (Array.isArray(input.target_product_shapes)) {
    const valid = Array.from(
      new Set(
        input.target_product_shapes.filter(
          (k): k is ProductShapeKey =>
            typeof k === "string" && VALID_PRODUCT_SHAPES.has(k as ProductShapeKey)
        )
      )
    );
    if (valid.length > 0) {
      out.target_product_shapes = valid;
    }
  }

  if (
    input.sales_willingness_overrides &&
    typeof input.sales_willingness_overrides === "object"
  ) {
    const sw: Partial<SalesWillingnessProfile> = {};
    for (const key of SALES_KEYS) {
      const val = input.sales_willingness_overrides[key];
      if (typeof val === "boolean") {
        sw[key] = val;
      }
    }
    if (Object.keys(sw).length > 0) {
      out.sales_willingness_overrides = sw;
    }
  }

  if (typeof input.custom_goal_statement === "string") {
    const trimmed = input.custom_goal_statement.trim().slice(0, 400);
    if (trimmed) {
      out.custom_goal_statement = trimmed;
    }
  }

  return Object.keys(out).length > 0 ? out : null;
}

export function getEffectiveMonetizationFlexibility(
  goals?: ConceptGoals | null
): MonetizationFlexibility {
  return goals?.monetization_flexibility === "committed"
    ? "committed"
    : "open_to_evidence";
}

export function hasConceptGoalOverrides(goals?: ConceptGoals | null): boolean {
  if (!goals) return false;
  return Boolean(
    goals.income_goal ||
      goals.payback_horizon ||
      (goals.target_billing_models && goals.target_billing_models.length > 0) ||
      (goals.target_product_shapes && goals.target_product_shapes.length > 0) ||
      (goals.sales_willingness_overrides &&
        Object.keys(goals.sales_willingness_overrides).length > 0) ||
      Boolean(goals.custom_goal_statement?.trim()) ||
      goals.monetization_flexibility === "committed"
  );
}

export function resolveEffectiveFounderProfile(
  profile: FounderProfile,
  goals?: ConceptGoals | null
): {
  effectiveProfile: FounderProfile;
  overrideNotes: string[];
  flexibility: MonetizationFlexibility;
} {
  const flexibility = getEffectiveMonetizationFlexibility(goals);
  const overrideNotes: string[] = [];

  const nextSales: SalesWillingnessProfile = { ...profile.sales_willingness };
  const nextPrefs = {
    ...profile.discovery_preferences,
    preferred_billing_models: [
      ...profile.discovery_preferences.preferred_billing_models,
    ],
    preferred_product_shapes: [
      ...profile.discovery_preferences.preferred_product_shapes,
    ],
  };

  if (goals?.income_goal) {
    nextPrefs.income_goal = goals.income_goal;
    overrideNotes.push(
      `Income Goal overridden for this concept: ${getOptionLabel(
        INCOME_GOAL_OPTIONS,
        goals.income_goal
      )}`
    );
  }

  if (goals?.payback_horizon) {
    nextPrefs.payback_horizon = goals.payback_horizon;
    overrideNotes.push(
      `Payback Horizon overridden for this concept: ${getOptionLabel(
        PAYBACK_HORIZON_OPTIONS,
        goals.payback_horizon
      )}`
    );
  }

  if (goals?.target_billing_models && goals.target_billing_models.length > 0) {
    nextPrefs.preferred_billing_models = [...goals.target_billing_models];
    overrideNotes.push(
      `Target Billing Models overridden for this concept: ${goals.target_billing_models
        .map((k) => getKeyLabel(BILLING_MODEL_OPTIONS, k))
        .join(", ")}`
    );
  }

  if (goals?.target_product_shapes && goals.target_product_shapes.length > 0) {
    nextPrefs.preferred_product_shapes = [...goals.target_product_shapes];
    overrideNotes.push(
      `Target Product Shapes overridden for this concept: ${goals.target_product_shapes
        .map((k) => getKeyLabel(PRODUCT_SHAPE_OPTIONS, k))
        .join(", ")}`
    );
  }

  if (goals?.sales_willingness_overrides) {
    for (const key of SALES_KEYS) {
      const val = goals.sales_willingness_overrides[key];
      if (typeof val === "boolean") {
        nextSales[key] = val;
        overrideNotes.push(
          `Sales Willingness overridden for this concept: ${SALES_KEY_LABELS[key]} ${
            val ? "ENABLED" : "DISABLED"
          }`
        );
      }
    }
  }

  if (goals?.custom_goal_statement?.trim()) {
    overrideNotes.push(
      `Concept Custom Goal: ${goals.custom_goal_statement.trim()}`
    );
  }

  return {
    effectiveProfile: {
      ...profile,
      sales_willingness: nextSales,
      discovery_preferences: nextPrefs,
    },
    overrideNotes,
    flexibility,
  };
}

function normStr(val?: string | null): string {
  return String(val ?? "").replace(/\s+/g, " ").trim();
}

function normSortedList(arr?: string[] | null): string {
  if (!arr || arr.length === 0) return "";
  return [...new Set(arr)].sort().join("|");
}

function normSalesOverrides(
  sw?: Partial<SalesWillingnessProfile> | null
): string {
  if (!sw) return "";
  return SALES_KEYS.filter((k) => typeof sw[k] === "boolean")
    .map((k) => `${k}:${sw[k] ? "1" : "0"}`)
    .join("|");
}

export interface ModelDiffResult {
  hasMaterialChange: boolean;
  changedFields: string[];
  changesSummary: string;
  recommendedAffectedPillars: number[];
}

export function diffConceptModel(
  before: ModelSnapshot,
  after: ModelSnapshot
): ModelDiffResult {
  const changedFields: string[] = [];
  const summaryParts: string[] = [];
  const impacted = new Set<number>();

  const addImpact = (pillars: number[]) => {
    for (const p of pillars) impacted.add(p);
  };

  if (before.businessArchetype !== after.businessArchetype) {
    changedFields.push("businessArchetype");
    summaryParts.push(
      `Business Model: ${ARCHETYPE_LABELS[before.businessArchetype] ?? before.businessArchetype} → ${
        ARCHETYPE_LABELS[after.businessArchetype] ?? after.businessArchetype
      }`
    );
    addImpact([1, 4, 5, 6, 7]);
  }

  const bBrief = before.brief;
  const aBrief = after.brief;

  if (normStr(bBrief?.target_customer) !== normStr(aBrief?.target_customer)) {
    changedFields.push("target_customer");
    summaryParts.push("Target customer updated");
    addImpact([1, 2, 3, 4, 5, 6, 7]);
  }

  if (
    normStr(bBrief?.core_problem_hypothesis) !==
    normStr(aBrief?.core_problem_hypothesis)
  ) {
    changedFields.push("core_problem_hypothesis");
    summaryParts.push("Core problem hypothesis updated");
    addImpact([1, 2, 3, 4, 5, 6, 7]);
  }

  if (
    normStr(bBrief?.delivery_mechanism) !== normStr(aBrief?.delivery_mechanism)
  ) {
    changedFields.push("delivery_mechanism");
    summaryParts.push("Delivery mechanism updated");
    addImpact([1, 4, 5, 6, 7]);
  }

  if (
    normStr(bBrief?.monetization_model) !== normStr(aBrief?.monetization_model)
  ) {
    changedFields.push("monetization_model");
    summaryParts.push("Monetization model updated");
    addImpact([1, 5, 6, 7]);
  }

  if (
    normStr(bBrief?.founder_background) !== normStr(aBrief?.founder_background)
  ) {
    changedFields.push("founder_background");
    summaryParts.push("Founder background updated");
    addImpact([1, 7]);
  }

  if (
    normStr(bBrief?.founder_profile_id) !== normStr(aBrief?.founder_profile_id)
  ) {
    changedFields.push("founder_profile_id");
    summaryParts.push("Linked Founder Profile changed");
    addImpact([1, 5, 6, 7]);
  }

  const bGoals = sanitizeConceptGoals(before.goals);
  const aGoals = sanitizeConceptGoals(after.goals);

  if (
    getEffectiveMonetizationFlexibility(bGoals) !==
    getEffectiveMonetizationFlexibility(aGoals)
  ) {
    changedFields.push("monetization_flexibility");
    summaryParts.push(
      `Monetization stance: ${
        getEffectiveMonetizationFlexibility(aGoals) === "committed"
          ? "Committed to Stated Model"
          : "Open to Evidence"
      }`
    );
    addImpact([1, 5, 6, 7]);
  }

  if ((bGoals?.income_goal ?? null) !== (aGoals?.income_goal ?? null)) {
    changedFields.push("income_goal");
    summaryParts.push(
      aGoals?.income_goal
        ? `Income Goal → ${getOptionLabel(INCOME_GOAL_OPTIONS, aGoals.income_goal)}`
        : "Income Goal reset to Profile default"
    );
    addImpact([1, 5, 6, 7]);
  }

  if (
    (bGoals?.payback_horizon ?? null) !== (aGoals?.payback_horizon ?? null)
  ) {
    changedFields.push("payback_horizon");
    summaryParts.push(
      aGoals?.payback_horizon
        ? `Payback Horizon → ${getOptionLabel(
            PAYBACK_HORIZON_OPTIONS,
            aGoals.payback_horizon
          )}`
        : "Payback Horizon reset to Profile default"
    );
    addImpact([1, 5, 6, 7]);
  }

  if (
    normSortedList(bGoals?.target_billing_models) !==
    normSortedList(aGoals?.target_billing_models)
  ) {
    changedFields.push("target_billing_models");
    summaryParts.push(
      aGoals?.target_billing_models?.length
        ? `Target billing updated (${aGoals.target_billing_models
            .map((k) => getKeyLabel(BILLING_MODEL_OPTIONS, k))
            .join(", ")})`
        : "Target billing reset to Profile default"
    );
    addImpact([1, 5, 6, 7]);
  }

  if (
    normSortedList(bGoals?.target_product_shapes) !==
    normSortedList(aGoals?.target_product_shapes)
  ) {
    changedFields.push("target_product_shapes");
    summaryParts.push(
      aGoals?.target_product_shapes?.length
        ? "Target product shapes updated"
        : "Target product shapes reset to Profile default"
    );
    addImpact([1, 4, 5, 6, 7]);
  }

  if (
    normSalesOverrides(bGoals?.sales_willingness_overrides) !==
    normSalesOverrides(aGoals?.sales_willingness_overrides)
  ) {
    changedFields.push("sales_willingness_overrides");
    summaryParts.push("Concept sales-willingness overrides updated");
    addImpact([1, 5, 6, 7]);
  }

  if (
    normStr(bGoals?.custom_goal_statement) !==
    normStr(aGoals?.custom_goal_statement)
  ) {
    changedFields.push("custom_goal_statement");
    summaryParts.push("Concept goal statement updated");
    addImpact([1, 5, 6, 7]);
  }

  if (
    normStr(before.founderOverrideText) !== normStr(after.founderOverrideText)
  ) {
    changedFields.push("founderOverrideText");
    summaryParts.push("Concept-level founder override note updated");
    addImpact([1, 5, 6, 7]);
  }

  const recommendedAffectedPillars = Array.from(impacted).sort((a, b) => a - b);

  return {
    hasMaterialChange: changedFields.length > 0,
    changedFields,
    changesSummary:
      summaryParts.length > 0 ? summaryParts.join(" · ") : "No material model changes",
    recommendedAffectedPillars,
  };
}

export interface ChannelPivotPreset {
  intent: string;
  suggestedArchetype: BusinessArchetype;
  monetizationModel: string;
  goalsPatch: Partial<ConceptGoals>;
  reason: string;
}

export function buildChannelPivotPreset(params: {
  channel?: MonetizationChannelAssessment;
  snapshot: MonetizationLikelihoodSnapshot;
  currentArchetype: BusinessArchetype;
}): ChannelPivotPreset {
  const { channel, snapshot, currentArchetype } = params;

  if (!channel) {
    const suggestedArchetype: BusinessArchetype =
      snapshot.suggested_archetype &&
      VALID_BUSINESS_ARCHETYPES.has(snapshot.suggested_archetype)
        ? snapshot.suggested_archetype
        : currentArchetype;
    const play = snapshot.monetization_play;
    const goalsPatch: Partial<ConceptGoals> = {
      monetization_flexibility: "open_to_evidence",
    };

    if (play === "game_1_traffic") {
      goalsPatch.target_billing_models = ["ads_affiliate_listings"];
      goalsPatch.payback_horizon = "compounding_seo";
      goalsPatch.sales_willingness_overrides = { passive_affiliate_ads: true };
    } else if (play === "game_2_leadgen") {
      goalsPatch.target_billing_models = ["ads_affiliate_listings"];
      goalsPatch.payback_horizon = "balanced";
      goalsPatch.sales_willingness_overrides = { warm_network_outreach: true };
    } else if (play === "digital_guide_led") {
      goalsPatch.target_billing_models = ["one_time_purchase"];
      goalsPatch.payback_horizon = "fast_cash";
      goalsPatch.sales_willingness_overrides = { inbound_self_serve: true };
    } else if (play === "hybrid") {
      goalsPatch.target_billing_models = [
        "ads_affiliate_listings",
        "one_time_purchase",
      ];
      goalsPatch.payback_horizon = "balanced";
      goalsPatch.sales_willingness_overrides = {
        passive_affiliate_ads: true,
        inbound_self_serve: true,
      };
    }

    const monetizationModel =
      snapshot.suggested_monetization_text?.trim() ||
      `${snapshot.recommended_primary_model}. ${snapshot.summary}`.trim();

    return {
      intent: `Shift monetization to the Pillar 5 recommended primary model: ${snapshot.recommended_primary_model}`,
      suggestedArchetype,
      monetizationModel,
      goalsPatch,
      reason: `Shifted to Pillar 5 recommended model: ${snapshot.recommended_primary_model}`,
    };
  }

  switch (channel.channel) {
    case "display_ads":
      return {
        intent: `Shift from current model to a Display Ads traffic play (${channel.label}): ${channel.estimated_monthly_potential}.`,
        suggestedArchetype:
          currentArchetype === "info_community" || currentArchetype === "other"
            ? "marketplace_directory"
            : currentArchetype,
        monetizationModel: `Free-to-user traffic & display ads model (targeting ${channel.estimated_monthly_potential}). ${channel.rationale}`.trim(),
        goalsPatch: {
          monetization_flexibility: "open_to_evidence",
          target_billing_models: ["ads_affiliate_listings"],
          payback_horizon: "compounding_seo",
          sales_willingness_overrides: { passive_affiliate_ads: true },
        },
        reason: `Pillar 5 evidence favors Display Ads (${channel.estimated_monthly_potential})`,
      };

    case "affiliate":
      return {
        intent: `Shift monetization to an Adjacent Affiliate model (${channel.label}): ${channel.estimated_monthly_potential}.`,
        suggestedArchetype:
          currentArchetype === "info_community" || currentArchetype === "other"
            ? "marketplace_directory"
            : currentArchetype,
        monetizationModel: `Free-to-user resource monetized via adjacent affiliate partnerships (${channel.label}, est. ${channel.estimated_monthly_potential}). ${channel.rationale}`.trim(),
        goalsPatch: {
          monetization_flexibility: "open_to_evidence",
          target_billing_models: ["ads_affiliate_listings"],
          sales_willingness_overrides: { passive_affiliate_ads: true },
        },
        reason: `Pillar 5 evidence favors Adjacent Affiliates (${channel.label})`,
      };

    case "digital_guide":
      return {
        intent: `Shift monetization to a Digital Guide / Insider Toolkit ($9–$39): ${channel.estimated_monthly_potential}.`,
        suggestedArchetype: currentArchetype,
        monetizationModel: `Low-friction digital guide / insider cheat sheet one-time purchase (${channel.label}, est. ${channel.estimated_monthly_potential}). ${channel.rationale}`.trim(),
        goalsPatch: {
          monetization_flexibility: "open_to_evidence",
          target_billing_models: ["one_time_purchase"],
          payback_horizon: "fast_cash",
          sales_willingness_overrides: { inbound_self_serve: true },
        },
        reason: `Pillar 5 evidence favors Digital Guide (${channel.estimated_monthly_potential})`,
      };

    case "lead_gen_listings":
      return {
        intent: `Shift monetization to Lead Generation & Featured Listings (${channel.label}): ${channel.estimated_monthly_potential}.`,
        suggestedArchetype: "marketplace_directory",
        monetizationModel: `Free consumer discovery monetized via provider lead generation & featured listings (${channel.label}, est. ${channel.estimated_monthly_potential}). ${channel.rationale}`.trim(),
        goalsPatch: {
          monetization_flexibility: "open_to_evidence",
          target_billing_models: ["ads_affiliate_listings"],
          payback_horizon: "balanced",
          sales_willingness_overrides: { warm_network_outreach: true },
        },
        reason: `Pillar 5 evidence favors Lead Gen & Featured Listings (${channel.estimated_monthly_potential})`,
      };

    case "direct_checkout":
    default:
      return {
        intent: `Shift monetization to Direct Checkout / Subscription (${channel.label}): ${channel.estimated_monthly_potential}.`,
        suggestedArchetype:
          currentArchetype === "marketplace_directory"
            ? "ai_saas"
            : currentArchetype,
        monetizationModel: `Direct self-serve checkout / subscription (${channel.label}, est. ${channel.estimated_monthly_potential}). ${channel.rationale}`.trim(),
        goalsPatch: {
          monetization_flexibility: "open_to_evidence",
          target_billing_models: ["recurring_subscription"],
          sales_willingness_overrides: { inbound_self_serve: true },
        },
        reason: `Pillar 5 evidence favors Direct Checkout (${channel.estimated_monthly_potential})`,
      };
  }
}

export function formatConceptGoalsForDisplay(
  goals?: ConceptGoals | null
): { label: string; value: string }[] {
  if (!goals) return [];
  const items: { label: string; value: string }[] = [];

  items.push({
    label: "Monetization Stance",
    value:
      getEffectiveMonetizationFlexibility(goals) === "committed"
        ? "Committed to Stated Model"
        : "Open to Evidence",
  });

  if (goals.income_goal) {
    items.push({
      label: "Income Goal Override",
      value: getOptionLabel(INCOME_GOAL_OPTIONS, goals.income_goal),
    });
  }
  if (goals.payback_horizon) {
    items.push({
      label: "Payback Horizon Override",
      value: getOptionLabel(PAYBACK_HORIZON_OPTIONS, goals.payback_horizon),
    });
  }
  if (goals.target_billing_models && goals.target_billing_models.length > 0) {
    items.push({
      label: "Target Billing Models",
      value: goals.target_billing_models
        .map((k) => getKeyLabel(BILLING_MODEL_OPTIONS, k))
        .join(", "),
    });
  }
  if (goals.target_product_shapes && goals.target_product_shapes.length > 0) {
    items.push({
      label: "Target Product Shapes",
      value: goals.target_product_shapes
        .map((k) => getKeyLabel(PRODUCT_SHAPE_OPTIONS, k))
        .join(", "),
    });
  }
  if (goals.sales_willingness_overrides) {
    const parts = SALES_KEYS.filter(
      (k) => typeof goals.sales_willingness_overrides?.[k] === "boolean"
    ).map(
      (k) =>
        `${SALES_KEY_LABELS[k]}: ${
          goals.sales_willingness_overrides?.[k] ? "Yes" : "No"
        }`
    );
    if (parts.length > 0) {
      items.push({
        label: "Sales Willingness Overrides",
        value: parts.join(" · "),
      });
    }
  }
  if (goals.custom_goal_statement?.trim()) {
    items.push({
      label: "Custom Concept Goal",
      value: goals.custom_goal_statement.trim(),
    });
  }

  return items;
}
