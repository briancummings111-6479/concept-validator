import type {
  BusinessArchetype,
  ConceptBrief,
  ConceptGoals,
  DataGapItem,
  DiscoveredConceptIdea,
  DiscoveryStrategyMode,
  EvidenceItem,
  FounderProfile,
  Pillar7Synthesis,
  PillarQueryPlan,
  PillarSynthesis,
  RedFlagItem,
} from "@/lib/types";

export const DEMO_CONCEPT_BRIEF: ConceptBrief = {
  target_customer:
    "Independent physical therapy & outpatient rehab clinic owners (2–10 clinicians) losing 12–18% of billed sessions to payer prior-authorization denials and front-desk follow-up lag.",
  core_problem_hypothesis:
    "Clinic administrators spend 8–12 hours/week manually checking payer portals, chasing missing physician signatures, and appealing preventable prior-auth denials inside legacy EHRs that lack automated payer monitoring.",
  delivery_mechanism:
    "API-first Prior-Auth & Denial Prevention layer that plugs into existing clinic EHRs (WebPT, Prompt, Jane) via intake exports/API hooks, monitors authorization visit-count ceilings, drafts appeal packets, and alerts front desk staff before visits run unbilled.",
  monetization_model:
    "B2B SaaS + Managed Services Organization (MSO)-lite pricing: $399/month per clinic location for automated visit-cap tracking and appeal drafting, plus optional $199/month managed exception review.",
  founder_background:
    "Applied AI & workflow automation builder with strong full-stack execution and process design experience, targeting lean API-first integration rather than replacing the clinic's core Electronic Health Record (EHR).",
};

export interface OfflineSerpItem {
  position: number;
  domain: string;
  url: string;
  title: string;
  description: string;
  domainRank: number;
  estimatedMonthlyVisits: number;
}

export interface OfflineSerpPaidAd {
  domain: string;
  title: string;
  url?: string;
  description?: string;
}

export interface OfflineSerpAiOverview {
  present: boolean;
  summarySnippet: string;
  citedDomains: string[];
  citedSources: { title: string; domain: string; url?: string }[];
}

export interface OfflineSerpForumResult {
  domain: string;
  title: string;
  url?: string;
  source: "serp_feature" | "organic_forum";
}

export interface OfflineSerpLandscapeMetrics {
  paidAdCount: number;
  hasAiOverview: boolean;
  hasLocalPack: boolean;
  forumResultCount: number;
  highAuthorityCount: number;
  nicheSiteCount: number;
  momAndPopCount: number;
  uniqueOrganicDomains: number;
  strongLowDrCount?: number;
  listDirectoryResultCount?: number;
  nonAggregatorPaidAdvertisers?: string[];
}

export interface OfflineSerpLandscape {
  query: string;
  organic: OfflineSerpItem[];
  paidAds: OfflineSerpPaidAd[];
  aiOverview: OfflineSerpAiOverview;
  forumsAndDiscussions: OfflineSerpForumResult[];
  peopleAlsoAsk: string[];
  relatedSearches: string[];
  serpFeatureTypes: string[];
  metrics: OfflineSerpLandscapeMetrics;
}

export interface OfflineKeywordMetric {
  keyword: string;
  searchVolume: number;
  cpc: number;
}

export function getOfflineArcticShiftEvidence(
  subreddits: string[],
  queries: string[]
): EvidenceItem[] {
  const now = new Date().toISOString();
  const sub1 = subreddits[0] || "physicaltherapy";
  const sub2 = subreddits[1] || "HealthcareAdmin";
  const q = queries[0] || "prior authorization denial";

  return [
    {
      id: "demo-reddit-1",
      quote_or_fact:
        `"We ate $14,200 in write-offs last quarter purely because our front desk missed that UnitedHealthcare's prior-auth expired after visit 8. WebPT didn't warn anyone until the claim bounced 45 days later." (Query: ${q})`,
      source_type: "arctic_shift_reddit",
      source_url: `https://www.reddit.com/r/${sub1}/comments/demo_pa_01/`,
      source_label: `r/${sub1} · Post (score 47 · Offline Demo Fixture)`,
      metadata: { subreddit: sub1, score: 47, kind: "post", offline_fixture: true },
      created_at: now,
    },
    {
      id: "demo-reddit-2",
      quote_or_fact:
        `"Our DIY workaround is a giant color-coded Google Sheet updated every Friday night where our office manager manually counts remaining authorized visits against next week's schedule. One sick day and it breaks."`,
      source_type: "arctic_shift_reddit",
      source_url: `https://www.reddit.com/r/${sub1}/comments/demo_pa_02/`,
      source_label: `r/${sub1} · Comment (score 31 · Offline Demo Fixture)`,
      metadata: { subreddit: sub1, score: 31, kind: "comment", offline_fixture: true },
      created_at: now,
    },
    {
      id: "demo-reddit-3",
      quote_or_fact:
        `"Tried outsourcing RCM to a 7% billing company, and they still missed authorizations because they only touch claims AFTER treatment. We would gladly pay $300-$500/mo just to stop unbilled visits before they happen."`,
      source_type: "arctic_shift_reddit",
      source_url: `https://www.reddit.com/r/${sub2}/comments/demo_pa_03/`,
      source_label: `r/${sub2} · Comment (score 24 · Offline Demo Fixture)`,
      metadata: { subreddit: sub2, score: 24, kind: "comment", offline_fixture: true },
      created_at: now,
    },
    {
      id: "demo-reddit-4",
      quote_or_fact:
        `"Pricing skepticism: any vendor pitching 'enterprise AI RCM' at $2,000/mo + 6-month onboarding gets hung up on immediately. Small clinics need something that works next Tuesday without migrating off our EHR."`,
      source_type: "arctic_shift_reddit",
      source_url: `https://www.reddit.com/r/${sub2}/comments/demo_pa_04/`,
      source_label: `r/${sub2} · Post (score 19 · Offline Demo Fixture)`,
      metadata: { subreddit: sub2, score: 19, kind: "post", offline_fixture: true },
      created_at: now,
    },
  ];
}

export function getOfflineDataForSeoKeywords(
  keywords: string[]
): OfflineKeywordMetric[] {
  return keywords.map((kw, idx) => ({
    keyword: kw,
    searchVolume: [2400, 1600, 880, 590, 390][idx % 5],
    cpc: [14.8, 11.2, 8.65, 6.4, 9.1][idx % 5],
  }));
}

export function getOfflineDataForSeoSerp(query: string): OfflineSerpItem[] {
  return [
    {
      position: 1,
      domain: "webpt.com",
      url: "https://www.webpt.com/billing-software/",
      title: `Outpatient Therapy Billing & Auth Workflows (${query})`,
      description: "All-in-one rehab therapy EHR and billing platform.",
      domainRank: 72,
      estimatedMonthlyVisits: 215000,
    },
    {
      position: 2,
      domain: "promptemr.com",
      url: "https://www.promptemr.com/features",
      title: "Prompt EMR — Physical Therapy Practice Management",
      description: "Modern outpatient PT EHR with scheduling and billing tools.",
      domainRank: 46,
      estimatedMonthlyVisits: 38000,
    },
    {
      position: 3,
      domain: "infinx.com",
      url: "https://www.infinx.com/prior-authorization-software/",
      title: "Enterprise Prior Authorization Automation",
      description: "AI-driven healthcare revenue cycle and prior authorization.",
      domainRank: 54,
      estimatedMonthlyVisits: 44000,
    },
    {
      position: 4,
      domain: "authshield-clinic.example.com",
      url: "https://authshield-clinic.example.com/pt-auth",
      title: "PT Auth Tracker — Independent Clinic Authorization Tool",
      description: "Lightweight authorization visit tracker for independent clinics.",
      domainRank: 22,
      estimatedMonthlyVisits: 6200,
    },
  ];
}

export function getOfflineDataForSeoSerpLandscape(
  query: string
): OfflineSerpLandscape {
  const lower = query.toLowerCase();
  const isAlternative =
    lower.includes("alternative") ||
    lower.includes("complaint") ||
    lower.includes("vs");
  const isWorkaround =
    lower.includes("spreadsheet") ||
    lower.includes("how to") ||
    lower.includes("track") ||
    lower.includes("template");

  const organic = getOfflineDataForSeoSerp(query);

  if (isWorkaround) {
    const workaroundOrganic: OfflineSerpItem[] = [
      {
        position: 1,
        domain: "reddit.com",
        url: "https://www.reddit.com/r/physicaltherapy/comments/demo-auth-sheet/",
        title: "How are small PT clinics tracking insurance visit limits?",
        description:
          "Front desk owners share manual Google Sheet trackers and weekly audit checklists.",
        domainRank: 91,
        estimatedMonthlyVisits: 9000000,
      },
      ...organic.slice(0, 3).map((item, idx) => ({ ...item, position: idx + 2 })),
    ];

    return {
      query,
      organic: workaroundOrganic,
      paidAds: [
        {
          domain: "webpt.com",
          title: "WebPT Clinic Billing Suite — Schedule a Demo",
          url: "https://www.webpt.com/",
          description: "Enterprise outpatient therapy EHR and billing.",
        },
      ],
      aiOverview: {
        present: true,
        summarySnippet:
          "Small outpatient clinics typically track remaining insurance visit limits by exporting weekly schedules into spreadsheets or upgrading to full EHR billing modules like WebPT or Prompt EMR.",
        citedDomains: ["webpt.com", "reddit.com"],
        citedSources: [
          {
            title: "Outpatient Therapy Billing & Auth Workflows",
            domain: "webpt.com",
            url: "https://www.webpt.com/billing-software/",
          },
          {
            title: "How are small PT clinics tracking insurance visit limits?",
            domain: "reddit.com",
            url: "https://www.reddit.com/r/physicaltherapy/comments/demo-auth-sheet/",
          },
        ],
      },
      forumsAndDiscussions: [
        {
          domain: "reddit.com",
          title: "How are small PT clinics tracking insurance visit limits?",
          url: "https://www.reddit.com/r/physicaltherapy/comments/demo-auth-sheet/",
          source: "organic_forum",
        },
        {
          domain: "reddit.com",
          title: "Tired of losing visits when authorizations silently expire",
          url: "https://www.reddit.com/r/HealthcareAdmin/comments/demo-expiring-auth/",
          source: "serp_feature",
        },
      ],
      peopleAlsoAsk: [
        "How do PT clinics track remaining authorized visits?",
        "Does WebPT automatically warn before prior authorization expires?",
        "What happens if a clinic bills past authorized visits?",
      ],
      relatedSearches: [
        "physical therapy authorization tracker spreadsheet",
        "pt visit limit alert software",
        "automated insurance visit count tracker",
      ],
      serpFeatureTypes: [
        "paid",
        "ai_overview",
        "organic",
        "discussions_and_forums",
        "people_also_ask",
        "related_searches",
      ],
      metrics: {
        paidAdCount: 1,
        hasAiOverview: true,
        hasLocalPack: false,
        forumResultCount: 2,
        highAuthorityCount: 3,
        nicheSiteCount: 0,
        momAndPopCount: 0,
        uniqueOrganicDomains: 4,
        strongLowDrCount: 0,
        listDirectoryResultCount: 0,
        nonAggregatorPaidAdvertisers: ["webpt.com"],
      },
    };
  }

  if (isAlternative) {
    return {
      query,
      organic,
      paidAds: [
        {
          domain: "promptemr.com",
          title: "Switch to Prompt EMR — Faster Outpatient Billing",
          url: "https://www.promptemr.com/",
          description: "Modern physical therapy EHR built for growing clinics.",
        },
        {
          domain: "jane.app",
          title: "Jane App — Simple Clinic Scheduling & Billing",
          url: "https://jane.app/",
          description: "Clean practice management for small rehab clinics.",
        },
      ],
      aiOverview: {
        present: false,
        summarySnippet: "",
        citedDomains: [],
        citedSources: [],
      },
      forumsAndDiscussions: [
        {
          domain: "reddit.com",
          title: "WebPT alternatives that don't require a 6-month migration?",
          url: "https://www.reddit.com/r/physicaltherapy/comments/demo-webpt-alt/",
          source: "serp_feature",
        },
      ],
      peopleAlsoAsk: [
        "Why are small clinics switching away from WebPT?",
        "Can you add prior authorization tracking without changing EHRs?",
      ],
      relatedSearches: [
        "webpt alternative for small clinic",
        "pt prior authorization add-on tool",
        "cheap physical therapy billing software",
      ],
      serpFeatureTypes: [
        "paid",
        "organic",
        "discussions_and_forums",
        "people_also_ask",
        "related_searches",
      ],
      metrics: {
        paidAdCount: 2,
        hasAiOverview: false,
        hasLocalPack: false,
        forumResultCount: 1,
        highAuthorityCount: 2,
        nicheSiteCount: 1,
        momAndPopCount: 0,
        uniqueOrganicDomains: 4,
        strongLowDrCount: 0,
        listDirectoryResultCount: 0,
        nonAggregatorPaidAdvertisers: ["promptemr.com", "jane.app"],
      },
    };
  }

  return {
    query,
    organic,
    paidAds: [
      {
        domain: "infinx.com",
        title: "Infinx AI Prior Authorization — Enterprise Healthcare",
        url: "https://www.infinx.com/",
        description: "End-to-end automated prior authorization for health systems.",
      },
      {
        domain: "webpt.com",
        title: "WebPT Billing & Prior Auth Management",
        url: "https://www.webpt.com/",
        description: "All-in-one outpatient rehab EHR and billing platform.",
      },
      {
        domain: "waystar.com",
        title: "Waystar Prior Authorization Automation",
        url: "https://www.waystar.com/",
        description: "Enterprise revenue cycle and payer authorization platform.",
      },
    ],
    aiOverview: {
      present: true,
      summarySnippet:
        "Top prior authorization software options for physical therapy include enterprise RCM platforms like Infinx and Waystar, or built-in billing suites inside WebPT and Prompt EMR.",
      citedDomains: ["webpt.com", "infinx.com", "g2.com"],
      citedSources: [
        {
          title: "Best Prior Authorization Software",
          domain: "g2.com",
          url: "https://www.g2.com/categories/prior-authorization",
        },
        {
          title: "Enterprise Prior Authorization Automation",
          domain: "infinx.com",
          url: "https://www.infinx.com/prior-authorization-software/",
        },
      ],
    },
    forumsAndDiscussions: [],
    peopleAlsoAsk: [
      "How much does prior authorization software cost for a small clinic?",
      "Which therapy software tracks Medicare visit caps automatically?",
    ],
    relatedSearches: [
      "physical therapy prior authorization software pricing",
      "small clinic denial management tool",
      "pt authorization visit cap tracker",
    ],
    serpFeatureTypes: [
      "paid",
      "ai_overview",
      "organic",
      "people_also_ask",
      "related_searches",
    ],
    metrics: {
      paidAdCount: 3,
      hasAiOverview: true,
      hasLocalPack: false,
      forumResultCount: 0,
      highAuthorityCount: 2,
      nicheSiteCount: 1,
      momAndPopCount: 0,
      uniqueOrganicDomains: 4,
      strongLowDrCount: 0,
      listDirectoryResultCount: 0,
      nonAggregatorPaidAdvertisers: ["infinx.com", "webpt.com", "waystar.com"],
    },
  };
}

export function getOfflineQueryPlan(
  pillarNumber: number,
  brief: ConceptBrief
): PillarQueryPlan {
  const topicWords = brief.target_customer
    .split(/\s+/)
    .slice(0, 4)
    .join(" ")
    .replace(/[^a-zA-Z0-9\s-]/g, "")
    .trim();
  const seed = topicWords || "prior authorization software";

  switch (pillarNumber) {
    case 2:
      return {
        keyword_seeds: [
          `${seed} automation`,
          "prior authorization denial software",
          "CMS prior auth interoperability rule",
        ],
        web_grounding_angles: [
          "Recent 2025-2026 regulatory mandates or industry shifts impacting this workflow",
          "New LLM / API capabilities unlocked in the last 18 months",
        ],
        estimated_dataforseo_cost_usd: 0.0,
        cached_calls_count: 0,
        live_calls_count: 0,
      };
    case 3:
      return {
        subreddits: ["physicaltherapy", "HealthcareAdmin", "smallbusiness"],
        reddit_queries: [
          "prior authorization",
          "denied claims spreadsheet",
          "front desk billing",
        ],
        reddit_lookback: "2y",
        estimated_dataforseo_cost_usd: 0.0,
        cached_calls_count: 0,
        live_calls_count: 0,
      };
    case 4:
      return {
        serp_queries: [
          "how to track physical therapy visit limits spreadsheet",
          "physical therapy prior authorization software",
          "webpt alternative for small clinic",
        ],
        keyword_seeds: [
          "physical therapy authorization tracker spreadsheet",
          "physical therapy prior authorization software",
          "webpt alternative for small clinic",
        ],
        competitor_names: ["WebPT", "Prompt EMR", "Infinx"],
        web_grounding_angles: [
          "What tools or workarounds do Google AI Overviews and AI assistants recommend for tracking outpatient PT prior authorizations?",
          "1-star and 2-star G2, Capterra, and Reddit complaints about incumbents",
        ],
        buyer_language_grounded: true,
        estimated_dataforseo_cost_usd: 0.0,
        cached_calls_count: 0,
        live_calls_count: 0,
      };
    case 5:
      return {
        keyword_seeds: [
          "physical therapy billing software",
          "prior authorization outsourcing cost",
          "revenue cycle management small clinic",
        ],
        competitor_names: ["WebPT", "Prompt EMR", "Infinx"],
        web_grounding_angles: [
          "Public pricing pages, per-provider fees, and RCM percentage benchmarks",
        ],
        estimated_dataforseo_cost_usd: 0.0,
        cached_calls_count: 0,
        live_calls_count: 0,
      };
    case 6:
      return {
        keyword_seeds: [
          "physical therapy prior auth checklist",
          "how to appeal PT insurance denial",
          "outpatient authorization tracker template",
        ],
        web_grounding_angles: [
          "EHR API access policies, BAA / HIPAA platform dependencies, B2B clinic partner channels",
        ],
        estimated_dataforseo_cost_usd: 0.0,
        cached_calls_count: 0,
        live_calls_count: 0,
      };
    default:
      return {
        estimated_dataforseo_cost_usd: 0.0,
        cached_calls_count: 0,
        live_calls_count: 0,
      };
  }
}

export function getOfflineIntakeResult(rawText: string): {
  status: "needs_clarification" | "ready";
  assistant_reply: string;
  follow_up_questions: string[];
  detected_archetype: BusinessArchetype;
  suggested_title: string;
  draft_brief: ConceptBrief;
} {
  const hasRichInput = rawText.trim().length > 140;
  return {
    status: hasRichInput ? "ready" : "needs_clarification",
    assistant_reply: hasRichInput
      ? "Offline Demo Mode parsed your concept into a structured 5-field Concept Brief. Review and edit any field below, then click Lock Brief & Open Workspace."
      : "Offline Demo Mode drafted an initial Concept Brief from your notes. Clarify the exact target buyer, pricing model, or delivery mechanism if you want sharper pillar queries, or edit the fields directly and lock the brief.",
    follow_up_questions: hasRichInput
      ? []
      : [
          "Who writes the check (e.g., clinic owner, operations director, or solo practitioner)?",
          "What concrete price anchor or monthly subscription are you testing first?",
        ],
    detected_archetype: "b2b_ops_mso",
    suggested_title:
      rawText.trim().slice(0, 56).replace(/\s+/g, " ") ||
      "Clinic Prior-Auth & Denial Guard (Demo)",
    draft_brief: {
      ...DEMO_CONCEPT_BRIEF,
      core_problem_hypothesis:
        rawText.trim().length > 40
          ? rawText.trim()
          : DEMO_CONCEPT_BRIEF.core_problem_hypothesis,
    },
  };
}

export function getOfflinePillarResult(
  pillarNumber: number,
  brief: ConceptBrief,
  founderContext: string | null
): {
  synthesis: PillarSynthesis | Pillar7Synthesis;
  ai_score: number;
  red_flags: RedFlagItem[];
  data_gaps: DataGapItem[];
  grounding_evidence: EvidenceItem[];
} {
  const now = new Date().toISOString();
  const ctxNote = founderContext?.trim()
    ? `Founder context factored in: "${founderContext.trim().slice(0, 140)}"`
    : "No extra pre-run founder context supplied.";

  switch (pillarNumber) {
    case 1:
      return {
        ai_score: 76,
        synthesis: {
          headline:
            "Strong technical & workflow leverage; primary gap is healthcare buyer trust and HIPAA/BAA sales access",
          summary: `Your operational automation and AI workflow background fits an API-first plug-in approach cleanly, avoiding a full Electronic Health Record (EHR) rebuild. ${ctxNote}`,
          key_findings: [
            {
              heading: "Unfair Advantages",
              bullets: [
                "Strong systems integration and AI workflow engineering reduce MVP build time to weeks rather than quarters.",
                "Process-first mindset aligns closely with high-friction back-office compliance workflows.",
              ],
              external_vs_founder: "founder_assumption",
            },
            {
              heading: "Operational & Structural Skill Gaps",
              bullets: [
                "Sales-willingness mismatch risk if early clinics require phone-heavy outbound sales or multi-stakeholder compliance reviews.",
                "Healthcare compliance (HIPAA BAA, payer clearinghouse enrollment) adds legal overhead before pilot #1.",
              ],
              external_vs_founder: "mixed",
            },
            {
              heading: '"Why Me, Why Now?" Positioning Narrative',
              bullets: [
                "An operations-focused AI builder plugging a focused denial-prevention layer directly into existing clinic EHRs without forcing staff to switch systems.",
              ],
              external_vs_founder: "founder_assumption",
            },
          ],
          wedge_split_detected: true,
          wedge_candidates: [
            {
              id: "wedge-1",
              name: "Pre-Visit Authorization Cap & Expiry Guard (Recommended)",
              target_customer: brief.target_customer,
              delivery_and_monetization:
                "Lightweight EHR schedule/auth monitor + $399/mo per clinic SaaS.",
              why_distinct:
                "Fastest ROI proof (stops unbilled visits immediately) with minimal payer-portal write complexity.",
              recommended: true,
            },
            {
              id: "wedge-2",
              name: "Managed Denial Appeal Service (MSO)",
              target_customer: "Multi-site outpatient rehab groups (10–30 clinics)",
              delivery_and_monetization:
                "Tech-enabled service charging 12–15% of recovered denied claims.",
              why_distinct:
                "Higher Annual Contract Value (ACV) and easier buyer justification, but requires human billing specialists and ongoing service ops.",
              recommended: false,
            },
          ],
          ai_score_rationale:
            "Scored 76/100: strong technical execution fit and lean integration angle, discounted by B2B compliance sales friction and cold-outbound preference.",
        },
        red_flags: [
          {
            id: "rf-p1-1",
            title: "Sales-Willingness Tension in Small-Clinic B2B",
            detail:
              "Your founder profile disables cold outbound sales, yet independent clinics rarely adopt new billing tools purely via self-serve search without warm referral or demo hand-holding.",
            severity: "warning",
            disposition: "active",
          },
        ],
        data_gaps: [
          {
            id: "dg-p1-1",
            topic: "Warm Access to First 5 Design-Partner Clinics",
            reason:
              "Founder profile does not yet specify named clinic owners or billing consultants who can intro pilot accounts.",
            suggested_manual_check:
              "List 5–10 regional clinic owners or PT billing consultants in your LinkedIn / local network.",
            disposition: "active",
          },
        ],
        grounding_evidence: [],
      };

    case 2:
      return {
        ai_score: 82,
        synthesis: {
          headline:
            "Clear 2026 regulatory tailwind (CMS-0057-F) colliding with newly reliable AI document extraction",
          summary: `Payer prior-authorization interoperability deadlines and staffing shortages create acute urgency today. ${ctxNote}`,
          key_findings: [
            {
              heading: "1. Market Shift or Bottleneck",
              bullets: [
                "CMS Interoperability and Prior Authorization Final Rule (CMS-0057-F) mandates faster payer turnaround times and electronic Prior Auth APIs rolling out across 2026–2027.",
                "Outpatient front-desk wage inflation and turnover leave small clinics understaffed for manual portal tracking.",
              ],
              external_vs_founder: "external_evidence",
            },
            {
              heading: "2. Recent Tech or AI Breakthroughs (Last 12–24 Months)",
              bullets: [
                "Multimodal AI models now extract payer authorization PDFs, visit limits, and clinical notes with structured reliability at pennies per document.",
              ],
              external_vs_founder: "external_evidence",
            },
            {
              heading: "3. Simplifying a Messy Workflow",
              bullets: [
                "Hides payer-specific visit counting rules, billing code nuances, and renewal countdowns behind a single daily red/yellow/green morning huddle digest.",
              ],
              external_vs_founder: "mixed",
            },
          ],
          ai_score_rationale:
            "Scored 82/100: rare combination of regulatory deadline pressure, acute front-desk staffing crunch, and recent AI extraction maturity.",
        },
        red_flags: [
          {
            id: "rf-p2-1",
            title: "Incumbent EHRs Are Adding Native AI Auth Modules",
            detail:
              "WebPT and Prompt EMR have strong incentives to bundle basic visit-cap reminders over the next 12–18 months.",
            severity: "warning",
            disposition: "active",
          },
        ],
        data_gaps: [],
        grounding_evidence: [
          {
            id: "demo-g-p2-1",
            quote_or_fact:
              "CMS-0057-F requires impacted payers to implement shortened prior authorization decision timelines starting January 2026 and standardized electronic APIs by January 2027.",
            source_type: "gemini_web_grounding",
            source_url:
              "https://www.cms.gov/newsroom/fact-sheets/cms-interoperability-and-prior-authorization-final-rule-cms-0057-f",
            source_label: "CMS.gov Fact Sheet (Offline Demo Fixture)",
            created_at: now,
          },
        ],
      };

    case 3:
      return {
        ai_score: 84,
        synthesis: {
          headline:
            "Verified unprompted pain: clinics rely on fragile Friday-night spreadsheets and eat five-figure quarterly write-offs",
          summary: `Reddit forum research confirms severe financial pain, manual Google Sheet workarounds, and explicit willingness to pay $300–$500/mo for a non-disruptive safeguard. ${ctxNote}`,
          key_findings: [
            {
              heading: "Recurring Verbatim Complaints",
              bullets: [
                "Expired visit authorizations go unnoticed until claims bounce 30–60 days after care was already delivered.",
                "Outsourced RCM firms work retrospectively on rejected claims rather than stopping unbilled appointments upstream.",
              ],
              external_vs_founder: "external_evidence",
            },
            {
              heading: "DIY Workarounds & Core Customer Need",
              bullets: [
                "Color-coded weekly Google Sheets cross-checked manually against next week's therapist schedule.",
                "Core Need (Job-to-be-Done): 'Warn my front desk 3 visits before an authorization expires so we never treat a patient for free.'",
              ],
              external_vs_founder: "external_evidence",
            },
            {
              heading: "Pricing Resistance & Emotional Drivers",
              bullets: [
                "Strong hostility toward $2,000/mo enterprise RCM contracts and painful EHR migrations.",
                "Emotional driver is resentment at doing honest clinical care and getting stiffed by insurance paperwork technicalities.",
              ],
              external_vs_founder: "external_evidence",
            },
          ],
          ai_score_rationale:
            "Scored 84/100: specific dollar write-offs, documented spreadsheet DIY workarounds, and clear price ceiling signals.",
        },
        red_flags: [],
        data_gaps: [
          {
            id: "dg-p3-1",
            topic: "Specialty Variation Beyond Physical Therapy",
            reason:
              "Sampled threads skew heavily toward outpatient PT; speech therapy and ABA clinics may have stricter payer portals.",
            suggested_manual_check:
              "Interview 3 clinic owners across PT vs. OT/Speech to confirm identical auth-expiry workflow.",
            disposition: "active",
          },
        ],
        grounding_evidence: [],
      };

    case 4:
      return {
        ai_score: 74,
        synthesis: {
          headline:
            "Split market: enterprise suites dominate broad ads, but small clinics (under 10 clinicians) are stuck on manual spreadsheets",
          summary: `Across 3 buyer-intent Google searches, enterprise Electronic Health Record (EHR) suites and hospital billing vendors dominate paid ads, while workaround searches surface Reddit threads and DIY Google Sheets. ${ctxNote}`,
          key_findings: [
            {
              heading: "Customer Search Terms & What Google / AI Showed",
              bullets: [
                "Buyers searching workaround phrases ('track physical therapy visit limits spreadsheet') still land on Reddit threads and generic checklists, while Google AI Overview recommends either spreadsheets or full EHR upgrades.",
                "Google Related Searches highlight buyer terminology like 'pt visit limit alert software' and 'pt prior authorization add-on tool'—confirming buyers want an add-on rather than a full EHR replacement.",
              ],
              external_vs_founder: "external_evidence",
            },
            {
              heading: "Competitor Strength & Market Concentration",
              bullets: [
                "Broad software terms show heavy competition from high-authority incumbents: WebPT (Domain Authority 72, 215k visits/mo), Infinx (Domain Authority 54), and Waystar bidding on Paid Ads ($8.65–$14.80 Cost Per Click / CPC).",
                "Only one small niche tool (Domain Authority 22) appears on Page 1, proving strong incumbent brand concentration at the enterprise tier.",
              ],
              external_vs_founder: "external_evidence",
            },
            {
              heading: "Over-Served vs. Under-Served Diagnosis",
              bullets: [
                "Split Market (Enterprise-Crowded / Small-Clinic Under-Served): Large hospital networks are heavily served by Infinx and Waystar, while 2–10 therapist clinics face high minimum contracts and clunky WebPT billing add-ons.",
                "1-star and 2-star G2 reviews consistently cite disconnected billing alerts, surprise price hikes, and slow support tickets.",
              ],
              external_vs_founder: "external_evidence",
            },
            {
              heading: "Your Standout Advantage (10x Faster, Cheaper, or Easier)",
              bullets: [
                "10x Faster Onboarding: Drop in an EHR schedule + authorization export (or lightweight API hook) and receive a clean morning at-risk visit digest in under 15 minutes—no EHR migration and no 6-month IT project.",
              ],
              external_vs_founder: "mixed",
            },
          ],
          market_service_snapshot: {
            service_balance: "split_market",
            service_balance_label:
              "Split Market — Big Players Ignore Small Buyers",
            crowding_level: "moderate",
            diagnosis_summary:
              "Enterprise billing platforms dominate broad paid ads and AI recommendations, but small independent clinics still fall back to Reddit threads and manual spreadsheets because no lightweight no-migration add-on owns that niche.",
            ai_answer_summary:
              "Google AI Overviews steer buyers toward full EHR suites (WebPT, Prompt EMR) or enterprise RCM platforms (Infinx, Waystar)—or suggest manual spreadsheet tracking for small clinics.",
            queries_tested: [
              {
                query: "how to track physical therapy visit limits spreadsheet",
                intent: "problem_workaround",
                paid_ad_count: 1,
                has_ai_overview: true,
                forum_count: 2,
                dominant_result_type: "Reddit & DIY Workarounds",
              },
              {
                query: "physical therapy prior authorization software",
                intent: "solution_shopping",
                paid_ad_count: 3,
                has_ai_overview: true,
                forum_count: 0,
                dominant_result_type: "Enterprise EHR & Billing Suites",
              },
              {
                query: "webpt alternative for small clinic",
                intent: "alternative_switching",
                paid_ad_count: 2,
                has_ai_overview: false,
                forum_count: 1,
                dominant_result_type: "Mid-Market EHRs & Forum Threads",
              },
            ],
            discovered_buyer_terms: [
              "physical therapy authorization tracker spreadsheet",
              "pt visit limit alert software",
              "pt prior authorization add-on tool",
              "automated insurance visit count tracker",
              "small clinic denial management tool",
            ],
          },
          ai_score_rationale:
            "Scored 74/100: real white space in small clinics backed by active commercial CPC and Page 1 forum workarounds, tempered by strong incumbent EHR brand lock-in.",
        },
        red_flags: [
          {
            id: "rf-p4-1",
            title: "EHR Data Export / API Friction",
            detail:
              "Legacy EHRs frequently restrict third-party API access or charge partner marketplace fees.",
            severity: "warning",
            disposition: "active",
          },
        ],
        data_gaps: [],
        grounding_evidence: [
          {
            id: "demo-g-p4-1",
            quote_or_fact:
              "G2 2-star reviews of legacy PT EHRs repeatedly cite disconnected billing alerts and manual re-keying between scheduling and payer authorization portals.",
            source_type: "gemini_web_grounding",
            source_url: "https://www.g2.com/categories/physical-therapy",
            source_label: "G2 Physical Therapy Category Reviews (Offline Demo Fixture)",
            created_at: now,
          },
        ],
      };

    case 5:
      return {
        ai_score: 81,
        synthesis: {
          headline:
            "Compelling 8x–10x return vs. cost of doing nothing; Managed Service / plug-in approach keeps engineering lean",
          summary: `Preventing just 4 denied visits/month ($480–$640 recovered) pays for a $399/mo subscription in week one. ${ctxNote}`,
          key_findings: [
            {
              heading: "Price Anchors, Budget Owner & Cost of Doing Nothing",
              bullets: [
                "Budget owner is the Clinic Owner or Practice Administrator who personally feels every denied claim.",
                "Cost of Doing Nothing: $2,500–$5,000/month in preventable write-offs plus 8+ hours/week of admin time (~$1,000/mo labor).",
                "Commercial Cost Per Click / CPC ($8.65–$14.80) confirms high Customer Lifetime Value (LTV) in therapy billing software.",
              ],
              external_vs_founder: "external_evidence",
            },
            {
              heading: "Build vs. Plug-In Approach (Managed Service / Operations)",
              bullets: [
                "Do NOT build an Electronic Health Record (EHR) or clearinghouse. Plug into existing schedule/billing exports + clearinghouse eligibility APIs (e.g., Stedi / Change / Availity partners) + Stripe billing.",
                "Launch V1 via semi-automated CSV ingestion + Gemini PDF extraction to prove retention before paying for formal EHR marketplace partnerships.",
              ],
              external_vs_founder: "mixed",
            },
          ],
          ai_score_rationale:
            "Scored 81/100: crisp payback math, clear budget owner, and clean API-first integration path.",
          monetization_likelihood: {
            overall_likelihood: "high",
            overall_label: "Strong Direct-Checkout Economics (8x–10x ROI)",
            recommended_primary_model: "Self-Serve B2B SaaS ($399/mo per clinic)",
            summary:
              "Preventing 4 denied visits/month immediately covers the $399/mo subscription, making direct B2B SaaS checkout far more likely to hit revenue goals than ad or affiliate monetization.",
            channels: [
              {
                channel: "direct_checkout",
                label: "Direct B2B SaaS Subscription",
                likelihood: "high",
                estimated_monthly_potential: "$3,990–$12,000/mo (10–30 clinics)",
                rationale:
                  "Clinic owners already pay $1,000+/mo in admin labor or 6%–8% of collections for billing help; $399/mo has an obvious 1-week payback.",
                key_blocker:
                  "Requires proving clinic access via billing-agency partners without cold outbound sales.",
              },
              {
                channel: "lead_gen_listings",
                label: "Partner / Billing-Agency White-Label",
                likelihood: "medium",
                estimated_monthly_potential: "$2,000–$5,000/mo (3–5 agencies)",
                rationale:
                  "Independent billing firms can bundle authorization triage across 10+ client clinics at once.",
                key_blocker:
                  "Longer partner onboarding cycle than direct single-clinic checkout.",
              },
            ],
          },
        },
        red_flags: [],
        data_gaps: [
          {
            id: "dg-p5-1",
            topic: "Clearinghouse Per-Transaction Eligibility Fee",
            reason:
              "Exact per-check API cost from Stedi / Availity for PT prior-auth status checks needs direct vendor quote.",
            suggested_manual_check:
              "Check Stedi Healthcare API public pricing page for 278 Prior Auth transaction fees.",
            disposition: "active",
          },
        ],
        grounding_evidence: [
          {
            id: "demo-g-p5-1",
            quote_or_fact:
              "Independent outpatient PT billing services typically charge 6%–8% of net collections ($2,400–$4,000/mo for a $40k–$50k/mo clinic).",
            source_type: "gemini_web_grounding",
            source_url: "https://www.webpt.com/blog/outpatient-billing-benchmarks/",
            source_label: "Therapy Billing Benchmarks (Offline Demo Fixture)",
            created_at: now,
          },
        ],
      };

    case 6:
      return {
        ai_score: 71,
        synthesis: {
          headline:
            "Partner distribution via independent PT billing consultants beats paid ads; watch clearinghouse & HIPAA dependency",
          summary: `High Cost Per Click / CPC ($11+) makes Google Ads expensive at $399/mo per customer, pushing customer growth toward B2B billing-consultant partnerships and niche SEO appeal templates. ${ctxNote}`,
          key_findings: [
            {
              heading: "Low-CAC (Customer Acquisition Cost) Channels",
              bullets: [
                "B2B Partner Channel: Independent PT billing agencies & practice-management consultants each advise 15–40 clinics and lose credibility when clinics miss authorizations.",
                "Automated SEO & Free Tool Wedge: State-by-state payer prior-auth checklists and free denial-appeal letter generators capture clinic managers searching mid-crisis.",
              ],
              external_vs_founder: "mixed",
            },
            {
              heading: "Why Customers Keep Using It (Retention)",
              bullets: [
                "Daily 7:30 AM 'At-Risk Visits Today' email/SMS huddle digest embeds directly into the front desk's morning routine, making it hard to drop.",
              ],
              external_vs_founder: "founder_assumption",
            },
            {
              heading: "Platform & Compliance Dependency Audit",
              bullets: [
                "Reliance on third-party clearinghouse APIs and clinic EHR export formats creates fragility if an EHR changes CSV columns.",
                "HIPAA compliance requires signed BAAs with Turso/cloud host, Gemini Enterprise/Vertex endpoint (zero data retention), and email/SMS providers.",
              ],
              external_vs_founder: "external_evidence",
            },
          ],
          ai_score_rationale:
            "Scored 71/100: strong retention loop and smart partner channel, offset by HIPAA vendor stack discipline and paid acquisition (CAC) limits.",
        },
        red_flags: [
          {
            id: "rf-p6-1",
            title: "HIPAA BAA Compliance Required Before Live PHI",
            detail:
              "Standard consumer LLM API tiers do not cover Protected Health Information (PHI); production requires HIPAA-eligible endpoints and BAAs.",
            severity: "warning",
            disposition: "active",
          },
        ],
        data_gaps: [],
        grounding_evidence: [
          {
            id: "demo-g-p6-1",
            quote_or_fact:
              "Google Cloud Vertex AI supports HIPAA Business Associate Agreements (BAA) for Gemini models, unlike standard consumer AI Studio free tiers.",
            source_type: "gemini_web_grounding",
            source_url: "https://cloud.google.com/security/compliance/hipaa",
            source_label: "Google Cloud HIPAA Compliance (Offline Demo Fixture)",
            created_at: now,
          },
        ],
      };

    case 7:
    default:
      return {
        ai_score: 78,
        synthesis: {
          headline:
            "Conditional GO: Real economic pain and fast payback, contingent on proving non-cold-sales clinic acquisition within 14 days",
          summary:
            "The unit economics and unprompted pain are strong, and the managed-service / API-first approach avoids Electronic Health Record (EHR) rebuild risk. The #1 risk is finding customers without cold outreach plus HIPAA compliance discipline.",
          key_findings: [
            {
              heading: "Core Thesis Summary",
              bullets: [
                "Strongest pillars: Real Customer Pain (84) and Market Timing (82).",
                "Primary bottleneck: Customer Growth, Retention & Platform Risk (71) — specifically landing pilot clinics without cold calling and locking down HIPAA-compliant Protected Health Information (PHI) handling.",
              ],
              external_vs_founder: "mixed",
            },
          ],
          pre_mortem: [
            {
              rank: 1,
              failure_mode: "Distribution Stall Without Cold Outbound",
              trigger_assumption:
                "Assumes warm billing-consultant partners and inbound templates will produce pilot clinics without outbound phone sales.",
              from_founder_override: true,
              likelihood: "high",
              mitigation_experiment:
                "Reach out to 10 independent PT billing consultants this week offering free auth audits for their top 2 problem clinics.",
            },
            {
              rank: 2,
              failure_mode: "EHR Export Friction Kills Weekly Usage",
              trigger_assumption:
                "Assumes front desk staff will reliably export CSV/PDF schedules every week without direct EHR API sync.",
              from_founder_override: false,
              likelihood: "high",
              mitigation_experiment:
                "Run a 2-week concierge pilot with 2 clinics using actual anonymized schedule exports before writing automation code.",
            },
            {
              rank: 3,
              failure_mode: "HIPAA / BAA Procurement Stalls Clinic Sign-Off",
              trigger_assumption:
                "Assumes small clinics accept de-identified visit IDs or lightweight BAA onboarding.",
              from_founder_override: false,
              likelihood: "medium",
              mitigation_experiment:
                "Test a zero-PHI identifier workflow (Patient ID + Auth # + Visit Count only) with a healthcare attorney and 2 clinic owners.",
            },
          ],
          smoke_test_plan: [
            {
              day_range: "Days 1–4",
              action:
                "Message 10 independent PT billing consultants and 5 clinic owners via warm LinkedIn/local intros with a 1-page sample 'Morning At-Risk Visits Digest'.",
              success_metric: ">= 4 warm conversations and >= 2 clinics willing to share anonymized auth counts.",
              kill_signal: "< 2 responses or consistent 'our EHR already solved this last year' pushback.",
            },
            {
              day_range: "Days 5–10",
              action:
                "Run a manual/concierge auth audit on 2 real clinics' active authorization rosters (using non-PHI IDs) and quantify dollar value at risk.",
              success_metric: "Identify >= $1,500/mo in preventable unbilled visits per clinic.",
              kill_signal: "Clinics already catch >98% of expiring auths cleanly via their EHR.",
            },
            {
              day_range: "Days 11–14",
              action:
                "Pitch a $299–$399/mo paid 60-day pilot with a clear ROI guarantee and zero EHR migration.",
              success_metric: ">= 2 signed pilot commitments or paid LOIs before writing full integration code.",
              kill_signal: "Zero willingness to pay even after uncovering at-risk visits.",
            },
          ],
          pivot_suggestions: [
            "If individual clinics are too fragmented to reach without cold sales, pivot distribution strictly to B2B white-label partnerships with independent therapy billing agencies ($999/mo agency tier covering 10 clinics).",
          ],
          recommended_verdict_rationale:
            "Weighted evidence clears the 75-point GO bar with zero unmitigated fatal flaws, provided Days 1–14 validate partner-led clinic access.",
          ai_score_rationale:
            "Overall synthesis score mirrors weighted pillar evidence (78/100).",
        } satisfies Pillar7Synthesis,
        red_flags: [],
        data_gaps: [],
        grounding_evidence: [],
      };
  }
}

interface OfflineIdeaTemplate extends Omit<DiscoveredConceptIdea, "id" | "draft_brief"> {
  tags: string[];
  regulated: boolean;
  liveUrgency: boolean;
  draft_brief: Omit<ConceptBrief, "founder_background" | "founder_profile_id">;
}

const OFFLINE_DISCOVERY_BANK: OfflineIdeaTemplate[] = [
  {
    title: "RV Big-Rig Grade, Clearance & Cell-Signal Trip Sheet",
    one_liner:
      "Turn any planned multi-stop RV route into a printable, offline-ready safety & connectivity packet flagging steep mountain grades, low bridges, and campground cell reception.",
    business_archetype: "ai_saas",
    product_shape: "micro_saas",
    single_wedge_focus:
      "Focuses purely on pre-trip route hazard & connectivity verification for 30+ ft RVs. Intentionally leaves out turn-by-turn GPS navigation, campground booking, and social feeds.",
    why_it_fits_you:
      "Asynchronous pre-trip utility (zero 9-to-5 emergency outages), zero HIPAA/PII compliance drag, direct prosumer search intent, and fits a solo automated data pipeline.",
    inbound_distribution_hook:
      "Programmatic route pages ('driving 40ft RV over Donner Pass / I-80 grade & bridge clearance') + free 1-stop route checker capturing Google search and RV forum links.",
    first_14_day_test:
      "Publish 15 popular West Coast mountain pass RV hazard guides with a $19 custom trip-packet checkout link; target 5+ paid orders or 40+ email signups before automating the full route parser.",
    biggest_risk:
      "Existing apps like RV Life Trip Wizard already offer routing subscriptions, so differentiation must rely on zero-login one-time trip packets and cleaner steep-grade/cell summaries.",
    estimated_monthly_ceiling: "$1,500–$4,500/mo",
    time_to_first_dollar: "30–60 days",
    tags: ["rv", "travel", "prosumer", "california", "west coast"],
    regulated: false,
    liveUrgency: false,
    draft_brief: {
      target_customer:
        "Class A, Fifth-Wheel, and 30+ ft RV travelers planning multi-state or mountain-pass trips who cross-check 4 different apps for bridge heights, steep grades, and remote-work cell coverage.",
      core_problem_hypothesis:
        "RVers spend 3–5 hours before each major trip stitching together elevation grades, low-clearance alerts, and carrier signal maps—or pay $65/year for bloated GPS suites they only use twice a year.",
      delivery_mechanism:
        "Web utility that ingests a start/end route and rig height/length, queries public DOT clearance, elevation grade, and FCC broadband/cellular datasets, and outputs a clean downloadable PDF + offline map checklist.",
      monetization_model:
        "One-time Trip Pack ($19 per trip or $39 seasonal pass) with zero recurring subscription guilt, plus optional affiliate links for RV roadside/cell-booster gear.",
    },
  },
  {
    title: "California Contractor License & COI Renewal Watchdog",
    one_liner:
      "Automated weekly monitoring of California CSLB contractor licenses, workers' comp status, and subcontractor insurance expirations from a single Google Sheet.",
    business_archetype: "b2b_ops_mso",
    product_shape: "data_monitoring",
    single_wedge_focus:
      "Strictly monitors public California State License Board (CSLB) status changes and sends weekly digest alerts. Leaves out jobsite scheduling, invoicing, and payroll.",
    why_it_fits_you:
      "Leverages Python/Playwright public-registry monitoring + California-specific regulatory complexity ignored by generic national software; asynchronous weekly batch runs require zero live daytime firefighting.",
    inbound_distribution_hook:
      "Free public 'Instant California Subcontractor License & Workers' Comp Bulk Checker' web tool ranking for CSLB lookup queries + Google Sheets add-on listing.",
    first_14_day_test:
      "Build a free 10-license CSLB bulk checker landing page, post it in California contractor/property-manager forums, and offer a $39/mo automated weekly alert tier for up to 50 subs.",
    biggest_risk:
      "CSLB website structure changes can break scraping selectors; mitigate by pairing resilient Playwright parsers with automated schema checks and alerting.",
    estimated_monthly_ceiling: "$2,500–$7,000/mo",
    time_to_first_dollar: "30–45 days",
    tags: ["california", "trades", "contractor", "cslb", "data", "compliance"],
    regulated: false,
    liveUrgency: false,
    draft_brief: {
      target_customer:
        "California general contractors, commercial property managers, and HOA managers overseeing 15–100 subcontractors who face severe liability if a sub's CSLB license or workers' comp lapses mid-project.",
      core_problem_hypothesis:
        "Small CA builders and property managers manually look up subcontractor license numbers on the clunky CSLB portal once a year—missing mid-year bond suspensions or workers' comp cancellations.",
      delivery_mechanism:
        "Automated weekly CSLB registry watcher paired with a lightweight Google Sheets add-on / email digest that flags license expirations, bond lapses, or workers' comp changes 30 days ahead.",
      monetization_model:
        "Self-serve B2B SaaS at $39/month (up to 50 monitored licenses) or $89/month (up to 250 licenses), billed via Stripe with a free 5-license starter check.",
    },
  },
  {
    title: "Google Sheets Vendor Invoice & Price-Creep Diff Add-On",
    one_liner:
      "A lightweight Google Workspace add-on that parses supplier PDF invoices directly into Sheets and highlights silent unit-price increases automatically.",
    business_archetype: "ai_saas",
    product_shape: "platform_plugin",
    single_wedge_focus:
      "Extracts line-item unit prices from vendor PDFs into Google Sheets and flags price jumps over X%. Intentionally avoids full accounting, QuickBooks replacement, or bill pay.",
    why_it_fits_you:
      "Matches your Google Apps Script + applied AI stack directly, inherits built-in Google Workspace Marketplace search distribution (zero cold outreach), and runs asynchronously when invoices arrive.",
    inbound_distribution_hook:
      "Google Workspace Marketplace listing targeting 'PDF invoice to Google Sheets' and 'vendor price tracking spreadsheet' searches, backed by free downloadable trade/restaurant margin templates.",
    first_14_day_test:
      "Ship a narrow prototype processing 3 common supplier invoice formats, publish a 90-second demo video + free Google Sheet margin tracker, and track install-to-paid conversion at $19/mo.",
    biggest_risk:
      "Marketplace approval timelines and generic PDF-to-Sheets competitors; win on the specific 'price-creep alert' workflow rather than generic OCR.",
    estimated_monthly_ceiling: "$2,000–$6,000/mo",
    time_to_first_dollar: "45–60 days",
    tags: ["google", "sheets", "plugin", "trades", "ecommerce", "smb"],
    regulated: false,
    liveUrgency: false,
    draft_brief: {
      target_customer:
        "Independent trades contractors, small cafés/bakeries, and boutique e-commerce sellers buying repeat materials from 5–25 wholesalers who track costs in Google Sheets.",
      core_problem_hypothesis:
        "Wholesalers quietly raise unit prices 4–12% on recurring invoices, and solo owners don't notice until quarterly margins shrink because re-typing PDF line items takes hours.",
      delivery_mechanism:
        "Google Workspace / Sheets add-on where owners drop vendor PDF invoices into a Drive folder, structured AI extracts SKU/unit prices into a ledger tab, and highlights any unit-price increase above a set threshold.",
      monetization_model:
        "Usage-friendly self-serve plans: $19/month (up to 100 invoices/mo) or $49/month (500 invoices/mo), or $29 one-time 100-invoice credit packs.",
    },
  },
  {
    title: "Small-Shop Shopify Landed-Cost & SKU Profit Audit Pack",
    one_liner:
      "One-time or monthly SKU margin diagnostic that reconciles Shopify payouts, shipping labels, payment fees, and ad spend to expose money-losing products.",
    business_archetype: "ai_saas",
    product_shape: "platform_plugin",
    single_wedge_focus:
      "Purely computes true per-SKU net profit from CSV/Shopify exports so owners stop scaling unprofitable products. Leaves out inventory forecasting, order fulfillment, and accounting.",
    why_it_fits_you:
      "Directly taps 10+ years of e-commerce domain fluency without requiring high-touch coaching or real-time storefront uptime; easy asynchronous batch audit.",
    inbound_distribution_hook:
      "Free 'Shopify True Margin CSV Calculator' web tool + Shopify App Store search for 'SKU profit calculator' and 'landed cost audit'.",
    first_14_day_test:
      "Launch a free CSV upload calculator (Shopify Orders + Shipping CSV -> instant top-5 margin leaks report) with a $29 one-time full SKU Audit Export upgrade.",
    biggest_risk:
      "Crowded Shopify profit-dashboard category (BeProfit, TrueProfit); wedge in via zero-subscription one-time audits for smaller stores ($5k–$40k/mo) that hate $50+/mo SaaS bloat.",
    estimated_monthly_ceiling: "$1,500–$5,000/mo",
    time_to_first_dollar: "30–45 days",
    tags: ["ecommerce", "shopify", "plugin", "toolkit", "smb"],
    regulated: false,
    liveUrgency: false,
    draft_brief: {
      target_customer:
        "Independent Shopify store owners ($5k–$50k/month revenue) who feel busy with orders yet aren't sure which SKUs, bundles, or discount codes actually lose money after shipping and fees.",
      core_problem_hypothesis:
        "Shopify's native reports omit landed cost, actual shipping label overages, and refund drag, while full profit SaaS apps charge $49–$150/mo and require complex ongoing setup.",
      delivery_mechanism:
        "Lightweight web utility / Shopify app that ingests store order & shipping exports asynchronously and produces an actionable SKU-by-SKU Net Profit & Fee Leak Report.",
      monetization_model:
        "One-time $29 Full Store Margin Audit (or $79 quarterly audit bundle) with optional $19/mo automated monthly PDF digest.",
    },
  },
  {
    title: "Small-Trades Scope-of-Work & Change-Order Builder Kit",
    one_liner:
      "A single-purpose web utility & structured template toolkit that turns rough field notes into clean, plain-English residential job scopes and signed change-order PDFs.",
    business_archetype: "info_community",
    product_shape: "digital_toolkit",
    single_wedge_focus:
      "Strictly generates unambiguous residential scope-of-work exclusions and change-order addenda to stop unpaid scope creep. Leaves out CRM, invoicing, and scheduling.",
    why_it_fits_you:
      "Zero live server dependency, zero regulated data liability, fast first dollar via one-time checkout, and leverages practical operational writing + small-trades familiarity.",
    inbound_distribution_hook:
      "Search-optimized free trade-specific scope templates ('handyman scope of work template PDF', 'remodel change order form') upselling the complete interactive builder + clause library.",
    first_14_day_test:
      "Publish 5 trade-specific free scope checklists (handyman, fencing, landscaping, painting, electrical) with a $49 one-time Interactive Clause Builder & PDF Toolkit checkout.",
    biggest_risk:
      "Lower average order value requires steady organic search volume; focus on high-intent contractor dispute/change-order terms rather than generic invoice keywords.",
    estimated_monthly_ceiling: "$1,000–$3,500/mo",
    time_to_first_dollar: "14–30 days",
    tags: ["trades", "contractor", "toolkit", "templates", "smb"],
    regulated: false,
    liveUrgency: false,
    draft_brief: {
      target_customer:
        "Solo and 2–5 person residential trades contractors (handymen, remodelers, landscapers, painters) losing $500–$2,000 per job to verbal 'while you're here' scope creep.",
      core_problem_hypothesis:
        "Small tradespeople write vague 3-line text estimates and avoid formal change orders because legalistic templates take too long, leading to awkward homeowner payment disputes.",
      delivery_mechanism:
        "Trade-specific interactive Scope & Change-Order PDF Generator + plain-English 'What's Excluded' clause library packaged as a lean web utility & downloadable toolkit.",
      monetization_model:
        "One-time $49 Trade Pack (all scope & change-order templates + web PDF builder access) with zero monthly subscription friction.",
    },
  },
  {
    title: "De-Identified Voice-to-SOAP Note Formatter for Solo Bodyworkers",
    one_liner:
      "Ultra-focused 45-second voice dictation tool that turns post-session shorthand into clean, copy-ready SOAP notes—using client initials only, with zero calendar or SMS bloat.",
    business_archetype: "ai_saas",
    product_shape: "micro_saas",
    single_wedge_focus:
      "Does ONE thing: converts spoken bodywork terminology (muscles, ROM, trigger points, modalities) into structured SOAP text you paste into any chart. Explicitly excludes scheduling, billing, and client messaging.",
    why_it_fits_you:
      "Deep 15+ year domain fluency ensures accurate clinical bodywork vocabulary out of the box; keeping inputs strictly de-identified minimizes compliance overhead compared to an EHR.",
    inbound_distribution_hook:
      "Free 'Massage SOAP Note Shorthand Cheat Sheet & Sample Generator' ranking for massage charting queries and shared in bodywork continuing-education groups.",
    first_14_day_test:
      "Launch a free 5-note browser trial (no client names stored, instant copy-to-clipboard) with a $15/mo or $120/yr solo plan; validate whether 10+ therapists actively reuse it across 2 weeks.",
    biggest_risk:
      "Solo massage therapists can be price-sensitive and may still ask whether voice audio counts as PHI under HIPAA—requires crystal-clear zero-retention audio processing.",
    estimated_monthly_ceiling: "$1,500–$4,000/mo",
    time_to_first_dollar: "30–45 days",
    tags: ["bodywork", "massage", "soap", "solo", "clinical"],
    regulated: true,
    liveUrgency: false,
    draft_brief: {
      target_customer:
        "Independent massage therapists and solo bodyworkers who already have a calendar/booking app they like, but dread spending 3–5 unpaid hours each week typing SOAP notes.",
      core_problem_hypothesis:
        "Existing massage software bundles clumsy form checkboxes and overpriced full suites, leaving solo practitioners typing repetitive clinical notes late at night.",
      delivery_mechanism:
        "Zero-storage browser voice-to-SOAP formatter tuned specifically for bodywork anatomy and modality shorthand, outputting clean copy-pasteable text using client initials only.",
      monetization_model:
        "Lean self-serve subscription at $15/month (or $120/year) or $19 one-time 200-note credit pack.",
    },
  },
  {
    title: "Aging-in-Place Home Modification Specialist & Rebate Directory",
    one_liner:
      "Searchable state-and-city directory of CAPS-certified aging-in-place remodelers, wheelchair-ramp installers, and local senior home-modification grants.",
    business_archetype: "marketplace_directory",
    product_shape: "niche_directory",
    single_wedge_focus:
      "Strictly connects families with vetted local accessibility remodelers using 6 sweaty-data filters Maps misses (CAPS/CLIPP certification, VA HISA/SAH grant experience, temporary ramp rentals, stairlift brand serviced, minimum project size, typical lead time). Leaves out elder-care medical advice and contractor CRM software.",
    why_it_fits_you:
      "Fragmented local providers, high-LTV jobs ($3k–$25k), public CAPS certification registries for day-1 seeding, strong fit for a $19–$29 family decision workbook, and zero daytime operational emergencies.",
    inbound_distribution_hook:
      "Programmatic state/city pillar pages ('wheelchair ramp installer in [City]', 'senior home modification grants [State]') outranking generic Yelp pages that lack accessibility and grant filters.",
    first_14_day_test:
      "Launch a 1-state MVD (200 CAPS-certified listings enriched with the 6 sweaty-data filters), attach a $19 'Home Safety & Grant Application Checklist PDF' + stairlift/grab-bar affiliates, connect GSC for impressions, and test 5+ provider featured-listing replies.",
    biggest_risk:
      "Big lead aggregators (Angi, Thumbtack) bid on broad remodeling terms; must win long-tail accessibility, VA grant, and ADA-specific city queries.",
    monetization_outlook:
      "Hybrid Stack (Game 2 Lead-Gen + Digital Guide + Affiliate): High likelihood on Lead-Gen ($35–$90/lead or $79/mo featured listings) & $19–$29 Home Modification Grant Guide PDF (works even under 10k visits/mo), plus mobility-equipment affiliates; Medium on Display Ads until 10k+ sessions/mo.",
    estimated_monthly_ceiling: "$1,000–$3,000/mo",
    time_to_first_dollar: "45–90 days",
    tags: ["directory", "seniors", "trades", "accessibility", "leadgen", "affiliate", "ads", "guide"],
    regulated: false,
    liveUrgency: false,
    draft_brief: {
      target_customer:
        "Adult children and older homeowners urgently searching for vetted local contractors who install grab bars, ramps, and stairlifts—plus local contractors wanting high-intent leads without Angi spam.",
      core_problem_hypothesis:
        "Families researching urgent post-hospital home modifications hit generic contractor directories that don't filter by ADA/CAPS certification, ramp rentals, or local grant eligibility.",
      delivery_mechanism:
        "Filterable state/city pillar-page directory of certified aging-in-place specialists enriched with 6 sweaty-data attributes, paired with a $19 downloadable Home Modification & Grant Checklist PDF.",
      monetization_model:
        "Four-stream hybrid stack: $19–$29 Home Safety & VA/State Grant Guide PDF (Day 1), mobility gear/medical alert affiliates, $49–$99/mo featured listings or pay-per-lead referrals, and Journey/Mediavine display ads at scale.",
    },
  },
  {
    title: "Rural Well, Septic & Off-Grid Land Inspector Directory",
    one_liner:
      "County-by-county lookup directory of state-licensed septic inspectors, well-flow testers, and perc-test engineers for rural home and raw-land buyers.",
    business_archetype: "marketplace_directory",
    product_shape: "niche_directory",
    single_wedge_focus:
      "Strictly maps county-licensed septic, well, and perc inspectors with 6 sweaty-data attributes Maps misses (county health-dept approval status, camera-scope availability, perc/soil engineering license, turnaround time in days, published base fee range, rural mileage radius). Leaves out general real estate listings and mortgage brokering.",
    why_it_fits_you:
      "State environmental agencies publish raw license spreadsheets ideal for automated seeding; sub-10k low-competition counties monetize fast via a $29 Rural Land Due-Diligence Kit + lab-test affiliates + local leads.",
    inbound_distribution_hook:
      "Programmatic county pillar pages ('septic inspection cost [County] [State]', 'licensed well water tester near [City]') replacing clunky state PDF rosters.",
    first_14_day_test:
      "Ship a 1-state MVD (150–250 licensed inspectors across top rural counties), embed SimpleLab/Tap Score water-kit affiliates + a $29 'Rural Well & Septic Contingency Inspection Playbook' PDF, and track GSC impressions and guide checkout clicks.",
    biggest_risk:
      "Smaller rural counties have lower monthly search volume per page, so pure display-ad RPM alone caps low unless paired with digital guides, water-test affiliates, and multi-state expansion.",
    monetization_outlook:
      "Digital-Guide-Led + Game 2 Hybrid (Sub-10k Sweet Spot): High likelihood via $29 Rural Land Inspection Playbook PDF (2% conversion at 2,500 visitors/mo = ~$1,450/mo) + SimpleLab water-test affiliates + $25–$60/lead; Low-to-Medium on Display Ads until scaled across 10+ states.",
    estimated_monthly_ceiling: "$1,000–$3,000/mo",
    time_to_first_dollar: "30–75 days",
    tags: ["directory", "rural", "land", "trades", "california", "leadgen", "affiliate", "ads", "guide"],
    regulated: false,
    liveUrgency: false,
    draft_brief: {
      target_customer:
        "Rural homebuyers, raw-land investors, and real estate agents racing through a 10-day inspection contingency to locate a county-licensed septic or well-yield inspector.",
      core_problem_hypothesis:
        "State health departments bury licensed septic and well inspectors inside unsearchable PDFs, forcing buyers to call disconnected numbers while contingency deadlines tick down.",
      delivery_mechanism:
        "Clean programmatic county pillar-page directory built from public state licensing rosters with 6 sweaty-data inspection attributes, cost ranges, and a $29 Rural Well & Septic Contingency Playbook PDF.",
      monetization_model:
        "$29 Rural Land Inspection Playbook PDF (Day 1), SimpleLab/Tap Score mail-in well water test kit affiliates, $49/mo featured county listings / lead referrals, plus display ads once scaled nationwide.",
    },
  },
  {
    title: "Dog-Friendly Cabin, Ranch & Off-Leash Trail Travel Atlas",
    one_liner:
      "Filterable regional travel directory verifying true dog-friendly cabins, fenced yards, breed/weight rules, and nearby off-leash trails—eliminating hidden pet-fee surprises.",
    business_archetype: "marketplace_directory",
    product_shape: "niche_directory",
    single_wedge_focus:
      "Strictly verifies 6 sweaty-data pet policies Maps & booking sites hide (fully enclosed fence height/type, exact dog count & weight cap, total non-refundable pet fee, breed restrictions, distance to legal off-leash trails, nearest emergency vet). Leaves out generic hotel booking engines and pet-sitting marketplaces.",
    why_it_fits_you:
      "Pure evergreen US prosumer travel demand with zero regulated compliance risk, clean Day-1 VRBO/Booking/Hipcamp affiliate stack, and strong fit for regional $14–$19 road-trip PDF field guides.",
    inbound_distribution_hook:
      "Long-tail state/region pillar pages ('fenced yard dog friendly cabins near [National Park / Region]', 'no weight limit pet cabins [State]') capturing frustrated pet owners ignored by generic filters.",
    first_14_day_test:
      "Launch a 1-region MVD (e.g., Northern California or Pacific Northwest) with 120 verified fenced-yard listings using Day-1 VRBO/Booking/Hipcamp affiliate links + a $14 regional 'Off-Leash Cabin & Trail Field Guide PDF', track GSC impressions and outbound clicks.",
    biggest_risk:
      "BringFido dominates broad head terms, so traction requires hyper-specific sweaty-data filters (fully fenced yard, 2+ large dogs allowed, off-leash trails) that BringFido handles poorly.",
    monetization_outlook:
      "Game 1 — Traffic & Affiliates + Digital Guide Boost: High on Adjacent Affiliates (VRBO/Booking/Hipcamp 2%–6% on $600+ stays) & Display Ads ($20–$35 US travel/pet Mediavine RPM at 25k–50k sessions/mo) + Medium-High on $14–$19 regional road-trip PDF guides ($0.00 head-term CPC is normal here); Low on Lead-Gen.",
    estimated_monthly_ceiling: "$800–$2,500/mo",
    time_to_first_dollar: "45–120 days",
    tags: ["directory", "travel", "pets", "prosumer", "california", "affiliate", "ads", "guide"],
    regulated: false,
    liveUrgency: false,
    draft_brief: {
      target_customer:
        "Large-breed and multi-dog owners planning weekend cabin road trips who waste hours reading fine print only to discover 25-lb weight caps or $250 hidden pet fees.",
      core_problem_hypothesis:
        "Mainstream booking sites mark properties 'pet-friendly' without disclosing fenced-yard status, breed/weight bans, or multi-dog limits.",
      delivery_mechanism:
        "Curated programmatic state/region pillar-page travel directory verified across 6 sweaty-data pet attributes, paired with downloadable $14–$19 regional Dog-Friendly Road-Trip Field Guides.",
      monetization_model:
        "3-layer Game 1 stack: Day-1 VRBO/Booking/Hipcamp + pet gear affiliates, $14–$19 regional road-trip PDF field guides, and Journey/Mediavine display ads ($20–$35 RPM) as US traffic scales past 10k+ sessions/mo.",
    },
  },
];

export function getOfflineDiscoveryResult(params: {
  profile: FounderProfile;
  profileId: string;
  strategy: DiscoveryStrategyMode;
  focusPrompt: string;
  ideaCount: number;
  excludedTitles: string[];
}): {
  search_summary: string;
  ideas: DiscoveredConceptIdea[];
} {
  const prefs = params.profile.discovery_preferences;
  const avoidBlob = [
    prefs.retired_or_avoid_domains,
    prefs.day_job_off_limits,
    prefs.anti_portfolio,
  ]
    .join(" ")
    .toLowerCase();
  const preferBlob = [
    prefs.energized_domains,
    prefs.observed_pain_radar,
    params.focusPrompt,
  ]
    .join(" ")
    .toLowerCase();
  const excludedSet = new Set(
    params.excludedTitles.map((t) => t.toLowerCase().trim())
  );

  const scored = OFFLINE_DISCOVERY_BANK.filter((item) => {
    if (excludedSet.has(item.title.toLowerCase())) return false;
    if (prefs.compliance_tolerance === "avoid_regulated" && item.regulated) {
      return false;
    }
    if (prefs.urgency_tolerance === "async_only" && item.liveUrgency) {
      return false;
    }
    if (
      avoidBlob &&
      item.tags.some((t) => t.length >= 4 && avoidBlob.includes(t))
    ) {
      return false;
    }
    return true;
  }).map((item) => {
    let score = 0;
    if (prefs.preferred_product_shapes.includes(item.product_shape)) {
      score += 4;
    }
    if (
      params.strategy === "data_automation" &&
      (item.product_shape === "data_monitoring" ||
        item.product_shape === "platform_plugin")
    ) {
      score += 3;
    }
    if (
      params.strategy === "niche_directory" &&
      item.product_shape === "niche_directory"
    ) {
      score += 8;
    }
    if (
      prefs.geographic_scope === "california_edge" &&
      item.tags.includes("california")
    ) {
      score += 3;
    }
    for (const tag of item.tags) {
      if (tag.length >= 3 && preferBlob.includes(tag)) {
        score += 3;
      }
    }
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);

  const fallbackPool =
    scored.length > 0
      ? scored.map((s) => s.item)
      : OFFLINE_DISCOVERY_BANK.slice(0, params.ideaCount);

  const picked = fallbackPool.slice(0, Math.min(params.ideaCount, fallbackPool.length));

  const ideas: DiscoveredConceptIdea[] = picked.map((tpl, idx) => ({
    id: `offline-idea-${idx + 1}-${Date.now().toString(36)}`,
    title: tpl.title,
    one_liner: tpl.one_liner,
    business_archetype: tpl.business_archetype,
    product_shape: tpl.product_shape,
    single_wedge_focus: tpl.single_wedge_focus,
    why_it_fits_you: tpl.why_it_fits_you,
    inbound_distribution_hook: tpl.inbound_distribution_hook,
    first_14_day_test: tpl.first_14_day_test,
    biggest_risk: tpl.biggest_risk,
    monetization_outlook: tpl.monetization_outlook,
    estimated_monthly_ceiling: tpl.estimated_monthly_ceiling,
    time_to_first_dollar: tpl.time_to_first_dollar,
    draft_brief: {
      ...tpl.draft_brief,
      founder_background: params.profile.skills_summary,
      founder_profile_id: params.profileId,
    },
    grounding_notes: [
      "Offline Demo Fixture: enable live Gemini mode in Settings to run real-time web-grounded Concept Discovery.",
    ],
    saved_concept_id: null,
    saved_status: null,
    dismissed: false,
    dismiss_reason: null,
  }));

  return {
    search_summary: `Offline Demo Mode filtered ${ideas.length} single-wedge concept${
      ideas.length === 1 ? "" : "s"
    } matching your compliance, urgency, and product-shape preferences (strategy: ${
      params.strategy
    }). Switch off Offline Demo Mode in Settings for live web-grounded discovery.`,
    ideas,
  };
}

export function getOfflineModelAdaptationDraft(params: {
  title: string;
  businessArchetype: BusinessArchetype;
  brief: ConceptBrief | null;
  goals: ConceptGoals | null;
  founderIntent: string;
  triggerPillar?: number | null;
}): {
  suggested_title: string;
  suggested_archetype: BusinessArchetype;
  suggested_brief: ConceptBrief;
  suggested_goals: ConceptGoals;
  reason: string;
  rationale: string;
} {
  const intent = params.founderIntent.trim();
  const lower = intent.toLowerCase();
  const baseBrief: ConceptBrief = params.brief ?? {
    target_customer: "",
    core_problem_hypothesis: "",
    delivery_mechanism: "",
    monetization_model: "",
    founder_background: "",
  };

  const baseGoals: ConceptGoals = {
    ...(params.goals ?? {}),
    monetization_flexibility: "open_to_evidence",
  };

  if (/\b(ads?|display|rpm|traffic|affiliate|mediavine)\b/.test(lower)) {
    return {
      suggested_title: params.title,
      suggested_archetype: "marketplace_directory",
      suggested_brief: {
        ...baseBrief,
        delivery_mechanism:
          "Free-to-user searchable hub and curated reference pages optimized for organic search and high-intent browsing.",
        monetization_model:
          "Display ads (Journey by Mediavine / Raptive RPMs) stacked with adjacent affiliate partnerships, keeping core content free to maximize traffic.",
      },
      suggested_goals: {
        ...baseGoals,
        payback_horizon: "compounding_seo",
        target_billing_models: ["ads_affiliate_listings"],
        sales_willingness_overrides: {
          ...(baseGoals.sales_willingness_overrides ?? {}),
          passive_affiliate_ads: true,
        },
        custom_goal_statement:
          "Build compounding organic traffic monetized passively via display ads and adjacent affiliates.",
      },
      reason:
        intent ||
        "Evidence favors an ad + affiliate traffic play over direct product checkout.",
      rationale:
        "Offline Demo Draft: Shifted archetype to Marketplace / Niche Directory, enabled Passive Affiliate & Display Ads, and adjusted Payback Horizon to Compounding Organic (6–12+ months).",
    };
  }

  if (/\b(guide|pdf|workbook|cheat\s*sheet|toolkit|one[- ]time)\b/.test(lower)) {
    return {
      suggested_title: params.title,
      suggested_archetype:
        params.businessArchetype === "marketplace_directory"
          ? "marketplace_directory"
          : "info_community",
      suggested_brief: {
        ...baseBrief,
        monetization_model:
          "One-time $19–$39 insider digital guide / practical toolkit sold via self-serve checkout to high-intent visitors.",
      },
      suggested_goals: {
        ...baseGoals,
        payback_horizon: "fast_cash",
        target_billing_models: ["one_time_purchase"],
        sales_willingness_overrides: {
          ...(baseGoals.sales_willingness_overrides ?? {}),
          inbound_self_serve: true,
        },
      },
      reason:
        intent || "Shifted monetization to a fast-cash digital guide / toolkit.",
      rationale:
        "Offline Demo Draft: Configured one-time purchase billing and fast-cash payback horizon for a low-friction digital guide.",
    };
  }

  if (/\b(saas|subscription|recurring|monthly)\b/.test(lower)) {
    return {
      suggested_title: params.title,
      suggested_archetype: "ai_saas",
      suggested_brief: {
        ...baseBrief,
        monetization_model:
          "Self-serve recurring SaaS subscription ($29–$99/mo) solving a repeating workflow problem.",
      },
      suggested_goals: {
        ...baseGoals,
        payback_horizon: "balanced",
        target_billing_models: ["recurring_subscription"],
        sales_willingness_overrides: {
          ...(baseGoals.sales_willingness_overrides ?? {}),
          inbound_self_serve: true,
        },
      },
      reason: intent || "Shifted monetization to recurring SaaS subscription.",
      rationale:
        "Offline Demo Draft: Shifted archetype to AI / Software Product (SaaS) with recurring subscription billing.",
    };
  }

  return {
    suggested_title: params.title,
    suggested_archetype: params.businessArchetype,
    suggested_brief: {
      ...baseBrief,
      monetization_model: intent || baseBrief.monetization_model,
    },
    suggested_goals: baseGoals,
    reason: intent || "Refined business model and concept goals.",
    rationale:
      "Offline Demo Draft: Applied your shift intent to Monetization Model while keeping monetization stance Open to Evidence.",
  };
}
