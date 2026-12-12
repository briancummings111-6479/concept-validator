import {
  DEFAULT_DISCOVERY_PREFERENCES,
  type BillingModelKey,
  type BuyerTypeKey,
  type ComplianceToleranceOption,
  type DiscoveryPreferences,
  type DiscoveryStrategyMode,
  type GeographicScopeOption,
  type IncomeGoalOption,
  type NetworkUsageOption,
  type PaybackHorizonOption,
  type ProductShapeKey,
  type UrgencyToleranceOption,
} from "@/lib/types";

export const INCOME_GOAL_OPTIONS: {
  value: IncomeGoalOption;
  label: string;
  desc: string;
}[] = [
  {
    value: "side_cashflow",
    label: "Side Cash-Flow Asset ($500–$2,000/mo)",
    desc: "Low-touch utility, data product, or digital asset alongside a day job.",
  },
  {
    value: "income_replacement",
    label: "Income Replacement ($5,000–$15,000/mo)",
    desc: "Higher-ceiling product or service capable of replacing a full-time salary.",
  },
  {
    value: "build_to_sell",
    label: "Build-to-Sell Asset (18–36 mo exit)",
    desc: "Clean, transferable recurring revenue or search asset for Acquire/Flippa.",
  },
  {
    value: "open",
    label: "Open / Show Best Overall Fit",
    desc: "Surface strong ideas across cash-flow and higher-ceiling tiers.",
  },
];

export const PAYBACK_HORIZON_OPTIONS: {
  value: PaybackHorizonOption;
  label: string;
  desc: string;
}[] = [
  {
    value: "fast_cash",
    label: "Fast First Dollar (30–60 days)",
    desc: "Favor paid utilities, add-ons, or toolkits people buy right away.",
  },
  {
    value: "balanced",
    label: "Balanced (2–6 months)",
    desc: "Mix of quick-win utilities and medium-term organic distribution.",
  },
  {
    value: "compounding_seo",
    label: "Compounding Organic (6–12+ months)",
    desc: "Comfortable waiting for search traffic, programmatic pages, or directories.",
  },
];

export const URGENCY_TOLERANCE_OPTIONS: {
  value: UrgencyToleranceOption;
  label: string;
  desc: string;
}[] = [
  {
    value: "async_only",
    label: "Asynchronous / Non-Urgent Only",
    desc: "Avoid tools where a Tuesday 10am outage breaks a customer's live workday.",
  },
  {
    value: "moderate_saas",
    label: "Standard Business-Hours Software",
    desc: "Normal SaaS reliability expectations; same-evening fixes are acceptable.",
  },
  {
    value: "mission_critical_ok",
    label: "Mission-Critical Workflows Okay",
    desc: "Open to live operational, scheduling, or payment-adjacent tools.",
  },
];

export const COMPLIANCE_TOLERANCE_OPTIONS: {
  value: ComplianceToleranceOption;
  label: string;
  desc: string;
}[] = [
  {
    value: "avoid_regulated",
    label: "Strictly Avoid Regulated Data",
    desc: "Skip HIPAA, FERPA, sensitive PII, medical records, or financial custody.",
  },
  {
    value: "light_compliance_ok",
    label: "Public-Data / Light Compliance Okay",
    desc: "Comfortable tracking public licenses, permits, or rules without storing PHI/PII.",
  },
  {
    value: "regulated_moat_ok",
    label: "Regulated Niches Okay (Higher Moat)",
    desc: "Open to healthcare, education, or regulated workflows if the payoff warrants it.",
  },
];

export const NETWORK_USAGE_OPTIONS: {
  value: NetworkUsageOption;
  label: string;
  desc: string;
}[] = [
  {
    value: "knowledge_only",
    label: "Domain Fluency Only (100% Inbound)",
    desc: "Use my background for insider vocabulary, but acquire users purely via search/app stores.",
  },
  {
    value: "informal_feedback",
    label: "Informal Feedback & Word-of-Mouth",
    desc: "Okay to ask peers for honest feedback or share a helpful free tool—no sales pitching.",
  },
  {
    value: "active_partnerships",
    label: "Active Warm Intros & Partnerships",
    desc: "Willing to partner directly with associations, consultants, or warm contacts.",
  },
];

export const GEOGRAPHIC_SCOPE_OPTIONS: {
  value: GeographicScopeOption;
  label: string;
  desc: string;
}[] = [
  {
    value: "any",
    label: "Mix of National & Regional/State",
    desc: "Surface both national online niches and specialized state/regional edges.",
  },
  {
    value: "national_global",
    label: "National / Global English Only",
    desc: "Location-independent products with broad search or marketplace reach.",
  },
  {
    value: "california_edge",
    label: "California-Specific Advantage",
    desc: "Target California's complex rules, licenses, or business nuances ignored by national tools.",
  },
  {
    value: "local_regional",
    label: "Hyper-Local / Regional Focus",
    desc: "Tailored to Northern California / Shasta County or replicable local markets.",
  },
];

export const PRODUCT_SHAPE_OPTIONS: {
  key: ProductShapeKey;
  label: string;
  desc: string;
}[] = [
  {
    key: "micro_saas",
    label: "Single-Purpose Web Utility / Micro-SaaS",
    desc: "One sharp workflow, self-serve billing, zero bloat.",
  },
  {
    key: "data_monitoring",
    label: "Automated Data / Alert / Registry Tool",
    desc: "Turns messy public records, rules, grants, or prices into clean alerts.",
  },
  {
    key: "platform_plugin",
    label: "Platform Plugin / Marketplace Add-On",
    desc: "Google Workspace / Apps Script, Chrome extension, Shopify, or WordPress add-on.",
  },
  {
    key: "digital_toolkit",
    label: "Digital Toolkit / Templates / Micro-Course",
    desc: "One-time or low-support structured operational guides, calculators, or curricula.",
  },
  {
    key: "niche_directory",
    label: "Programmatic SEO / Niche Directory",
    desc: "Search-driven curated resource, comparison hub, or vertical directory.",
  },
  {
    key: "paid_community",
    label: "Paid Newsletter / Niche Community",
    desc: "Recurring curated intelligence or member network.",
  },
];

export const BILLING_MODEL_OPTIONS: {
  key: BillingModelKey;
  label: string;
  desc: string;
}[] = [
  {
    key: "recurring_subscription",
    label: "Recurring Subscription ($15–$149/mo)",
    desc: "Predictable monthly or annual self-serve plans.",
  },
  {
    key: "one_time_purchase",
    label: "One-Time Purchase ($19–$299)",
    desc: "Toolkits, calculators, templates, or lifetime utilities with low churn stress.",
  },
  {
    key: "usage_credits",
    label: "Pay-As-You-Go / Usage Credits",
    desc: "Per-report, per-export, or per-audit pricing with zero monthly guilt.",
  },
  {
    key: "ads_affiliate_listings",
    label: "Free-to-User + Ads / Affiliates / Listings",
    desc: "Traffic-first monetization with no end-user checkout friction.",
  },
];

export const BUYER_TYPE_OPTIONS: {
  key: BuyerTypeKey;
  label: string;
  desc: string;
}[] = [
  {
    key: "smb_trades_ops",
    label: "Boring Small Businesses & Trades",
    desc: "Contractors, local service ops, e-commerce sellers with clear ROI budgets.",
  },
  {
    key: "prosumer_hobbyist",
    label: "Prosumers & Dedicated Hobbyists",
    desc: "RV travelers, serious DIYers, collectors—easier search discovery, low compliance.",
  },
  {
    key: "solo_practitioners",
    label: "Solo Practitioners & Freelancers",
    desc: "Independent operators (can be price-sensitive, so keep tools razor-focused).",
  },
  {
    key: "educators_orgs",
    label: "Educators, Trainers & Nonprofits",
    desc: "Course creators, CTE programs, training providers, or regional organizations.",
  },
];

export const DISCOVERY_STRATEGY_OPTIONS: {
  value: DiscoveryStrategyMode;
  label: string;
  shortLabel: string;
  desc: string;
}[] = [
  {
    value: "balanced",
    label: "Profile-Matched Single Wedges",
    shortLabel: "Matched Wedges",
    desc: "80% grounded in your energized domains and observed friction, 20% smart cross-pollinations. Strictly single-focus.",
  },
  {
    value: "market_first",
    label: "Pain-First Market Gaps",
    shortLabel: "Market Gaps",
    desc: "Starts with real online complaints and underserved search niches that fit your time, budget, and inbound constraints.",
  },
  {
    value: "data_automation",
    label: "Data, Registries & Add-On Wedges",
    shortLabel: "Data & Add-Ons",
    desc: "Targets messy public datasets, compliance trackers, state rules, and app-store plugins suited to automation.",
  },
  {
    value: "niche_directory",
    label: "Underserved Niche Directories (Ads, Affiliate, Guides & Lead-Gen)",
    shortLabel: "Niche Directories",
    desc: "Scouts underserved vertical directories with $500–$2,000/mo potential via display ads, adjacent affiliates, $9–$39 digital guides, and/or local lead generation.",
  },
  {
    value: "wildcard",
    label: "Wildcard & Outside-Your-Resume",
    shortLabel: "Wildcards",
    desc: "Deliberately steps outside your past job titles to surface overlooked niches matching your operating style.",
  },
];

export const PRODUCT_SHAPE_LABELS: Record<ProductShapeKey, string> = {
  micro_saas: "Single-Purpose Web Utility",
  data_monitoring: "Automated Data / Alert Tool",
  platform_plugin: "Platform Plugin / Add-On",
  digital_toolkit: "Digital Toolkit / Templates",
  niche_directory: "Programmatic SEO / Directory",
  paid_community: "Paid Newsletter / Community",
};

const VALID_INCOME = new Set<IncomeGoalOption>(
  INCOME_GOAL_OPTIONS.map((o) => o.value)
);
const VALID_PAYBACK = new Set<PaybackHorizonOption>(
  PAYBACK_HORIZON_OPTIONS.map((o) => o.value)
);
const VALID_URGENCY = new Set<UrgencyToleranceOption>(
  URGENCY_TOLERANCE_OPTIONS.map((o) => o.value)
);
const VALID_COMPLIANCE = new Set<ComplianceToleranceOption>(
  COMPLIANCE_TOLERANCE_OPTIONS.map((o) => o.value)
);
const VALID_NETWORK = new Set<NetworkUsageOption>(
  NETWORK_USAGE_OPTIONS.map((o) => o.value)
);
const VALID_GEO = new Set<GeographicScopeOption>(
  GEOGRAPHIC_SCOPE_OPTIONS.map((o) => o.value)
);
const VALID_SHAPES = new Set<ProductShapeKey>(
  PRODUCT_SHAPE_OPTIONS.map((o) => o.key)
);
const VALID_BILLING = new Set<BillingModelKey>(
  BILLING_MODEL_OPTIONS.map((o) => o.key)
);
const VALID_BUYERS = new Set<BuyerTypeKey>(
  BUYER_TYPE_OPTIONS.map((o) => o.key)
);

function filterValidList<T extends string>(
  raw: unknown,
  validSet: Set<T>,
  fallback: T[]
): T[] {
  if (!Array.isArray(raw)) return [...fallback];
  const filtered = Array.from(
    new Set(raw.filter((v): v is T => typeof v === "string" && validSet.has(v as T)))
  );
  return filtered.length > 0 ? filtered : [...fallback];
}

export function sanitizeDiscoveryPreferences(
  input: Partial<DiscoveryPreferences> | null | undefined
): DiscoveryPreferences {
  const src = input ?? {};
  return {
    income_goal:
      src.income_goal && VALID_INCOME.has(src.income_goal)
        ? src.income_goal
        : DEFAULT_DISCOVERY_PREFERENCES.income_goal,
    payback_horizon:
      src.payback_horizon && VALID_PAYBACK.has(src.payback_horizon)
        ? src.payback_horizon
        : DEFAULT_DISCOVERY_PREFERENCES.payback_horizon,
    preferred_billing_models: filterValidList(
      src.preferred_billing_models,
      VALID_BILLING,
      DEFAULT_DISCOVERY_PREFERENCES.preferred_billing_models
    ),
    energized_domains: String(
      src.energized_domains ?? DEFAULT_DISCOVERY_PREFERENCES.energized_domains
    ),
    retired_or_avoid_domains: String(
      src.retired_or_avoid_domains ??
        DEFAULT_DISCOVERY_PREFERENCES.retired_or_avoid_domains
    ),
    day_job_off_limits: String(
      src.day_job_off_limits ?? DEFAULT_DISCOVERY_PREFERENCES.day_job_off_limits
    ),
    urgency_tolerance:
      src.urgency_tolerance && VALID_URGENCY.has(src.urgency_tolerance)
        ? src.urgency_tolerance
        : DEFAULT_DISCOVERY_PREFERENCES.urgency_tolerance,
    compliance_tolerance:
      src.compliance_tolerance && VALID_COMPLIANCE.has(src.compliance_tolerance)
        ? src.compliance_tolerance
        : DEFAULT_DISCOVERY_PREFERENCES.compliance_tolerance,
    preferred_product_shapes: filterValidList(
      src.preferred_product_shapes,
      VALID_SHAPES,
      DEFAULT_DISCOVERY_PREFERENCES.preferred_product_shapes
    ),
    network_usage_mode:
      src.network_usage_mode && VALID_NETWORK.has(src.network_usage_mode)
        ? src.network_usage_mode
        : DEFAULT_DISCOVERY_PREFERENCES.network_usage_mode,
    preferred_buyer_types: filterValidList(
      src.preferred_buyer_types,
      VALID_BUYERS,
      DEFAULT_DISCOVERY_PREFERENCES.preferred_buyer_types
    ),
    geographic_scope:
      src.geographic_scope && VALID_GEO.has(src.geographic_scope)
        ? src.geographic_scope
        : DEFAULT_DISCOVERY_PREFERENCES.geographic_scope,
    observed_pain_radar: String(
      src.observed_pain_radar ?? DEFAULT_DISCOVERY_PREFERENCES.observed_pain_radar
    ),
    anti_portfolio: String(
      src.anti_portfolio ?? DEFAULT_DISCOVERY_PREFERENCES.anti_portfolio
    ),
  };
}

export function getOptionLabel<T extends string>(
  options: { value: T; label: string }[],
  value: T
): string {
  return options.find((o) => o.value === value)?.label ?? value;
}

export function getKeyLabel<T extends string>(
  options: { key: T; label: string }[],
  key: T
): string {
  return options.find((o) => o.key === key)?.label ?? key;
}

export function computeDiscoveryReadiness(prefs: DiscoveryPreferences): {
  filledCount: number;
  totalChecks: number;
  missingPrompts: string[];
} {
  const checks: { ok: boolean; label: string }[] = [
    {
      ok: prefs.income_goal !== "open" || prefs.preferred_billing_models.length > 0,
      label: "Income goal & billing preference",
    },
    {
      ok: Boolean(prefs.energized_domains.trim()),
      label: "Energized domains you actually want to work in",
    },
    {
      ok: Boolean(
        prefs.retired_or_avoid_domains.trim() || prefs.day_job_off_limits.trim()
      ),
      label: "Retired domains or day-job off-limits boundaries",
    },
    {
      ok: prefs.preferred_product_shapes.length > 0,
      label: "Preferred product shapes & risk tolerance",
    },
    {
      ok: Boolean(prefs.observed_pain_radar.trim()),
      label: "Observed real-world pain & ugly workarounds",
    },
    {
      ok: Boolean(prefs.anti_portfolio.trim()),
      label: "Anti-portfolio (already ruled out)",
    },
  ];

  const filledCount = checks.filter((c) => c.ok).length;
  return {
    filledCount,
    totalChecks: checks.length,
    missingPrompts: checks.filter((c) => !c.ok).map((c) => c.label),
  };
}

export function formatDiscoveryPreferencesForPrompt(
  prefs: DiscoveryPreferences
): string {
  const lines: string[] = [
    `Income Goal: ${getOptionLabel(INCOME_GOAL_OPTIONS, prefs.income_goal)}`,
    `Payback / Time-to-First-Dollar Horizon: ${getOptionLabel(
      PAYBACK_HORIZON_OPTIONS,
      prefs.payback_horizon
    )}`,
    `Preferred Billing Models: ${prefs.preferred_billing_models
      .map((k) => getKeyLabel(BILLING_MODEL_OPTIONS, k))
      .join(", ")}`,
    `Daytime Interruption / Urgency Tolerance: ${getOptionLabel(
      URGENCY_TOLERANCE_OPTIONS,
      prefs.urgency_tolerance
    )}`,
    `Regulatory & Compliance Risk Tolerance: ${getOptionLabel(
      COMPLIANCE_TOLERANCE_OPTIONS,
      prefs.compliance_tolerance
    )}`,
    `Preferred Product Shapes: ${prefs.preferred_product_shapes
      .map((k) => getKeyLabel(PRODUCT_SHAPE_OPTIONS, k))
      .join(", ")}`,
    `How Domain Networks May Be Used: ${getOptionLabel(
      NETWORK_USAGE_OPTIONS,
      prefs.network_usage_mode
    )}`,
    `Preferred Buyer Types: ${prefs.preferred_buyer_types
      .map((k) => getKeyLabel(BUYER_TYPE_OPTIONS, k))
      .join(", ")}`,
    `Geographic Focus: ${getOptionLabel(
      GEOGRAPHIC_SCOPE_OPTIONS,
      prefs.geographic_scope
    )}`,
  ];

  if (prefs.energized_domains.trim()) {
    lines.push(`Energized Domains (LEAN INTO): ${prefs.energized_domains.trim()}`);
  }
  if (prefs.retired_or_avoid_domains.trim()) {
    lines.push(
      `Retired / Low-Interest Domains (DO NOT SUGGEST): ${prefs.retired_or_avoid_domains.trim()}`
    );
  }
  if (prefs.day_job_off_limits.trim()) {
    lines.push(
      `Day-Job Off-Limits / Conflict Boundaries (STRICT HARD EXCLUSION): ${prefs.day_job_off_limits.trim()}`
    );
  }
  if (prefs.observed_pain_radar.trim()) {
    lines.push(
      `Founder's Observed Pain Radar (REAL FRICTION SEEN FIRSTHAND): ${prefs.observed_pain_radar.trim()}`
    );
  }
  if (prefs.anti_portfolio.trim()) {
    lines.push(
      `Anti-Portfolio / Already Ruled Out (AVOID): ${prefs.anti_portfolio.trim()}`
    );
  }

  return lines.join("\n");
}
