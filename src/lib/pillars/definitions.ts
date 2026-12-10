import type { BusinessArchetype } from "@/lib/types";

export interface PillarDefinition {
  number: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  title: string;
  shortTitle: string;
  subtitle: string;
  usesExternalResearch: boolean;
  usesArcticShift: boolean;
  usesDataForSeo: boolean;
  usesGeminiGrounding: boolean;
  defaultWeight: number;
  founderPromptPlaceholder: string;
}

export const PILLAR_TITLES: Record<number, string> = {
  0: "Concept Intake & Framing",
  1: "Founder-Market Fit",
  2: "Market Timing (The 3 Lenses)",
  3: "Deep Customer Truth (Netnography & JTBD)",
  4: "Competitive Landscape & 10X Wedge",
  5: "Economic Viability & Adaptive Leverage",
  6: "Distribution, Retention & Platform Risk",
  7: "Pre-Mortem, Scorecard & Verdict",
};

export const PILLAR_DEFINITIONS: PillarDefinition[] = [
  {
    number: 1,
    title: "Founder-Market Fit",
    shortTitle: "Founder Fit",
    subtitle:
      "Unfair advantages, operational gaps, sales-willingness alignment, and wedge-split scope check.",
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
    title: "Market Timing (The 3 Lenses)",
    shortTitle: "Market Timing",
    subtitle:
      "Why now? Asymmetric shifts, 12–24 month capability unlocks, and compliance/workflow complexity absorption.",
    usesExternalResearch: true,
    usesArcticShift: false,
    usesDataForSeo: true,
    usesGeminiGrounding: true,
    defaultWeight: 10,
    founderPromptPlaceholder:
      "Optional: What recent regulation, AI shift, or industry bottleneck makes you think this window is open right now?",
  },
  {
    number: 3,
    title: "Deep Customer Truth (Netnography & JTBD)",
    shortTitle: "Customer Truth",
    subtitle:
      "Unprompted Reddit complaints, emotional drivers, pricing resistance, DIY workarounds, and Jobs-to-be-Done.",
    usesExternalResearch: true,
    usesArcticShift: true,
    usesDataForSeo: false,
    usesGeminiGrounding: false,
    defaultWeight: 25,
    founderPromptPlaceholder:
      "Optional: Share what real buyers have already told you in conversations, or specific workarounds you've seen...",
  },
  {
    number: 4,
    title: "Competitive Landscape & 10X Wedge",
    shortTitle: "10X Wedge",
    subtitle:
      "Incumbent authority on Page 1, verbatim 1–2 star reviews, white space, and a 10x faster/cheaper/easier axis.",
    usesExternalResearch: true,
    usesArcticShift: false,
    usesDataForSeo: true,
    usesGeminiGrounding: true,
    defaultWeight: 15,
    founderPromptPlaceholder:
      "Optional: Name specific incumbents you expect to displace and why buyers complain about them...",
  },
  {
    number: 5,
    title: "Economic Viability & Adaptive Leverage",
    shortTitle: "Economics & Leverage",
    subtitle:
      "Price anchors, budget ownership, Cost of Inaction, and lean Build-vs-Integrate / MSO architecture.",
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
    title: "Distribution, Retention & Platform Risk",
    shortTitle: "GTM & Risk",
    subtitle:
      "Low-CAC acquisition channels, retention habit loops, and third-party API/platform dependency cliffs.",
    usesExternalResearch: true,
    usesArcticShift: false,
    usesDataForSeo: true,
    usesGeminiGrounding: true,
    defaultWeight: 15,
    founderPromptPlaceholder:
      "Optional: Share your preferred distribution wedge (partners, SEO, warm network) and any platform risks on your radar...",
  },
  {
    number: 7,
    title: "Pre-Mortem, Scorecard & Verdict",
    shortTitle: "Pre-Mortem & Verdict",
    subtitle:
      "Adversarial 18-month failure audit targeting assumptions & overrides, weighted scorecard, and 14-day smoke test.",
    usesExternalResearch: false,
    usesArcticShift: false,
    usesDataForSeo: false,
    usesGeminiGrounding: false,
    defaultWeight: 0,
    founderPromptPlaceholder:
      "Optional: Note your biggest lingering doubt or the specific risk you most want the Pre-Mortem to attack...",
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
  b2b_ops_mso: "B2B Ops / Regulated / MSO Wrapper",
  ai_saas: "AI / SaaS Product",
  service_agency: "Service / Productized Agency",
  marketplace_directory: "Marketplace / Niche Directory",
  info_community: "Info Product / Course / Community",
  other: "General / Hybrid Venture",
};

export const ADAPTIVE_PILLAR5_GUIDANCE: Record<BusinessArchetype, string> = {
  b2b_ops_mso:
    "Evaluate via an MSO (Management Services Organization) / API-first architecture: show how to plug into existing systems of record (EHR, ERP, QuickBooks, Stripe, Twilio) rather than building regulated backend infrastructure from scratch.",
  ai_saas:
    "Evaluate build-vs-integrate around thin vertical workflow orchestration over frontier LLM APIs, managed auth/billing rails, and proprietary workflow/data context rather than training custom models or rebuilding commodity CRUD.",
  service_agency:
    "Evaluate operational leverage via repeatable SOPs, AI-assisted delivery, white-label software tools, and vetted contractor/partner capacity to protect gross margin without heavy fixed payroll.",
  marketplace_directory:
    "Evaluate programmatic data ingestion, AI enrichment pipelines, automated self-serve claim checkouts (Stripe), and day-1 affiliate/display rails. Note when deep SEO directory benchmarking should be cross-checked in Directory Scout.",
  info_community:
    "Evaluate existing LMS, payment, and community rails (Google Classroom, Circle, Stripe) plus content repurposing leverage rather than custom platform development.",
  other:
    "Evaluate build-vs-integrate leverage: identify which heavy operational or technical layers can be absorbed via existing APIs, partners, white-label tools, or MSO-style orchestration so capital stays focused on the 10X wedge.",
};
