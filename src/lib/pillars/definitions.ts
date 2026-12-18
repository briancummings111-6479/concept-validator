import type { BusinessArchetype } from "@/lib/types";

export const MAX_ARCTIC_SHIFT_SUBREDDITS = 3;
export const MAX_ARCTIC_SHIFT_QUERIES = 3;

export interface PillarDefinition {
  number: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  title: string;
  shortTitle: string;
  subtitle: string;
  usesExternalResearch: boolean;
  usesArcticShift: boolean;
  usesDataForSeo: boolean;
  usesGeminiGrounding: boolean;
  usesRedditGroundingFallback?: boolean;
  defaultWeight: number;
  founderPromptPlaceholder: string;
}

export const PILLAR_TITLES: Record<number, string> = {
  0: "Concept Intake & Framing",
  1: "Founder-Market Fit",
  2: "Market Timing (Why Now?)",
  3: "Real Customer Pain (Forum Research & Core Needs)",
  4: "Competition & Standout Advantage",
  5: "Financial Viability & Build Approach",
  6: "Customer Growth, Retention & Platform Risk",
  7: "Failure Audit, Scorecard & Final Call",
};

export const PILLAR_DEFINITIONS: PillarDefinition[] = [
  {
    number: 1,
    title: "Founder-Market Fit",
    shortTitle: "Founder Fit",
    subtitle:
      "Unfair advantages, skill gaps, sales-willingness fit, and single-focus scope check.",
    usesExternalResearch: false,
    usesArcticShift: false,
    usesDataForSeo: false,
    usesGeminiGrounding: false,
    defaultWeight: 15,
    founderPromptPlaceholder:
      "Optional: Add private relationships, insider experience, or constraints specific to this concept...",
  },
  {
    number: 2,
    title: "Market Timing (Why Now?)",
    shortTitle: "Market Timing",
    subtitle:
      "Why now? Market shifts or bottlenecks, recent tech breakthroughs, and messy workflows you can simplify.",
    usesExternalResearch: true,
    usesArcticShift: false,
    usesDataForSeo: true,
    usesGeminiGrounding: true,
    defaultWeight: 10,
    founderPromptPlaceholder:
      "Optional: What recent regulation, AI breakthrough, or industry bottleneck makes you think this window is open right now?",
  },
  {
    number: 3,
    title: "Real Customer Pain (Forum Research & Core Needs)",
    shortTitle: "Customer Pain",
    subtitle:
      "Unprompted Reddit complaints, emotional drivers, pricing pushback, DIY workarounds, and core customer needs.",
    usesExternalResearch: true,
    usesArcticShift: true,
    usesDataForSeo: false,
    usesGeminiGrounding: false,
    usesRedditGroundingFallback: true,
    defaultWeight: 25,
    founderPromptPlaceholder:
      "Optional: Share what real buyers have already told you in conversations, or specific workarounds you've seen...",
  },
  {
    number: 4,
    title: "Competition & Standout Advantage",
    shortTitle: "Standout Edge",
    subtitle:
      "Customer search terms, Google & AI results, competitor strength, 1–2 star complaints, over-/under-served diagnosis, and your standout advantage.",
    usesExternalResearch: true,
    usesArcticShift: false,
    usesDataForSeo: true,
    usesGeminiGrounding: true,
    defaultWeight: 15,
    founderPromptPlaceholder:
      "Optional: Share exact phrases buyers type into Google, competitors you expect to face, or why buyers complain about them...",
  },
  {
    number: 5,
    title: "Financial Viability & Build Approach",
    shortTitle: "Financials & Build",
    subtitle:
      "Price anchors, monetization likelihood (ads, affiliates, lead-gen, or direct checkout), cost of doing nothing, and a lean Build-vs-Plug-In approach.",
    usesExternalResearch: true,
    usesArcticShift: false,
    usesDataForSeo: true,
    usesGeminiGrounding: true,
    defaultWeight: 20,
    founderPromptPlaceholder:
      "Optional: Share target pricing, off-menu competitor quotes you know, or APIs/partners you plan to plug into...",
  },
  {
    number: 6,
    title: "Customer Growth, Retention & Platform Risk",
    shortTitle: "Growth & Risk",
    subtitle:
      "Low-CAC (Customer Acquisition Cost) channels, why customers stay, and third-party API or platform dependency risks.",
    usesExternalResearch: true,
    usesArcticShift: false,
    usesDataForSeo: true,
    usesGeminiGrounding: true,
    defaultWeight: 15,
    founderPromptPlaceholder:
      "Optional: Share how you plan to reach buyers (partners, search, warm network) and any platform risks on your radar...",
  },
  {
    number: 7,
    title: "Failure Audit, Scorecard & Final Call",
    shortTitle: "Audit & Verdict",
    subtitle:
      "18-month 'How Could This Fail?' audit testing your assumptions and overrides, weighted scorecard, and a 14-day real-world test plan.",
    usesExternalResearch: false,
    usesArcticShift: false,
    usesDataForSeo: false,
    usesGeminiGrounding: false,
    defaultWeight: 0,
    founderPromptPlaceholder:
      "Optional: Note your biggest lingering doubt or the specific risk you most want the Failure Risk Audit to attack...",
  },
];

export function getPillarDefinition(pillarNumber: number): PillarDefinition {
  const found = PILLAR_DEFINITIONS.find((p) => p.number === pillarNumber);
  if (!found) {
    throw new Error(`Invalid pillar number: ${pillarNumber}`);
  }
  return found;
}

export const ARCHETYPE_LABELS: Record<BusinessArchetype, string> = {
  b2b_ops_mso: "B2B Operations / Compliance-Heavy / Managed Service",
  ai_saas: "AI / Software Product (SaaS)",
  service_agency: "Service / Productized Agency",
  marketplace_directory: "Marketplace / Niche Directory",
  info_community: "Info Product / Course / Community",
  other: "General / Hybrid Business",
};

export const ADAPTIVE_PILLAR5_GUIDANCE: Record<BusinessArchetype, string> = {
  b2b_ops_mso:
    "Evaluate using a Managed Services Organization (MSO) / plug-in approach: show how to connect to systems clinics or businesses already use (Electronic Health Records, accounting tools, Stripe, Twilio) rather than building regulated back-office infrastructure from scratch.",
  ai_saas:
    "Evaluate Build vs. Plug-In around lightweight workflow tools built on top of existing AI models, managed sign-in/billing tools, and unique customer data—rather than training custom models or rebuilding standard software plumbing.",
  service_agency:
    "Evaluate efficiency using repeatable checklists, AI-assisted delivery, ready-made software tools, and vetted contractor capacity to protect profit margins without heavy full-time payroll.",
  marketplace_directory:
    "Evaluate automated data collection, AI enrichment, self-serve Stripe checkouts, and realistic monetization likelihood across all four directory levers: (1) Display Ads (conditional 10k+ US search cluster floor when ads carry the business, Journey by Mediavine ~10k sessions vs. Mediavine/Raptive 50k+, plus sensitive-topic/YMYL ad limits), (2) Adjacent Affiliates (what visitors buy around a free listing even when head-term CPC is $0.00), (3) Digital Guides & Insider Cheat Sheets ($9–$39 pre-visit PDFs or insider data packs monetizing even sub-10k high-intent niches at 1.5%–3% conversion), and (4) Lead Generation / Featured Listings (Game 2 local provider willingness to pay). Note when deep multi-keyword SEO benchmarking should be cross-checked in Directory Scout.",
  info_community:
    "Evaluate existing course, payment, and community tools (Google Classroom, Circle, Stripe) plus content reuse rather than custom platform development.",
  other:
    "Evaluate a Build vs. Plug-In approach: identify which heavy technical or operational layers can be handled by existing APIs, partners, or ready-made tools so your time and money stay focused on your standout advantage.",
};
