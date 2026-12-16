import type {
  ConceptBrief,
  DirectoryBuilderChannel,
  DirectoryBuilderPlayMode,
  EvidenceItem,
  PillarQueryPlan,
} from "@/lib/types";

export interface DirectoryPlaysRelatedKeyword {
  phrase: string;
  volume: number;
}

export interface DirectoryPlaysSerpResult {
  domain: string;
  title: string;
  type: string;
  dr: number | null;
}

export interface DirectoryPlaysMoneyProofItem {
  siteDomain: string;
  isSimilarSite: boolean;
  method: string;
  what: string;
  price: string;
  url?: string;
  quote?: string;
  src?: string;
}

export interface DirectoryPlaysPlay {
  id?: string;
  title: string;
  kind: string;
  confidence: string;
  mainSearch: string;
  monthlySearches: number | null;
  relatedKeywords: DirectoryPlaysRelatedKeyword[];
  proofSite: string;
  proofSiteVisits: number | null;
  proofSiteDr: number | null;
  proofSiteAgeMonths: number | null;
  proofSitePos?: number | null;
  proofSiteCovers?: string;
  lowestDrOnPageOne: number | null;
  grewFast: boolean;
  proofMethods: string[];
  proofMakesMoney: boolean;
  proofCharges: boolean;
  proofShowsPrices: boolean;
  similarSiteCharges: boolean;
  moneyProofDetails: string;
  moneyProofItems?: DirectoryPlaysMoneyProofItem[];
  ourPlanMethods: string[];
  saved?: boolean;
  link?: string;
  sourceFormat: "csv" | "agent_list_json" | "full_play_json";
  // Rich fields from GET /api/agent/play/{id}
  pitch?: string;
  why?: string;
  who?: string;
  gap?: string;
  angle?: string;
  catchText?: string;
  riskText?: string;
  moat?: string;
  moatWhy?: string;
  strongCompetitors?: string;
  dataSources?: string;
  firstSteps?: string;
  listingFields?: string[];
  urlPattern?: string;
  searchUx?: string;
  pageTemplates?: Array<{
    type: string;
    url: string;
    what: string;
    seo: string;
  }>;
  buildSteps?: string[];
  altSites?: Array<{
    domain: string;
    traffic: number | null;
    dr: number | null;
    covers?: string;
  }>;
  serpResults?: DirectoryPlaysSerpResult[];
  mproofChecked?: string;
  affiliateHints?: string[];
}

export interface ParsedDirectoryPlaysResult {
  format: "csv" | "agent_list_json" | "full_play_json";
  plays: DirectoryPlaysPlay[];
}

export interface DirectoryPlaysRecommendation {
  monetizationPlay: DirectoryBuilderPlayMode;
  enabledChannels: Record<DirectoryBuilderChannel, boolean>;
  sensitiveTopicNoAds: boolean;
  hasListedWebsitesForBadges: boolean;
  guidePriceUsd: number;
  featuredListingFeeUsd: number;
  rationale: string;
}

export interface DirectoryPlaysConceptDraft {
  title: string;
  businessArchetype: "marketplace_directory";
  rawIntakeText: string;
  brief: ConceptBrief;
  founderOverrideText: string;
  recommendation: DirectoryPlaysRecommendation;
  pillarSeeds: {
    3: { founderContextInput: string };
    4: {
      founderContextInput: string;
      proposedQueries: PillarQueryPlan;
      evidence: EvidenceItem[];
    };
    5: {
      founderContextInput: string;
      evidence: EvidenceItem[];
    };
    6: { founderContextInput: string };
  };
}

const YMYL_SENSITIVE_PATTERN =
  /\b(glp-?1|semaglutide|tirzepatide|weight\s+loss\s+clinic|telehealth|urgent\s+care|medical|clinic|clinics|prescriber|compounded|cremation|euthanasia|hospice|baby\s+loss|bereavement|grief|support\s+group|addiction|rehab|detox|therapy|therapist|counseling|mental\s+health|abortion|fertility|ivf)\b/i;

const UNMANNED_OR_PUBLIC_PATTERN =
  /\b(state\s+park|national\s+park|hot\s+spring|boat\s+ramp|free\s+air|air\s+pump|food\s+bank|food\s+pantry|traffic\s+camera|county|verb|conjugation|checklist|serial\s+number|auction|case\s+status|trail|beach|campground|public\s+sauna|ferry\s+schedule|rockhounding|donation\s+bin|sale\s+days)\b/i;

const SKIP_BASE_FIELDS =
  /^(store\s*name|clinic(\s*or\s*provider)?\s*name|provider\s*name|business\s*name|name|title|address|location|phone|website|url|photos?|images?|description)$/i;

function asString(val: unknown): string {
  if (typeof val === "string") return val.trim();
  if (typeof val === "number" && Number.isFinite(val)) return String(val);
  return "";
}

function asNumberOrNull(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const cleaned = val.replace(/,/g, "").trim();
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function asBool(val: unknown): boolean {
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  if (typeof val === "string") {
    const lower = val.trim().toLowerCase();
    return lower === "yes" || lower === "true" || lower === "1";
  }
  return false;
}

function splitSemicolonOrList(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map(asString).filter(Boolean);
  }
  const str = asString(val);
  if (!str) return [];
  return str
    .split(/[;|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Extracts a bare `dp_...` API token whether the user pastes the raw key
 * or the full "Fetch https://directoryplays.com/a/dp_.../SKILL.md ..." prompt.
 */
export function extractDirectoryPlaysApiKey(rawInput: string): string | null {
  const trimmed = String(rawInput ?? "").trim();
  if (!trimmed) return null;

  const urlOrInlineMatch = trimmed.match(/\b(dp_[A-Za-z0-9_-]{8,128})\b/);
  if (urlOrInlineMatch) {
    return urlOrInlineMatch[1];
  }

  // Fallback for non-dp_ tokens if DirectoryPlays ever changes key prefix
  if (/^[A-Za-z0-9_-]{16,128}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function maskDirectoryPlaysApiKey(key: string): string {
  const clean = key.trim();
  if (clean.length <= 8) return "dp_••••";
  const prefix = clean.startsWith("dp_") ? "dp_" : clean.slice(0, 3);
  const suffix = clean.slice(-4);
  return `${prefix}••••${suffix}`;
}

export function extractDirectoryPlaysSlug(
  input: string | undefined | null
): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const hashMatch = trimmed.match(/#play-([a-z0-9-]+)/i);
  if (hashMatch) return hashMatch[1].toLowerCase();

  const apiMatch = trimmed.match(/\/api\/agent\/play\/([a-z0-9-]+)/i);
  if (apiMatch) return apiMatch[1].toLowerCase();

  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return null;
}

export function normalizePlayTitle(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * RFC 4180 CSV parser supporting CRLF/LF, BOM, quoted fields, commas, and escaped quotes.
 */
export function parseCsvRows(rawCsv: string): string[][] {
  const text = rawCsv.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

export function isDirectoryPlaysCsv(rawText: string): boolean {
  const trimmed = rawText.replace(/^\uFEFF/, "").trim();
  if (!trimmed || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return false;
  }
  const firstBreak = trimmed.search(/\r?\n/);
  const headerLine = (
    firstBreak === -1 ? trimmed : trimmed.slice(0, firstBreak)
  ).toLowerCase();
  const hasTitle = headerLine.includes("title");
  const hasDpColumns =
    headerLine.includes("main search") ||
    headerLine.includes("proof site") ||
    headerLine.includes("how the proof site makes money") ||
    headerLine.includes("how you could earn");
  return hasTitle && hasDpColumns;
}

export function parseDirectoryPlaysCsv(rawCsv: string): DirectoryPlaysPlay[] {
  const rows = parseCsvRows(rawCsv);
  if (rows.length < 2) {
    throw new Error(
      "DirectoryPlays CSV has a header row but no play rows to import."
    );
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const colIdx = new Map<string, number>();
  headers.forEach((h, idx) => {
    if (!colIdx.has(h)) colIdx.set(h, idx);
  });

  const get = (row: string[], ...candidates: string[]): string => {
    for (const name of candidates) {
      const idx = colIdx.get(name.toLowerCase());
      if (idx !== undefined && row[idx] !== undefined) {
        return row[idx].trim();
      }
    }
    return "";
  };

  const plays: DirectoryPlaysPlay[] = [];
  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    const title = get(row, "title");
    if (!title) continue;

    const mainSearch = get(row, "main search");
    const link = get(row, "link") || undefined;
    const proofMethods = splitSemicolonOrList(
      get(row, "how the proof site makes money")
    );
    const ourPlanMethods = splitSemicolonOrList(
      get(row, "how you could earn (our plan)")
    );

    plays.push({
      id: extractDirectoryPlaysSlug(link) ?? undefined,
      title,
      kind: get(row, "kind").toLowerCase() || "local",
      confidence: get(row, "confidence") || "Proven",
      mainSearch: mainSearch || title,
      monthlySearches: asNumberOrNull(get(row, "monthly searches")),
      relatedKeywords: [],
      proofSite: get(row, "proof site"),
      proofSiteVisits: asNumberOrNull(get(row, "proof site visits a month")),
      proofSiteDr: asNumberOrNull(get(row, "proof site dr")),
      proofSiteAgeMonths: asNumberOrNull(get(row, "proof site age (months)")),
      lowestDrOnPageOne: asNumberOrNull(get(row, "lowest dr on page one")),
      grewFast: asBool(get(row, "grew fast")),
      proofMethods,
      proofMakesMoney: asBool(get(row, "proof site makes money")),
      proofCharges: asBool(get(row, "proof site charges for something")),
      proofShowsPrices: asBool(get(row, "proof site shows its prices")),
      similarSiteCharges: asBool(get(row, "a similar site charges")),
      moneyProofDetails: get(row, "money proof details (price and what for)"),
      ourPlanMethods,
      saved: asBool(get(row, "saved")),
      link,
      sourceFormat: "csv",
    });
  }

  if (plays.length === 0) {
    throw new Error("No valid play rows found in the DirectoryPlays CSV.");
  }
  return plays;
}

function isAgentListItem(obj: unknown): boolean {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  const rec = obj as Record<string, unknown>;
  return (
    typeof rec.title === "string" &&
    (typeof rec.main_search === "string" ||
      typeof rec.proof_site === "string" ||
      typeof rec.monthly_searches === "number" ||
      typeof rec.lowest_dr_on_page_one === "number")
  );
}

function isFullPlayObject(obj: unknown): boolean {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  const rec = obj as Record<string, unknown>;
  return (
    typeof rec.t === "string" &&
    (typeof rec.kw === "string" ||
      (typeof rec.rm === "object" && rec.rm !== null) ||
      typeof rec.v === "number")
  );
}

export function parseAgentListItem(
  rec: Record<string, unknown>
): DirectoryPlaysPlay {
  const link = asString(rec.page) || asString(rec.detail) || undefined;
  const id =
    asString(rec.id) || extractDirectoryPlaysSlug(link) || undefined;
  const proofText = asString(rec.money_proof_text);
  const proofMethods = splitSemicolonOrList(rec.money_proof);

  return {
    id,
    title: asString(rec.title),
    kind: asString(rec.kind).toLowerCase() || "local",
    confidence: asString(rec.confidence) || "Proven",
    mainSearch: asString(rec.main_search) || asString(rec.title),
    monthlySearches: asNumberOrNull(rec.monthly_searches),
    relatedKeywords: [],
    proofSite: asString(rec.proof_site),
    proofSiteVisits: asNumberOrNull(rec.proof_site_monthly_visits),
    proofSiteDr: asNumberOrNull(rec.proof_site_dr),
    proofSiteAgeMonths: asNumberOrNull(rec.proof_site_age_months),
    lowestDrOnPageOne: asNumberOrNull(rec.lowest_dr_on_page_one),
    grewFast: asBool(rec.grew_fast),
    proofMethods,
    proofMakesMoney: proofMethods.length > 0 || Boolean(proofText),
    proofCharges:
      /featured|lead|paid|digital|job|subscription|listing_fee|product|service|ad_slot/i.test(
        proofMethods.join(" ")
      ) || /[$€£]\d/.test(proofText),
    proofShowsPrices: /[$€£]\d/.test(proofText),
    similarSiteCharges: /similar site/i.test(proofText),
    moneyProofDetails: proofText,
    ourPlanMethods: splitSemicolonOrList(rec.money),
    link,
    sourceFormat: "agent_list_json",
  };
}

function parseRelatedKeywords(raw: unknown): DirectoryPlaysRelatedKeyword[] {
  if (!Array.isArray(raw)) return [];
  const results: DirectoryPlaysRelatedKeyword[] = [];
  for (const item of raw) {
    if (Array.isArray(item) && item.length >= 2) {
      const phrase = asString(item[0]);
      const volume = asNumberOrNull(item[1]) ?? 0;
      if (phrase) results.push({ phrase, volume });
    } else if (item && typeof item === "object") {
      const rec = item as Record<string, unknown>;
      const phrase = asString(rec.phrase ?? rec.keyword ?? rec.kw);
      const volume = asNumberOrNull(rec.volume ?? rec.v) ?? 0;
      if (phrase) results.push({ phrase, volume });
    }
  }
  return results;
}

function parseSerpRows(raw: unknown): DirectoryPlaysSerpResult[] {
  if (!raw || typeof raw !== "object") return [];
  const rec = raw as Record<string, unknown>;
  const rows = Array.isArray(rec.r) ? rec.r : Array.isArray(raw) ? raw : [];
  const parsed: DirectoryPlaysSerpResult[] = [];
  for (const row of rows) {
    if (Array.isArray(row) && row.length >= 4) {
      parsed.push({
        domain: asString(row[0]),
        title: asString(row[1]),
        type: asString(row[2]),
        dr: asNumberOrNull(row[3]),
      });
    }
  }
  return parsed;
}

function parseMproof(
  mproof: unknown,
  fallbackProofDomain: string
): {
  checked: string;
  methods: string[];
  details: string;
  items: DirectoryPlaysMoneyProofItem[];
  charges: boolean;
  showsPrices: boolean;
  similarCharges: boolean;
  affiliates: string[];
} {
  if (!mproof || typeof mproof !== "object") {
    return {
      checked: "",
      methods: [],
      details: "",
      items: [],
      charges: false,
      showsPrices: false,
      similarCharges: false,
      affiliates: [],
    };
  }
  const mp = mproof as Record<string, unknown>;
  const checked = asString(mp.checked);
  const methodsSet = new Set<string>();
  const affiliatesSet = new Set<string>();
  const primaryBlocks: string[] = [];
  const similarBlocks: string[] = [];
  const structuredItems: DirectoryPlaysMoneyProofItem[] = [];
  let charges = false;
  let showsPrices = false;
  let similarCharges = false;

  const extractSite = (siteObj: unknown, isSimilar: boolean) => {
    if (!siteObj || typeof siteObj !== "object") return;
    const s = siteObj as Record<string, unknown>;
    const domain =
      asString(s.d) || (isSimilar ? "Similar site" : fallbackProofDomain);
    const items = Array.isArray(s.items) ? s.items : [];
    const itemStrings: string[] = [];

    for (const rawItem of items) {
      if (!rawItem || typeof rawItem !== "object") continue;
      const it = rawItem as Record<string, unknown>;
      const method = asString(it.method);
      const what = asString(it.what);
      const price = asString(it.price);
      const url = asString(it.url) || undefined;
      const quote = asString(it.quote) || undefined;
      const src = asString(it.src) || undefined;

      if (method) methodsSet.add(method);
      if (/affiliate/i.test(method) && what) {
        affiliatesSet.add(what);
      }
      if (
        /featured|lead|paid|digital|job|ad\s*slot|service|sponsor|subscription|product/i.test(
          method
        )
      ) {
        charges = true;
        if (isSimilar) similarCharges = true;
      }
      if (price && /\d/.test(price)) {
        showsPrices = true;
      }

      structuredItems.push({
        siteDomain: domain,
        isSimilarSite: isSimilar,
        method,
        what,
        price,
        url,
        quote,
        src,
      });

      const desc = [method, what, price ? `(${price})` : ""]
        .filter(Boolean)
        .join(": ");
      if (desc) itemStrings.push(desc);
    }

    const summary = asString(s.summary);
    const text =
      itemStrings.length > 0
        ? `${domain}: ${itemStrings.join("; ")}`
        : summary
          ? `${domain}: ${summary}`
          : "";
    if (text) {
      if (isSimilar) similarBlocks.push(text);
      else primaryBlocks.push(text);
    }
  };

  extractSite(mp.rm, false);
  if (Array.isArray(mp.more)) {
    for (const sim of mp.more) {
      extractSite(sim, true);
    }
  }

  const combined =
    primaryBlocks.length > 0 && similarBlocks.length > 0
      ? `${primaryBlocks.join(" | ")} || Similar sites: ${similarBlocks.join(" | ")}`
      : [...primaryBlocks, ...similarBlocks].join(" | ");

  return {
    checked,
    methods: Array.from(methodsSet),
    details: combined,
    items: structuredItems,
    charges,
    showsPrices,
    similarCharges,
    affiliates: Array.from(affiliatesSet),
  };
}

export function parseFullPlayObject(
  rec: Record<string, unknown>,
  pageUrl?: string
): DirectoryPlaysPlay {
  const rm =
    rec.rm && typeof rec.rm === "object"
      ? (rec.rm as Record<string, unknown>)
      : {};
  const proofSite = asString(rm.d);
  const proofSiteVisits = asNumberOrNull(rm.tr ?? rm.traffic);
  const proofSiteDr = asNumberOrNull(rm.dr);
  const proofSiteAgeMonths = asNumberOrNull(rm.age);
  const proofSitePos = asNumberOrNull(rm.pos);
  const proofSiteCovers = asString(rm.covers) || undefined;

  const serp1 = parseSerpRows(rec.s1);
  const serp2 = parseSerpRows(rec.s2);
  const allSerps = [...serp1, ...serp2];
  const drValues = allSerps
    .map((s) => s.dr)
    .filter((d): d is number => d !== null);
  const lowestDrOnPageOne =
    drValues.length > 0 ? Math.min(...drValues) : proofSiteDr;

  const mp = parseMproof(rec.mproof, proofSite);
  const altSites = Array.isArray(rec.alts)
    ? rec.alts
        .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === "object"))
        .map((a) => ({
          domain: asString(a.d),
          traffic: asNumberOrNull(a.traffic ?? a.tr),
          dr: asNumberOrNull(a.dr),
          covers: asString(a.covers) || undefined,
        }))
        .filter((a) => Boolean(a.domain))
    : [];

  const shape =
    rec.shape && typeof rec.shape === "object"
      ? (rec.shape as Record<string, unknown>)
      : {};
  const pageTemplates = Array.isArray(shape.pages)
    ? shape.pages
        .map((p) => {
          if (Array.isArray(p) && p.length >= 2) {
            return {
              type: asString(p[0]),
              url: asString(p[1]),
              what: asString(p[2]),
              seo: asString(p[3]),
            };
          }
          if (p && typeof p === "object") {
            const obj = p as Record<string, unknown>;
            return {
              type: asString(obj.type),
              url: asString(obj.url),
              what: asString(obj.what),
              seo: asString(obj.seo),
            };
          }
          return null;
        })
        .filter(
          (p): p is { type: string; url: string; what: string; seo: string } =>
            Boolean(p && (p.url || p.type))
        )
    : [];

  const listingFields = Array.isArray(rec.list)
    ? rec.list.map(asString).filter(Boolean)
    : typeof rec.list === "string"
      ? rec.list
          .split(/[,;\n]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const buildSteps = Array.isArray(shape.steps)
    ? shape.steps.map(asString).filter(Boolean)
    : [];

  const link = pageUrl || asString(rec.page) || undefined;
  const id =
    asString(rec.id) || extractDirectoryPlaysSlug(link) || undefined;

  const grewFast =
    proofSiteAgeMonths !== null &&
    proofSiteVisits !== null &&
    proofSiteAgeMonths <= 18 &&
    proofSiteVisits >= 2000;

  return {
    id,
    title: asString(rec.t),
    kind: asString(rec.seg).toLowerCase() || "local",
    confidence: asString(rec.lab) || "Proven",
    mainSearch: asString(rec.kw) || asString(rec.t),
    monthlySearches: asNumberOrNull(rec.v),
    relatedKeywords: parseRelatedKeywords(rec.kws),
    proofSite,
    proofSiteVisits,
    proofSiteDr,
    proofSiteAgeMonths,
    proofSitePos,
    proofSiteCovers,
    lowestDrOnPageOne,
    grewFast,
    proofMethods: mp.methods,
    proofMakesMoney: mp.methods.length > 0 || Boolean(mp.details),
    proofCharges: mp.charges,
    proofShowsPrices: mp.showsPrices,
    similarSiteCharges: mp.similarCharges,
    moneyProofDetails: mp.details,
    moneyProofItems: mp.items,
    ourPlanMethods: splitSemicolonOrList(rec.money ?? rec.mt),
    link,
    sourceFormat: "full_play_json",
    pitch: asString(rec.pitch) || undefined,
    why: asString(rec.why) || undefined,
    who: asString(rec.who) || undefined,
    gap: asString(rec.gap) || undefined,
    angle: asString(rec.angle) || undefined,
    catchText: asString(rec.catch) || undefined,
    riskText: asString(rec.risk) || undefined,
    moat: asString(rec.moat) || undefined,
    moatWhy: asString(rec.moat_why) || undefined,
    strongCompetitors: Array.isArray(rec.strong)
      ? rec.strong
          .map((s) =>
            typeof s === "string"
              ? s
              : s && typeof s === "object"
                ? asString((s as Record<string, unknown>).d ?? (s as Record<string, unknown>).domain)
                : ""
          )
          .filter(Boolean)
          .join(", ")
      : asString(rec.strong) || undefined,
    dataSources: asString(rec.data) || undefined,
    firstSteps: asString(rec.first) || undefined,
    listingFields: listingFields.length > 0 ? listingFields : undefined,
    urlPattern: asString(shape.pattern) || undefined,
    searchUx: asString(shape.search) || undefined,
    pageTemplates: pageTemplates.length > 0 ? pageTemplates : undefined,
    buildSteps: buildSteps.length > 0 ? buildSteps : undefined,
    altSites: altSites.length > 0 ? altSites : undefined,
    serpResults: serp1.length > 0 ? serp1 : allSerps.length > 0 ? allSerps : undefined,
    mproofChecked: mp.checked || undefined,
    affiliateHints: mp.affiliates.length > 0 ? mp.affiliates : undefined,
  };
}

export function parseDirectoryPlaysJson(
  parsed: unknown
): ParsedDirectoryPlaysResult | null {
  if (!parsed || typeof parsed !== "object") return null;

  if (!Array.isArray(parsed)) {
    const rec = parsed as Record<string, unknown>;
    if (isFullPlayObject(rec.play)) {
      return {
        format: "full_play_json",
        plays: [
          parseFullPlayObject(
            rec.play as Record<string, unknown>,
            asString(rec.page) || undefined
          ),
        ],
      };
    }
    if (isFullPlayObject(rec)) {
      return {
        format: "full_play_json",
        plays: [parseFullPlayObject(rec)],
      };
    }
    if (isAgentListItem(rec)) {
      return {
        format: "agent_list_json",
        plays: [parseAgentListItem(rec)],
      };
    }

    const listCandidate = rec.plays ?? rec.items ?? rec.results;
    if (Array.isArray(listCandidate)) {
      const fromWrapper = parseDirectoryPlaysJson(listCandidate);
      if (fromWrapper) return fromWrapper;
    }
    return null;
  }

  if (parsed.length === 0) return null;
  const fullPlays: DirectoryPlaysPlay[] = [];
  const listPlays: DirectoryPlaysPlay[] = [];

  for (const item of parsed) {
    if (item && typeof item === "object") {
      const rec = item as Record<string, unknown>;
      if (isFullPlayObject(rec.play)) {
        fullPlays.push(
          parseFullPlayObject(
            rec.play as Record<string, unknown>,
            asString(rec.page) || undefined
          )
        );
      } else if (isFullPlayObject(rec)) {
        fullPlays.push(parseFullPlayObject(rec));
      } else if (isAgentListItem(rec)) {
        listPlays.push(parseAgentListItem(rec));
      }
    }
  }

  if (fullPlays.length > 0) {
    return { format: "full_play_json", plays: fullPlays };
  }
  if (listPlays.length > 0) {
    return { format: "agent_list_json", plays: listPlays };
  }
  return null;
}

export function parseDirectoryPlaysInput(
  rawText: string
): ParsedDirectoryPlaysResult | null {
  const trimmed = rawText.replace(/^\uFEFF/, "").trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      return parseDirectoryPlaysJson(parsed);
    } catch {
      return null;
    }
  }

  if (isDirectoryPlaysCsv(trimmed)) {
    const plays = parseDirectoryPlaysCsv(trimmed);
    return { format: "csv", plays };
  }

  return null;
}

function extractMoneyAmount(
  text: string,
  pattern: RegExp,
  min: number,
  max: number
): number | null {
  const match = text.match(pattern);
  if (!match?.[1]) return null;
  const num = Math.round(Number(match[1]));
  if (Number.isFinite(num) && num >= min && num <= max) {
    return num;
  }
  return null;
}

/**
 * Overrides DirectoryPlays' "Display ads"-for-everything bias by inspecting
 * proof-site revenue reality, YMYL ad-network risk, search volume, and BaaS eligibility.
 */
export function recommendDirectoryPlaysConfig(
  play: DirectoryPlaysPlay
): DirectoryPlaysRecommendation {
  const combinedText = [
    play.title,
    play.mainSearch,
    play.pitch ?? "",
    play.why ?? "",
    play.catchText ?? "",
    play.riskText ?? "",
  ].join(" ");

  const sensitiveTopicNoAds = YMYL_SENSITIVE_PATTERN.test(combinedText);

  const isUnmannedOrOnline =
    play.kind === "online" || UNMANNED_OR_PUBLIC_PATTERN.test(combinedText);
  const hasListedWebsitesForBadges = !isUnmannedOrOnline;

  const proofJoined = play.proofMethods.join(" ").toLowerCase();
  const planJoined = play.ourPlanMethods.join(" ").toLowerCase();
  const [primaryRaw, similarRaw = ""] = play.moneyProofDetails.split(
    /\s*\|\|\s*Similar sites:/i
  );
  const primaryDetailsLower = primaryRaw.toLowerCase();
  const detailsLower = play.moneyProofDetails.toLowerCase();

  const hasLeadGenProof =
    /lead|featured|paid listing|listing_fee|job post|jobs|sponsor|ad_slot|ad slot/.test(
      proofJoined
    ) ||
    (/lead|featured|job/.test(planJoined) && play.proofCharges) ||
    /\/mo(?:nth)?|featured|lead forward|sponsor/.test(primaryDetailsLower);

  const hasGuideProof =
    /digital product|product|paid plan|subscription|service/.test(proofJoined) ||
    /\b(pdf|guide|report|ebook|checklist|template|footage|history report)\b/.test(
      primaryDetailsLower
    );

  const hasAffiliateProof =
    /affiliate/.test(proofJoined) || /affiliate/.test(planJoined);

  const hasAdsProof =
    /display ads|prem|ads/.test(proofJoined) ||
    /mediavine|journey|raptive|adsense|ezoic/.test(detailsLower);

  const msv = play.monthlySearches ?? 0;
  const visits = play.proofSiteVisits ?? 0;
  const highVolume = msv >= 10_000 || visits >= 10_000 || play.grewFast;

  const guidePriceUsd =
    extractMoneyAmount(
      primaryRaw,
      /(?:pdf|guide|report|template|checklist|ebook)[^$€£\d]{0,30}[$€£]\s*(\d+(?:\.\d+)?)/i,
      5,
      99
    ) ??
    extractMoneyAmount(
      primaryRaw,
      /[$€£]\s*(\d+(?:\.\d+)?)[^!?\n]{0,45}(?:pdf|guide|report|template|checklist|one-time)/i,
      5,
      99
    ) ??
    (hasGuideProof
      ? extractMoneyAmount(
          primaryRaw,
          /[$€£]\s*(\d+(?:\.\d+)?)(?!\s*(?:\/|\s*per\s*)(?:mo|month|yr|year))/i,
          5,
          99
        )
      : null) ??
    (sensitiveTopicNoAds ? 19 : 29);

  const featuredListingFeeUsd =
    extractMoneyAmount(
      primaryRaw,
      /[$€£]\s*(\d+(?:\.\d+)?)\s*(?:\/\s*mo|\/month|per\s+month)/i,
      25,
      1000
    ) ??
    extractMoneyAmount(
      similarRaw,
      /[$€£]\s*(\d+(?:\.\d+)?)\s*(?:\/\s*mo|\/month|per\s+month)/i,
      25,
      1000
    ) ??
    99;

  const enabledChannels: Record<DirectoryBuilderChannel, boolean> = {
    display_ads: false,
    affiliate: false,
    digital_guide: false,
    lead_gen_listings: false,
  };

  let monetizationPlay: DirectoryBuilderPlayMode = "hybrid";
  let rationale = "";

  if (sensitiveTopicNoAds) {
    enabledChannels.display_ads = false;
    enabledChannels.lead_gen_listings = hasLeadGenProof || play.kind === "local";
    enabledChannels.digital_guide = hasGuideProof || !hasLeadGenProof;
    enabledChannels.affiliate = hasAffiliateProof;

    if (
      enabledChannels.lead_gen_listings &&
      (enabledChannels.digital_guide || enabledChannels.affiliate)
    ) {
      monetizationPlay = "hybrid";
      rationale =
        "Sensitive/YMYL topic: display ads suppressed. Pair Lead-Gen/Featured listings with a Digital Guide or Affiliate offer from Day 1.";
    } else if (enabledChannels.lead_gen_listings) {
      monetizationPlay = "game_2_leadgen";
      rationale =
        "Sensitive/YMYL local service niche: display ads suppressed; monetize via Featured Listings & Lead-Gen.";
    } else {
      monetizationPlay = "digital_guide_led";
      rationale =
        "Sensitive/YMYL topic: display ads suppressed; lead with a high-trust Digital Guide.";
    }
  } else if (hasGuideProof && !hasLeadGenProof && !highVolume) {
    monetizationPlay = "digital_guide_led";
    enabledChannels.digital_guide = true;
    enabledChannels.affiliate = hasAffiliateProof;
    rationale =
      "Proof site monetizes via digital products/paid plans on sub-10k volume; Digital-Guide-Led maximizes revenue per 1,000 visitors.";
  } else if (hasLeadGenProof && !highVolume && !hasAdsProof) {
    monetizationPlay = "game_2_leadgen";
    enabledChannels.lead_gen_listings = true;
    enabledChannels.digital_guide = hasGuideProof;
    enabledChannels.affiliate = hasAffiliateProof;
    rationale =
      "Proof site charges directly for leads, featured spots, or listings; Game 2 Lead-Gen outperforms display ads at this volume.";
  } else if (hasLeadGenProof || (hasGuideProof && (highVolume || hasAffiliateProof))) {
    monetizationPlay = "hybrid";
    enabledChannels.lead_gen_listings = hasLeadGenProof;
    enabledChannels.digital_guide = true;
    enabledChannels.affiliate = hasAffiliateProof || true;
    enabledChannels.display_ads = highVolume || hasAdsProof;
    rationale =
      "Multi-stream monetization proof: launch Day-1 direct revenue (Lead-Gen, Digital Guide, or Affiliates) and layer Display Ads as traffic scales.";
  } else if (highVolume || hasAdsProof) {
    monetizationPlay = "game_1_traffic";
    enabledChannels.display_ads = true;
    enabledChannels.affiliate = true;
    enabledChannels.digital_guide = true;
    rationale =
      "High-volume or fast-growing traffic proof: Game 1 Traffic (Display Ads) paired with Day-1 Affiliates and a Digital Guide while scaling to Journey/Mediavine.";
  } else {
    monetizationPlay = "digital_guide_led";
    enabledChannels.digital_guide = true;
    enabledChannels.affiliate = true;
    rationale =
      "Sub-10k volume niche: avoid display-ad dependence; lead with a $19–$29 Digital Guide and adjacent Affiliates.";
  }

  return {
    monetizationPlay,
    enabledChannels,
    sensitiveTopicNoAds,
    hasListedWebsitesForBadges,
    guidePriceUsd,
    featuredListingFeeUsd,
    rationale,
  };
}

function formatAgeMonths(months: number | null): string {
  if (months === null) return "Unknown age";
  if (months < 12) return `${months} mo`;
  const yrs = Math.round((months / 12) * 10) / 10;
  return `${yrs} yr${yrs === 1 ? "" : "s"} (${months} mo)`;
}

function buildDirectoryQuery(play: DirectoryPlaysPlay): string {
  const base = play.mainSearch
    .replace(/\bnear me\b/gi, "")
    .replace(/\b(finder|directory|locator|guide)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const clean = base || play.title.replace(/\b(finder|directory|locator)\b/gi, "").trim();
  return `${clean} directory`.replace(/\s+/g, " ").trim();
}

export function buildConceptDraftFromDirectoryPlay(
  play: DirectoryPlaysPlay,
  founderSkillsSummary: string,
  founderProfileId?: string
): DirectoryPlaysConceptDraft {
  const rec = recommendDirectoryPlaysConfig(play);
  const nowIso = new Date().toISOString();

  const activeChannels = (
    Object.entries(rec.enabledChannels) as [DirectoryBuilderChannel, boolean][]
  )
    .filter(([, on]) => on)
    .map(([k]) => {
      if (k === "display_ads") return "Display Ads (once qualified)";
      if (k === "affiliate") return "Day-1 Adjacent Affiliates";
      if (k === "digital_guide") return `Digital Guide ($${rec.guidePriceUsd} PDF)`;
      return `Lead-Gen & Featured Listings ($${rec.featuredListingFeeUsd}/mo)`;
    });

  const nonGenericFields = (play.listingFields ?? []).filter(
    (f) => !SKIP_BASE_FIELDS.test(f.trim())
  );

  // Format structured Raw Intake Markdown
  const lines: string[] = [
    "# DirectoryPlays Opportunity Brief",
    "",
    `- **Original DirectoryPlays Title:** ${play.title}`,
    `- **Confidence & Kind:** ${play.confidence} · ${play.kind}${play.grewFast ? " · Grew Fast" : ""}`,
  ];
  if (play.link) {
    lines.push(`- **DirectoryPlays URL:** ${play.link}`);
  }
  if (play.id) {
    lines.push(`- **DirectoryPlays Slug:** ${play.id}`);
  }
  lines.push(
    `- **Main Search:** "${play.mainSearch}" (${play.monthlySearches !== null ? `${play.monthlySearches.toLocaleString()} US/mo` : "volume unverified"})`
  );
  if (play.proofSite) {
    lines.push(
      `- **Proof Site:** ${play.proofSite} (${play.proofSiteVisits !== null ? `${play.proofSiteVisits.toLocaleString()} visits/mo` : "traffic N/A"}, DR ${play.proofSiteDr ?? "?"}, ${formatAgeMonths(play.proofSiteAgeMonths)}, Lowest Page-1 DR: ${play.lowestDrOnPageOne ?? "?"})`
    );
  }
  if (play.proofMethods.length > 0 || play.moneyProofDetails) {
    lines.push(
      `- **Verified Monetization Proof:** ${play.proofMethods.join(", ") || "See notes"}${play.moneyProofDetails ? ` — ${play.moneyProofDetails}` : ""}`
    );
  }
  lines.push(
    `- **Concept Validator Recommended Play:** ${rec.monetizationPlay} (${activeChannels.join(" + ")})${rec.sensitiveTopicNoAds ? " · YMYL Display Ads Suppressed" : ""}`
  );

  if (play.pitch) lines.push("", "## Pitch", "", play.pitch);
  if (play.why) lines.push("", "## Why It Works", "", play.why);
  if (play.who) lines.push("", "## Who Searches & Who Pays", "", play.who);
  if (play.gap || play.angle) {
    lines.push("", "## Market Gap & Standout Angle", "");
    if (play.gap) lines.push(`- **Where Today's Sites Fall Short:** ${play.gap}`);
    if (play.angle) lines.push(`- **Proposed Angle:** ${play.angle}`);
  }
  if (play.listingFields && play.listingFields.length > 0) {
    lines.push(
      "",
      "## Candidate Sweaty Data Listing Fields",
      "",
      play.listingFields.map((f) => `- ${f}`).join("\n")
    );
  }
  if (play.dataSources || play.firstSteps) {
    lines.push("", "## Data Sources & Initial Scope", "");
    if (play.dataSources) lines.push(`- **Data Sources:** ${play.dataSources}`);
    if (play.firstSteps) lines.push(`- **DirectoryPlays First Steps:** ${play.firstSteps}`);
  }
  if (play.catchText || play.riskText) {
    lines.push("", "## Risks & Watchouts", "");
    if (play.catchText) lines.push(`- **Catch:** ${play.catchText}`);
    if (play.riskText) lines.push(`- **Risks:** ${play.riskText}`);
  }
  if (play.altSites && play.altSites.length > 0) {
    lines.push(
      "",
      "## Other Small Directories in Space / Nearby Niches",
      "",
      ...play.altSites.slice(0, 8).map(
        (a) =>
          `- ${a.domain} (DR ${a.dr ?? "?"}, ${a.traffic !== null ? `${a.traffic.toLocaleString()} visits/mo` : "traffic N/A"}${a.covers ? ` — ${a.covers}` : ""})`
      )
    );
  }

  const brief: ConceptBrief = {
    target_customer:
      play.who ||
      `High-intent searchers looking for "${play.mainSearch}"${rec.enabledChannels.lead_gen_listings ? " plus local/vertical providers seeking featured placement & leads" : ""}.`,
    core_problem_hypothesis:
      play.gap ||
      play.pitch ||
      `Generic search results and Google Maps lack structured, filterable decision attributes for "${play.mainSearch}".`,
    delivery_mechanism: `1-State / 1-Region Minimum Viable Directory (100–300 enriched listings on Static Pillar Pages) for ${play.title}${nonGenericFields.length > 0 ? `, differentiated by structured "Sweaty Data" filters (${nonGenericFields.slice(0, 6).join(", ")})` : " with 5–7 structured Sweaty Data filter attributes"}.`,
    monetization_model: `${activeChannels.join(" + ")} (${rec.monetizationPlay}). ${rec.rationale}${play.moneyProofDetails ? ` Proof reference: ${play.moneyProofDetails.slice(0, 220)}` : ""}`,
    founder_background: founderSkillsSummary,
    ...(founderProfileId ? { founder_profile_id: founderProfileId } : {}),
  };

  const overrideNotes: string[] = [
    `Imported from DirectoryPlays (${play.confidence}, ${play.kind}).`,
    `Scope first launch to a 1-State / 1-Region MVD (100–300 listings on Pillar Pages), NOT a 10k+ nationwide leaf-page site.`,
  ];
  if (rec.sensitiveTopicNoAds) {
    overrideNotes.push(
      "YMYL/sensitive topic detected: suppress Display Ads and focus on non-ad monetization."
    );
  } else if (
    play.ourPlanMethods.some((m) => /display ads/i.test(m)) &&
    rec.monetizationPlay !== "game_1_traffic"
  ) {
    overrideNotes.push(
      `Override DirectoryPlays' default Display Ads plan: lead with ${rec.monetizationPlay} (${activeChannels.join(", ")}).`
    );
  }
  if (!rec.hasListedWebsitesForBadges) {
    overrideNotes.push(
      "Listed entities are public/online/unmanned: disable BaaS embed badges and plan Reddit/community distribution."
    );
  }

  // Pillar 4 Pre-Seed Queries (unique, buyer-authentic)
  const dirQuery = buildDirectoryQuery(play);
  const topRelated = play.relatedKeywords
    .map((k) => k.phrase.trim())
    .filter((p) => p && p.toLowerCase() !== play.mainSearch.toLowerCase());

  const serpQueries = Array.from(
    new Set([play.mainSearch, dirQuery, topRelated[0]].filter(Boolean))
  ).slice(0, 3) as string[];

  const keywordSeeds = Array.from(
    new Set([play.mainSearch, ...topRelated.slice(0, 4), dirQuery].filter(Boolean))
  ).slice(0, 5);

  const competitorNames = Array.from(
    new Set(
      [
        play.proofSite,
        ...(play.altSites ?? []).slice(0, 3).map((a) => a.domain),
        ...(play.strongCompetitors
          ? play.strongCompetitors
              .split(/[,;\n]+/)
              .map((s) => s.trim())
              .filter(Boolean)
          : []),
      ].filter(Boolean)
    )
  ).slice(0, 5);

  const p4Evidence: EvidenceItem[] = [];
  if (play.proofSite) {
    p4Evidence.push({
      id: `dp-proof-${play.id ?? "site"}`,
      quote_or_fact: `DirectoryPlays Proof Site: ${play.proofSite} — ${play.proofSiteVisits !== null ? `${play.proofSiteVisits.toLocaleString()} Ahrefs visits/mo` : "traffic N/A"}, DR ${play.proofSiteDr ?? "?"}, age ${formatAgeMonths(play.proofSiteAgeMonths)}, lowest Page-1 DR ${play.lowestDrOnPageOne ?? "?"}. Main search "${play.mainSearch}" (${play.monthlySearches !== null ? `${play.monthlySearches.toLocaleString()} US/mo` : "volume N/A"}).${play.proofSiteCovers ? ` Covers: ${play.proofSiteCovers}` : ""}`,
      source_type: "founder_field_note",
      source_url: play.link || `https://${play.proofSite.replace(/^https?:\/\//, "")}`,
      source_label: "DirectoryPlays Proof Site",
      created_at: nowIso,
    });
  }
  if (play.altSites && play.altSites.length > 0) {
    p4Evidence.push({
      id: `dp-alts-${play.id ?? "sites"}`,
      quote_or_fact: `Other small directories in exact/nearby niches: ${play.altSites
        .slice(0, 6)
        .map(
          (a) =>
            `${a.domain} (DR ${a.dr ?? "?"}, ${a.traffic !== null ? `${a.traffic.toLocaleString()}/mo` : "N/A"})`
        )
        .join("; ")}.`,
      source_type: "founder_field_note",
      source_url: play.link,
      source_label: "DirectoryPlays Nearby Niches",
      created_at: nowIso,
    });
  }

  const p5Evidence: EvidenceItem[] = [];
  if (play.moneyProofItems && play.moneyProofItems.length > 0) {
    for (const [idx, item] of play.moneyProofItems.slice(0, 6).entries()) {
      const desc = [
        item.siteDomain,
        item.isSimilarSite ? "(Similar site)" : "(Proof site)",
        item.method,
        item.what,
        item.price ? `— ${item.price}` : "",
        item.quote ? `Quote: "${item.quote}"` : "",
      ]
        .filter(Boolean)
        .join(" ");
      p5Evidence.push({
        id: `dp-mproof-${idx + 1}`,
        quote_or_fact: `${desc}${play.mproofChecked ? ` [Checked ${play.mproofChecked}]` : ""}`,
        source_type: "founder_field_note",
        source_url: item.url || play.link,
        source_label: "DirectoryPlays Monetization Proof",
        created_at: nowIso,
      });
    }
  } else if (play.moneyProofDetails || play.proofMethods.length > 0) {
    p5Evidence.push({
      id: `dp-mproof-summary`,
      quote_or_fact: `DirectoryPlays observed monetization (${play.proofMethods.join(", ") || "Proof site"}): ${play.moneyProofDetails || "Active monetization observed on proof site."}`,
      source_type: "founder_field_note",
      source_url: play.link,
      source_label: "DirectoryPlays Monetization Proof",
      created_at: nowIso,
    });
  }

  const pillar3Context = [
    `Validate unprompted Reddit pain & DIY workarounds for "${play.title}" (main search: "${play.mainSearch}").`,
    play.who ? `Target searcher: ${play.who}` : "",
    play.gap ? `Hypothesis on existing site gaps to verify on Reddit: ${play.gap}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const pillar4Context = [
    `Cross-check DirectoryPlays proof site (${play.proofSite || "see brief"}) against LIVE Google AI Overviews, Google Maps Local Pack intrusion, and fresh Page 1 DR <= 25 sites.`,
    play.gap ? `DirectoryPlays gap note: ${play.gap}` : "",
    play.angle ? `DirectoryPlays angle: ${play.angle}` : "",
    nonGenericFields.length > 0
      ? `Upgrade these candidate fields into 5–7 typed Sweaty Data attributes: ${nonGenericFields.slice(0, 10).join(", ")}.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const pillar5Context = [
    `Recommended Play Mode: ${rec.monetizationPlay}. ${rec.rationale}`,
    rec.sensitiveTopicNoAds
      ? "CRITICAL: Evaluate YMYL / sensitive-topic ad network restrictions; treat Display Ads as suppressed."
      : "",
    play.affiliateHints && play.affiliateHints.length > 0
      ? `Observed affiliate hints: ${play.affiliateHints.join(", ")}.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const pillar6Context = [
    `Enforce 1-State / 1-Region MVD (100–300 listings on Static Pillar Pages) instead of a massive nationwide leaf-page launch.`,
    rec.hasListedWebsitesForBadges
      ? "Listed entities are commercial businesses—evaluate BaaS embed badges for passive linkability."
      : "Listed entities are public/online/unmanned—BaaS embed badges do NOT apply; evaluate Reddit/community utility launch instead.",
    play.dataSources ? `Candidate data sources: ${play.dataSources}` : "",
    play.catchText ? `DirectoryPlays catch: ${play.catchText}` : "",
    play.riskText ? `DirectoryPlays risk: ${play.riskText}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    title: play.title,
    businessArchetype: "marketplace_directory",
    rawIntakeText: lines.join("\n").trim(),
    brief,
    founderOverrideText: overrideNotes.join(" "),
    recommendation: rec,
    pillarSeeds: {
      3: { founderContextInput: pillar3Context },
      4: {
        founderContextInput: pillar4Context,
        proposedQueries: {
          serp_queries: serpQueries,
          keyword_seeds: keywordSeeds,
          competitor_names: competitorNames,
          web_grounding_angles: [
            `What Google AI Overviews and AI assistants currently recommend for "${play.mainSearch}" vs. whether visitors still need a filtered directory`,
            `Verbatim 1-star and 2-star complaints about ${play.proofSite || play.title} and existing directories/Google Maps listings`,
          ],
          estimated_dataforseo_cost_usd: 0,
          cached_calls_count: 0,
          live_calls_count: 0,
        },
        evidence: p4Evidence,
      },
      5: {
        founderContextInput: pillar5Context,
        evidence: p5Evidence,
      },
      6: { founderContextInput: pillar6Context },
    },
  };
}
