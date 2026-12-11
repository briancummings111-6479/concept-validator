# Concept Validator — Lean Product & Architecture Specification (v2)

**Repository:** `c:/Users/brian/apps/concept-validator/`  
**Deployment Target:** Vercel (Next.js App Router, TypeScript)  
**Database:** Turso (libSQL + Drizzle ORM)  
**Workspace Router:** Listed in [GEMINI.md](../GEMINI.md) and [c:/Users/brian/apps/GEMINI.md](file:///c:/Users/brian/apps/GEMINI.md)  
**Originating Conversation:** `Concept Validator — Initial Build` (`dbcfcc03-40fb-486b-af53-97554364ae3a`)  
**Status:** Revised v2 — Pruned Against Overbuilding & Built Around Founder Judgment  

---

## 1. Anti-Overbuilding Audit (What Changed from v1 → v2)

Before writing code, every subsystem in v1 was audited against one question: *Does this directly help a solo founder break weak ideas faster, or is it engineering theater?*

| Area | Cut / Simplified in v2 | Why |
| :--- | :--- | :--- |
| **Database Schema** | Cut from 7 tables down to **5 tables** (`founder_profiles` folded into `app_settings`; `api_spend_ledger` folded into `api_cache`). | Solo-operator app does not need multi-profile CRUD tables or a separate billing ledger when `api_cache` already records `cost_usd` and `fetched_at`. |
| **Execution Transport** | Replaced custom SSE event streaming + agentic chat tool-calling loop with **clean async JSON pillar runs** + step progress indicators on the client. | Cuts an entire fragile streaming/reconnection subsystem. If you want an extra search mid-pillar, edit the Query Preview or add a manual query and re-run cleanly. |
| **PDF Export** | Native `@media print` Executive Memo stylesheet (`window.print()`) instead of a PDF rendering library or headless browser. | Zero serverless bundle bloat, zero Vercel timeout risk, crisp print output. |
| **Google Docs Export** | One-click **Create Google Doc** (optional plain Folder ID in Settings, encrypted refresh token via Node `crypto`). No Google Picker UI or bidirectional doc sync. | Delivers the exact Google Docs workflow cleanly without maintaining Drive sync state. |
| **Offline Demo Mode** | **One** complete, realistic sample concept fixture instead of multi-industry fixture catalogs. | Gives deterministic test coverage and free UI demos without 600 lines of fake JSON maintenance. |
| **Pillar Navigation** | **Guided, not handcuffed.** Pillars highlight the recommended sequential order, but the founder can jump ahead, skip a pillar, or revisit any earlier pillar at any time. | Experienced operators often want to check Reddit pain (Pillar 3) before timing (Pillar 2) or revise an upstream assumption mid-run. |
| **Side-by-Side Compare** | One clean server-rendered `/compare` table (2–4 concepts side-by-side: scores, red flags, 10X wedge, verdicts). No charting library bloat. | Delivers instant portfolio comparison in ~100 lines of code. |

---

## 2. Founder Opinion & Judgment Architecture (First-Class Across All 7 Pillars)

External APIs (Arctic Shift, DataForSEO, Google Search) only see what is public online. They cannot see private customer conversations, warm industry networks, off-menu competitor pricing, or your strategic conviction.

Instead of acting as an opaque AI judge, Concept Validator treats **external evidence** and **founder judgment** as two distinct, visible layers that sharpen each other from Step 0 through Pillar 7:

```mermaid
flowchart TD
    Pre["1. Pre-Run: Founder Hypothesis & Private Context + Editable Query Preview"] --> Run["2. Automated Research: Arctic Shift + DataForSEO + Gemini Grounding"]
    Run --> Review["3. Inspect & Curate: Raw Evidence + '+ Add Field Note' + Red-Flag Dispositions"]
    Review --> Judge["4. Founder Call on Pillar: Editable Takeaway + Optional Score Override + Conviction Tag"]
    Judge --> Carry["5. Carry-Forward Context: External Evidence + Founder Judgment feed Next Pillar & Pillar 7"]
```

### Five Concrete Controls on Every Pillar (1–6)
1. **Pre-Run Founder Context Box (Optional):** Before running any pillar, enter your gut hypothesis or private knowledge (e.g., *"I already have 12 warm introductions at regional clinics"* or *"Ignore SEO; distribution is partner-led"*). Gemini explicitly weighs your hypothesis against external data—separating **Verified External Evidence** from **Founder-Asserted Assumptions** so your context shapes the analysis without triggering blind confirmation bias.
2. **Manual Evidence Injection (`+ Add Field Note`):** Inside every pillar's Raw Evidence tab, log your own customer call notes, pricing quotes, or manual URLs. Each entry saves as `source_type: "founder_field_note"` alongside Reddit and DataForSEO items and flows into downstream pillars and the Investor Memo.
3. **Red-Flag & Data-Gap Dispositions:** Every AI-flagged Red Flag or `[DATA GAP]` has an operator disposition control:
   - `Active Risk` (default — remains open and factors into Pillar 7)
   - `Mitigated` (requires 1-line note — prevents a solved issue from falsely triggering a fatal `NO-GO`)
   - `Dismissed / Disagree` (requires 1-line rationale — kept in the audit trail so your reasoning stays explicit)
4. **Editable Takeaway & Conviction Tag:** Every pillar lets you directly edit the summary takeaway and set your own pulse (`High Conviction` / `Uncertain — Needs Test` / `Red Flag`) plus freeform notes.
5. **AI Evidence Score vs. Founder Judgment Score:** Pillars 1–6 each display the AI's evidence-based score (`0–100`) and allow an instant **Founder Score Override** with a brief rationale. **Crucial rule:** Once saved, your notes, field evidence, mitigated flags, and overrides automatically pass forward into the prompt context for all subsequent pillars—so Pillar 5 and Pillar 7 respect your decisions instead of re-litigating settled points.

### Pillar 7: Honest "AI Baseline vs. Founder Final Call"
- **Dual Readout:** Shows both the **Raw AI Evidence Score/Verdict** (sanity check) and the **Founder-Adjusted Weighted Score/Verdict** side by side.
- **Assumption-Targeted Pre-Mortem:** The 18-Month Pre-Mortem explicitly stress-tests *your overrides, dismissed red flags, and founder-asserted assumptions*—turning your areas of highest conviction into concrete **14-day smoke tests** to verify before writing product code.
- **Founder Final Decision:** You record the official portfolio status (`GO` / `PIVOT` / `NO-GO`) and a short **Conviction Memo**—the system informs the decision, never dictates it.

---

## 3. Lean System Architecture & 5-Table Database Schema

### Stack
- **Frontend & API:** Next.js (App Router, TypeScript, Tailwind CSS) on Vercel (`maxDuration = 120` on research endpoints).
- **Database:** **Turso (libSQL) + Drizzle ORM** (`@libsql/client`; local `file:./local.db` for development and tests, Turso cloud in production).
- **Auth:** Single-user `APP_PASSCODE` verified via HMAC-SHA256 HttpOnly cookie in `src/proxy.ts`. Public bypass solely for `/login`, `/api/auth/*`, and `/share/[token]`.
- **Research & AI:**
  - **Google Gemini (`@google/genai`)**: Flash (intake, query planning, extraction, pillar chat) + Pro (strategic synthesis, Pillar 5 economics, Pillar 7 Pre-Mortem) + **Google Search Grounding** (Pillar 2 timing news, Pillar 4 1–2 star reviews, Pillar 5 pricing pages).
  - **Arctic Shift API** (`arctic-shift.photon-reddit.com`): Free public Reddit posts & comments archive.
  - **DataForSEO REST API**: Organic SERP, keyword volume/CPC, bulk Domain Rank, and bulk traffic estimation.
  - **Google Drive API v3 (`googleapis`)**: Optional one-click export to native editable Google Docs (`drive.file` scope).

### Lean 5-Table Schema (`src/db/schema.ts`)

| Table | Purpose | Key Columns |
| :--- | :--- | :--- |
| `concepts` | Core idea dossier, lineage, and portfolio state | `id`, `slug`, `title`, `status` (`backlog`, `in_progress`, `go`, `pivot`, `no_go`), `business_archetype`, `parent_concept_id`, `fork_reason` (`wedge_split`, `pivot_v2`, `null`), `raw_intake_text`, `concept_brief_json`, `founder_override_text`, `scorecard_weights_json`, `ai_baseline_score`, `adjusted_score`, `ai_verdict`, `founder_verdict`, `founder_conviction_memo`, `share_token`, `share_enabled`, `google_doc_url`, `created_at`, `updated_at` |
| `pillar_runs` | Per-pillar queries, evidence, synthesis, and founder judgment (`1..7`) | `id`, `concept_id` (FK), `pillar_number`, `status` (`ready`, `draft`, `reviewed`), `founder_context_input`, `proposed_queries_json`, `executed_queries_json`, `evidence_bundle_json` (includes `founder_field_note` items), `synthesis_json`, `operator_takeaway_md`, `founder_conviction` (`high`, `uncertain`, `red_flag`, `null`), `red_flags_json` (each with `disposition` + `note`), `data_gaps_json`, `ai_score`, `founder_score_override`, `override_reason`, `updated_at` |
| `pillar_messages` | Scoped intake & AI Challenger chat per pillar (`0..7`) | `id`, `concept_id` (FK), `pillar_number`, `role` (`user`, `assistant`), `content`, `created_at` |
| `api_cache` | 30-day response cache + monthly spend tracking | `cache_key` (PK = sha256), `provider` (`dataforseo`, `arctic_shift`), `endpoint`, `request_summary`, `response_json`, `cost_usd`, `fetched_at`, `expires_at` |
| `app_settings` | Single-operator config & encrypted Drive token | `key` (PK), `value_json`, `is_encrypted`, `updated_at` (`founder_profile`, `monthly_spend_cap_usd`, `offline_demo_mode`, `default_weights`, `gdrive_refresh_token_enc`, `gdrive_folder_id`) |

> [!TIP]
> Monthly DataForSEO spend is calculated directly with `SELECT COALESCE(SUM(cost_usd), 0) FROM api_cache WHERE provider = 'dataforseo' AND fetched_at >= <month_start>`—no redundant ledger table required.

---

## 4. Eight-Stage Framework & Approved Scoring Weights

### Evidence & Grounding Contract
Every external quote or metric carries `{ quote_or_fact, source_type, source_url, source_label }`. Founder inputs carry `source_type: "founder_field_note"`. Missing external evidence emits explicit `[DATA GAP]` entries rather than guesses.

| Stage | Primary Sources | Founder Control & Checkpoint |
| :--- | :--- | :--- |
| **Step 0: Concept Intake** | Default Founder Profile (editable per concept) + Gemini Flash follow-up probing | Paste rough brain dump → answer only targeted gaps → edit & lock 5-field **Concept Brief**. |
| **Pillar 1: Founder-Market Fit** (`15%`) | Concept Brief + Founder Profile (including Sales Willingness) + Gemini Pro | Add personal context; **Scope Checkpoint** lets you pick 1 primary wedge and save split wedges to Backlog. |
| **Pillar 2: Market Timing** (`10%`) | Gemini Pro + Search Grounding (3 Lenses) + optional DataForSEO volume baseline | Edit timing angles/keywords + pre-run hypothesis; review 3-Lens evidence & set judgment. |
| **Pillar 3: Deep Customer Truth** (`25%`) | **Arctic Shift** (Reddit posts/comments) + Gemini Flash/Pro JTBD synthesis | Edit target subreddits/search terms (`$0` free API); add customer call field notes; curate complaints & pricing resistance. |
| **Pillar 4: Competition & 10X Wedge** (`15%`) | **DataForSEO** (SERP, Bulk Ranks/DR, Traffic) + **Gemini Grounding** (1–2 star reviews) | Edit SERP queries & competitor names (preview DataForSEO cost/cache hits); refine the 10X Wedge. |
| **Pillar 5: Economic Viability & Adaptive Leverage** (`20%`) | **DataForSEO** (CPC) + **Gemini Grounding** (pricing pages) + Gemini Pro | Edit pricing/CPC queries; adapts Build-vs-Integrate / MSO lens to concept archetype; add off-menu pricing field notes. |
| **Pillar 6: Distribution & Platform Risk** (`15%`) | **DataForSEO** (channel keyword demand/DR) + Gemini Pro | Edit GTM keywords & platform dependencies; mark mitigations on API/platform risks. |
| **Pillar 7: Pre-Mortem & Verdict** | All Pillars 1–6 (External Evidence + Founder Judgment) + Gemini Pro (adversarial) | Review 18-Month Pre-Mortem (explicitly testing your overrides), tune weights if desired, inspect **AI Baseline vs. Founder-Adjusted Score**, record **Founder Final Call** & 14-Day Smoke Tests. |

**Approved Default Weights:** Customer Truth `25%` · Economic Viability `20%` · Founder-Market Fit `15%` · Competition & 10X Wedge `15%` · Distribution & Platform Risk `15%` · Market Timing `10%` (editable in Settings and per concept).  
**Verdict Band:** `GO` (`>= 75` & zero active fatal flags) · `PIVOT` (`55–74` or fixable wedge flaw) · `NO-GO` (`< 55` or active unmitigated fatal flag).

---

## 5. Workspace Layout & Routes

- `/login` — Passcode gate.
- `/` — **Portfolio Dashboard:** Filter by `Backlog`, `In Progress`, `GO`, `PIVOT`, `NO-GO`; monthly DataForSEO spend vs cap pill; select 2–4 concepts → `/compare`; `+ New Concept`.
- `/compare?ids=...` — Lean side-by-side comparison table across selected concepts.
- `/concepts/new` — Step 0 Smart Brain-Dump Intake & 5-field Concept Brief editor.
- `/concepts/[id]` — **3-Zone Investor Workspace:**
  - **Left Rail:** Status badge, `Fork as Pivot`, guided Step 0 + Pillars 1–7 nav (all clickable—no rigid lockouts), showing AI/Founder score and active red-flag count.
  - **Center Canvas:** Pre-Run Founder Context + Editable Query Preview (with cache hit / estimated `$` cost) → Structured Synthesis + Red-Flag/Data-Gap Dispositions → Editable Founder Takeaway, Conviction Tag & Score Override → Expandable **Raw Evidence Tabs** (with `+ Add Field Note`).
  - **Collapsible Right Drawer:** Scoped **AI Challenger Chat** for interrogating the active pillar or stress-testing your counter-arguments.
- `/concepts/[id]/memo` — Clean **Investor Memo** (shows external evidence, founder field notes, AI baseline vs. Founder call, Pre-Mortem, 14-day plan) with `Download .md`, `Print / Save PDF`, `Export to Google Docs`, and `Share Link` toggle.
- `/share/[token]` — Public read-only Investor Memo (no auth required when enabled).
- `/settings` — Founder Profile (including Sales Willingness toggles), Monthly DataForSEO Spend Cap, Offline Demo Mode toggle, Default Weights, Cache stats/clear, and **Connect Google Drive** + optional Folder ID.

---

## 6. Lean 3-Sprint Build Plan

| Sprint | Deliverables | Verification Gate |
| :--- | :--- | :--- |
| **Sprint 1: Core App, Auth, Settings & Step 0** | Initialize `c:/Users/brian/apps/concept-validator/` (ICM `GEMINI.md`, `.geminiignore`, Next.js + Tailwind + Drizzle/Turso 5-table schema), update root [c:/Users/brian/apps/GEMINI.md](file:///c:/Users/brian/apps/GEMINI.md), implement `proxy.ts` passcode auth, Settings (Founder Profile, Spend Cap, Offline Mode, Default Weights), Portfolio Dashboard, and Step 0 Smart Brain-Dump Intake. | Migrations run on local libSQL; passcode gate blocks private routes while allowing `/login` and `/share/*`; Step 0 creates & locks a Concept Brief. |
| **Sprint 2: Research Engine, Founder Controls & Pillars 1–6** | Build `Arctic Shift`, `DataForSEO`, and `Gemini` clients with 30-day Turso cache, monthly spend-cap check, and 1 rich offline demo fixture; build 3-Zone Workspace with Pre-Run Founder Context, Editable Query Preview, `+ Add Field Note`, Red-Flag Dispositions, Score Overrides, Collapsible AI Challenger Drawer, and Pillars 1–6 (including Wedge Backlog Forking & Adaptive Pillar 5). | Vitest passes for cache reuse (`$0`), spend cap blocking, and offline fixture execution; Pillars 1–6 carry founder notes & dispositions downstream. |
| **Sprint 3: Pillar 7, Compare, Sharing, Google Docs & Ship Prep** | Build Pillar 7 (Assumption-Targeted Pre-Mortem, Editable 100-Point Scorecard, AI Baseline vs. Founder Call, 14-Day Plan), `/compare` table, `Fork as Pivot`, Investor Memo + `@media print` PDF + Markdown download, `/share/[token]` public route, Google Drive OAuth + one-click Google Docs export, full Vitest suite, and production build verification. | `npm run build` and `vitest` pass cleanly with zero TypeScript errors; share link renders read-only without login; Markdown, Print-PDF, and Google Doc export paths verified. |

---

## 7. Environment Variables (`.env.example`)

```bash
# Database (Turso Cloud in production; file:./local.db for local dev)
TURSO_DATABASE_URL=file:./local.db
TURSO_AUTH_TOKEN=

# Passcode Auth & Google Token Encryption
APP_PASSCODE=
SESSION_SECRET=          # 32+ byte random hex
ENCRYPTION_KEY=          # 32-byte hex (AES-256-GCM for Drive refresh token)

# Research & AI
GEMINI_API_KEY=
DATAFORSEO_LOGIN=
DATAFORSEO_PASSWORD=

# Google Docs / Drive Export (optional until connected in Settings)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
NEXT_PUBLIC_APP_URL=http://localhost:3000
```
