# Developer Brief: Alignment Spec Between **Concept Validator** & **Directory Website Builder**

This brief defines the product, data, SEO, and monetization alignment between **Concept Validator** (upstream validation & blueprint underwriting) and the **Directory Website Builder** (downstream site scaffolding, enrichment, and launch).

---

## 1. System Boundary & Workflow Handoff
- **Upstream (`Concept Validator`):** Evaluates niche viability (`GO` / `PIVOT` / `NO-GO`), assigns a **Monetization Play Mode**, identifies 5–7 **"Sweaty Data"** moat attributes, surfaces real buyer search phrases, and outputs a scoped **1-State / 1-Region Minimum Viable Directory (MVD)** 14-day test plan.
- **Downstream (`Directory Website Builder`):** Takes a validated directory concept and generates/deploys a fast, low-maintenance MVD website (`100–300` enriched listings first, scalable nationwide later) structured to pass Concept Validator's Pillar 4–7 criteria out of the box.

---

## 2. Support All 4 Monetization Play Modes (Not Just Display Ads)
Do **not** assume every directory is a pure high-volume display-ad site. Concept Validator classifies directory concepts into four play modes (`monetization_play`), and the builder must support all four cleanly:

| Play Mode Key | Strategy | Primary Conversion Layout | Volume Profile |
| :--- | :--- | :--- | :--- |
| `game_1_traffic` | **Traffic & RPM + Adjacent Affiliates** | Long-scroll regional Pillar Pages, high ad viewability, Day-1 outbound affiliate cards | Requires 10k+ US search cluster / 30k–50k+ visits for ad scale; `$0.00` head-term CPC is normal |
| `game_2_leadgen` | **Lead-Gen & Featured Listings** | Direct quote/inquiry routing form, phone/click tracking, self-serve "Claim / Feature Listing" Stripe checkout | Works in **sub-10k** high-intent local niches (`$25–$100+/lead` or `$49–$199/mo` featured spots) |
| `digital_guide_led` | **Digital Guides & Insider Cheat Sheets** | Inline `$9–$39` PDF / toolkit offer cards inside high-intent comparison & pillar pages | Works in **sub-10k** niches (1.5%–3% conversion = `$150–$900` per 1,000 visitors) |
| `hybrid` | **Multi-Stream Stack** | Combines 2–4 modules simultaneously (e.g., Day-1 Affiliates + `$19` Guide + Featured Listings while scaling toward ad thresholds) | Balanced cash flow early + compounding RPM later |

---

## 3. Data Model Requirement: Typed "Sweaty Data" Attributes (5–7 Filters)
Generic `Name / Address / Phone / Hours` directories fail against Google Maps and Google AI Overviews. Every generated directory project must support a custom **Sweaty Data Schema**:

- **5–7 Custom Typed Fields per Niche:** Support structured attributes (booleans, enums, numeric ranges, fees, certifications, dates)—not just free-text tags or a single description blob.
  - *Example (Dog-Friendly Cabins):* `fence_height_ft`, `max_dog_count`, `weight_cap_lbs`, `pet_fee_usd`, `breed_restrictions`, `nearest_offleash_miles`.
  - *Example (Pet Euthanasia / End-of-Life):* `in_home_service`, `service_radius_miles`, `base_fee_range`, `after_hours_available`, `cremation_partners`, `emergency_response_window`.
- **Front-End Utility:** Render interactive faceted filters, comparison tables/badges, and clear filter-chip summaries above the fold on hub pages.
- **No Fabricated Specs:** Support explicit `unknown` / `Unverified` states and a `last_verified_at` timestamp so missing physical-world attributes stay honest until scraped or manually verified.
- **Ingestion Pipeline:** Allow importing raw base listings (CSV/JSON from Outscraper, Apify, or public state registries) and enriching those 5–7 attributes via AI extraction or bulk editor before publishing.

---

## 4. Site & SEO Architecture Requirements (Matching Pillars 4 & 6)
1. **Static Pillar-Page Hubs First (Avoid Thin Single-Listing Islands):**
   - Consolidate local listings into structured `/state/` and `/city/` (or `/region/` / `/topic/`) **Pillar Pages** containing scannable lists, comparison matrices, and local context.
   - *Why:* Longer structured scrolling pages improve both decision speed for users and scroll-depth viewability for Game 1 display ads—while avoiding Google thin-content penalties common with 1-listing stub pages.
2. **Semantic Headings & Buyer Language:**
   - Map `H1` / `H2` / `H3` headings directly to the validated buyer search queries and `People Also Ask` questions carried over from Concept Validator Pillar 4.
3. **Built-In Structured Data (JSON-LD):**
   - Emit `ItemList` schema on every pillar/hub page, `FAQPage` schema on cost/rule/comparison Q&A sections, and `LocalBusiness` / `Place` where appropriate.
4. **MVD Scoping Switch (1-State / 1-Region Launch):**
   - Support publishing **1 state or 1 region first** (`100–300` deeply enriched listings) with clean canonical URLs and a dynamic `/sitemap.xml` so Google Search Console indexing and impressions can be tested within 14 days before scaling nationwide.

---

## 5. Modular 4-Stream Monetization Components (Matching Pillar 5)
Make each revenue stream an independent, toggleable module per directory site:

1. **Display Ads (`display_ads`)**
   - Clean responsive ad-slot containers + header/script injection toggle (disabled by default during Day-1 `<10k` traffic launch to maximize speed and UX; ready to flip on for Journey by Mediavine at `~10k` sessions/mo or Mediavine/Raptive at `50k+`).
   - Include a **Sensitive-Topic / YMYL suppression flag** (per page or site-wide) so ad slots can stay cleanly off on sensitive medical/grief pages where ad networks restrict fill or hurt conversion on guides/leads.
2. **Adjacent Affiliates (`affiliate`)**
   - Reusable contextual affiliate CTA cards, comparison-row buttons, and outbound link wrapping (`rel="sponsored noopener noreferrer"`, UTM params, and outbound click event logging).
   - Ready from **Day 1** even when head-keyword CPC is `$0.00` (e.g., Booking/VRBO/Hipcamp on travel/battlefield pages, Ancestry/genealogy on history pages, memorial/care products on pet end-of-life pages).
3. **Digital Guides & Insider Cheat Sheets (`digital_guide`)**
   - Native "Insider Guide / Pre-Visit Cheat Sheet (`$9–$39`)" embed module configurable **inline inside high-intent state/city pillar pages** as well as a dedicated guide landing block.
   - Wire directly to Stripe Payment Links / Gumroad / Lemon Squeezy checkout + automated post-purchase PDF/link delivery (zero manual fulfillment) and track checkout-click / purchase conversion per `1,000` pageviews.
4. **Lead Generation & Featured Listings (`lead_gen_listings`)**
   - Optional "Request Quote / Check Availability" lead capture form (with spam protection, routing metadata, and email/webhook notification) + self-serve **"Claim or Feature This Listing"** badge linking to a Stripe monthly subscription checkout (`$49–$199/mo`).

---

## 6. Growth, Linkability & 90%+ Passive Maintenance (Matching Pillar 6)
- **Automated Badging (BaaS) Module (Toggleable):**
  - When listed entries represent **businesses with websites** (e.g., mobile vets, remodelers, campgrounds), generate a copy-pasteable `"Featured / Verified on [Directory Name]"` HTML embed badge on each listing's claim/profile view to earn passive backlinks.
  - Keep this **off** for unmanned public entities (e.g., historic battlefields, public trails) where backlinks come from Reddit/Facebook community utility launches instead.
- **Zero-Labor Email Capture (Optional):**
  - If email opt-in is enabled, wire it strictly to an automated local digest or a one-time free mini-checklist lead magnet upselling the `$9–$39` digital guide—never require manual weekly newsletter writing.

---

## 7. Analytics & 14-Day Smoke-Test Telemetry (Matching Pillar 7)
To evaluate Concept Validator's 14-day Pass/Kill gates without guesswork, every launched MVD should ship with:
- Instant **Google Search Console** meta-tag / DNS verification field and `/sitemap.xml` generation.
- Lightweight event tracking for:
  1. Outbound **Affiliate clicks** (by page and partner),
  2. **Digital Guide CTA clicks** and completed checkouts,
  3. **Lead form submissions** and `"Claim / Feature Listing"` clicks.

---

## 8. Recommended Handoff Schema (Future Direct Import)
If we later wire an automated **Export Blueprint -> Directory Builder** integration, the builder should accept a JSON manifest structured like this:

```json
{
  "project_slug": "dog-friendly-cabins-norcal",
  "title": "NorCal Fenced-Yard Dog Cabin & Trail Atlas",
  "monetization_play": "hybrid",
  "enabled_channels": ["affiliate", "digital_guide", "display_ads"],
  "sensitive_topic_no_ads": false,
  "mvd_scope": {
    "region_label": "Northern California",
    "target_listing_count": 150,
    "url_pattern": "/region/[slug]/"
  },
  "sweaty_data_attributes": [
    { "key": "fence_height_ft", "label": "Fence Height (ft)", "type": "number" },
    { "key": "max_dogs", "label": "Max Dogs Allowed", "type": "number" },
    { "key": "weight_cap_lbs", "label": "Weight Cap", "type": "string" },
    { "key": "pet_fee_usd", "label": "Total Pet Fee", "type": "number" },
    { "key": "offleash_trail_miles", "label": "Nearest Off-Leash Trail (mi)", "type": "number" },
    { "key": "breed_bans", "label": "Breed Restrictions", "type": "boolean" }
  ],
  "target_queries": [
    "fenced yard dog friendly cabins northern california",
    "cabins no dog weight limit tahoe"
  ],
  "offer_configs": {
    "affiliate_partners": ["VRBO", "Booking.com", "Hipcamp"],
    "digital_guide": {
      "title": "NorCal Off-Leash Cabin & Trail Field Guide PDF",
      "price_usd": 17
    },
    "has_listed_websites_for_badges": true
  }
}
```

---

## Summary Checklist for the Builder Developer
1. **Treat Pillar Pages (`/state/`, `/city/`) as primary templates**, not just single-listing pages.
2. **Enforce 5–7 structured "Sweaty Data" fields + facet filters** per directory project.
3. **Ship modular toggles for all 4 revenue streams** (`display_ads` w/ YMYL flag, `affiliate`, `digital_guide` `$9–$39`, and `lead_gen_listings`).
4. **Support 1-state/1-region MVD launches** with day-1 JSON-LD (`ItemList`, `FAQPage`), `/sitemap.xml`, GSC verification, and outbound/guide/lead conversion tracking.
5. **Make BaaS embed badges toggleable** based on whether listed entities have websites.
