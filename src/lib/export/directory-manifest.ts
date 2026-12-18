import { generateStructuredJson, isGeminiConfigured } from "@/lib/clients/gemini";
import type { HydratedConcept } from "@/lib/concepts";
import { sanitizeBriefForPrompt } from "@/lib/pillars/references";
import { getOfflineDemoMode } from "@/lib/settings";
import type {
  DirectoryBuilderChannel,
  DirectoryBuilderManifest,
  DirectoryBuilderPlayMode,
  DirectoryBuilderSweatyAttrType,
  DirectoryBuilderSweatyAttribute,
  MonetizationPlayMode,
} from "@/lib/types";

const VALID_PLAY_MODES = new Set<DirectoryBuilderPlayMode>([
  "game_1_traffic",
  "game_2_leadgen",
  "digital_guide_led",
  "hybrid",
]);

const VALID_CHANNELS = new Set<DirectoryBuilderChannel>([
  "display_ads",
  "affiliate",
  "digital_guide",
  "lead_gen_listings",
]);

const VALID_ATTR_TYPES = new Set<DirectoryBuilderSweatyAttrType>([
  "boolean",
  "number",
  "string",
  "enum",
  "currency",
  "range",
  "date",
]);

export function toDirectorySlug(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "niche-directory"
  );
}

function toSnakeKey(input: string, fallbackIndex: number): string {
  const clean = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  if (!clean || /^\d/.test(clean)) {
    return `attr_${fallbackIndex + 1}_${clean || "spec"}`;
  }
  return clean;
}

function normalizeAttrType(raw: unknown): DirectoryBuilderSweatyAttrType {
  const lower = String(raw ?? "string")
    .toLowerCase()
    .trim();
  if (VALID_ATTR_TYPES.has(lower as DirectoryBuilderSweatyAttrType)) {
    return lower as DirectoryBuilderSweatyAttrType;
  }
  if (lower.includes("bool") || lower.includes("yes")) return "boolean";
  if (lower.includes("price") || lower.includes("fee") || lower.includes("cost") || lower.includes("usd")) {
    return "currency";
  }
  if (lower.includes("range")) return "range";
  if (lower.includes("date") || lower.includes("hour")) return "date";
  if (lower.includes("enum") || lower.includes("select") || lower.includes("tier")) {
    return "enum";
  }
  if (lower.includes("num") || lower.includes("count") || lower.includes("mile") || lower.includes("ft") || lower.includes("lbs")) {
    return "number";
  }
  return "string";
}

function mapPlayMode(
  raw: MonetizationPlayMode | string | undefined,
  enabledChannels: DirectoryBuilderChannel[]
): DirectoryBuilderPlayMode {
  if (raw && VALID_PLAY_MODES.has(raw as DirectoryBuilderPlayMode)) {
    return raw as DirectoryBuilderPlayMode;
  }
  if (raw === "direct_product" && enabledChannels.includes("digital_guide")) {
    return "digital_guide_led";
  }
  if (enabledChannels.length >= 2) return "hybrid";
  if (enabledChannels.includes("digital_guide")) return "digital_guide_led";
  if (enabledChannels.includes("lead_gen_listings")) return "game_2_leadgen";
  if (enabledChannels.includes("display_ads")) return "game_1_traffic";
  return "hybrid";
}

function detectSensitiveTopicNoAds(concept: HydratedConcept): boolean {
  const p5 = concept.pillars.find((p) => p.pillarNumber === 5);
  const ml = p5?.synthesis?.monetization_likelihood;
  const displayCh = ml?.channels?.find((c) => c.channel === "display_ads");

  const sensitiveRegex =
    /\b(euthanasia|ymyl|sensitive[- ]topic|ad[- ]network\s*(restrict|ban|policy)|adsense\s*restrict|grief\s*content)\b/i;

  if (displayCh) {
    const chBlob = `${displayCh.rationale} ${displayCh.key_blocker}`;
    if (displayCh.likelihood === "low" && sensitiveRegex.test(chBlob)) {
      return true;
    }
  }

  const conceptText = [
    concept.title,
    concept.brief?.core_problem_hypothesis ?? "",
    p5?.synthesis?.summary ?? "",
    ...(p5?.redFlags.map((r) => `${r.title} ${r.detail}`) ?? []),
  ].join(" ");

  return /\b(euthanasia|ymyl\s*(ban|restrict|block)|sensitive[- ]topic\s*(ad|ban|restrict))\b/i.test(
    conceptText
  );
}

function detectHasListedWebsitesForBadges(concept: HydratedConcept): boolean {
  const p6 = concept.pillars.find((p) => p.pillarNumber === 6);
  const fullBlob = [
    concept.title,
    concept.brief?.target_customer ?? "",
    concept.brief?.core_problem_hypothesis ?? "",
    concept.brief?.delivery_mechanism ?? "",
    p6?.synthesis?.summary ?? "",
    ...(p6?.synthesis?.key_findings.flatMap((k) => [k.heading, ...k.bullets]) ?? []),
  ].join(" ");

  if (
    /\b(unmanned|no\s+websites?|historic\s+battlefields?|public\s+monuments?|historic\s+monuments?|trailheads?|public\s+parks?|splash\s+pads?|hot\s+springs?)\b/i.test(
      fullBlob
    ) &&
    !/\b(vet|contractor|installer|inspector|remodeler|cabin|lodge|hotel|clinic|agency|provider)\b/i.test(
      fullBlob
    )
  ) {
    return false;
  }

  if (
    /\b(baas\s+not\s+viable|do\s+not\s+have\s+websites|lack\s+websites|no\s+listing\s+owner)\b/i.test(
      fullBlob
    )
  ) {
    return false;
  }

  return true;
}

function extractMvdRegionAndCount(concept: HydratedConcept): {
  region_label: string;
  target_listing_count: number;
  url_pattern: string;
} {
  const p7 = concept.pillars.find((p) => p.pillarNumber === 7);
  const p7Text =
    p7?.synthesis && "smoke_test_plan" in p7.synthesis
      ? p7.synthesis.smoke_test_plan.map((s) => `${s.action} ${s.success_metric}`).join(" ")
      : "";
  const searchSpace = [
    concept.title,
    concept.brief?.delivery_mechanism ?? "",
    concept.brief?.target_customer ?? "",
    p7Text,
  ].join(" ");

  let regionLabel = "1-State / 1-Region MVD";
  const regionPatterns: [RegExp, string][] = [
    [/\bnorthern\s+california\b/i, "Northern California"],
    [/\bpacific\s+northwest\b/i, "Pacific Northwest"],
    [/\b(california|oregon|washington|texas|florida|colorado|missouri|virginia|pennsylvania|north\s+carolina|ohio|arizona|georgia|tennessee|michigan|new\s+york)\b/i, ""],
  ];

  for (const [regex, fixed] of regionPatterns) {
    const m = searchSpace.match(regex);
    if (m) {
      regionLabel =
        fixed ||
        m[1]
          .split(/\s+/)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(" ");
      break;
    }
  }

  const countMatch = searchSpace
    .replace(/,/g, "")
    .match(/\b(1[0-9]{2}|[2-5][0-9]{2})\s+(?:enriched\s+|verified\s+|licensed\s+|certified\s+)?(?:listings|providers|sites|entries|inspectors|vets|cabins)/i);
  const targetListingCount = countMatch ? Number(countMatch[1]) : 150;

  const urlPattern =
    /\bcounty\b/i.test(searchSpace)
      ? "/[state]/[county]/"
      : /\bcity\b/i.test(searchSpace)
        ? "/[state]/[city]/"
        : "/region/[slug]/";

  return {
    region_label: regionLabel,
    target_listing_count: targetListingCount,
    url_pattern: urlPattern,
  };
}

function extractTargetQueries(concept: HydratedConcept): string[] {
  const p4 = concept.pillars.find((p) => p.pillarNumber === 4);
  const p5 = concept.pillars.find((p) => p.pillarNumber === 5);

  const candidates: string[] = [];
  const snap = p4?.synthesis?.market_service_snapshot;
  if (snap) {
    for (const q of snap.queries_tested ?? []) {
      if (q.query?.trim()) candidates.push(q.query.trim());
    }
    for (const t of snap.discovered_buyer_terms ?? []) {
      if (t?.trim()) candidates.push(t.trim());
    }
  }

  for (const pillar of [p4, p5]) {
    if (!pillar) continue;
    for (const seed of pillar.proposedQueries?.keyword_seeds ?? []) {
      if (seed?.trim()) candidates.push(seed.trim());
    }
    for (const ev of pillar.evidence) {
      if (ev.source_type === "dataforseo_metrics") {
        const kw = ev.metadata?.keyword;
        if (typeof kw === "string" && kw.trim()) {
          candidates.push(kw.trim());
        }
      }
    }
  }

  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const q of candidates) {
    const norm = q.toLowerCase().trim();
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    deduped.push(q.trim());
    if (deduped.length >= 10) break;
  }

  if (deduped.length === 0) {
    deduped.push(`${concept.title.toLowerCase()} directory`);
  }
  return deduped;
}

function inferAffiliatePartners(concept: HydratedConcept): string[] {
  const p5 = concept.pillars.find((p) => p.pillarNumber === 5);
  const blob = [
    concept.brief?.monetization_model ?? "",
    p5?.synthesis?.summary ?? "",
    ...(p5?.synthesis?.monetization_likelihood?.channels.map(
      (c) => `${c.label} ${c.rationale}`
    ) ?? []),
    ...(p5?.synthesis?.key_findings.flatMap((k) => k.bullets) ?? []),
  ].join(" ");

  const knownPartners = [
    "VRBO",
    "Booking.com",
    "Hipcamp",
    "Viator",
    "Ancestry",
    "MyHeritage",
    "SimpleLab",
    "Tap Score",
    "Chewy",
    "Amazon",
    "ShareASale",
    "Impact",
  ];
  const found = knownPartners.filter((p) =>
    new RegExp(`\\b${p.replace(".", "\\.")}\\b`, "i").test(blob)
  );
  if (found.length > 0) return found.slice(0, 6);

  if (/\b(travel|cabin|trail|battlefield|trip|lodging)\b/i.test(blob)) {
    return ["Booking.com", "VRBO", "Viator"];
  }
  if (/\b(genealogy|civil war|ancestor|historic)\b/i.test(blob)) {
    return ["Ancestry", "Booking.com", "Viator"];
  }
  if (/\b(pet|vet|euthanasia|memorial|urn)\b/i.test(blob)) {
    return ["Pet Memorial Urns", "Chewy", "Pet Insurance Affiliates"];
  }
  return ["Relevant Gear & Software Partners"];
}

function inferDigitalGuideConfig(
  concept: HydratedConcept,
  enabledChannels: DirectoryBuilderChannel[]
): { title: string; price_usd: number } | undefined {
  if (!enabledChannels.includes("digital_guide")) return undefined;

  const p5 = concept.pillars.find((p) => p.pillarNumber === 5);
  const blob = [
    concept.brief?.monetization_model ?? "",
    concept.brief?.delivery_mechanism ?? "",
    p5?.synthesis?.monetization_likelihood?.recommended_primary_model ?? "",
    ...(p5?.synthesis?.monetization_likelihood?.channels
      .filter((c) => c.channel === "digital_guide")
      .map((c) => `${c.label} ${c.rationale}`) ?? []),
  ].join(" ");

  const priceMatch = blob.match(/\$(\d{1,3})\b/);
  const parsedPrice = priceMatch ? Number(priceMatch[1]) : 19;
  const priceUsd =
    parsedPrice >= 5 && parsedPrice <= 99 ? parsedPrice : 19;

  return {
    title: `${concept.title.replace(/\s+Directory$/i, "").trim()} Insider Cheat Sheet PDF`,
    price_usd: priceUsd,
  };
}

function inferDefaultSweatyAttributes(
  concept: HydratedConcept
): DirectoryBuilderSweatyAttribute[] {
  const blob = `${concept.title} ${concept.brief?.target_customer ?? ""} ${
    concept.brief?.core_problem_hypothesis ?? ""
  } ${concept.brief?.delivery_mechanism ?? ""}`.toLowerCase();

  if (/\b(pet|vet|euthanasia|cremation)\b/.test(blob)) {
    return [
      { key: "in_home_service", label: "In-Home Visits Available", type: "boolean" },
      { key: "service_radius_miles", label: "Service Radius (mi)", type: "number" },
      { key: "base_fee_range", label: "Transparent Base Fee Range", type: "range" },
      { key: "after_hours_urgent", label: "Evening / Weekend Availability", type: "boolean" },
      { key: "cremation_handling", label: "Cremation & Aftercare Included", type: "enum" },
      { key: "typical_response_hours", label: "Typical Response Window", type: "string" },
    ];
  }

  if (/\b(cabin|dog|camp|trail|rv|travel|park|hot spring)\b/.test(blob)) {
    return [
      { key: "fence_height_ft", label: "Enclosed Fence Height (ft)", type: "number" },
      { key: "weight_cap_lbs", label: "Max Pet Weight Cap (lbs)", type: "string" },
      { key: "pet_fee_usd", label: "Total Non-Refundable Pet Fee", type: "currency" },
      { key: "breed_restrictions", label: "Breed Restrictions", type: "boolean" },
      { key: "offleash_trail_miles", label: "Nearest Off-Leash Trail (mi)", type: "number" },
      { key: "ada_access_verified", label: "Accessible Parking / Restrooms", type: "boolean" },
    ];
  }

  if (/\b(civil war|battlefield|historic|museum|genealogy)\b/.test(blob)) {
    return [
      { key: "trail_difficulty", label: "Walking / Trail Difficulty", type: "enum" },
      { key: "ada_accessible_paths", label: "Paved / ADA Accessible Paths", type: "boolean" },
      { key: "rv_bus_parking", label: "RV / Tour Bus Parking", type: "boolean" },
      { key: "admission_fee_usd", label: "Entry / Parking Fee", type: "currency" },
      { key: "visitor_center_hours", label: "Staffed Visitor Center & Restrooms", type: "string" },
      { key: "guided_tour_available", label: "Licensed Battlefield Guides", type: "boolean" },
    ];
  }

  return [
    { key: "verified_license_cert", label: "Verified License / Certification", type: "boolean" },
    { key: "transparent_base_fee", label: "Published Base Price / Fee Range", type: "range" },
    { key: "service_area_radius_mi", label: "Verified Service Radius (mi)", type: "number" },
    { key: "specialty_filter_tier", label: "Specialty Fit Tier", type: "enum" },
    { key: "typical_turnaround_days", label: "Typical Lead / Turnaround Time", type: "string" },
    { key: "accessibility_parking", label: "Parking & Access Notes", type: "string" },
  ];
}

function extractAdvertiserProspects(concept: HydratedConcept): string[] {
  const p4 = concept.pillars.find((p) => p.pillarNumber === 4);
  if (!p4) return [];

  const deduped = new Map<string, string>();
  const addDomain = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!deduped.has(key)) {
      deduped.set(key, clean.slice(0, 80));
    }
  };

  for (const ad of p4.synthesis?.market_service_snapshot?.non_aggregator_advertisers ?? []) {
    addDomain(ad);
  }

  for (const ev of p4.evidence) {
    const rawAds = ev.metadata?.non_aggregator_advertisers;
    if (typeof rawAds === "string" && rawAds.trim()) {
      for (const part of rawAds.split(",")) {
        addDomain(part);
      }
    }
  }

  return Array.from(deduped.values()).slice(0, 8);
}

const TOOL_MAGNET_SIGNAL_RE =
  /\b(calculator|lookup|tool|link magnet|cost by state|salary by state|comparison|vs\.?|data report)\b/i;

function clipSnippet(raw: string, maxLen = 100): string {
  const normalized = raw.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

function extractToolOrMagnetIdeas(concept: HydratedConcept): string[] {
  const p6 = concept.pillars.find((p) => p.pillarNumber === 6);
  const p4 = concept.pillars.find((p) => p.pillarNumber === 4);
  const deduped = new Map<string, string>();

  const considerText = (raw: string) => {
    if (!TOOL_MAGNET_SIGNAL_RE.test(raw)) return;
    const snippet = clipSnippet(raw, 100);
    if (!snippet) return;
    const key = snippet.toLowerCase();
    if (!deduped.has(key)) {
      deduped.set(key, snippet);
    }
  };

  for (const pillar of [p6, p4]) {
    if (!pillar?.synthesis?.key_findings) continue;
    for (const kf of pillar.synthesis.key_findings) {
      const headingMatches = TOOL_MAGNET_SIGNAL_RE.test(kf.heading);
      if (headingMatches) {
        for (const bullet of kf.bullets ?? []) {
          const snippet = clipSnippet(bullet, 100);
          if (snippet) {
            const key = snippet.toLowerCase();
            if (!deduped.has(key)) deduped.set(key, snippet);
          }
          if (deduped.size >= 3) break;
        }
      } else {
        for (const bullet of kf.bullets ?? []) {
          considerText(bullet);
          if (deduped.size >= 3) break;
        }
      }
      if (deduped.size >= 3) break;
    }
    if (deduped.size >= 3) break;
  }

  return Array.from(deduped.values()).slice(0, 3);
}

export function sanitizeDirectoryManifest(
  raw: Partial<DirectoryBuilderManifest>,
  fallback: DirectoryBuilderManifest
): DirectoryBuilderManifest {
  const sensitiveNoAds =
    typeof raw.sensitive_topic_no_ads === "boolean"
      ? raw.sensitive_topic_no_ads
      : fallback.sensitive_topic_no_ads;

  let channels = Array.isArray(raw.enabled_channels)
    ? Array.from(
        new Set(
          raw.enabled_channels.filter(
            (c): c is DirectoryBuilderChannel =>
              typeof c === "string" &&
              VALID_CHANNELS.has(c as DirectoryBuilderChannel)
          )
        )
      )
    : [...fallback.enabled_channels];

  if (sensitiveNoAds) {
    channels = channels.filter((c) => c !== "display_ads");
  }
  if (channels.length === 0) {
    channels = fallback.enabled_channels.filter((c) =>
      sensitiveNoAds ? c !== "display_ads" : true
    );
    if (channels.length === 0) channels = ["affiliate", "digital_guide"];
  }

  const playMode = mapPlayMode(raw.monetization_play, channels);

  const rawAttrs = Array.isArray(raw.sweaty_data_attributes)
    ? raw.sweaty_data_attributes
    : [];
  const seenKeys = new Set<string>();
  const cleanAttrs: DirectoryBuilderSweatyAttribute[] = [];
  for (let i = 0; i < rawAttrs.length && cleanAttrs.length < 7; i++) {
    const item = rawAttrs[i];
    if (!item || typeof item !== "object") continue;
    const label = String(item.label ?? "").trim();
    const key = toSnakeKey(String(item.key ?? label), i);
    if (!label || seenKeys.has(key)) continue;
    seenKeys.add(key);
    cleanAttrs.push({
      key,
      label: label.slice(0, 80),
      type: normalizeAttrType(item.type),
    });
  }

  const cleanQueries = Array.isArray(raw.target_queries)
    ? Array.from(
        new Set(
          raw.target_queries
            .map((q) => String(q ?? "").trim())
            .filter(Boolean)
        )
      ).slice(0, 12)
    : fallback.target_queries;

  const cleanPartners = Array.isArray(raw.offer_configs?.affiliate_partners)
    ? Array.from(
        new Set(
          raw.offer_configs.affiliate_partners
            .map((p) => String(p ?? "").trim())
            .filter((p) => p.length > 0 && p.length <= 45)
        )
      ).slice(0, 6)
    : fallback.offer_configs.affiliate_partners;

  const hasDigitalGuide = channels.includes("digital_guide");
  const rawGuide = raw.offer_configs?.digital_guide;
  const digitalGuide = hasDigitalGuide
    ? {
        title:
          String(rawGuide?.title ?? "").trim() ||
          fallback.offer_configs.digital_guide?.title ||
          `${fallback.title} Insider Cheat Sheet PDF`,
        price_usd:
          typeof rawGuide?.price_usd === "number" &&
          Number.isFinite(rawGuide.price_usd) &&
          rawGuide.price_usd >= 1 &&
          rawGuide.price_usd <= 299
            ? Math.round(rawGuide.price_usd)
            : fallback.offer_configs.digital_guide?.price_usd ?? 19,
      }
    : undefined;

  const targetCountNum = Number(raw.mvd_scope?.target_listing_count ?? 0);

  const sanitizeStringList = (
    input: unknown,
    fallbackList: string[] | undefined,
    maxItemLen: number,
    maxCount: number
  ): string[] => {
    const source = Array.isArray(input) ? input : fallbackList ?? [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const rawItem of source) {
      const trimmed = String(rawItem ?? "").trim();
      if (!trimmed || trimmed.length > maxItemLen) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(trimmed);
      if (out.length >= maxCount) break;
    }
    return out;
  };

  const cleanAdvertisers = sanitizeStringList(
    raw.advertiser_prospects,
    fallback.advertiser_prospects,
    80,
    8
  );
  const cleanMagnets = sanitizeStringList(
    raw.tool_or_magnet_ideas,
    fallback.tool_or_magnet_ideas,
    120,
    5
  );

  return {
    project_slug: toDirectorySlug(raw.project_slug || fallback.project_slug),
    title: String(raw.title ?? "").trim() || fallback.title,
    monetization_play: playMode,
    enabled_channels: channels,
    sensitive_topic_no_ads: sensitiveNoAds,
    mvd_scope: {
      region_label:
        String(raw.mvd_scope?.region_label ?? "").trim() ||
        fallback.mvd_scope.region_label,
      target_listing_count:
        Number.isFinite(targetCountNum) && targetCountNum >= 20
          ? Math.round(targetCountNum)
          : fallback.mvd_scope.target_listing_count,
      url_pattern:
        String(raw.mvd_scope?.url_pattern ?? "").trim() ||
        fallback.mvd_scope.url_pattern,
    },
    sweaty_data_attributes:
      cleanAttrs.length >= 3 ? cleanAttrs : fallback.sweaty_data_attributes,
    target_queries:
      cleanQueries.length > 0 ? cleanQueries : fallback.target_queries,
    offer_configs: {
      affiliate_partners:
        channels.includes("affiliate") && cleanPartners.length > 0
          ? cleanPartners
          : channels.includes("affiliate")
            ? fallback.offer_configs.affiliate_partners
            : [],
      ...(digitalGuide ? { digital_guide: digitalGuide } : {}),
      has_listed_websites_for_badges:
        typeof raw.offer_configs?.has_listed_websites_for_badges === "boolean"
          ? raw.offer_configs.has_listed_websites_for_badges
          : fallback.offer_configs.has_listed_websites_for_badges,
    },
    ...(cleanAdvertisers.length > 0
      ? { advertiser_prospects: cleanAdvertisers }
      : {}),
    ...(cleanMagnets.length > 0
      ? { tool_or_magnet_ideas: cleanMagnets }
      : {}),
  };
}

export function buildDeterministicDirectoryManifest(
  concept: HydratedConcept
): DirectoryBuilderManifest {
  const p5 = concept.pillars.find((p) => p.pillarNumber === 5);
  const ml = p5?.synthesis?.monetization_likelihood;
  const sensitiveNoAds = detectSensitiveTopicNoAds(concept);

  let enabledChannels: DirectoryBuilderChannel[] = [];
  if (ml?.channels && ml.channels.length > 0) {
    enabledChannels = ml.channels
      .filter(
        (c) =>
          (c.likelihood === "high" || c.likelihood === "medium") &&
          VALID_CHANNELS.has(c.channel as DirectoryBuilderChannel)
      )
      .map((c) => c.channel as DirectoryBuilderChannel);
  }

  if (enabledChannels.length === 0) {
    const monText = `${concept.brief?.monetization_model ?? ""} ${
      concept.goals?.custom_goal_statement ?? ""
    } ${concept.title}`.toLowerCase();
    const billing = concept.goals?.target_billing_models ?? [];
    if (
      /\b(ads?|rpm|mediavine|traffic)\b/.test(monText) ||
      billing.includes("ads_affiliate_listings")
    ) {
      enabledChannels.push("display_ads");
    }
    if (
      /\b(affiliates?|booking|vrbo|viator|ancestry|partners?|chewy|amazon)\b/.test(
        monText
      ) ||
      billing.includes("ads_affiliate_listings")
    ) {
      enabledChannels.push("affiliate");
    }
    if (
      /\b(guides?|pdfs?|cheat\s*sheets?|ebooks?|toolkits?|workbooks?)\b/.test(
        monText
      ) ||
      billing.includes("one_time_purchase")
    ) {
      enabledChannels.push("digital_guide");
    }
    if (/\b(leads?|featured|listings?|vets?|contractors?|claims?)\b/.test(monText)) {
      enabledChannels.push("lead_gen_listings");
    }
  }

  if (sensitiveNoAds) {
    enabledChannels = enabledChannels.filter((c) => c !== "display_ads");
  }
  if (enabledChannels.length === 0) {
    enabledChannels = sensitiveNoAds
      ? ["affiliate", "digital_guide", "lead_gen_listings"]
      : ["affiliate", "digital_guide", "display_ads"];
  }

  const monetizationPlay = mapPlayMode(ml?.monetization_play, enabledChannels);
  const mvdScope = extractMvdRegionAndCount(concept);
  const digitalGuide = inferDigitalGuideConfig(concept, enabledChannels);
  const advertiserProspects = extractAdvertiserProspects(concept);
  const toolOrMagnetIdeas = extractToolOrMagnetIdeas(concept);

  return {
    project_slug: toDirectorySlug(concept.title || concept.slug),
    title: concept.title,
    monetization_play: monetizationPlay,
    enabled_channels: Array.from(new Set(enabledChannels)),
    sensitive_topic_no_ads: sensitiveNoAds,
    mvd_scope: mvdScope,
    sweaty_data_attributes: inferDefaultSweatyAttributes(concept),
    target_queries: extractTargetQueries(concept),
    offer_configs: {
      affiliate_partners: enabledChannels.includes("affiliate")
        ? inferAffiliatePartners(concept)
        : [],
      ...(digitalGuide ? { digital_guide: digitalGuide } : {}),
      has_listed_websites_for_badges: detectHasListedWebsitesForBadges(concept),
    },
    ...(advertiserProspects.length > 0
      ? { advertiser_prospects: advertiserProspects }
      : {}),
    ...(toolOrMagnetIdeas.length > 0
      ? { tool_or_magnet_ideas: toolOrMagnetIdeas }
      : {}),
  };
}

export async function generateDirectoryManifest(
  concept: HydratedConcept,
  options?: { refineWithAi?: boolean }
): Promise<{
  manifest: DirectoryBuilderManifest;
  source: "ai_refined" | "deterministic";
  warnings: string[];
}> {
  const deterministic = buildDeterministicDirectoryManifest(concept);
  const warnings: string[] = [];

  const offline = (await getOfflineDemoMode()) || !isGeminiConfigured();
  if (options?.refineWithAi === false || offline) {
    return { manifest: deterministic, source: "deterministic", warnings };
  }

  const p4 = concept.pillars.find((p) => p.pillarNumber === 4);
  const p5 = concept.pillars.find((p) => p.pillarNumber === 5);
  const p6 = concept.pillars.find((p) => p.pillarNumber === 6);
  const p7 = concept.pillars.find((p) => p.pillarNumber === 7);

  const hasSubstantivePillars = Boolean(
    p4?.synthesis || p5?.synthesis || p6?.synthesis || p7?.synthesis
  );
  if (!hasSubstantivePillars) {
    warnings.push(
      "Pillars 4–7 have not been run yet; exported using Step 0 Concept Brief defaults."
    );
    return { manifest: deterministic, source: "deterministic", warnings };
  }

  const systemInstruction = `You extract a clean, production-ready Directory Website Builder handoff JSON manifest from a validated Concept Validator dossier.

STRICT OUTPUT RULES:
- Return ONLY valid JSON matching the exact schema below.
- "monetization_play": MUST be one of "game_1_traffic" | "game_2_leadgen" | "digital_guide_led" | "hybrid".
- "enabled_channels": subset of ["display_ads", "affiliate", "digital_guide", "lead_gen_listings"]. If "sensitive_topic_no_ads" is true, NEVER include "display_ads".
- "sweaty_data_attributes": extract the 5–7 exact physical-world or domain-specific attributes identified in Pillar 4 / Pillar 6 that Google Maps misses. Use clean snake_case "key", human "label", and "type" strictly from ("boolean" | "number" | "string" | "enum" | "currency" | "range" | "date").
- "target_queries": up to 8 real buyer search queries from Pillar 4 / dataforseo keywords (never invent search metrics).
- "offer_configs.affiliate_partners": 2–5 specific affiliate partners or categories mentioned in Pillar 5 (each <= 40 chars).
- "offer_configs.digital_guide": include if "digital_guide" is in enabled_channels, with realistic price_usd ($9–$39).
- "offer_configs.has_listed_websites_for_badges": true if listed entities are businesses/venues that typically have websites (so BaaS HTML badges work), false for unmanned public landmarks/trails/registries.
- "mvd_scope": 1-state or 1-region initial launch scope from Pillar 7 / Brief (100–300 listings).
- "advertiser_prospects" (optional): up to 8 non-aggregator Google Ads buyer domains surfaced in Pillar 4 / Pillar 5 for featured-listing or sponsor outreach.
- "tool_or_magnet_ideas" (optional): 1–3 concise non-listing tool, calculator, comparison, or link-magnet page ideas from Pillar 4 / Pillar 6.

JSON SCHEMA:
{
  "project_slug": "kebab-case-slug",
  "title": "Directory Title",
  "monetization_play": "game_1_traffic" | "game_2_leadgen" | "digital_guide_led" | "hybrid",
  "enabled_channels": ["display_ads" | "affiliate" | "digital_guide" | "lead_gen_listings"],
  "sensitive_topic_no_ads": boolean,
  "mvd_scope": {
    "region_label": "e.g., Northern California or Texas",
    "target_listing_count": number,
    "url_pattern": "/state/[city]/" or "/region/[slug]/"
  },
  "sweaty_data_attributes": [
    { "key": "snake_case_key", "label": "Human Filter Label", "type": "boolean" | "number" | "string" | "enum" | "currency" | "range" | "date" }
  ],
  "target_queries": ["string"],
  "offer_configs": {
    "affiliate_partners": ["string"],
    "digital_guide": { "title": "string", "price_usd": number },
    "has_listed_websites_for_badges": boolean
  },
  "advertiser_prospects": ["optional domain string"],
  "tool_or_magnet_ideas": ["optional concise page idea string"]
}`;

  const prompt = `CONCEPT TITLE: ${concept.title}
SLUG: ${concept.slug}
STEP 0 CONCEPT BRIEF:
${JSON.stringify(sanitizeBriefForPrompt(concept.brief), null, 2)}

CONCEPT GOALS & OVERRIDES:
${JSON.stringify(concept.goals ?? {}, null, 2)}

PILLAR 4 SYNTHESIS (Competition, Standout Edge & Sweaty Data):
${JSON.stringify(p4?.synthesis ?? null, null, 2)}

PILLAR 5 SYNTHESIS (Monetization Likelihood & Channels):
${JSON.stringify(p5?.synthesis ?? null, null, 2)}

PILLAR 6 SYNTHESIS (Growth, Linkability/Badges & Platform Risk):
${JSON.stringify(p6?.synthesis ?? null, null, 2)}

PILLAR 7 SYNTHESIS (1-State MVD 14-Day Test Plan):
${JSON.stringify(p7?.synthesis ?? null, null, 2)}

DETERMINISTIC FALLBACK BASELINE:
${JSON.stringify(deterministic, null, 2)}`;

  try {
    const { data } = await generateStructuredJson<Partial<DirectoryBuilderManifest>>({
      tier: "fast",
      thinkingLevel: "low",
      systemInstruction,
      prompt,
      attemptTimeoutMs: 30_000,
    });

    const sanitized = sanitizeDirectoryManifest(data, deterministic);
    return { manifest: sanitized, source: "ai_refined", warnings };
  } catch (err) {
    warnings.push(
      `AI manifest refinement fell back to deterministic extraction (${
        err instanceof Error ? err.message : "unknown error"
      }).`
    );
    return { manifest: deterministic, source: "deterministic", warnings };
  }
}

export function encodeManifestForUrlHash(
  manifest: DirectoryBuilderManifest
): string {
  const json = JSON.stringify(manifest);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  const b64 = btoa(binary);
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
