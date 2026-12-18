export type ConceptStatus = "backlog" | "in_progress" | "go" | "pivot" | "no_go";
export type FounderDesignation = "promising" | "approved" | "rejected";
export type VerdictValue = "GO" | "PIVOT" | "NO-GO";
export type ForkReason = "wedge_split" | "pivot_v2" | "model_pivot" | null;
export type MonetizationFlexibility = "open_to_evidence" | "committed";
export type PillarStatus = "ready" | "draft" | "reviewed";
export type FounderConviction = "high" | "uncertain" | "red_flag" | null;
export type RedFlagSeverity = "warning" | "fatal";
export type FlagDisposition = "active" | "mitigated" | "dismissed";

export type BusinessArchetype =
  | "b2b_ops_mso"
  | "ai_saas"
  | "service_agency"
  | "marketplace_directory"
  | "info_community"
  | "other";

export interface SalesWillingnessProfile {
  passive_affiliate_ads: boolean;
  inbound_self_serve: boolean;
  warm_network_outreach: boolean;
  cold_outbound_sales: boolean;
  high_touch_enterprise: boolean;
}

export type IncomeGoalOption =
  | "side_cashflow"
  | "income_replacement"
  | "build_to_sell"
  | "open";

export type PaybackHorizonOption =
  | "fast_cash"
  | "balanced"
  | "compounding_seo";

export type UrgencyToleranceOption =
  | "async_only"
  | "moderate_saas"
  | "mission_critical_ok";

export type ComplianceToleranceOption =
  | "avoid_regulated"
  | "light_compliance_ok"
  | "regulated_moat_ok";

export type NetworkUsageOption =
  | "knowledge_only"
  | "informal_feedback"
  | "active_partnerships";

export type GeographicScopeOption =
  | "national_global"
  | "california_edge"
  | "local_regional"
  | "any";

export type ProductShapeKey =
  | "micro_saas"
  | "data_monitoring"
  | "platform_plugin"
  | "digital_toolkit"
  | "niche_directory"
  | "paid_community";

export type BillingModelKey =
  | "recurring_subscription"
  | "one_time_purchase"
  | "usage_credits"
  | "ads_affiliate_listings";

export type BuyerTypeKey =
  | "solo_practitioners"
  | "smb_trades_ops"
  | "prosumer_hobbyist"
  | "educators_orgs";

export interface DiscoveryPreferences {
  income_goal: IncomeGoalOption;
  payback_horizon: PaybackHorizonOption;
  preferred_billing_models: BillingModelKey[];
  energized_domains: string;
  retired_or_avoid_domains: string;
  day_job_off_limits: string;
  urgency_tolerance: UrgencyToleranceOption;
  compliance_tolerance: ComplianceToleranceOption;
  preferred_product_shapes: ProductShapeKey[];
  network_usage_mode: NetworkUsageOption;
  preferred_buyer_types: BuyerTypeKey[];
  geographic_scope: GeographicScopeOption;
  observed_pain_radar: string;
  anti_portfolio: string;
}

export const DEFAULT_DISCOVERY_PREFERENCES: DiscoveryPreferences = {
  income_goal: "open",
  payback_horizon: "balanced",
  preferred_billing_models: ["recurring_subscription", "one_time_purchase"],
  energized_domains: "",
  retired_or_avoid_domains: "",
  day_job_off_limits: "",
  urgency_tolerance: "async_only",
  compliance_tolerance: "avoid_regulated",
  preferred_product_shapes: ["micro_saas", "data_monitoring", "platform_plugin"],
  network_usage_mode: "knowledge_only",
  preferred_buyer_types: ["smb_trades_ops", "prosumer_hobbyist"],
  geographic_scope: "any",
  observed_pain_radar: "",
  anti_portfolio: "",
};

export interface FounderProfile {
  name: string;
  skills_summary: string;
  domain_networks: string;
  time_budget_hours_wk: number;
  capital_budget_usd: number;
  sales_willingness: SalesWillingnessProfile;
  hard_constraints: string;
  discovery_preferences: DiscoveryPreferences;
}

export interface SavedFounderProfile extends FounderProfile {
  id: string;
  label: string;
  updated_at: number;
}

export interface FounderProfileStore {
  activeProfileId: string;
  profiles: SavedFounderProfile[];
}

export interface ConceptBrief {
  target_customer: string;
  core_problem_hypothesis: string;
  delivery_mechanism: string;
  monetization_model: string;
  founder_background: string;
  founder_profile_id?: string;
}

export interface ConceptGoals {
  monetization_flexibility?: MonetizationFlexibility;
  income_goal?: IncomeGoalOption | null;
  payback_horizon?: PaybackHorizonOption | null;
  target_billing_models?: BillingModelKey[] | null;
  target_product_shapes?: ProductShapeKey[] | null;
  sales_willingness_overrides?: Partial<SalesWillingnessProfile> | null;
  custom_goal_statement?: string;
}

export interface ModelSnapshot {
  title: string;
  businessArchetype: BusinessArchetype;
  brief: ConceptBrief | null;
  goals: ConceptGoals | null;
  founderOverrideText: string | null;
}

export interface ModelPivotEntry {
  id: string;
  revision: number;
  created_at: number;
  trigger_pillar: number | null;
  reason: string;
  changes_summary: string;
  changed_fields: string[];
  affected_pillars: number[];
  before: ModelSnapshot;
  after: ModelSnapshot;
}

export interface ScorecardWeights {
  1: number;
  2: number;
  3: number;
  4: number;
  5: number;
  6: number;
}

export const DEFAULT_SCORECARD_WEIGHTS: ScorecardWeights = {
  1: 15, // Founder Fit
  2: 10, // Market Timing (Why Now?)
  3: 25, // Real Customer Pain (Forum Research & Core Needs)
  4: 15, // Competition & Standout Advantage
  5: 20, // Financial Viability & Build Approach
  6: 15, // Customer Growth, Retention & Platform Risk
};

export const DEFAULT_FOUNDER_PROFILE: FounderProfile = {
  name: "Founder",
  skills_summary:
    "Applied AI engineering, process architecture, full-stack web apps, operations workflows, and business systems.",
  domain_networks: "",
  time_budget_hours_wk: 15,
  capital_budget_usd: 2500,
  sales_willingness: {
    passive_affiliate_ads: true,
    inbound_self_serve: true,
    warm_network_outreach: true,
    cold_outbound_sales: false,
    high_touch_enterprise: false,
  },
  hard_constraints:
    "Prefer lean plug-in approaches that prove customers will pay within 14 days before building heavy infrastructure.",
  discovery_preferences: { ...DEFAULT_DISCOVERY_PREFERENCES },
};

export type EvidenceSourceType =
  | "arctic_shift_reddit"
  | "dataforseo_serp"
  | "dataforseo_metrics"
  | "gemini_web_grounding"
  | "notebook_playbook"
  | "founder_field_note";

export interface EvidenceItem {
  id: string;
  quote_or_fact: string;
  source_type: EvidenceSourceType;
  source_url?: string;
  source_label: string;
  metadata?: Record<string, string | number | boolean | null>;
  created_at: string;
}

export interface RedFlagItem {
  id: string;
  title: string;
  detail: string;
  severity: RedFlagSeverity;
  disposition: FlagDisposition;
  founder_note?: string;
}

export interface DataGapItem {
  id: string;
  topic: string;
  reason: string;
  suggested_manual_check: string;
  disposition: FlagDisposition;
  founder_note?: string;
}

export interface PillarQueryPlan {
  subreddits?: string[];
  reddit_queries?: string[];
  reddit_lookback?: "1y" | "2y" | "all";
  serp_queries?: string[];
  keyword_seeds?: string[];
  competitor_names?: string[];
  web_grounding_angles?: string[];
  buyer_language_grounded?: boolean;
  estimated_dataforseo_cost_usd: number;
  cached_calls_count: number;
  live_calls_count: number;
}

export type MarketServiceBalance =
  | "under_served"
  | "split_market"
  | "over_served"
  | "ai_commoditized_or_low_demand";

export interface MarketServiceQueryBreakdown {
  query: string;
  intent: "problem_workaround" | "solution_shopping" | "alternative_switching";
  paid_ad_count: number;
  has_ai_overview: boolean;
  has_local_pack?: boolean;
  low_dr_count?: number;
  strong_low_dr_count?: number;
  list_directory_count?: number;
  forum_count: number;
  dominant_result_type: string;
}

export interface MarketServiceSnapshot {
  service_balance: MarketServiceBalance;
  service_balance_label: string;
  crowding_level: "low" | "moderate" | "high";
  diagnosis_summary: string;
  ai_answer_summary: string;
  queries_tested: MarketServiceQueryBreakdown[];
  discovered_buyer_terms: string[];
  non_aggregator_advertisers?: string[];
}

export interface WedgeCandidate {
  id: string;
  name: string;
  target_customer: string;
  delivery_and_monetization: string;
  why_distinct: string;
  recommended?: boolean;
}

export type MonetizationLikelihoodLevel = "high" | "medium" | "low";

export type MonetizationChannelKey =
  | "display_ads"
  | "affiliate"
  | "lead_gen_listings"
  | "digital_guide"
  | "direct_checkout";

export type MonetizationPlayMode =
  | "game_1_traffic"
  | "game_2_leadgen"
  | "digital_guide_led"
  | "hybrid"
  | "direct_product";

export interface MonetizationChannelAssessment {
  channel: MonetizationChannelKey;
  label: string;
  likelihood: MonetizationLikelihoodLevel;
  estimated_monthly_potential: string;
  rationale: string;
  key_blocker: string;
}

export interface MonetizationLikelihoodSnapshot {
  overall_likelihood: MonetizationLikelihoodLevel;
  overall_label: string;
  monetization_play?: MonetizationPlayMode;
  recommended_primary_model: string;
  summary: string;
  channels: MonetizationChannelAssessment[];
  recommends_model_shift?: boolean;
  suggested_archetype?: BusinessArchetype;
  suggested_monetization_text?: string;
}

export interface PillarSynthesis {
  headline: string;
  summary: string;
  key_findings: {
    heading: string;
    bullets: string[];
    external_vs_founder: "external_evidence" | "founder_assumption" | "mixed";
  }[];
  structured_data?: Record<string, unknown>;
  wedge_split_detected?: boolean;
  wedge_candidates?: WedgeCandidate[];
  market_service_snapshot?: MarketServiceSnapshot;
  monetization_likelihood?: MonetizationLikelihoodSnapshot;
  ai_score_rationale: string;
}

export interface PreMortemFailureMode {
  rank: number;
  failure_mode: string;
  trigger_assumption: string;
  from_founder_override: boolean;
  likelihood: "high" | "medium";
  mitigation_experiment: string;
}

export interface SmokeTestStep {
  day_range: string;
  action: string;
  success_metric: string;
  kill_signal: string;
}

export interface Pillar7Synthesis extends PillarSynthesis {
  pre_mortem: PreMortemFailureMode[];
  smoke_test_plan: SmokeTestStep[];
  pivot_suggestions: string[];
  recommended_verdict_rationale: string;
}

export interface PillarSummaryForCarryForward {
  pillar_number: number;
  title: string;
  status: PillarStatus;
  ai_score: number | null;
  founder_score_override: number | null;
  override_reason: string | null;
  founder_conviction: FounderConviction;
  founder_context_input: string | null;
  operator_takeaway_md: string | null;
  active_red_flags: RedFlagItem[];
  mitigated_or_dismissed_flags: RedFlagItem[];
  founder_field_notes: EvidenceItem[];
  headline: string | null;
  summary: string | null;
  evaluated_under_prior_model?: boolean;
  stale_reason?: string | null;
}

export interface ScorecardBreakdown {
  pillar_number: number;
  title: string;
  weight: number;
  ai_score: number | null;
  founder_score_override: number | null;
  effective_score: number | null;
  override_reason: string | null;
  active_fatal_flags: number;
  active_warning_flags: number;
  mitigated_flags: number;
  is_stale?: boolean;
}

export interface ComputedScorecard {
  ai_baseline_score: number;
  adjusted_score: number;
  ai_verdict: VerdictValue;
  adjusted_verdict: VerdictValue;
  active_fatal_flags: number;
  total_scored_weight: number;
  breakdown: ScorecardBreakdown[];
}

export type DiscoveryStrategyMode =
  | "balanced"
  | "market_first"
  | "data_automation"
  | "niche_directory"
  | "wildcard";

export interface DiscoveryGroundingCitation {
  title: string;
  url: string;
  domain: string;
}

export interface DiscoveryFileCitation {
  fileName: string;
  documentUri?: string;
  pageNumber?: number;
}

export interface FileSearchConfig {
  storeName: string;
  storeDisplayName: string;
  useInDirectoryDiscovery: boolean;
  useInDirectoryPillars: boolean;
}

export const DEFAULT_FILE_SEARCH_CONFIG: FileSearchConfig = {
  storeName: "",
  storeDisplayName: "",
  useInDirectoryDiscovery: true,
  useInDirectoryPillars: false,
};

export interface DiscoveredConceptIdea {
  id: string;
  title: string;
  one_liner: string;
  business_archetype: BusinessArchetype;
  product_shape: ProductShapeKey;
  single_wedge_focus: string;
  why_it_fits_you: string;
  inbound_distribution_hook: string;
  first_14_day_test: string;
  biggest_risk: string;
  monetization_outlook?: string;
  estimated_monthly_ceiling: string;
  time_to_first_dollar: string;
  draft_brief: ConceptBrief;
  grounding_notes?: string[];
  saved_concept_id?: string | null;
  saved_status?: "in_progress" | "backlog" | null;
  dismissed?: boolean;
  dismiss_reason?: string | null;
}

export interface DiscoverySession {
  id: string;
  created_at: number;
  profile_id: string;
  profile_label: string;
  strategy: DiscoveryStrategyMode;
  focus_prompt: string;
  idea_count: number;
  used_web_grounding: boolean;
  used_file_search?: boolean;
  offline_fixture: boolean;
  search_summary: string;
  ideas: DiscoveredConceptIdea[];
  citations: DiscoveryGroundingCitation[];
  file_citations?: DiscoveryFileCitation[];
}

export interface DismissedDiscoveryIdea {
  id: string;
  title: string;
  reason: string;
  dismissed_at: number;
}

export interface DiscoveryStore {
  sessions: DiscoverySession[];
  dismissed: DismissedDiscoveryIdea[];
}

export type DirectoryBuilderPlayMode =
  | "game_1_traffic"
  | "game_2_leadgen"
  | "digital_guide_led"
  | "hybrid";

export type DirectoryBuilderChannel =
  | "display_ads"
  | "affiliate"
  | "digital_guide"
  | "lead_gen_listings";

export type DirectoryBuilderSweatyAttrType =
  | "boolean"
  | "number"
  | "string"
  | "enum"
  | "currency"
  | "range"
  | "date";

export interface DirectoryBuilderSweatyAttribute {
  key: string;
  label: string;
  type: DirectoryBuilderSweatyAttrType;
}

export interface DirectoryBuilderManifest {
  project_slug: string;
  title: string;
  monetization_play: DirectoryBuilderPlayMode;
  enabled_channels: DirectoryBuilderChannel[];
  sensitive_topic_no_ads: boolean;
  mvd_scope: {
    region_label: string;
    target_listing_count: number;
    url_pattern: string;
  };
  sweaty_data_attributes: DirectoryBuilderSweatyAttribute[];
  target_queries: string[];
  offer_configs: {
    affiliate_partners: string[];
    digital_guide?: {
      title: string;
      price_usd: number;
    };
    has_listed_websites_for_badges: boolean;
  };
  advertiser_prospects?: string[];
  tool_or_magnet_ideas?: string[];
}

export const DEFAULT_DIRECTORY_BUILDER_URL = "http://localhost:5173";
