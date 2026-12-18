# DirectoryPlays CSV Evaluation Guide (All 20 Columns)

When you click **Export** on [directoryplays.com/plays/](https://directoryplays.com/plays/), DirectoryPlays downloads a 20-column UTF-8 CSV file (`CRLF` line endings, RFC 4180 double-quoted text, `; `-separated multi-value cells, and `yes` / blank boolean flags).

This guide explains how to evaluate **every single column** against Concept Validator's underwriting standards (`$500–$2,000/mo` solo-operator cash flow, zero cold calling, 1-State Minimum Viable Directory scope, and **Sweaty Data** moats)—and documents exactly how [directoryplays-parser.ts](../src/lib/directoryplays-parser.ts) interprets each column when you import a CSV into `/concepts/new`.

---

## Quick Triage: The 60-Second Pre-Import Filter

Before digging into every row of a multi-play export, apply four quick checks:

1. **Check Proof Reality (Cols 12–17: `How the proof site makes money` through `Money proof details (price and what for)`), NOT Col 18 (`How you could earn (our plan)`).** DirectoryPlays tags ~99.7% of plays (`1,485 / 1,490`) as `Display ads` in Column 18 (`How you could earn (our plan)`)—even when the proof site wins with `$249/mo` featured listings or `$12–$39` digital guides.
2. **Verify Low-DR Access (Col 8: `Proof site DR` & Col 10: `Lowest DR on page one`).** Prioritize rows where `Proof site DR <= 20` **or** `Lowest DR on page one <= 15` (and cross-check why if one is low and the other is high).
3. **Read `Proof site visits a month` (Col 7) Alongside `Proof site age (months)` (Col 9).** `2,000+` visits/mo inside `4–12` months beats `10,000` visits/mo on a `12-year-old` DR 40 incumbent.
4. **Screen Out YMYL / Currency / Decay Traps Early.** Medical/grief niches (e.g., *GLP-1 Clinics*, *Pet Cremation*) require suppressing display ads; non-USD proof prices (e.g., `pesos`, `KES`) signal non-Tier-1 economics.

---

## Step-by-Step Operator Evaluation SOP (Frey Chu Playbook)

Treat a DirectoryPlays CSV export as an elimination funnel, not a brainstorm list. Three operator rules govern every cut below:

1. **Hunt "bounties," not inventions.** A bounty is a small, dated, or under-monetized site already pulling Google traffic. If a weak site ranks today, you can beat it with cleaner architecture and richer data.
2. **Ignore Column 18 (`How you could earn (our plan)`).** Underwrite what proof sites *actually* sell in Columns 12–17 (`How the proof site makes money` through `Money proof details (price and what for)`), not DirectoryPlays' `Display ads` default.
3. **Google Maps is your floor, not your product.** Generic Name/Address/Phone listings fail. Every survivor must save users time, save them money, or help them earn money using **5–7 structured "Sweaty Data" filters** that Maps hides.

### Step 0: Load the CSV and Add 3 Helper Columns (5 Minutes)

Open the UTF-8 CSV in Google Sheets or Excel. Freeze Row 1 and Columns `A–B` (`Title`, `Kind`), turn on column filters, and add three calculated columns in `U`, `V`, and `W`:

| Helper Col | Header | Formula (Row 2) | What It Catches |
| :--- | :--- | :--- | :--- |
| `U` | `Velocity` | `=IF(I2>0, G2/I2, 0)` | Visits gained per month of site age (`Col 7: Proof site visits a month` / `Col 9: Proof site age (months)`). Separates fast modern winners (`>= 250–300`) from 10-year-old legacy relics. |
| `V` | `Cluster Multiplier` | `=IF(E2>0, G2/E2, 0)` | `Proof site visits / Monthly searches` (`Col 7: Proof site visits a month` / `Col 5: Monthly searches`). Exposes deep long-tail clusters hiding behind tiny head terms (`> 1.5x`). |
| `W` | `Ecosystem Count` | `=COUNTIF($F$2:$F, F2)` | Flags duplicate domains (`Col 6: Proof site`). Treat multi-row domains (e.g., `finda.sale`) as one competitor ecosystem, not separate market proofs. |

*Note on `Col 19 (Saved)`:* Keep it visible as a personal bookmark, but never exempt a `Saved = yes` row from the elimination gates below.

### Step 1: First-Pass Quantitative Purge (Cut 80–90% in 10 Minutes)

Apply these spreadsheet filters in order before opening a single website:

1. **Lock `Col 3 (Confidence)` to `Proven`.** Save `Promising` for a second pass when hunting adjacent "layered" niches; cut `Bet` and cut `Challenge` unless you hold an unfair data moat.
2. **Filter for Low-DR Access (`Col 8: Proof site DR` & `Col 10: Lowest DR on page one`).** Keep rows where `Proof site DR (H) <= 20` **OR** `Lowest DR on page one (J) <= 15` (`<= 10` on both is gold). If `Proof site DR` is low (`<= 10`) while `Lowest DR on page one` is high (`> 25`), keep only if `Cluster Multiplier (V) >= 1.5x` (long-tail win); otherwise cut.
3. **Enforce Recency & Velocity (`Col 9: Proof site age (months)` & `Col 11: Grew fast`).** Sort `Grew fast (K) = yes` (`< 18` months old and `2,000+` visits/mo) to the top—this proves post-AI-Overview SEO viability. Cut rows where `Proof site age (I) > 60` months unless `Lowest DR on page one (J) <= 15` proves new entrants still break in.
4. **Apply the Combined Demand Floor (`Col 5: Monthly searches` + `Col 7: Proof site visits a month`).** Never auto-cut low `Monthly searches (E)` alone if `Proof site visits (G)` proves a long-tail cluster (e.g., `70` MSV vs. `1,241/mo` visits). Cut only when **both** `Monthly searches (E) < 1,000` **AND** `Proof site visits (G) < 1,000`.
5. **Screen Out Currency, Friction & YMYL Traps (`Col 1: Title`, `Col 2: Kind`, `Col 17: Money proof details (price and what for)`).**
   * Cut non-USD proof pricing (`pesos`, `KES`, etc.) unless Tier-1 demand is obvious.
   * Favor `local` (1-State MVD + BaaS) and `online` (bypasses Map Pack); scrutinize `jobs` (two-sided cold start) and `events` (manual calendar churn unless automated).
   * Tag YMYL titles (*clinic*, *medical*, *cremation*, *therapy*, *funeral*) as **`NO ADS`** so they advance past Step 2 only on direct revenue.

### Step 2: Assign the Real Monetization Engine (Cols 12–17: `How the proof site makes money` through `Money proof details (price and what for)`)

Hide `Col 18 (How you could earn (our plan))` and audit `Cols 12–17` (`How the proof site makes money` through `Money proof details (price and what for)`). First, run the **Vaporware Audit on `Col 17 (Money proof details (price and what for))`**:
* Split mentally at `|| Similar sites:` so you don't confuse a DR 45 incumbent's pricing on the right with what a DR 8 newcomer converts on the left.
* Discount unlaunched offers (`"interest test, not yet on sale"`, `"marked Coming Soon"`, `"in development"`).

Slot each survivor into one of the four play modes in the [Play-Mode Evaluation Matrix](#play-mode-evaluation-matrix-matching-columns-to-concept-validator) (`game_1_traffic`, `game_2_leadgen`, `digital_guide_led`, or `hybrid`), or cut it. *Target count exiting Step 2: 10–15 rows.*

### Step 3: The 3-Minute "Bounty Teardown" (Col 6: `Proof site` & Col 20: `Link`)

For each remaining row, open `Col 6 (Proof site)` and `Col 20 (Link)` (the full DirectoryPlays brief) side by side and run four checks:

1. **The "Ugly Bounty" Test:** Pass slow, dated, or poorly filtered directories still pulling `2,000+` visits/mo. Kill VC-funded marketplaces, `.gov`/university portals, or broad media brands.
2. **The 3-Question Utility Filter:** Confirm the directory clearly **saves time**, **saves money**, or **helps users earn money**.
3. **The 5–7 "Sweaty Data" Moat Test:** Name **5–7 structured, filterable attributes** buyers care about that Google Maps buries (e.g., fee ranges, fence heights, weight caps, permits, turnaround times) and verify a scrapable/registry source (`FMCSA`, `NPPES`, `BLM`, websites, or AI extraction over reviews). If you cannot name 5 real non-NAP filters, cut the row.
4. **Maintenance Decay & Linkability Check:** Prefer low-decay venues/licensed trades over weekly-expiring promos. Confirm whether listed entities have websites for **Badge-as-a-Service (BaaS)** embed links vs. unmanned spots requiring Reddit/community distribution.

*Bonus move in `Col 20 (Link)`:* Check **Nearby niches** in the play brief—stepping one layer deeper (e.g., *Thrift Stores -> Scratch-and-Dent Appliance Outlets*) often cuts SEO friction while sharpening buyer intent. *Target count exiting Step 3: 3–5 finalists.*

### Step 4: Live Incognito SERP Audit (2 Minutes Per Finalist)

Search `Col 4 (Main search)`, `[niche] [mid-sized US city]`, and `[niche] directory` in a fresh US incognito window:

* **Directory Format Proof (Mandatory):** At least 1–2 real directory list pages must rank organically on Page 1. If Page 1 is exclusively Reddit threads, single-company sites, `.gov`, or e-commerce stores, cut it.
* **AI Overview Zero-Click Check:** Cut single-fact lookups fully answered above the fold; keep niches where buyers must compare 5–20 structured options.
* **Local Pack (`near me`) Reality:** If a 3-pack Map sits above organic #1, proceed only if directories rank immediately beneath it and your 5–7 Sweaty Data filters answer what the Map Pack hides.

### Step 5: Score Finalists on a 25-Point Cutline

Score your 3–5 finalists `1–5` across five criteria:

1. **Bounty Velocity & DR Access (`Cols 7–11: Proof site visits a month` through `Grew fast`):** `5` = `Grew fast = yes`, Proof DR `<= 10`, Page-1 Lowest DR `<= 10`.
2. **Direct Cash Proof (`Cols 12–17: How the proof site makes money` through `Money proof details (price and what for)`):** `5` = live self-serve USD pricing (`Col 15: Proof site shows its prices = yes`) or Tier-1 ad/affiliate/guide stack with zero vaporware.
3. **SERP & Zero-Click Safety (Step 4):** `5` = directories own Page 1, low AI Overview capture, strong `Cluster Multiplier`.
4. **Sweaty Data Moat & Passivity (Step 3):** `5` = 5–7 structured non-NAP attributes from scrapable/registry sources, low decay, BaaS-eligible.
5. **1-State MVD & Founder Fit:** `5` = launchable with `100–300` deeply enriched listings in 1 state/region within 14 days, zero cold calling, strong founder fit.

**Decision rule:** Archive anything under `18/25`. Import only your top `1–3` finalists (`20+/25`) into Concept Validator (`/concepts/new`) to run the Pillar 3–7 blind-spot checks listed at the end of this guide.

---

## Column-by-Column Evaluation Reference (Columns 1–20)

### 1. `Title`
* **Format:** Short human-readable directory name (e.g., `Barndominium Builders`, `Pet Cremation Services`).
* **How to Evaluate:**
  * Check whether the title implies **commercial businesses with websites** (e.g., *Builders*, *Clinics*, *Card Shops*) vs. **unmanned public entities or online lookups** (e.g., *Rockhounding Spots*, *Tractor Serial Number Lookup*, *Donation Drop Boxes*).
  * Check for **YMYL / sensitive keywords** (*clinic*, *medical*, *cremation*, *therapy*, *funeral*, *telehealth*) that restrict Google AdSense / Mediavine.
* **Concept Validator Mapping:** Becomes the concept `title` and triggers automatic YMYL ad-suppression and Badge-as-a-Service (BaaS) eligibility checks in `recommendDirectoryPlaysConfig()`.

### 2. `Kind`
* **Format:** Lowercase slug: `local`, `online`, `jobs`, or `events`.
* **How to Evaluate:**
  * **`local`:** Best for **1-State / 1-Region MVD** launches (`/state/city/` Pillar Pages) and `game_2_leadgen` featured spots, **but** carries higher **Google Maps / Local Pack** click-stealing risk—you must differentiate with 5–7 Sweaty Data filters.
  * **`online`:** Often bypasses Google Maps entirely and scales nationally from Day 1, **but** BaaS outreach badges usually do not apply (`hasListedWebsitesForBadges = false`) and Google AI Overviews may answer simple informational lookups directly.
  * **`events`:** Strong sponsorship/featured-event revenue (e.g., *Card Shows*, *Estate Sales*), **but** requires recurring calendar updates (verify whether data updates can be automated or organizer-submitted so maintenance stays 90%+ passive).
  * **`jobs`:** High-ticket job posts (`$99–$349+/post`), **but** watch for two-sided marketplace cold-start friction unless paired with automated job scraping.
* **Concept Validator Mapping:** `online` sets `hasListedWebsitesForBadges = false` (skipping BaaS HTML badges in Pillar 6/handoff); `local` enables Lead-Gen consideration when YMYL suppresses ads.

### 3. `Confidence`
* **Format:** Title-cased label: `Proven`, `Promising`, `Challenge`, or `Bet`.
* **How to Evaluate:**
  * **`Proven` (Best for first builds):** A small site already gets `1,000+` monthly Google visits. Lowest validation risk.
  * **`Promising`:** A related/adjacent site wins, meaning the exact wedge isn't proven yet—great for **nearby-niche** discovery if `Proof site visits` and `Proof site DR` look strong, but run Concept Validator Pillar 4 carefully.
  * **`Challenge`:** Real directories win, but bigger/older sites hold the top spots. Only pick if you have a clear **Sweaty Data** or **1-State** niche wedge that incumbents ignore.
  * **`Bet`:** Search demand exists, but no small directory ranks yet. Highest SEO risk—check Pillar 4 to verify Google doesn't reserve Page 1 strictly for Reddit, Maps, or `.gov` sites.

### 4. `Main search`
* **Format:** Single representative US Google query string (e.g., `barndominium builders`, `pet cremation near me`, `tractor serial number lookup`).
* **How to Evaluate:**
  * **Intent Check:** Does the query imply *discovery/comparison* (`near me`, `finder`, `best`, `prices`, `comparison`) or a *single fact* Google AI Overviews can answer in two sentences?
  * **`near me` Warning:** Queries ending in `near me` almost always trigger a **Google Local Pack (Map)** above organic results. That does not kill the play, but it means you cannot win with generic Name/Address/Phone listings.
  * **Head-Term Illusion:** Some directories rely on thousands of programmatic long-tail queries rather than one head term (see Column 5: `Monthly searches`).
* **Concept Validator Mapping:** Auto-populates Pillar 4 `proposedQueries.serp_queries` alongside a synthesized `"[niche] directory"` query so DataForSEO checks live AI Overviews and Local Pack intrusion.

### 5. `Monthly searches`
* **Format:** Integer US monthly Google search volume for `Main search` (Ahrefs).
* **How to Evaluate (Apply Concept Validator's Conditional Volume Rule):**
  * **`>= 10,000/mo`:** Supports `game_1_traffic` (Display Ads + Affiliates) **if** Page 1 isn't locked down by big brands.
  * **`1,000 – 9,999/mo`:** Sweet spot for **`game_2_leadgen`** (featured spots/leads) and **`digital_guide_led`** (`$9–$39` PDFs), where lower traffic converts at higher revenue per 1,000 visitors.
  * **`< 1,000/mo` (e.g., `50`, `70`, `150`):** **Do not auto-reject—compare against Column 7 (`Proof site visits a month`)!** For example, *Tractor Serial Number Lookup* shows only `70/mo` on `Main search`, yet `machinetrail.com` pulls `1,241/mo` from thousands of model-specific serial queries. Conversely, if *both* `Monthly searches` and `Proof site visits` are tiny (`< 1,000`), the total cluster is likely too thin.

### 6. `Proof site`
* **Format:** Domain name of the small/winning site DirectoryPlays audited (e.g., `barndobuilderlist.com`, `rockhoundr.com`).
* **How to Evaluate:**
  * **Domain Branding Check:** Clean, descriptive `.com`/`.org` domains are replicable; if the proof site is an established multi-topic brand or government/university portal, verify that it's truly a pure-play directory.
  * **Same Proof Site Across Multiple Rows:** Notice that one site sometimes proves multiple plays (e.g., `finda.sale` appears on *Estate Sale Finder*, *Garage and Yard Sales*, and *Estate Sale Companies*; `donationclothingbins.com` appears on two donation plays). Treat those as **one competitor ecosystem** rather than separate market proofs.
* **Concept Validator Mapping:** Pre-seeded into Pillar 4 `competitor_names` and as a `founder_field_note` benchmark.

### 7. `Proof site visits a month`
* **Format:** Integer Ahrefs estimated monthly organic visits for `Proof site`.
* **How to Evaluate:**
  * **Revenue Viability Floor:**
    * For **Display Ads (`game_1_traffic`):** `1,000–3,000` visits/mo proves Google will index and rank a small site, **not** that ads alone pay well yet (Journey by Mediavine generally expects `~5,000–10,000` Tier-1 sessions/mo). Look for `5,000+` visits/mo—or plan Day-1 Guides/Affiliates/Featured listings.
    * For **`game_2_leadgen` / `digital_guide_led`:** Even `1,200–3,000` high-intent visits/mo can generate `$500–$2,000/mo` from `$49–$249/mo` featured spots or `$12–$39` guides.
  * **Visits-to-MSV Ratio (`Col 7: Proof site visits a month` / `Col 5: Monthly searches`):**
    * If `Col 7 (Proof site visits a month) >> Col 5 (Monthly searches)` (e.g., `13,006` visits vs. `2,600` MSV on *Rockhounding Spots*), there is a **deep long-tail keyword cluster** beyond the head term—a major green flag for Pillar Pages.
    * If `Col 5 (Monthly searches)` is huge (`443,000` or `671,000`) and `Col 7 (Proof site visits a month)` is modest (`4,000–7,000`), expect fierce competition or Map Pack compression at the top.

### 8. `Proof site DR`
* **Format:** Integer Ahrefs Domain Rating (`0–100`) of `Proof site`.
* **How to Evaluate:**
  * **`DR 0 – 10`:** **Elite green flag.** Proves a brand-new site with virtually zero backlink authority can rank and pull real organic traffic.
  * **`DR 11 – 20`:** **Strong green flag.** Achievable within 6–12 months via clean on-page SEO, Pillar Pages, and light BaaS/Reddit linkability.
  * **`DR 21 – 30`:** **Moderate.** Achievable, especially if `Lowest DR on page one` (Col 10) is lower than `Proof site DR`.
  * **`DR > 30`:** **Caution.** Check whether the proof site only wins because of years of accumulated backlinks.

### 9. `Proof site age (months)`
* **Format:** Integer age in months (even if the web UI displays `"11 years"`).
* **How to Evaluate:**
  * **`<= 12 months`:** **High-velocity signal.** Google is actively indexing and rewarding fresh sites in this niche right now (e.g., `4–9` months on *Sports Card Shops*, *Barndominium Builders*, *GLP-1 Clinics*).
  * **`13 – 24 months`:** Healthy normal organic runway.
  * **`> 60 months` (5+ years):** **Legacy advantage warning.** For example, `cdlexpert.com` is `127` months old (DR 27), and `militarybridge.com` is ~16 years old (DR 28). If you pick an older proof site, verify in Pillar 4 that *new* low-DR sites also rank (check Column 10: `Lowest DR on page one`).
  * **Velocity Metric:** Calculate `Proof site visits / Proof site age (months)`. Anything `>= 300–500 visits/mo per month of age` in Year 1 signals strong organic pull.

### 10. `Lowest DR on page one`
* **Format:** Integer lowest Ahrefs DR among Google Page 1 (`#1–#10`) organic results for `Main search`.
* **How to Evaluate:**
  * **`<= 10`:** **Wide-open SERP.** Google explicitly lets low-authority niche sites onto Page 1 for the primary money query.
  * **`11 – 25`:** **Doable ("Mom & Pop" pass).** Matches Concept Validator's Pillar 4 `DR <= 25` benchmark.
  * **`> 25` (e.g., `29`, `75`, `87`, `94`):** **Head-Term Lockout Warning.** Even if `Proof site` gets traffic from long-tail city pages, you will **not** rank quickly for `Main search`. Make sure your MVD strategy targets city/state/attribute long-tails—and verify in Pillar 4 DataForSEO SERP tests before committing.

### 11. `Grew fast`
* **Format:** `yes` or blank (`""`).
* **Definition:** Proof site is **under 18 months old AND gets 2,000+ visits/mo**.
* **How to Evaluate:**
  * `yes` is one of the highest-signal filters in the entire CSV (`68` plays database-wide), because it proves **current (2025–2026) post-AI-Overview SEO viability**—not legacy 2016 SEO luck.
  * Blank (`""`) does **not** disqualify a play if it monetizes at high ticket (`$49–$249/mo` featured spots or `$19–$49` reports on `1,200–1,800` visits/mo).

### 12. `How the proof site makes money`
* **Format:** Semicolon-separated list (`; `) of hand-verified monetization methods seen on `Proof site` (e.g., `Featured spots; Lead gen; Affiliate`, `Digital products; Paid plan`).
* **Possible Values:** `Display ads`, `Affiliate`, `Featured spots`, `Paid listing`, `Job posts`, `Lead gen`, `Paid plan`, `Digital products`, `Products`, `Services`.
* **How to Evaluate:**
  * **Always trust Column 12 (`How the proof site makes money`) over Column 18 (`How you could earn (our plan)`).**
  * Look for **high-margin Day-1 cash levers** (`Digital products`, `Paid plan`, `Featured spots`, `Lead gen`, `Affiliate`) rather than `Display ads` alone.
  * **Multi-method stacks** (e.g., `Featured spots; Lead gen; Affiliate`) prove buyers/providers in the niche support multiple monetization surfaces—ideal for Concept Validator's `hybrid` mode.

### 13. `Proof site makes money`
* **Format:** `yes` or blank (`""`).
* **How to Evaluate:**
  * `yes` means DirectoryPlays verified live ad code, affiliate links, or paid offers on `Proof site`.
  * Blank means monetization wasn't detected on the proof site itself—check Column 16 (`A similar site charges`) and Column 17 (`Money proof details`) to see if peers monetize.

### 14. `Proof site charges for something`
* **Format:** `yes` or blank (`""`).
* **How to Evaluate:**
  * **Critical separator between passive ad blogs and cash-flow businesses.** `yes` confirms direct transactions (featured spots, lead gen, paid plans, digital guides, or job posts) rather than relying solely on ad RPMs.
  * Crucial for sub-10k search niches (`game_2_leadgen` and `digital_guide_led`).

### 15. `Proof site shows its prices`
* **Format:** `yes` or blank (`""`).
* **How to Evaluate:**
  * **`yes` aligns directly with your no-cold-outbound goal:** public pricing pages usually indicate **inbound self-serve Stripe/checkout** flows rather than high-touch enterprise sales calls.
  * Gives you real market price anchors to pre-seed Concept Validator Pillar 5 (`$49/mo`, `$249/mo`, `$12 PDF`, `$29.99/yr`).

### 16. `A similar site charges`
* **Format:** `yes` or blank (`""`).
* **How to Evaluate:**
  * Crucial fallback when `Proof site` only runs Display Ads (e.g., *Pet Cremation Services* proof site sells a `$12` PDF, while `A similar site charges = yes` reveals `petcremationplace.com` charging `$49/mo` + lead forwarding).
  * Shows you the **upside stack** you can combine from Day 1 even if the #1 traffic winner under-monetizes.

### 17. `Money proof details (price and what for)`
* **Format:** Structured multi-site string:
  `<proof_domain>: <Method>: <Description> (<Price>); ... || Similar sites: <domain2>: ... | <domain3>: ...`
* **How to Evaluate (Read Carefully—4 Nuances to Watch):**
  1. **Separate Proof Site from Similar Sites (`|| Similar sites:`):** Check what the *low-DR proof site* actually charges vs. an older DR 45 competitor listed after `|| Similar sites:`.
  2. **Spot Unproven / Vaporware Offers:** Watch for phrases like `"interest test, not yet on sale"` (e.g., `donationclothingbins.com` `$49` report), `"marked Coming Soon"` (`machinetrail.com` `€49.99`), or `"in development"` (`hillcountrybarndoguide.com`). Treat only live priced offers as verified anchors.
  3. **Check Currency & Geography:** Prices in `pesos` (`vaworkersph.com`) or `KES` (`gokazini.com`) indicate non-US purchasing power—adjust revenue expectations downward unless you target US/Tier-1 buyers.
  4. **Check Ad Network Tier:** `Mediavine` / `Raptive` / `Journey by Mediavine` proves tier-1 display-ad qualification (`$15–$40+` RPM), whereas `AdSense` / `Infolinks` alone often yields low single-digit RPMs (`$2–$8`).
* **Concept Validator Mapping:** Extracted into Pillar 5 `founder_field_note` evidence items and used to set `guidePriceUsd` and `featuredListingFeeUsd` recommendations.

### 18. `How you could earn (our plan)`
* **Format:** Semicolon-separated list (`; `) from DirectoryPlays' editorial template (`Display ads`, `Affiliate`, `Lead gen`, `Featured listings`, `Paid job posts`).
* **How to Evaluate (and Why You Should Usually Override It):**
  * Across the database, **`1,485` of `1,490` plays list `Display ads` here**, and `Digital products` does not even appear as a category in this column.
  * Treat Column 18 (`How you could earn (our plan)`) only as a **secondary hint** (e.g., if it flags `Lead gen` or `Affiliate`, DirectoryPlays noticed B2B/affiliate potential)—never let it push you into an ads-only build on a sub-10k or YMYL niche.
* **Concept Validator Mapping:** Intentionally overridden by `recommendDirectoryPlaysConfig()`, which prioritizes Columns 12–17 (`How the proof site makes money` through `Money proof details (price and what for)`) + YMYL detection + search volume.

### 19. `Saved`
* **Format:** `yes` or blank (`""`).
* **How to Evaluate:** Reflects only whether you clicked `Save` inside DirectoryPlays. Use it as your personal shortlist flag when exporting the full database, then still score saved items in Concept Validator's `/compare` table (e.g., checking whether a saved play like *Military Discounts Directory* has higher Page-1 DR `27` than `DR <= 10` alternatives).

### 20. `Link`
* **Format:** Canonical play anchor URL (`https://directoryplays.com/plays/#play-<slug>`).
* **How to Evaluate:**
  * Use this to jump back to the full play brief (screenshots, `#1–#10` SERP table, **Nearby niches**, Section 4 `list` fields, and `data` sources).
  * **Concept Validator Mapping:** Used to extract the play slug (`extractDirectoryPlaysSlug()`), deduplicate portfolio concepts, and—when your `dp_...` API key is connected in `/settings#directory-plays`—automatically fetch the full `/api/agent/play/{id}` brief (30-day cached) to pre-seed Pillars 3–6.

---

## Play-Mode Evaluation Matrix (Matching Columns to Concept Validator)

| Target Play Mode | Must-Have CSV Signals | Watchouts / Dealbreakers | Example From Live Exports |
| :--- | :--- | :--- | :--- |
| **`game_1_traffic`** *(Ads + Day-1 Affiliates)* | `Confidence = Proven`, `Grew fast = yes` (or `Visits >= 5,000`), `Lowest DR <= 15`, `Monthly searches >= 10k` (or strong `Visits/MSV` cluster), non-YMYL | `AdSense`-only on `< 5k` visits without an affiliate or `$19` guide bridge | **Sports Card Shop Directory** (`cardshopdir.com`, DR 3, 4 mo, 4,348/mo, 26k MSV) |
| **`game_2_leadgen`** *(Inbound Featured / Leads)* | `Proof charges = yes`, `Shows prices = yes` (`$49–$249/mo` in Col 17: `Money proof details (price and what for)`), `Lowest DR <= 20`, `Kind = local` or `events` | Prices requiring cold outbound or custom enterprise demos; high `DR > 25` SERPs | **Barndominium Builders** (`barndobuilderlist.com`, DR 6, 7 mo, 2,209/mo, `$69/qtr` featured, p1 DR 0) |
| **`digital_guide_led`** *(`$9–$39` PDF / Reports)* | `Col 12 (How the proof site makes money)` has `Digital products` or `Paid plan`, `Col 17 (Money proof details (price and what for))` shows live `$9–$49` price (not `"Coming Soon"`), `Lowest DR <= 15` | Low-ticket `$1–$4` micro-fees or non-USD pricing (`pesos`/`KES`) | **Pet Cremation Services** (`findpetcremations.com`, DR 13, 8 mo, `$12` PDF, p1 DR 1 — YMYL ads off) |
| **`hybrid`** *(Multi-Stream Stack)* | `Grew fast = yes` + `Col 12 (How the proof site makes money)` or `Col 16 (A similar site charges)` proves `Paid plan` / `Featured` / `Affiliate` alongside traffic | Thin NAP-only niches lacking 5–7 **Sweaty Data** attributes | **Rockhounding Spots** (`rockhoundr.com`, DR 11, 11 mo, 13,006/mo, `$29.99/yr` Pro + affiliates) |

---

## What the CSV Cannot Tell You (Verify in Concept Validator Pillars 3–6)

Even a `10/10` CSV row still has five blind spots that Concept Validator is built to test before you write code:

1. **Google AI Overviews & Local Pack Intrusion (Pillar 4):** A play with `Lowest DR = 0` can still lose 70% of clicks if Google's AI Overview or Map Pack answers the query above organic #1.
2. **Real Buyer Pain & Workarounds (Pillar 3 — `$0` Arctic Shift):** Confirms real people on Reddit actually struggle with the missing Sweaty Data attributes.
3. **Fresh US Keyword & CPC Data (Pillar 4/5 — DataForSEO):** Checks whether Ahrefs' `Main search` number reflects real buyer phrasing or misses better `Related Searches` / `People Also Ask` terms.
4. **Data Decay & Maintenance Burden (Pillar 6):** The CSV does not record how fast listings go stale (e.g., expiring discounts, changing clinic pricing) or whether public registries (`FMCSA`, `NPPES`, `BLM`) make updates 90%+ passive.
5. **Your Personal Founder Fit & 1-State MVD Gate (Pillars 1 & 7):** Ensures the niche aligns with your energized domains, avoids cold outbound, and passes a 14-day **100–300 listing Pillar-Page MVD** test before scaling nationwide.
