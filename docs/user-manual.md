# Concept Validator — User Manual & Validation Theory

Concept Validator is an evidence-first business underwriting system. Its job is simple: **break weak ideas in hours instead of months**, while protecting genuine founder insight from blind AI rejection.

This manual explains the validation theory behind the system, how external evidence and founder judgment work together, and how to run each of the seven pillars from raw brain dump to a 14-day pre-build test.

---

## Part 1: Overall Validation Theory

### 1. Why Standard AI Validation Fails
Most AI idea-validation prompts fail in one of two opposite ways:

1. **Confirmation Bias ("Yes-Man" Cheerleading):** If you pitch an idea to a generic chatbot, it mirrors your enthusiasm, invents flattering market dynamics, and turns pitch-deck buzzwords into confident-sounding prose.
2. **Public-Web Myopia:** If you rely strictly on automated web scrapers, the model misses everything that isn't indexed online—warm industry relationships, off-menu competitor pricing, regulatory nuances you know firsthand, or private customer interviews.

Concept Validator solves both failures by separating **External Evidence** from **Founder Judgment**, forcing both into the open, and pitting them against each other in a final failure audit.

---

### 2. The Dual-Layer Architecture: Evidence vs. Judgment
Every pillar operates across two distinct, visible layers:

```text
[1. Pre-Run Founder Context + Editable Query Preview]
                        │
                        ▼
[2. Automated External Research (Arctic Shift, DataForSEO, Live Web)]
                        │
                        ▼
[3. Curate Evidence: Raw Sources + Founder Field Notes + Flag Dispositions]
                        │
                        ▼
[4. Founder Call: Editable Takeaway + Conviction Pulse + Score Override]
                        │
                        ▼
[5. Carry-Forward Memory → Feeds Downstream Pillars & Pillar 7 Failure Audit]
```

#### Layer 1: Verified External Evidence (No Hallucinations)
External research pulls real market signals from three engines:
- **Arctic Shift (`$0`):** Public Reddit posts and comments for unprompted buyer complaints and DIY workarounds.
- **DataForSEO:** Real US monthly search volume, Google Ads Cost Per Click (CPC), Page 1 Google SERP results, Paid Ad counts, Google AI Overviews, Page 1 forum presence, Related Searches, Domain Authority (DR), and estimated site traffic.
- **Gemini Live Web Research (Google Search Grounding):** Recent market shifts, 1–2 star competitor reviews (G2, Capterra, Trustpilot, Reddit), and live pricing pages.

Every finding is tagged with its exact source type and URL. When external evidence is thin or missing, the system emits an explicit **`[DATA GAP]`** record instead of guessing.

#### Layer 2: Founder Judgment (First-Class, Not Ignored)
Because external APIs cannot see your private conversations or domain edge, Concept Validator gives you five explicit judgment controls on Pillars 1–6:

1. **Pre-Run Hypothesis & Private Context:** Before running a pillar, state what you already know or want tested (e.g., *"Ignore SEO; I have 15 warm introductions at regional clinics"*). The query planner and synthesis weigh your hypothesis explicitly without treating it as proven external fact.
2. **Founder Field Notes (`+ Add Founder Field Note`):** Log call transcripts, off-menu quotes, or manual URLs inside any pillar's Raw Evidence panel. Field notes save as `founder_field_note`, survive pillar re-runs, and carry forward downstream.
3. **Red-Flag & `[DATA GAP]` Dispositions:** Every flagged risk or missing data point starts as `Active`. You can leave it `Active`, mark it `Mitigated` (with a 1-line note explaining how it is solved), or mark it `Dismissed / Disagree` (with an explicit rationale kept in the audit trail).
4. **Editable Takeaway & Gut Pulse:** Write your own plain-English conclusion for the Investor Memo and tag your pulse: `High Conviction`, `Uncertain — Needs Test`, or `Serious Concern`.
5. **Founder Score Override:** Override the AI's `0–100` pillar score up or down with a required rationale.

#### The Carry-Forward Loop
Once saved, your field notes, flag dispositions, takeaways, and score overrides **automatically carry forward** into the prompt context of subsequent pillars and Pillar 7. Downstream pillars respect settled points instead of re-litigating them—while Pillar 7 explicitly isolates your overrides and unverified assumptions for pre-build stress testing.

![Dual-Layer Validation Architecture, Pillar Weights, and Verdict Rules](/images/manual/dual-layer-scorecard-overview.svg "Part 1 overview: The 5-step dual-layer carry-forward loop, default 100% pillar weights, AI Baseline vs. Founder-Adjusted scorecard, and GO / PIVOT / NO-GO verdict rules.")

---

### 3. Deterministic Scorecard, Weights & Verdict Math
Your overall score is calculated deterministically across Pillars 1–6 (Pillar 7 carries `0%` weight because it is the synthesis and decision gate).

| Pillar | Focus | Default Weight | Why This Weight |
| :--- | :--- | :---: | :--- |
| **Pillar 1** | Founder-Market Fit | **15%** | Strong markets still fail if the founder hates the required sales motion or lacks delivery leverage. |
| **Pillar 2** | Market Timing (Why Now?) | **10%** | Timing creates urgency, but rarely rescues weak pain or broken unit economics on its own. |
| **Pillar 3** | Real Customer Pain | **25%** | **Highest weight.** Unprompted buyer pain and ugly DIY workarounds are the strongest predictors of willingness to pay. |
| **Pillar 4** | Competition & Standout Advantage | **15%** | Determines whether buyers are under-served, priced out by big suites, or already satisfied by free AI. |
| **Pillar 5** | Financial Viability & Build Approach | **20%** | **Second-highest weight.** Great pain still dies if acquisition costs crush margins or you overbuild before validating demand. |
| **Pillar 6** | Customer Growth, Retention & Platform Risk | **15%** | Tests whether you can acquire buyers cleanly within your sales tolerance and survive third-party API cliffs. |

Weights are normalized automatically to `100%` across scored pillars and can be customized globally in **Settings** or per concept in **Pillar 7**.

#### Dual Readout: AI Evidence Baseline vs. Founder-Adjusted Score
To keep you honest without stripping your agency, Pillar 7 and the Portfolio compare two numbers side by side:
- **AI Evidence Baseline:** Computed strictly from raw AI pillar scores and *all* raw `fatal` red flags (even ones you mitigated).
- **Founder-Adjusted Score:** Computed using your **Founder Score Overrides** (where set) and only **`Active`** `fatal` red flags (excluding flags you marked `Mitigated` or `Dismissed`).

#### Verdict Bands
| Verdict | Rule | Meaning |
| :--- | :--- | :--- |
| **GO** | Score `>= 75` **AND** `0` fatal flags | Strong alignment across pain, economics, edge, and distribution with no unaddressed dealbreakers. Ready for a 14-day smoke test. |
| **PIVOT** | Score `55–74` **AND** `0` fatal flags | Real underlying signal, but the customer segment, pricing, or wedge needs sharpening before building. |
| **NO-GO** | Score `< 55` **OR** `>= 1` fatal flag | Either structural fundamentals are too weak, or an unmitigated fatal flaw will sink the business regardless of how high other pillars score. |

> **Key Rule:** A single `Active` fatal flag forces `NO-GO` even if your weighted average is 85/100. You must either solve/mitigate the fatal flaw explicitly or walk away.

---

### 4. Guided, Non-Blocking Workflow
Pillars are ordered sequentially (Step 0 → Pillar 1 → Pillar 7), but **navigation is never locked**. Seasoned operators often jump straight to **Pillar 3 (Customer Pain)** or **Pillar 4 (Competition)** to kill a weak idea in five minutes before spending time on timing or financials.

---

## Part 2: Pre-Validation Setup (Profile, Discovery & Step 0)

### Founder Profile (`/profile`)
Your Founder Profile anchors Pillar 1, Pillar 6, and Discovery against real constraints rather than generic startup advice. You can save multiple profile presets (e.g., *Side Project Evening Profile* vs. *Full-Time Consulting Profile*) and pick which one applies to each concept.

Key inputs that directly enforce scoring rules:
- **Skills & Domain Networks:** Used to spot genuine insider advantages.
- **Time & Capital Budgets:** Weekly hours available and maximum cash budget before revenue.
- **Sales Willingness Toggles:** Five explicit channels—*Passive Affiliate/Ads*, *Inbound Self-Serve*, *Warm Network Outreach*, *Cold Outbound Sales*, and *High-Touch Enterprise*. Any channel you disable becomes a **hard constraint**: if a business model requires cold calling or enterprise sales and you disabled them, Pillar 1 and Pillar 6 emit a Red Flag.
- **Hard Constraints & Operating Preferences:** Income goal, payback horizon, daytime urgency tolerance, regulatory/compliance tolerance, preferred product shapes, geographic scope, and an **Anti-Portfolio** of domains you refuse to enter.

### Discovery Mode & Discovery Angle (`/discover`, Optional)
If you want candidate ideas tailored to your Founder Profile before entering validation, **Concept Discovery** acts as a single-wedge scout. It combines your active **Founder Profile Preset**, a chosen **Discovery Angle**, and an optional one-run **Focus or Spark** to surface 4, 6, or 8 distinct concepts—strictly enforcing single-wedge coherence (no bundled feature mashups or "resume-stitching") and honoring your disabled sales channels, compliance boundaries, and Anti-Portfolio.

#### Choosing a Discovery Angle
| Discovery Angle | What It Does | Best Used When |
| :--- | :--- | :--- |
| **Profile-Matched Single Wedges** *(default)* | Anchors ~75–80% of ideas in your energized domains, observed pain radar, and domain fluency, plus ~20–25% cross-pollinations. | You want highest-fit concepts first and have completed your Discovery Preferences on `/profile`. |
| **Pain-First Market Gaps** | Starts from acute, recurring real-world complaints and underserved search intent rather than past job titles, then filters against your time, capital, compliance, and sales constraints. | You want demand-led openings outside your usual resume. |
| **Data, Registries & Add-On Wedges** | Targets messy public datasets, state/industry registry trackers, compliance/deadline alerts, spreadsheet/PDF diff tools, and app-store plugins (Google Workspace, Chrome, Shopify, WordPress). | You want asynchronous, automation-heavy utilities or plugins without live daytime support fires. |
| **Underserved Niche Directories (Ads, Affiliate, Guides & Lead-Gen)** | Hunts underserved vertical directories & searchable lookup hubs targeting `$500–$2,000/mo` across four revenue streams (Display Ads, Adjacent Affiliates, `$9–$39` Digital Guides, and Lead-Gen/Featured Listings)—tagging each play (**Game 1**, **Game 2**, **Digital-Guide-Led**, or **Hybrid**), enforcing the Conditional Sub-10k Volume Rule, and requiring 5–7 "Sweaty Data" physical-world attributes Google Maps misses. | You are building a portfolio of search-driven directory assets monetized by ads, affiliates, digital guides, or local lead-gen. |
| **Wildcard & Outside-Your-Resume** | Deliberately steps outside your obvious past job titles to surface overlooked adjacent niches that still match your preferred buyer types and operating rules. | You want to break tunnel vision after running the other angles. |

#### Running Discovery Effectively
1. **Select `1. Founder Profile Preset`:** Check the `Discovery X/6` readiness badge—filling in energized domains, off-limits boundaries, and observed pain radar on `/profile` makes **Profile-Matched** runs far sharper.
2. **Pick `2. Discovery Angle`:** Choose the search lens above that fits your goal for the session.
3. **Add `3. Optional Focus or Spark` (this run only):** Steer a single batch without editing your saved profile (e.g., *"Focus on California small trades or RV travel utilities; skip compliance tools this round"*).
4. **Set batch & safety toggles:** Choose `4`, `6`, or `8` concepts per run, keep **Avoid repeating portfolio & dismissed ideas** checked, and enable **Live Google Search grounding** (`$0` DataForSEO spend) to spot-check real incumbents and recent rules (automatically off in Offline Demo Mode; switch to `4` concepts if a larger grounded batch runs slow).
5. **Triage results:** Promote winners straight into the 7-pillar workspace (`in_progress`) or save them to **Backlog**. Dismiss weak fits with a reason (`Wrong industry`, `Too complex`, `Already crowded`, etc.) so future Discovery runs learn and avoid repeating those patterns.

### Optimizing Settings for Niche-Directory Discovery
If you are using Concept Validator to scout `$500–$2,000/mo` niche directories, tuning three places—**`/profile`**, **`/settings`**, and **`/discover`**—dramatically sharpens the ideas returned and keeps Pillar 1 and Pillar 6 scoring aligned when you promote a winner.

#### 1. Save a Dedicated Directory Preset (`/profile`)
Do not reuse a general B2B SaaS or consulting profile for directory scouting—recurring-subscription defaults and fast-cash payback windows will fight SEO-driven directory ideas. Create a separate preset (e.g., *Niche Directory Portfolio*) using the sticky left **Saved Profiles** sidebar, jump quickly between sections with the top **Section Jump Pills** (`Basics` through `6. Pain Radar`), click **`Apply Niche Directory Defaults`** inside Concept Discovery Preferences to pre-fill the recommended checkboxes and dropdowns in one click, and click the top **Save Changes** button:

![Recommended Founder Profile fields and checkboxes for Niche Directory discovery](/images/manual/niche-directory-profile-preset.svg "Visual checklist (/profile): Sticky Saved Profiles sidebar, top Save Changes & Section Jump Pills, 2-column Sales Willingness grid, 1-click Apply Niche Directory Defaults button, and Sections 1-6 checkboxes.")

| Profile Setting | Recommended Value for Niche Directories | Why It Matters |
| :--- | :--- | :--- |
| **Sales Willingness** | Enable **Passive Affiliate & Display Ads** and **Inbound Self-Serve Checkout**. Disable **Cold Outbound Sales** and **High-Touch Enterprise Sales** *(keep **Warm Network & B2B Partnerships** optional)*. | Enforces 90%+ passive distribution for Game 1 ads, affiliates, `$9–$39` digital guides, and self-serve listings—only enable outbound if you specifically want Game 2 sales-led directories. |
| **Income Goal** | **Side Cash-Flow Asset (`$500–$2,000/mo`)** *(or **Build-to-Sell Asset** for 18–36 mo Flippa/Microns exits)* | Calibrates niche ceiling and competition targets to realistic solo-operator directory economics instead of venture-scale platforms. |
| **Payback Horizon** | **Compounding Organic (`6–12+ months`)** for pure Game 1 traffic plays, or **Balanced (`2–6 months`)** if leading with Day-1 affiliates and `$9–$39` digital guides. | Prevents the scout from penalizing organic search ramps while still surfacing fast-cash guide and affiliate wedges. |
| **Preferred Billing Models** | Check **Free-to-User + Ads / Affiliates / Listings** and **One-Time Purchase (`$19–$299`)** *(add **Recurring Subscription** only if you want paid featured-listing memberships)*. | Signals comfort with free searchable directories monetized by RPM/affiliates plus low-friction digital guides/cheat sheets. |
| **Preferred Product Shapes** | Check **Programmatic SEO / Niche Directory** *(plus **Digital Toolkit / Templates / Micro-Course** if you want guide-led directories)*. | The Niche Directories angle enforces directory output automatically, but aligning your profile prevents Pillar 1/6 mismatch flags after promotion. |
| **Urgency Tolerance** | **Asynchronous / Non-Urgent Only** | Filters out directories requiring live scheduling, real-time inventory sync, or daytime support emergencies. |
| **Compliance Tolerance** | **Public-Data / Light Compliance Okay** *(or **Strictly Avoid Regulated Data** to steer clear of YMYL/medical ad restrictions)*. | Unlocks messy public registries, state licenses, parks, and permit datasets that make strong "sweaty data" moats without storing sensitive PHI/PII. |
| **Preferred Buyer Types** | Check **Prosumers & Dedicated Hobbyists** *(Game 1 travel, history, outdoor, pet, hobby)* and/or **Boring Small Businesses & Trades** *(Game 2 local lead-gen & featured listings)*. | Steers the scout toward either high-intent consumer research traffic or local providers who pay for qualified leads. |
| **Geographic Focus** | **Mix of National & Regional/State** or **National / Global English Only** | Protects Tier-1 US/CA/UK display-ad RPMs (`$15–$45+`) and ensures a 1-state MVD can later scale nationwide. |
| **Energized Domains & Exclusions** | List verticals you can write insider guides for in **Energized Domains**; fill **Retired / Avoid Domains**, **Day-Job Off-Limits**, and **Anti-Portfolio**. | Anchors digital-guide ideas in subjects you know while permanently blocking off-limits or saturated categories. |

#### 2. Connect Your Knowledge Base & Guardrails (`/settings`)
The Settings page uses a **2-column desktop layout**: use the sticky left **Settings Sections** rail to verify your live **API & Storage Readiness** indicators, jump directly to Sections 1–5, and click the persistent **Save All Settings** button from any scroll position.

![Recommended Operator Settings for Niche Directory discovery, File Search Knowledge Base, and Builder Handoff](/images/manual/niche-directory-settings-guardrails.svg "Visual checklist (/settings): Sticky left Settings rail with API readiness status and persistent Save button, Offline Demo Mode unchecked in Section 1, connected File Search Knowledge Base in Section 4, and Builder URL with Open Builder link in Section 5.")

- **Section 4 — Directory Knowledge Base (`Gemini File Search`):** Create or select your File Search Store (e.g., *Niche Directory Playbook*), upload your directory frameworks or bulk-sync exported notebook sources via `npm run playbook:sync -- --dir "..."`, and check **Use in Niche Directory Discovery**. Optionally check **Use in Directory Pillar Runs & Challenger** so Pillars 1–7 also cite your playbook for `marketplace_directory` concepts.
- **Section 1 — Offline Demo Mode & Spend Cap:** Keep **Offline Demo Mode** unchecked—both **Live Google Search grounding** and **Directory Knowledge Base** file search automatically turn off in Demo Mode. Discovery itself costs **`$0`** in DataForSEO credits; keep a modest **Monthly DataForSEO Spend Cap** (e.g., `$5.00+`) ready for Pillar 4 SERP and volume checks on the winners you promote.
- **Section 5 — Niche Directory Builder Handoff URL:** Set this to your local (`http://localhost:5173`) or deployed `Niche-Directory-Builder` URL (and verify it anytime via the **`Open Builder ↗`** quick link) so validated directories export cleanly from the Workspace, Pillar 7, or the Investor Memo.

#### 3. Tune Run-Time Controls (`/discover`)
The Discovery screen pairs a sticky, independently scrollable left controls rail with the active session cards on the right. Whenever you pick the **Underserved Niche Directories** angle under `2. Discovery Angle`, a contextual **`Niche Directory Setup Guide →`** link appears right below the angle selector for fast reference.

![Recommended Concept Discovery run controls for Niche Directories](/images/manual/niche-directory-discover-controls.svg "Visual checklist (/discover): Sticky left Discovery rail with Profile Preset, stacked Discovery Angle cards + Setup Guide link, Focus Spark, 4 concepts, and all three grounding/dedup checkboxes beside the active session card.")

1. **Pick your *Niche Directory* preset** under `1. Founder Profile Preset` and select **Underserved Niche Directories (Ads, Affiliate, Guides & Lead-Gen)** under `2. Discovery Angle`.
2. **Use `3. Optional Focus or Spark` to target a specific play without editing your profile:**
   - *Digital-Guide-Led / Sub-10k Sweet Spot:* `"Prioritize low-competition sub-10k US niches where visitors buy a $15–$29 pre-visit cheat sheet or checklist PDF; avoid YMYL ad-restricted topics."`
   - *Pure Game 1 (Display Ads + Adjacent Affiliates):* `"Focus on US hobby, heritage-travel, or outdoor directories with 15k+ monthly search clusters and strong Booking/VRBO/Viator affiliate fit; zero outreach."`
   - *Hybrid / Game 2 (Local Lead-Gen + Guides):* `"Target urgent local-provider directories with opaque pricing where providers pay for featured leads and families buy a prep guide."`
3. **Set batch size & grounding toggles:** Start with **`4` concepts per run** when both **Live Google Search grounding** and **Query Directory Knowledge Base** are checked—smaller grounded runs finish faster and produce sharper 5–7 sweaty-data specs than `8`-concept batches.
4. **Keep learning active:** Leave **Avoid repeating portfolio & dismissed ideas** checked, and always tag dismissed ideas with an accurate reason (`Already crowded`, `Wrong industry`, `Low buyer intent`, etc.) so subsequent directory batches steer away from dead ends.

> **Tip:** Discovery is a `$0` scout—promote only your top 1–2 candidates per batch into the 7-pillar workspace, then run **Pillar 4** and **Pillar 5** first to verify real DataForSEO volume, Page 1 "Mom & Pop" (`DR <= 25`) proof, Google Maps intrusion, and monetization likelihood before investing build time.

### Step 0: Concept Intake & Framing (`/concepts/new`)
Paste a rough brain dump, voice transcript, or bullet list into the left intake column. Step 0 strips out pitch fluff and asks 1–3 surgical follow-up questions only for genuinely missing pieces until five core fields are locked in the right **Concept Brief** editor:

![Step 0 Concept Intake and 5-Field Brief Layout](/images/manual/step0-intake-framing.svg "Step 0 (/concepts/new): 2-column layout pairing the left Raw Brain Dump & Underwriter Clarification chat with the right 5-Field Concept Brief, Business Model Type archetype selector, and Lock Brief actions.")
1. **Target Customer** (who specifically pays)
2. **Core Problem Hypothesis** (what painful job or bottleneck hurts today)
3. **Delivery Mechanism** (how value is delivered)
4. **Monetization Model** (how and how much money changes hands)
5. **Founder Background** (which Founder Profile applies + any concept-specific override)

Step 0 also classifies the **Business Archetype** (`B2B Operations / MSO`, `AI / Software SaaS`, `Service / Agency`, `Marketplace / Directory`, `Info Product / Community`, or `General / Hybrid`), which customizes Pillar 5's Build-vs-Plug-In blueprint. Once locked, you can revisit and refine every brief field—plus **Portfolio Status**, **Founder Designation**, and concept-level overrides—at any time from **`0. Concept Brief`** inside the Workspace:

![Step 0 Inline Concept Brief Inside the Workspace](/images/manual/workspace-step0-brief.svg "Step 0 inside the Workspace (/concepts/[id]): Edit your Concept Title, Business Model Type, Portfolio Status, Founder Designation, 5-field Concept Brief, and Concept-Level Overrides inline before clicking Continue to Pillar 1.")

---

## Part 3: Pillar-by-Pillar Theory & Operator Guide

Every concept opens inside the **3-Zone Investor Workspace (`/concepts/[id]`)**: **Zone 1** (left sticky rail) tracks your Quick Founder Designation (`Promising / Approved / Rejected`), **Validation Progress (`X/7`)**, Dual Score (`AI Baseline` vs. `Founder Adj.`), non-blocking Step 0–Pillar 7 stepper, contextual **`Pillar X Manual →`** shortcut, and **`Export to Directory Builder`** action (for directory concepts); **Zone 2** (center canvas) stacks your Pre-Run Hypothesis & Editable Research Query Preview, structured evidence cards, vertical **Founder Judgment & Pillar Call**, **Raw Evidence & Founder Field Notes** (6 filter tabs), and desktop **Previous / Next Pillar** navigation; and **Zone 3** (`AI Devil's Advocate`) starts collapsed by default and opens on demand via **`Open Devil's Advocate`** in any pillar header.

### Pillar 1: Founder-Market Fit (`15%`)
**Core Question:** *Are you the right operator to win this specific game—and are you trying to build one sharp business or three overlapping ones?*

![Pillar 1 Founder-Market Fit Workspace Layout](/images/manual/pillar1-founder-fit.svg "Pillar 1 (/concepts/[id]): Left stepper rail with Validation Progress and Pillar 1 Manual, Hypothesis & Run Pillar 1 ($0 DataForSEO), Focus & Scope Check wedge split banner, vertical Founder Judgment panel, and Raw Evidence tabs.")

- **Validation Theory:** Most solo-founder failures are not market failures; they are **operator mismatches**. A software engineer building a business that depends on 40 cold calls a week will stall. A founder with 10 hours a week trying to build a regulated, 24/7 mission-critical system will burn out. Pillar 1 catches execution and distribution mismatches before you invest in market research.
- **Research Sources:** Concept Brief + Founder Profile + Pre-Run Context (`$0`, no external API calls).
- **What It Evaluates:**
  1. **Unfair Advantages:** Lived experience, insider vocabulary, domain access, and technical speed.
  2. **Operational & Sales-Willingness Gaps:** Explicitly audits whether the go-to-market motion conflicts with your disabled Sales Willingness channels or capital/time limits.
  3. **"Why Me, Why Now?" Positioning:** Crisp statement of personal edge.
  4. **Focus & Scope Check (Wedge Split Detection):** Detects when your Step 0 brief secretly blends multiple businesses (e.g., *a SaaS tool + a done-for-you agency + a directory*).
- **Special Control — Wedge Splitting:** When `wedge_split_detected` triggers, Pillar 1 presents 2–3 distinct **Wedge Candidates**. Click **Adopt Primary Wedge** to narrow the active concept to one sharp bet, and click **Save to Backlog** on the remaining wedges to fork them cleanly into your Portfolio Backlog for later.
- **Operator Tips:** Use the Pre-Run Context box to disclose private assets (e.g., *"I built an internal version of this at my last job"* or *"I refuse to do live phone support"*).

---

### Pillar 2: Market Timing — "Why Now?" (`10%`)
**Core Question:** *Why wasn't this built three years ago, and why will buyers adopt it this year instead of waiting?*

![Pillar 2 Market Timing Workspace Layout](/images/manual/pillar2-market-timing.svg "Pillar 2 (/concepts/[id]): Editable Research Query Preview ($ DataForSEO + Live Web Research), Bypass 30-day API cache toggle, Structured AI Synthesis across timing lenses, and Founder Judgment panel.")

- **Validation Theory:** Being five years early feels identical to being wrong—you burn cash educating a market that isn't ready. Being late means fighting entrenched incumbents on price. Valid concepts ride a structural inflection point that recently made a hard problem urgent or newly solvable.
- **Research Sources:** DataForSEO (Keyword Volume & CPC baseline) + Gemini Live Web Research (Google Search Grounding).
- **What It Evaluates (3 Explicit Timing Lenses):**
  1. **Market Shift or Bottleneck:** New regulations, compliance deadlines, labor shortages, supply/demand squeezes, or rising costs forcing buyers to change behavior.
  2. **Recent Tech or AI Breakthroughs:** Capabilities, APIs, or cost thresholds crossed in the last 12–24 months that suddenly make automation viable.
  3. **Simplifying a Messy Workflow:** Complex, multi-step administrative or compliance work that can now be hidden behind a single clean workflow.
- **Common Red Flags:**
  - *Solution in Search of a Shift:* No external catalyst in the last 24 months; buyers have tolerated the friction for a decade without urgency.
  - *Hype-Only Timing:* Relying on "AI is trending" without a concrete workflow bottleneck or regulatory trigger.
- **Operator Tips:** Check **Preview Queries & Cost** before running to verify the web research questions target specific rules, industry reports, or recent workflow changes rather than generic trend articles.

---

### Pillar 3: Real Customer Pain — Forum Research & Core Needs (`25%`)
**Core Question:** *Are target buyers already complaining unprompted and duct-taping ugly workarounds—or is this pain purely theoretical?*

![Pillar 3 Real Customer Pain Workspace Layout](/images/manual/pillar3-customer-pain.svg "Pillar 3 (/concepts/[id]): Expanded Arctic Shift ($0) Target Subreddits and lookback preview, Founder Score Override slider with rationale, and Raw Evidence panel showing Founder Field Notes alongside Reddit posts.")

- **Validation Theory:** Customer interviews often produce polite lies ("Yeah, I'd totally use that!"). Unprompted complaints on public forums do not lie. Pillar 3 carries the **highest weight (`25%`)** because urgent, recurring pain paired with clumsy workarounds (spreadsheets, manual copy-pasting, overpriced agencies) is the bedrock of demand. If buyers aren't spending time or money trying to fix the problem today, they won't pay you tomorrow.
- **Research Sources:** Arctic Shift Reddit API (`$0` free archive across up to 3 target subreddits and 3 concise 1–2 word search terms, with `1y` / `2y` / `all` lookback, automatic recent-post fallback on archive timeouts, and automatic Live Web Research fallback on Reddit threads when archive coverage is sparse) + Founder Field Notes.
- **What It Evaluates:**
  1. **Verbatim Customer Complaints:** Exact quotes and threads showing recurring pain (never fabricated—sparse results produce an explicit `[DATA GAP]`).
  2. **Emotional Drivers & Pricing Pushback:** What makes buyers skeptical, burned out, or resistant to paying for software/services in this niche.
  3. **Current DIY Workarounds & Core Job-to-be-Done:** What they actually use right now (Excel templates, Zapier hacks, manual VAs) and the real outcome they are trying to buy.
- **Downstream Link to Pillar 4:** The exact buyer vocabulary uncovered in Pillar 3 automatically feeds into **Pillar 4's query planner**, ensuring Google search checks use authentic customer words instead of founder jargon.
- **Operator Tips:**
  - Replace generic industry subreddits with exact practitioner communities (e.g., `r/msp`, `r/bookkeeping`, `r/shopify`) in the Query Preview.
  - Use **`+ Add Founder Field Note`** to log real quotes from customer calls or LinkedIn/Facebook groups where Reddit activity is sparse (common in offline trades or enterprise B2B).

---

### Pillar 4: Competition & Standout Advantage (`15%`)
**Core Question:** *When buyers search for help today, do they find a crowded wall of great tools, free AI answers, or frustrated forum threads and overpriced enterprise bloat?*

![Pillar 4 Competition & Standout Advantage Workspace Layout](/images/manual/pillar4-standout-edge.svg "Pillar 4 (/concepts/[id]): Pillar 3-grounded Query Preview, MarketServiceCard with Low-DR <=25 and Maps Pack directory gates, 3-Intent Search Table, clickable Real Buyer Terms, and Active / Mitigated / Dismissed red-flag dispositions.")

- **Validation Theory:** "Zero competitors" is usually a warning sign that nobody spends money in the category. Conversely, lots of competitors can still hide a massive opening if big suites ignore small buyers. Pillar 4 separates **crowding** from **satisfaction** by inspecting what actually shows up on Google Page 1, what AI assistants tell buyers, and why current users leave 1–2 star reviews.
- **Research Sources:** DataForSEO (3-Intent Organic SERP + Domain Authority + Estimated Traffic + Paid Ads + Google AI Overviews + Forums + People Also Ask + Related Searches + Keyword Volume/CPC) + Gemini Live Web Research (1–2 star reviews on G2, Capterra, Trustpilot, Reddit + AI assistant recommendations).
- **The 3-Intent Search Test:** Pillar 4 tests three distinct buyer mindsets in order:
  1. **Problem / Workaround Search:** How a frustrated buyer searches *before* knowing a paid product exists (e.g., *"track contractor certificates spreadsheet"*).
  2. **Solution / Shopping Search:** How a buyer searches when ready to pay for a tool or service.
  3. **Alternative / Switching Search:** How an unhappy buyer looks to replace the leading incumbent.
- **The Market-Service Snapshot (`MarketServiceCard`):** Diagnoses the competitive landscape into one of four exact states:
  - **`Under-Served — Clear Opening`:** Real demand exists, but Page 1 and AI answers still point to Reddit threads, spreadsheets, or DIY advice.
  - **`Split Market — Big Players Ignore Small Buyers`:** Enterprise suites dominate ads and broad keywords, leaving solo operators or SMBs priced out or overwhelmed by bloat.
  - **`Over-Served — Crowded Market`:** Mature, affordable, purpose-built products saturate Paid Ads, Organic Page 1, and AI answers. Emits a Red Flag unless you prove a dramatic wedge.
  - **`Solved by Free AI or Low Demand`:** Google AI Overviews or free ChatGPT/Claude already answer the user's need directly, or search volume is near zero. Emits a Red Flag.
- **Directory SERP Gates & "Sweaty Data" Moat (Zero Extra Cost):** Alongside Paid Ads, AI Overviews, and Forums, Pillar 4 tracks two zero-extra-cost directory gates directly from DataForSEO SERP payloads:
  - **Google Maps / Local Pack (`Maps`):** Flags whether Google injects a Local Pack or Maps widget that steals clicks from generic coordinate directories.
  - **"Mom & Pop" SERP Proof (`DR <= 25`):** Counts low-authority sites (`DR <= 25`) already ranking on Page 1—strong empirical evidence that Google rewards curated niche directories over giant aggregators.
  - **5–7 "Sweaty Data" Attributes:** For `Marketplace / Directory` concepts, Pillar 4 requires naming 5–7 concrete physical-world attributes that Google Maps and AI Overviews miss (e.g., fenced yard specs, ADA access, RV parking clearance, exact pet fees, local grant eligibility) so your directory acts as a pre-trip or pre-decision cognitive shortcut.
- **Your Standout Advantage (10X Wedge):** Forces you to isolate **one** concrete axis where your concept is 10x faster, cheaper, simpler, or better-integrated for the neglected segment—never "better UI and more features."
- **Interactive Refinement:** Under **Real Buyer Terms Surfaced by Google**, click any Related Search or People Also Ask phrase to queue it directly into Pillar 4's query list and re-test.

---

### Pillar 5: Financial Viability & Build Approach (`20%`)
**Core Question:** *Do the unit economics work after acquisition costs—and what is the leanest possible way to deliver value without building heavy infrastructure?*

![Pillar 5 Financial Viability & Build Approach Workspace Layout](/images/manual/pillar5-financials-build.svg "Pillar 5 (/concepts/[id]): Editable Research Query Preview, MonetizationLikelihoodCard applying the $0.00 CPC and Conditional Sub-10k rules across all 4 directory revenue streams, and vertical Founder Judgment panel.")

- **Validation Theory:** Even urgent pain fails when customer acquisition costs more than gross profit, when the user doesn't hold the budget, or when a founder spends six months building custom plumbing before proving anyone will pay. Pillar 5 carries **20% weight** to force financial and architectural realism early.
- **Research Sources:** DataForSEO (Keyword Volume & commercial CPC) + Gemini Live Web Research (public competitor pricing pages) + Archetype-adaptive synthesis.
- **What It Evaluates:**
  1. **Price Anchors, Budget Holder & Cost of Doing Nothing:** Verified competitor tiers, affiliate commissions, ad RPM benchmarks, or lead prices, who holds the budget, and commercial CPC as an empirical check on advertiser value.
  2. **Monetization Likelihood Advisory (`MonetizationLikelihoodCard`):** Gives an overall `High` / `Moderate` / `Low` likelihood verdict, tags the **Play Mode** (`Game 1 — Traffic & Ads`, `Game 2 — Lead-Gen & Listings`, `Digital-Guide-Led`, `Hybrid Stack`, or `Direct Product`), recommends the primary revenue model to lead with, and scores each relevant stream with estimated monthly potential, rationale, and key blockers. For **Marketplace / Niche Directory** concepts, Pillar 5 explicitly evaluates all **four** directory revenue streams under two core rules:
     - **`$0.00` CPC Reality Check:** A `$0.00` CPC on informational or recreation head terms (e.g., *Civil War battlefields*, *hot springs*, *splash pads*) is normal for Game 1 and does **not** disqualify display ads, adjacent affiliates, or digital guides—it simply indicates you monetize impressions and adjacent spend rather than B2B ad auctions.
     - **Conditional Sub-10k Volume Rule:** Sub-10k monthly US search volume is only a Red Flag when **Display Ads alone** carry the business (pure Game 1). When a directory leads with **`$9–$39` Digital Guides**, **Game 2 Lead-Gen / Featured Listings**, or **High-AOV Adjacent Affiliates**, evaluate on **revenue per 1,000 visitors**—low-competition sub-10k niches are often a sweet spot (and DataForSEO frequently under-reports fragmented local long-tail clusters).
     - *Display Ads (Game 1 — Traffic & RPM):* Requires a `10k+` monthly Tier-1 US search cluster (`30k–50k+` sessions/mo for `$1,000+/mo` passive ads; Journey by Mediavine at ~`10k` sessions/mo, Mediavine/Raptive at `$20–$40+` RPM) plus sensitive-topic / YMYL policy checks.
     - *Adjacent Affiliates (Day-1 Cash Flow):* Real partner categories around the free listing (Booking/VRBO/Hipcamp lodging, Viator tours, genealogy, specialty gear, memorial/care products) and outbound purchase conversion fit.
     - *Digital Guides & Insider Cheat Sheets (`$9–$39` PDF / Toolkit):* Solves an acute pre-visit or decision bottleneck directly on high-intent pages—viable even at `1,000–5,000` monthly visitors (`1.5%–3%` conversion = `$150–$900` per `1,000` visitors).
     - *Lead Generation & Featured Listings (Game 2):* Local or vertical provider willingness to pay `$25–$100+/lead` or `$49–$199/mo` for featured placement without cold outbound sales.
  3. **Profit & Cost Breakdown:** Gross margin realism (especially accounting for AI inference, API fees, or manual service hours), CAC payback period, and pricing traps (e.g., selling to price-sensitive hobbyists vs. ROI-driven SMBs).
  4. **Adaptive Build-vs-Plug-In Approach:** Automatically adapts to your Step 0 **Business Archetype**:
     - *B2B Ops / MSO:* Plug into systems buyers already use (EHRs, accounting tools, Stripe, Twilio) instead of rebuilding regulated back-office infrastructure.
     - *AI / Software SaaS:* Lightweight workflow layer over existing LLM APIs, managed auth/billing, and proprietary workflow data—never custom model training or rebuilt plumbing.
     - *Service / Productized Agency:* Repeatable SOPs, AI-assisted delivery, off-the-shelf SaaS, and vetted contractor capacity to protect margins.
     - *Marketplace / Directory:* Automated ingestion, AI enrichment, self-serve Stripe listing checkout, and day-1 ad, affiliate, and lead-gen monetization.
     - *Info / Community:* Existing course, payment, and community platforms (Circle, Google Classroom, Stripe) rather than custom LMS code.
- **Operator Tips:** Log off-menu competitor quotes or vendor API pricing via **`+ Add Founder Field Note`**—public pricing pages often hide enterprise minimums or setup fees.

---

### Pillar 6: Customer Growth, Retention & Platform Risk (`15%`)
**Core Question:** *How do you acquire customers repeatedly without breaking your sales constraints, why do they stay, and what single platform change could kill you overnight?*

![Pillar 6 Customer Growth, Retention & Platform Risk Workspace Layout](/images/manual/pillar6-growth-risk.svg "Pillar 6 (/concepts/[id]): Editable Research Query Preview, Low-CAC Growth & Directory Passivity check, Third-Party API & Platform Dependency Audit, and Founder Judgment panel.")

- **Validation Theory:** A great product with no repeatable acquisition channel stalls at 10 friends. A product built as a thin wrapper on one unstable API or scraping target can vanish in a single terms-of-service update. Pillar 6 ensures growth, stickiness, and survival are designed together.
- **Research Sources:** DataForSEO (channel keyword demand & authority) + Gemini Live Web Research.
- **What It Evaluates:**
  1. **Low-CAC Growth Channels:** Programmatic SEO pages, B2B partner/association networks, AI search visibility, marketplace app stores, or warm networks—**strictly cross-checked against your Founder Sales Willingness profile**.
  2. **Retention Mechanics:** Why customers keep paying in month 4 (recurring compliance deadlines, embedded daily/weekly digests, workflow history, switching friction) rather than churning after one use.
  3. **Third-Party API & Platform Dependency Audit:** Existential API cliffs, data-scraping bans, app-store policy risk, compliance gates (HIPAA/FERPA/PII), and concrete architectural fallbacks or mitigations.
  4. **Directory Distribution & Passivity Check (for `Marketplace / Directory`):** Evaluates Google Maps / AI Overview zero-click risk, Static Pillar-Page hub layout (for scroll-depth ad viewability plus `ItemList`/`FAQPage` JSON-LD schema), passive linkability (embeddable "Top Rated" BaaS badges for venues vs. value-first Reddit/Facebook launches), and whether ongoing maintenance stays `90%+` passive.
- **Operator Tips:** If Pillar 6 flags a platform dependency risk (e.g., *relies on single-vendor scraping*), either propose a concrete mitigation (official APIs, multi-source fallback, BYO user upload) and mark it `Mitigated`, or treat it as a top priority for Pillar 7's smoke test.

---

### Pillar 7: Failure Audit, Scorecard & Final Call (`0%` Decision Gate)
**Core Question:** *Assume it is 18 months from now and this business failed—what killed it, and how can we test our riskiest assumptions in 14 days before writing code?*

![Pillar 7 Failure Audit, Scorecard & Final Call Workspace Layout](/images/manual/pillar7-audit-verdict.svg "Pillar 7 (/concepts/[id]): Hypothesis & Run Pillar 7 ($0 DataForSEO), 2-column AI Evidence Baseline vs. Founder-Adjusted Score cards, 6-row Weighted Evaluation Scorecard with Tune Weights, 18-Month Failure Risk Audit, 14-Day MVD Test Plan, Official Founder Call, and Directory Builder export.")

- **Validation Theory:** By Pillar 7, you have both external market data and your own overrides. Confirmation bias peaks right before building. Pillar 7 uses **inversion (pre-mortem analysis)** to counter optimism and converts abstract risks into a concrete, time-boxed real-world experiment.
- **Research Sources:** Full carry-forward record of Pillars 1–6 (external evidence, founder context, field notes, flag dispositions, and score overrides; `$0` external API calls).
- **What It Produces:**
  1. **Dual Scorecard & Weight Tuning:** Displays **AI Evidence Baseline** alongside **Founder-Adjusted Score** and lets you tune pillar weights (`Tune Weights`) to test sensitivity.
  2. **18-Month Failure Risk Audit ("How Could This Fail?"):** Top 3–5 ranked failure modes. Crucially, Pillar 7 respects issues you already marked `Mitigated`, while **explicitly tagging and stress-testing your overrides, dismissed flags, and founder-asserted assumptions** (`Tests Founder Override / Assumption`).
  3. **14-Day Real-World Test Plan (Before Building):** A 3–4 phase pre-build validation schedule (e.g., Days 1–4, Days 5–9, Days 10–14) with explicit **Pass Metrics** (e.g., *3 paid pre-orders or LOIs*) and **Kill Signals** (e.g., *<5% reply rate or zero willingness to pay above $29/mo*). For **Marketplace / Directory** concepts, the plan automatically scopes as a **1-State or 1-Region Minimum Viable Directory (MVD)** (`100–300` listings enriched with your 5–7 sweaty-data attributes, Day-1 contextual affiliate links and/or a `$9–$29` digital guide offer, and Google Search Console impression milestones—plus a reminder to run a deep multi-keyword SFI check in **Directory Scout** before scaling nationwide).
  4. **Alternative Directions Worth Testing:** 1–3 concrete pivots if the current wedge stalls, each with a one-click **`Create Pivot Copy (v2)`** button that forks the concept into a linked v2 dossier without losing your v1 research trail.
  5. **Official Founder Call & Conviction Memo:** Record your final portfolio verdict (`GO`, `PIVOT`, or `NO-GO`) and a 2–4 sentence Conviction Memo explaining your bet.

---

## Part 4: Post-Validation Tools & Cost Guardrails

### Adapting Business Model & Goals Midstream
Evidence often shows a better revenue model than your initial guess—for example, starting with a `$29` digital workbook and discovering that display ads plus adjacent affiliates offer stronger upside. Concept Validator supports midstream adaptation without discarding valid research or fighting global Founder Profile defaults:
- **Open to Evidence (Default) vs. Committed:** At Step 0 or inside **Adapt Model & Goals**, concepts default to *Open to Evidence*, prompting Pillars 1 and 5 to test your stated model while actively flagging stronger alternatives.
- **Per-Concept Goal & Profile Overrides:** Override `Income Goal`, `Payback Horizon`, `Target Billing Models`, `Sales Willingness`, or the linked Founder Profile preset for one concept alone—eliminating false Red Flags (e.g., shifting a single concept from *Fast Cash* to *Compounding Organic* with *Passive Affiliate & Display Ads*).
- **Adapt In-Place (`Rev N → N+1`):** Click **Adapt Model & Goals** in the workspace (or **Shift to This Model** directly on Pillar 5's Monetization Likelihood card) to edit fields or use AI Quick-Draft. Unchanged pillars stay valid (e.g., Pillar 2 timing and Pillar 3 customer pain notes), while only impacted pillars are flagged *Prior Model* and have their stale queries cleared.
- **Three Non-Destructive Stale Pillar Actions:** Any flagged pillar offers **Regenerate Queries & Re-Run**, **Re-Evaluate Existing Evidence (`$0`)** (re-scores already-fetched Reddit/SERP data and field notes against the new model), or **Mark Still Valid**. Prior Founder Score Overrides are preserved by default unless you check the clear-override option.
- **Research-Preserving Forking:** Switch the modal to **Fork Variant (Keep Research)** to spin off a side-by-side variant—carrying full pillars (e.g., P2/P3), raw evidence only (`$0` re-scoring), or starting fresh—and compare both models in `/compare`.

### AI Challenger Drawer (Devil's Advocate)
Available on every pillar via **`Open Devil's Advocate`** in the top-right pillar header. Clicking it toggles the button to amber **`Hide Devil's Advocate`** and slides open Zone 3 on the right. The Challenger reads the active pillar's evidence, red flags, and your overrides—its job is to poke holes in your reasoning, highlight tensions between your notes and external data, and help you sharpen queries or test designs.

![AI Challenger Drawer Expanded in Zone 3](/images/manual/challenger-drawer-3zone.svg "Part 4 — AI Challenger Drawer: Clicking Open Devil's Advocate switches the header toggle to amber Hide Devil's Advocate and expands Zone 3 on the right with quick attack prompts and pillar-grounded pushback.")

### Portfolio & Side-by-Side Comparison (`/compare`)
Once you validate multiple concepts, select 2–4 ideas on the Portfolio Dashboard to compare them side by side across **AI Baseline vs. Founder-Adjusted scores**, active red flags, standout 10X wedges, and verdicts.

### Executive Investor Memo & Exports (`/concepts/[id]/memo`)
Every concept compiles into a clean Investor Memo containing the Concept Brief, Dual Scorecard, Pillar-by-Pillar Synthesis (explicitly distinguishing external evidence from founder field notes), the 18-Month Failure Audit, and the 14-Day Test Plan. From the memo view you can:
- **Download `.md`** (portable Markdown).
- **Print / Save PDF** (dedicated light-mode `@media print` layout).
- **Export to Google Docs** (one-click native Google Doc creation when Drive is connected in Settings).
- **Toggle Public Share Link (`/share/[token]`)** for read-only advisor or partner review without requiring login.
- **Export to Directory Builder** (for `Marketplace / Directory` concepts) to launch the handoff bridge straight into production.

### Niche-Directory-Builder Tandem Handoff
Concept Validator and **`Niche-Directory-Builder`** are designed to operate in tandem with matching workspace ergonomics (top status header, sticky left progress stepper, and Previous/Next stage footer):
- **One-Click Manifest Compilation:** Click **Export to Directory Builder** from Zone 1 of the Workspace, Pillar 7, or the Investor Memo actions bar to open the **Directory Handoff Modal**. Concept Validator packages your Step 0 Concept Brief, Pillar 4 5–7 sweaty-data attributes and SERP openings, Pillar 5 monetization stack, and Pillar 7 1-State MVD plan into a versioned `ConceptValidatorManifest`.
- **Direct URL Hash Auto-Import (`#cv_manifest=`):** Click **Open in Niche-Directory-Builder** to launch your configured Builder URL with the compressed manifest in the URL hash—`Niche-Directory-Builder`'s `IncomingHandoffModal` automatically detects it, pre-populates Stage 1 (Niche Blueprint & Sweaty Data), and carries your validated evidence straight into Stages 1–5.
- **Offline JSON Fallback:** Click **Download `.json`** anytime to archive the manifest or import it manually into `Niche-Directory-Builder`.

![Portfolio Compare, Investor Memo Export Bar, and Tandem Handoff to Niche-Directory-Builder](/images/manual/portfolio-compare-memo-handoff.svg "Part 4 & Tandem Workflow: Portfolio Dashboard & /compare matrix, Investor Memo Actions Bar, DirectoryHandoffModal compiling ConceptValidatorManifest, and automatic #cv_manifest= import into Niche-Directory-Builder.")

### Cost Protection & Offline Demo Mode
- **30-Day Turso API Cache:** Identical DataForSEO and Arctic Shift queries reuse cached payloads for 30 days at `$0`.
- **Pre-Run Cost Preview & Monthly Spend Cap:** Every research pillar previews cache hits and estimated DataForSEO cost before execution and blocks live paid calls if your monthly spend cap (configured in **Settings**) would be exceeded.
- **Offline Demo Mode (`$0`):** Runs the entire Step 0 → Pillar 7 workflow deterministically with realistic fixture data when testing the app or working without API keys.
