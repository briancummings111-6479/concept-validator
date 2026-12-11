import type {
  BusinessArchetype,
  ConceptBrief,
  DataGapItem,
  EvidenceItem,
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
  forumResultCount: number;
  highAuthorityCount: number;
  nicheSiteCount: number;
  uniqueOrganicDomains: number;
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
        forumResultCount: 2,
        highAuthorityCount: 3,
        nicheSiteCount: 0,
        uniqueOrganicDomains: 4,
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
        forumResultCount: 1,
        highAuthorityCount: 2,
        nicheSiteCount: 1,
        uniqueOrganicDomains: 4,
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
      forumResultCount: 0,
      highAuthorityCount: 2,
      nicheSiteCount: 1,
      uniqueOrganicDomains: 4,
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
