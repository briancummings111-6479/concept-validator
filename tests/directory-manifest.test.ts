import { createClient } from "@libsql/client";
import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { ensureDbReady, resetDbForTests } from "@/db";
import { pillarRuns } from "@/db/schema";
import { createConceptRecord, getConceptById } from "@/lib/concepts";
import {
  buildDeterministicDirectoryManifest,
  encodeManifestForUrlHash,
  generateDirectoryManifest,
  sanitizeDirectoryManifest,
  toDirectorySlug,
} from "@/lib/export/directory-manifest";
import {
  getDirectoryBuilderUrl,
  setDirectoryBuilderUrl,
  setOfflineDemoMode,
} from "@/lib/settings";
import { DEFAULT_DIRECTORY_BUILDER_URL } from "@/lib/types";

beforeEach(async () => {
  const client = createClient({ url: ":memory:" });
  resetDbForTests(client);
  await ensureDbReady();
  await setOfflineDemoMode(true);
});

describe("Niche-Directory-Builder handoff manifest", () => {
  it("suppresses display ads for YMYL / pet euthanasia directories and configures vet sweaty schema", async () => {
    const concept = await createConceptRecord({
      title: "Pacific Northwest In-Home Pet Euthanasia Directory",
      rawIntakeText:
        "Helping grieving pet families in Oregon and Washington find transparent in-home euthanasia vets with after-hours pricing.",
      businessArchetype: "marketplace_directory",
      brief: {
        target_customer: "Pet owners seeking peaceful in-home end-of-life vet care",
        core_problem_hypothesis:
          "Standard maps omit weekend urgent availability, travel radius, and base euthanasia fee.",
        delivery_mechanism:
          "Structured 150-listing regional vet directory + $19 End-of-Life Preparation Checklist PDF.",
        monetization_model:
          "Lead-gen featured vet listings, memorial urn affiliates, and $19 digital guide.",
        founder_background:
          "Solo builder avoiding YMYL ad-network policy bans on sensitive end-of-life pages.",
      },
    });

    const manifest = buildDeterministicDirectoryManifest(concept);

    expect(manifest.project_slug).toBe(
      "pacific-northwest-in-home-pet-euthanasia-directory"
    );
    expect(manifest.sensitive_topic_no_ads).toBe(true);
    expect(manifest.enabled_channels).not.toContain("display_ads");
    expect(manifest.enabled_channels).toEqual(
      expect.arrayContaining(["affiliate", "digital_guide", "lead_gen_listings"])
    );
    expect(manifest.mvd_scope.region_label).toBe("Pacific Northwest");
    expect(manifest.mvd_scope.target_listing_count).toBe(150);
    expect(manifest.offer_configs.digital_guide?.price_usd).toBe(19);
    expect(manifest.offer_configs.has_listed_websites_for_badges).toBe(true);
    expect(manifest.sweaty_data_attributes.length).toBeGreaterThanOrEqual(5);
    expect(
      manifest.sweaty_data_attributes.some((a) => a.key === "in_home_service")
    ).toBe(true);
  });

  it("disables BaaS website badges for unmanned Civil War battlefields while keeping travel & genealogy affiliates", async () => {
    const concept = await createConceptRecord({
      title: "US Civil War Battlefields & Genealogy Guide Directory",
      rawIntakeText:
        "Comprehensive state and county directory of unmanned historic Civil War battlefields and accessible trails in Virginia.",
      businessArchetype: "marketplace_directory",
      brief: {
        target_customer: "Heritage travelers & Civil War genealogy researchers",
        core_problem_hypothesis:
          "Unmanned historic monuments have no websites and Google Maps misses RV parking and paved trail grades.",
        delivery_mechanism:
          "Virginia 1-state / county MVD directory + $15 Pre-Trip Battlefield Kit PDF.",
        monetization_model:
          "Display ads (Mediavine Journey), Ancestry genealogy affiliates, Booking.com & Viator travel links, and digital guide.",
        founder_background:
          "Solo publisher targeting long-tail county SEO pages with zero outbound sales.",
      },
    });

    const manifest = buildDeterministicDirectoryManifest(concept);

    expect(manifest.sensitive_topic_no_ads).toBe(false);
    expect(manifest.enabled_channels).toContain("display_ads");
    expect(manifest.enabled_channels).toContain("affiliate");
    expect(manifest.offer_configs.has_listed_websites_for_badges).toBe(false);
    expect(manifest.offer_configs.affiliate_partners).toEqual(
      expect.arrayContaining(["Ancestry", "Booking.com", "Viator"])
    );
    expect(manifest.mvd_scope.region_label).toBe("Virginia");
    expect(manifest.mvd_scope.url_pattern).toBe("/[state]/[county]/");
  });

  it("sanitizes untrusted AI manifest fields and enforces schema invariants", async () => {
    const concept = await createConceptRecord({
      title: "California Dog-Friendly Cabins Directory",
      rawIntakeText: "Northern California cabins with fenced yards.",
      businessArchetype: "marketplace_directory",
      brief: {
        target_customer: "Dog owners booking weekend cabin trips",
        core_problem_hypothesis: "OTAs hide fence heights and total pet fees.",
        delivery_mechanism: "Directory + $19 Pre-Trip Checklist PDF.",
        monetization_model: "VRBO affiliates + digital guide + display ads.",
        founder_background: "Solo operator building SEO city hubs with no cold outreach.",
      },
    });

    const fallback = buildDeterministicDirectoryManifest(concept);
    const cleaned = sanitizeDirectoryManifest(
      {
        project_slug: "My Bad!! Slug Name",
        monetization_play: "direct_product" as unknown as "digital_guide_led",
        sensitive_topic_no_ads: true,
        enabled_channels: ["display_ads", "digital_guide", "affiliate"],
        sweaty_data_attributes: [
          { key: "1bad Key!", label: "Fence Height (ft)", type: "float" as never },
          { key: "Pet Fee ($)", label: "Pet Fee", type: "price" as never },
          { key: "Yard Fenced?", label: "Fully Fenced Yard", type: "yes/no" as never },
          { key: "Weight Cap", label: "Max Dog Weight", type: "number" },
          { key: "Extra 5", label: "Extra 5", type: "string" },
          { key: "Extra 6", label: "Extra 6", type: "string" },
          { key: "Extra 7", label: "Extra 7", type: "string" },
          { key: "Extra 8", label: "Should Be Capped", type: "string" },
        ],
        offer_configs: {
          affiliate_partners: ["VRBO", "Booking.com"],
          digital_guide: { title: "Dog Cabin Guide", price_usd: 17.4 },
          has_listed_websites_for_badges: true,
        },
      },
      fallback
    );

    expect(cleaned.project_slug).toBe("my-bad-slug-name");
    expect(cleaned.enabled_channels).not.toContain("display_ads");
    expect(cleaned.monetization_play).toBe("digital_guide_led");
    expect(cleaned.sweaty_data_attributes).toHaveLength(7);
    expect(cleaned.sweaty_data_attributes[0].key).toBe("attr_1_1bad_key");
    expect(cleaned.sweaty_data_attributes[0].type).toBe("string");
    expect(cleaned.sweaty_data_attributes[1].type).toBe("currency");
    expect(cleaned.sweaty_data_attributes[2].type).toBe("boolean");
    expect(cleaned.offer_configs.digital_guide?.price_usd).toBe(17);
  });

  it("encodes UTF-8 manifests to URL-safe base64url hash payloads and respects offline generation", async () => {
    const concept = await createConceptRecord({
      title: "Senior Dog—Friendly Cabins’ Hub",
      rawIntakeText: "Accessible cabins for senior dogs in Colorado.",
      businessArchetype: "marketplace_directory",
      brief: {
        target_customer: "Senior dog owners",
        core_problem_hypothesis: "Stairs aren't listed on VRBO.",
        delivery_mechanism: "150 listings in Colorado + PDF checklist.",
        monetization_model: "VRBO affiliates + $15 digital guide.",
        founder_background: "Side project operator verifying accessibility data.",
      },
    });

    const result = await generateDirectoryManifest(concept, { refineWithAi: true });
    expect(result.source).toBe("deterministic");

    const hashToken = encodeManifestForUrlHash(result.manifest);
    expect(hashToken).not.toMatch(/[+/=]/);

    // Verify UTF-8 round-trip decoding matches Node Buffer base64url decode
    const normalizedB64 = hashToken.replace(/-/g, "+").replace(/_/g, "/");
    const decodedJson = Buffer.from(normalizedB64, "base64").toString("utf8");
    expect(JSON.parse(decodedJson)).toEqual(result.manifest);
    expect(toDirectorySlug(concept.title)).toBe("senior-dog-friendly-cabins-hub");
  });

  it("persists and sanitizes the Directory Builder handoff URL in settings", async () => {
    expect(await getDirectoryBuilderUrl()).toBe(DEFAULT_DIRECTORY_BUILDER_URL);

    const saved = await setDirectoryBuilderUrl(
      "https://niche-directory-builder.vercel.app///"
    );
    expect(saved).toBe("https://niche-directory-builder.vercel.app");
    expect(await getDirectoryBuilderUrl()).toBe(
      "https://niche-directory-builder.vercel.app"
    );

    const rejected = await setDirectoryBuilderUrl("javascript:alert(1)");
    expect(rejected).toBe(DEFAULT_DIRECTORY_BUILDER_URL);
  });

  it("extracts advertiser_prospects and tool_or_magnet_ideas from Pillars 4 and 6 and sanitizes/caps them cleanly", async () => {
    const concept = await createConceptRecord({
      title: "Remote Nurse Jobs Board",
      rawIntakeText: "Niche remote RN job board in Texas and Florida.",
      businessArchetype: "marketplace_directory",
      brief: {
        target_customer: "Registered nurses seeking remote clinical triage jobs",
        core_problem_hypothesis: "General boards hide compact-license and specialty tags.",
        delivery_mechanism: "State & specialty job board + $19 compact license guide.",
        monetization_model: "Featured employer posts and digital career kit.",
        founder_background: "Solo operator.",
      },
    });

    const db = await ensureDbReady();
    await db
      .update(pillarRuns)
      .set({
        synthesisJson: JSON.stringify({
          headline: "Split market with low-DR specialty openings",
          summary: "Direct staffing advertisers bid on specialty nurse terms.",
          key_findings: [],
          market_service_snapshot: {
            service_balance: "split_market",
            service_balance_label: "Split Market",
            crowding_level: "moderate",
            diagnosis_summary: "Specialty pages show DR <= 15 proof.",
            ai_answer_summary: "AI cites broad boards.",
            queries_tested: [],
            discovered_buyer_terms: [],
            non_aggregator_advertisers: ["vivian.com", "HCAHealthcare.com"],
          },
          ai_score_rationale: "Good opening.",
        }),
        evidenceBundleJson: JSON.stringify([
          {
            id: "dfs-serp-snap-1",
            quote_or_fact: "Direct advertisers: vivian.com, triage-staffing.com",
            source_type: "dataforseo_serp",
            source_label: "Google SERP Snapshot",
            metadata: {
              signal_kind: "serp_snapshot",
              non_aggregator_advertisers: "VIVIAN.COM, triage-staffing.com, trustedhealth.com",
            },
            created_at: new Date().toISOString(),
          },
        ]),
      })
      .where(
        and(eq(pillarRuns.conceptId, concept.id), eq(pillarRuns.pillarNumber, 4))
      );

    await db
      .update(pillarRuns)
      .set({
        synthesisJson: JSON.stringify({
          headline: "Build license lookup and pay-by-state link magnets",
          summary: "Tools and state data reports drive links without cold outreach.",
          key_findings: [
            {
              heading: "Non-Listing Tool / Link Magnet Wedge",
              bullets: [
                "State Nursing License Lookup Tool linking directly to each state remote RN hub",
                "Remote Nurse Pay by State Data Report built from live board listings",
                "Compact License vs Non-Compact State Comparison",
                "Extra 4th idea that should be capped at 3",
              ],
              external_vs_founder: "external_evidence",
            },
          ],
          ai_score_rationale: "Strong organic magnet path.",
        }),
      })
      .where(
        and(eq(pillarRuns.conceptId, concept.id), eq(pillarRuns.pillarNumber, 6))
      );

    const hydrated = (await getConceptById(concept.id))!;
    const manifest = buildDeterministicDirectoryManifest(hydrated);

    expect(manifest.advertiser_prospects).toEqual([
      "vivian.com",
      "HCAHealthcare.com",
      "triage-staffing.com",
      "trustedhealth.com",
    ]);
    expect(manifest.tool_or_magnet_ideas).toHaveLength(3);
    expect(manifest.tool_or_magnet_ideas?.[0]).toContain("State Nursing License Lookup Tool");

    const sanitized = sanitizeDirectoryManifest(
      {
        advertiser_prospects: [
          "vivian.com",
          "VIVIAN.COM",
          " ",
          "a1.com",
          "a2.com",
          "a3.com",
          "a4.com",
          "a5.com",
          "a6.com",
          "a7.com",
          "a8.com",
        ],
        tool_or_magnet_ideas: [
          "License Lookup Tool",
          "license lookup tool",
          "Pay Calculator",
          "Cost Report",
          "Comparison Guide",
          "Checklist Tool",
          "Should be capped 6th",
        ],
      },
      manifest
    );
    expect(sanitized.advertiser_prospects).toHaveLength(8);
    expect(sanitized.tool_or_magnet_ideas).toHaveLength(5);

    const sanitizedEmpty = sanitizeDirectoryManifest(
      { advertiser_prospects: [], tool_or_magnet_ideas: [] },
      { ...manifest, advertiser_prospects: [], tool_or_magnet_ideas: [] }
    );
    expect(sanitizedEmpty.advertiser_prospects).toBeUndefined();
    expect(sanitizedEmpty.tool_or_magnet_ideas).toBeUndefined();
  });
});
