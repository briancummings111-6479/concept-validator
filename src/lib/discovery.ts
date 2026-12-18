import crypto from "node:crypto";
import { getOfflineDiscoveryResult } from "@/lib/clients/fixtures";
import { generateStructuredJson, isGeminiConfigured } from "@/lib/clients/gemini";
import { listAllConcepts } from "@/lib/concepts";
import {
  DISCOVERY_STRATEGY_OPTIONS,
  PRODUCT_SHAPE_OPTIONS,
  formatDiscoveryPreferencesForPrompt,
  sanitizeDiscoveryPreferences,
} from "@/lib/discovery-options";
import {
  getDiscoveryStore,
  getFileSearchConfig,
  getFounderProfilesState,
  getOfflineDemoMode,
  saveDiscoverySession,
} from "@/lib/settings";
import type {
  BusinessArchetype,
  DiscoveredConceptIdea,
  DiscoveryGroundingCitation,
  DiscoverySession,
  DiscoveryStore,
  DiscoveryStrategyMode,
  FounderProfile,
  ProductShapeKey,
} from "@/lib/types";

const VALID_ARCHETYPES = new Set<BusinessArchetype>([
  "b2b_ops_mso",
  "ai_saas",
  "service_agency",
  "marketplace_directory",
  "info_community",
  "other",
]);

const VALID_PRODUCT_SHAPES = new Set<ProductShapeKey>(
  PRODUCT_SHAPE_OPTIONS.map((o) => o.key)
);

const VALID_STRATEGIES = new Set<DiscoveryStrategyMode>(
  DISCOVERY_STRATEGY_OPTIONS.map((o) => o.value)
);

function formatSalesChannels(profile: FounderProfile): {
  enabled: string[];
  disabled: string[];
} {
  const s = profile.sales_willingness;
  const entries: [boolean, string][] = [
    [s.passive_affiliate_ads, "Passive Affiliate & Display Ads"],
    [s.inbound_self_serve, "Inbound Self-Serve Checkout"],
    [s.warm_network_outreach, "Warm Network & B2B Partnerships"],
    [s.cold_outbound_sales, "Cold Outbound Sales (Email / Phone)"],
    [s.high_touch_enterprise, "High-Touch Enterprise Sales"],
  ];
  return {
    enabled: entries.filter(([on]) => on).map(([, label]) => label),
    disabled: entries.filter(([on]) => !on).map(([, label]) => label),
  };
}

export function getStrategyInstructions(strategy: DiscoveryStrategyMode): string {
  switch (strategy) {
    case "market_first":
      return `STRATEGY MODE: PAIN-FIRST MARKET GAPS
- Start from acute, recurring real-world workflow frustrations and underserved search intent (NOT just the founder's past job titles).
- Filter ruthlessly so every candidate fits the founder's time budget, capital budget, inbound-only acquisition constraints, and risk tolerances.`;
    case "data_automation":
      return `STRATEGY MODE: DATA, REGISTRIES & PLATFORM ADD-ONS
- Prioritize automated public-data monitoring, messy state/industry registry trackers, compliance/deadline alerts, spreadsheet/PDF diff utilities, or app-store plugins (Google Workspace, Chrome, Shopify, WordPress).
- Focus on high-leverage asynchronous automation that runs reliably without live daytime support fires.`;
    case "niche_directory":
      return `STRATEGY MODE: UNDERSERVED NICHE DIRECTORIES (ADS, AFFILIATES, DIGITAL GUIDES & LEAD-GEN)
- Focus strictly on underserved vertical directories, searchable lookup hubs, and programmatic SEO guides realistic for $500–$2,000+/mo via one or more of FOUR revenue streams:
  1. Display Ads (Game 1 — Traffic & RPM): requires a 10,000+ monthly Tier-1 US search cluster (or 30k–50k+ aggregate long-tail cluster) to reach Journey by Mediavine (~10k sessions/mo) or Mediavine/Raptive ($20–$40+ RPM). Flag YMYL or sensitive-topic ad-network restrictions honestly.
  2. Adjacent Affiliates (Day-1 cash flow): monetize what visitors buy around the free listing (lodging via Booking/VRBO/Hipcamp, tours via Viator, genealogy/records, specialty gear, insurance, memorial/care products). Remember the $0.00 CPC Reality Check: $0.00 head-term CPC is normal for info/recreation directories and does NOT disqualify adjacent affiliate or digital-guide monetization.
  3. Digital Guides & Insider Cheat Sheets ($9–$39 PDF / toolkit): sell a low-friction pre-visit cheat sheet, comparison matrix, or decision workbook directly to visitors solving an acute decision bottleneck (viable even at 1,000–5,000 monthly visitors at 1.5%–3% conversion, generating $150–$900 per 1,000 visitors).
  4. Lead Generation & Featured Listings (Game 2): connect urgent local/regional seekers with specialized providers who pay $25–$100+/lead or $49–$199/mo for featured placement.
- CONDITIONAL SUB-10K VOLUME RULE (CRITICAL):
  * Do NOT reject sub-10k monthly search volume niches automatically! Only treat sub-10k volume as a dealbreaker when Display Ads alone must carry the business.
  * When a niche can lead with $9–$39 Digital Guides, Game 2 Lead Gen / Featured Listings, or High-AOV Adjacent Affiliates, a low-competition sub-10k niche is often a SWEET SPOT (faster Page 1 rankings, high revenue per 1,000 visitors, and DataForSEO often under-reports fragmented local long-tail queries).
- Every idea MUST satisfy four directory-viability checks:
  * Fragmented supply + repeatable long-tail lookup intent (e.g., "[specialty] in [city/state]" or "[attribute] + [category]"),
  * Weak Page 1 incumbents ("Mom & Pop" DR <= 25 directories, outdated PDFs, clunky government registries, Reddit threads, or generic Google Maps/Yelp pages lacking niche-critical filters),
  * "Sweaty Data" Moat: inside "single_wedge_focus", name 5–7 concrete physical-world attributes that Google Maps and AI Overviews miss (e.g., fenced yard specs, ADA access, actual fees, specialty certifications, parking/RV clearance, after-hours availability) plus what suite bloat you leave out,
  * Seedable structured/public data + 1-State MVD: frame "first_14_day_test" as a 1-state or 1-region Minimum Viable Directory (MVD) with 100–300 enriched listings, Day-1 contextual affiliate links and/or a $9–$29 digital guide offer, and Google Search Console impression tracking.
- Inside "monetization_outlook", explicitly tag the primary play mode (**Game 1 — Traffic & Ads**, **Game 2 — Lead-Gen & Listings**, **Digital-Guide-Led**, or **Hybrid Stack**) and rate realistic $500–$2,000/mo odds across the relevant streams.
- Set "business_archetype": "marketplace_directory" and "product_shape": "niche_directory" for every concept returned in this mode (even if the founder's general profile lists other shapes).`;
    case "wildcard":
      return `STRATEGY MODE: WILDCARD & OUTSIDE-YOUR-RESUME
- Deliberately avoid the founder's most obvious past job titles and surface overlooked, concrete adjacent niches that still match their operating style, preferred buyer types, and risk boundaries.
- Every wildcard must still be realistic, specific, and grounded in observable buyer demand—no sci-fi or vague consumer apps.`;
    default:
      return `STRATEGY MODE: PROFILE-MATCHED SINGLE WEDGES (BALANCED)
- Roughly 75–80% of ideas should lean into the founder's energized domains, observed pain radar, and unfair domain fluency; 20–25% can be unexpected high-fit cross-pollinations.
- NEVER "resume-stitch" unrelated skills together just to check boxes from the founder's bio.`;
  }
}

interface RawDiscoveryResponse {
  search_summary?: string;
  ideas?: Array<{
    title?: string;
    one_liner?: string;
    business_archetype?: string;
    product_shape?: string;
    single_wedge_focus?: string;
    why_it_fits_you?: string;
    inbound_distribution_hook?: string;
    first_14_day_test?: string;
    biggest_risk?: string;
    monetization_outlook?: string;
    estimated_monthly_ceiling?: string;
    time_to_first_dollar?: string;
    grounding_notes?: string[];
    draft_brief?: {
      target_customer?: string;
      core_problem_hypothesis?: string;
      delivery_mechanism?: string;
      monetization_model?: string;
      founder_background?: string;
    };
  }>;
}

export async function runConceptDiscovery(params: {
  profileId?: string | null;
  strategy?: DiscoveryStrategyMode;
  focusPrompt?: string;
  ideaCount?: number;
  excludeExistingPortfolio?: boolean;
  useWebGrounding?: boolean;
  useFileSearch?: boolean;
}): Promise<{ session: DiscoverySession; store: DiscoveryStore }> {
  const strategy: DiscoveryStrategyMode =
    params.strategy && VALID_STRATEGIES.has(params.strategy)
      ? params.strategy
      : "balanced";
  const ideaCount = Math.max(3, Math.min(8, Math.round(params.ideaCount ?? 4)));
  const focusPrompt = String(params.focusPrompt ?? "").trim();
  const excludeExisting = params.excludeExistingPortfolio !== false;
  const useWebGrounding = params.useWebGrounding !== false;

  const [
    profileStore,
    discoveryStore,
    existingConcepts,
    offlineSetting,
    fileSearchConfig,
  ] = await Promise.all([
    getFounderProfilesState(),
    getDiscoveryStore(),
    excludeExisting ? listAllConcepts() : Promise.resolve([]),
    getOfflineDemoMode(),
    getFileSearchConfig(),
  ]);

  const selectedProfile =
    (params.profileId
      ? profileStore.profiles.find((p) => p.id === params.profileId)
      : null) ??
    profileStore.profiles.find((p) => p.id === profileStore.activeProfileId) ??
    profileStore.profiles[0];

  const cleanPrefs = sanitizeDiscoveryPreferences(
    selectedProfile.discovery_preferences
  );
  const profileForRun: FounderProfile = {
    name: selectedProfile.name,
    skills_summary: selectedProfile.skills_summary,
    domain_networks: selectedProfile.domain_networks,
    time_budget_hours_wk: selectedProfile.time_budget_hours_wk,
    capital_budget_usd: selectedProfile.capital_budget_usd,
    sales_willingness: { ...selectedProfile.sales_willingness },
    hard_constraints: selectedProfile.hard_constraints,
    discovery_preferences: cleanPrefs,
  };

  const excludedTitles = [
    ...existingConcepts.map((c) => c.title),
    ...discoveryStore.dismissed.map((d) => d.title),
  ];

  const offline = offlineSetting || !isGeminiConfigured();
  if (offline) {
    const offlineResult = getOfflineDiscoveryResult({
      profile: profileForRun,
      profileId: selectedProfile.id,
      strategy,
      focusPrompt,
      ideaCount,
      excludedTitles,
    });
    const session: DiscoverySession = {
      id: crypto.randomUUID(),
      created_at: Date.now(),
      profile_id: selectedProfile.id,
      profile_label: selectedProfile.label,
      strategy,
      focus_prompt: focusPrompt,
      idea_count: offlineResult.ideas.length,
      used_web_grounding: false,
      offline_fixture: true,
      search_summary: offlineResult.search_summary,
      ideas: offlineResult.ideas,
      citations: [],
    };
    const updatedStore = await saveDiscoverySession(session);
    return { session, store: updatedStore };
  }

  const { enabled: enabledSales, disabled: disabledSales } =
    formatSalesChannels(profileForRun);
  const discoveryPrefText = formatDiscoveryPreferencesForPrompt(cleanPrefs);

  const existingPortfolioBlock =
    existingConcepts.length > 0
      ? existingConcepts
          .slice(0, 25)
          .map(
            (c) =>
              `- ${c.title} (${c.status}): ${
                c.brief?.core_problem_hypothesis?.slice(0, 140) || "No brief yet"
              }`
          )
          .join("\n")
      : "None";

  const dismissedBlock =
    discoveryStore.dismissed.length > 0
      ? discoveryStore.dismissed
          .slice(0, 30)
          .map((d) => `- ${d.title} (Dismissed reason: ${d.reason})`)
          .join("\n")
      : "None";

  const hasFileStore = Boolean(fileSearchConfig.storeName.trim());
  const defaultFileSearchEnabled =
    strategy === "niche_directory" &&
    hasFileStore &&
    fileSearchConfig.useInDirectoryDiscovery;
  const useFileSearch =
    !offline &&
    hasFileStore &&
    (typeof params.useFileSearch === "boolean"
      ? params.useFileSearch
      : defaultFileSearchEnabled);

  const fileSearchInstruction = useFileSearch
    ? useWebGrounding
      ? `\n\nDIRECTORY KNOWLEDGE BASE (FILE SEARCH ENABLED — "${
          fileSearchConfig.storeDisplayName || "Niche Directory Playbook"
        }"):\n- Pre-retrieved insights from the founder's curated Niche Directory Knowledge Base are included in the prompt below alongside Google Search grounding.\n- Ensure every proposed directory aligns with the playbook's niche selection filters, data-seeding sources, SERP weakness signals, monetization playbooks, and pitfalls.\n- Mention concrete takeaways or rules pulled from the knowledge base inside each idea's "grounding_notes".`
      : `\n\nDIRECTORY KNOWLEDGE BASE (FILE SEARCH ENABLED — "${
          fileSearchConfig.storeDisplayName || "Niche Directory Playbook"
        }"):\n- You have access to the founder's curated Niche Directory Knowledge Base via the file_search tool.\n- Query file_search before finalizing concepts so every proposed directory aligns with the playbook's niche selection filters, data-seeding sources, SERP weakness signals, monetization playbooks, and pitfalls.\n- Mention concrete takeaways or rules pulled from the knowledge base inside each idea's "grounding_notes".`
    : "";

  const systemInstruction = `You are a sharp, plain-English business opportunity scout helping a solo founder discover high-conviction, realistic business concepts tailored strictly to their profile and operating constraints.

NON-NEGOTIABLE QUALITY RULES:
1. STRICT SINGLE-WEDGE COHERENCE (CRITICAL):
   - Every concept MUST solve ONE crisp, coherent job inside ONE clean data boundary.
   - NEVER "resume-stitch" two unrelated functions together just to match multiple skills on the founder's profile (for example, NEVER bundle clinical notes + SMS marketing/rebooking, or invoicing + SEO blogging).
   - Explicitly explain in "single_wedge_focus" what the product DOES and what adjacent features it intentionally LEAVES OUT.
2. HARD EXCLUSION OBEDIENCE:
   - Strictly exclude any topic listed under Day-Job Off-Limits, Retired/Low-Interest Domains, Anti-Portfolio, Existing Portfolio Concepts, or Dismissed Ideas.
3. OPERATING, RISK & DISTRIBUTION REALISM:
   - Strictly obey Urgency Tolerance (if "Asynchronous / Non-Urgent Only", forbid tools where a daytime outage breaks a customer's live workday).
   - Strictly obey Compliance Tolerance (if "Strictly Avoid Regulated Data", forbid HIPAA, FERPA, sensitive medical/student PII, or financial custody).
   - Strictly obey Sales Willingness: if Cold Outbound, Warm Outreach, and Enterprise Sales are DISABLED, EVERY concept MUST have a concrete, believable inbound discovery mechanism (specific Google search intent, free calculator/checker lead magnet, app-store/marketplace search like Google Workspace / Shopify / Chrome, or programmatic data pages).
   - Strictly respect Time Budget (${profileForRun.time_budget_hours_wk} hrs/wk) and Test Capital ($${profileForRun.capital_budget_usd}) in the 14-day smoke test.
4. DIVERSITY ACROSS THE BATCH:
   - Return exactly ${ideaCount} genuinely distinct concepts spanning different customer jobs or sub-niches—not slight rewordings of the same idea.
5. PLAIN ENGLISH, CONCISENESS & HONEST TRADE-OFFS:
   - Keep every field tight and punchy (1 to 2 crisp sentences max per field) so output stays high-signal and fast to read.
   - Avoid vague buzzwords ("AI-powered platform", "synergy"). Name exact buyers, workflows, search terms, and the single biggest realistic risk that could kill each concept.
   - Never fabricate statistics or fake URLs. ${
     useWebGrounding
       ? 'When Google Search is enabled, run 1 to 2 quick, targeted searches to spot-check real incumbents or 2025-2026 rules, add concise findings in "grounding_notes", and emit the final JSON immediately (do not loop over many searches).'
       : 'Leave "grounding_notes" empty when web search is disabled.'
   }

${getStrategyInstructions(strategy)}${fileSearchInstruction}

Return valid JSON matching this exact schema:
{
  "search_summary": "2-3 crisp sentences summarizing the angles explored, constraints honored, and why these ${ideaCount} single-wedge concepts stand out.",
  "ideas": [
    {
      "title": "Short 4-8 word concept name",
      "one_liner": "One clear plain-English sentence explaining who it serves and what it does.",
      "business_archetype": "b2b_ops_mso" | "ai_saas" | "service_agency" | "marketplace_directory" | "info_community" | "other",
      "product_shape": "micro_saas" | "data_monitoring" | "platform_plugin" | "digital_toolkit" | "niche_directory" | "paid_community",
      "single_wedge_focus": "States the ONE core workflow solved AND explicitly names what adjacent suite features are left out.",
      "why_it_fits_you": "Concrete alignment with the founder's constraints, energy, skills, and risk tolerance (no generic flattery).",
      "inbound_distribution_hook": "Specific, believable way the first 25 paying customers discover this without violating disabled sales channels.",
      "first_14_day_test": "Concrete smoke test doable within $${profileForRun.capital_budget_usd} and ${profileForRun.time_budget_hours_wk} hrs/wk before heavy coding.",
      "biggest_risk": "The #1 honest threat or flaw to test early in Pillar 1-6.",
      "monetization_outlook": "Candid monetization play tag (Game 1, Game 2, Digital-Guide-Led, Hybrid, or Direct) + likelihood rating (High / Medium / Low) by stream (Display Ads, Affiliate, Digital Guides $9-$39, Lead-Gen/Featured Listings, or Direct Checkout) explaining how realistic $500-$2,000+/mo is based on traffic, conversion/payout math, and ad-network fit.",
      "estimated_monthly_ceiling": "Realistic solo revenue range, e.g. '$500-$2,000/mo' or '$1,500-$4,500/mo'",
      "time_to_first_dollar": "Realistic payback timeline, e.g. '30-45 days' or '4-6 months'",
      "grounding_notes": ["Optional concise market or incumbent observation grounded in real-world search"],
      "draft_brief": {
        "target_customer": "Specific buyer persona and segment",
        "core_problem_hypothesis": "Specific recurring pain and current ugly workaround",
        "delivery_mechanism": "Concrete single-wedge product delivery (no suite bloat)",
        "monetization_model": "Specific price anchor and billing model matching preferences",
        "founder_background": "Brief tailored summary of relevant founder advantages for this concept"
      }
    }
  ]
}`;

  const prompt = `FOUNDER CORE PROFILE (${selectedProfile.label}):
- Name: ${profileForRun.name}
- Skills & Background: ${profileForRun.skills_summary}
- Domain Networks: ${profileForRun.domain_networks || "None specified"}
- Time Budget: ${profileForRun.time_budget_hours_wk} hrs/week
- Test Capital Budget: $${profileForRun.capital_budget_usd}
- Sales Channels ENABLED: ${enabledSales.join(", ") || "None"}
- Sales Channels DISABLED (DO NOT RELY ON): ${disabledSales.join(", ") || "None"}
- Hard Operating Constraints: ${profileForRun.hard_constraints || "None"}

DISCOVERY PREFERENCES (6 DIMENSIONS):
${discoveryPrefText}

OPTIONAL SESSION FOCUS / SPARK FROM FOUNDER:
${focusPrompt || "(None — explore broadly within the preferences above)"}

EXISTING PORTFOLIO CONCEPTS (DO NOT DUPLICATE):
${existingPortfolioBlock}

PREVIOUSLY DISMISSED IDEAS & REASONS (LEARN FROM THESE AND AVOID):
${dismissedBlock}

Generate ${ideaCount} sharp, distinct, strictly single-wedge business concepts now.`;

  const { data, citations, fileCitations } =
    await generateStructuredJson<RawDiscoveryResponse>({
      tier: "fast",
      systemInstruction,
      prompt,
      useGoogleSearch: useWebGrounding,
      fileSearchStoreNames: useFileSearch
        ? [fileSearchConfig.storeName]
        : undefined,
      thinkingLevel: "low",
      attemptTimeoutMs: 85_000,
      retryTimeoutMs: 65_000,
    });

  const rawIdeas = Array.isArray(data?.ideas) ? data.ideas : [];
  if (rawIdeas.length === 0) {
    throw new Error(
      "Discovery returned no concept ideas. Please retry or adjust your focus prompt."
    );
  }

  const ideas: DiscoveredConceptIdea[] = rawIdeas
    .slice(0, ideaCount)
    .map((raw, idx) => {
      const archetype: BusinessArchetype =
        raw.business_archetype &&
        VALID_ARCHETYPES.has(raw.business_archetype as BusinessArchetype)
          ? (raw.business_archetype as BusinessArchetype)
          : strategy === "niche_directory"
            ? "marketplace_directory"
            : "ai_saas";
      const productShape: ProductShapeKey =
        raw.product_shape &&
        VALID_PRODUCT_SHAPES.has(raw.product_shape as ProductShapeKey)
          ? (raw.product_shape as ProductShapeKey)
          : strategy === "niche_directory"
            ? "niche_directory"
            : cleanPrefs.preferred_product_shapes[0] || "micro_saas";

      const title =
        String(raw.title ?? "").trim() || `Discovered Concept #${idx + 1}`;
      const oneLiner = String(raw.one_liner ?? "").trim();

      return {
        id: `idea-${crypto.randomUUID().slice(0, 8)}`,
        title,
        one_liner: oneLiner,
        business_archetype: archetype,
        product_shape: productShape,
        single_wedge_focus:
          String(raw.single_wedge_focus ?? "").trim() ||
          "Single-purpose workflow scoped to avoid full-suite bloat.",
        why_it_fits_you:
          String(raw.why_it_fits_you ?? "").trim() ||
          "Aligned with your saved time, capital, and distribution preferences.",
        inbound_distribution_hook:
          String(raw.inbound_distribution_hook ?? "").trim() ||
          "Search-intent landing page and free utility lead magnet.",
        first_14_day_test:
          String(raw.first_14_day_test ?? "").trim() ||
          "Validate willingness to pay with a focused landing page or manual pilot within 14 days.",
        biggest_risk:
          String(raw.biggest_risk ?? "").trim() ||
          "Verify organic search demand and buyer willingness to pay before building.",
        monetization_outlook:
          String(raw.monetization_outlook ?? "").trim() || undefined,
        estimated_monthly_ceiling:
          String(raw.estimated_monthly_ceiling ?? "").trim() || "$1k–$5k/mo",
        time_to_first_dollar:
          String(raw.time_to_first_dollar ?? "").trim() || "30–60 days",
        grounding_notes: Array.isArray(raw.grounding_notes)
          ? raw.grounding_notes
              .map((n) => String(n ?? "").trim())
              .filter(Boolean)
              .slice(0, 4)
          : [],
        draft_brief: {
          target_customer:
            String(raw.draft_brief?.target_customer ?? "").trim() || oneLiner,
          core_problem_hypothesis:
            String(raw.draft_brief?.core_problem_hypothesis ?? "").trim() ||
            oneLiner,
          delivery_mechanism:
            String(raw.draft_brief?.delivery_mechanism ?? "").trim() ||
            String(raw.single_wedge_focus ?? "").trim(),
          monetization_model:
            String(raw.draft_brief?.monetization_model ?? "").trim() ||
            "Self-serve checkout aligned with founder billing preferences.",
          founder_background:
            String(raw.draft_brief?.founder_background ?? "").trim() ||
            profileForRun.skills_summary,
          founder_profile_id: selectedProfile.id,
        },
        saved_concept_id: null,
        saved_status: null,
        dismissed: false,
        dismiss_reason: null,
      };
    });

  const cleanCitations: DiscoveryGroundingCitation[] = [];
  const seenUrls = new Set<string>();
  for (const cite of citations) {
    if (!cite.source_url || seenUrls.has(cite.source_url)) continue;
    seenUrls.add(cite.source_url);
    let domain = cite.source_label;
    try {
      domain = new URL(cite.source_url).hostname.replace(/^www\./, "");
    } catch {
      // keep label
    }
    cleanCitations.push({
      title: cite.source_label || domain,
      url: cite.source_url,
      domain,
    });
  }

  const session: DiscoverySession = {
    id: crypto.randomUUID(),
    created_at: Date.now(),
    profile_id: selectedProfile.id,
    profile_label: selectedProfile.label,
    strategy,
    focus_prompt: focusPrompt,
    idea_count: ideas.length,
    used_web_grounding: useWebGrounding,
    used_file_search: useFileSearch,
    offline_fixture: false,
    search_summary:
      String(data?.search_summary ?? "").trim() ||
      `Generated ${ideas.length} single-wedge concepts calibrated to "${selectedProfile.label}".`,
    ideas,
    citations: cleanCitations.slice(0, 12),
    file_citations: fileCitations.slice(0, 16),
  };

  const updatedStore = await saveDiscoverySession(session);
  return { session, store: updatedStore };
}
