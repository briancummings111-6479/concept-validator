# Concept Validator

A standalone Next.js + Turso web application built to pressure-test any business concept (SaaS, B2B ops/MSO, services, agencies, marketplaces, info products) across the **7-Pillar Idea Validation Framework** before investing build time or capital.

## Core Capabilities

- **Smart Intake (Step 0):** Paste a rough note, transcript, or structured brief to extract a 5-field Concept Brief and auto-detect the business archetype (controlling adaptive Pillar 5 leverage analysis).
- **Non-Blocking 7-Pillar Workspace:** Move freely across Pillars 1–7, with an Editable Query Preview and cost/cache estimate before external research calls run.
- **Founder Judgment Woven Throughout:**
  - Pre-run **Founder Hypothesis & Private Context** on every pillar (injected into query planning and synthesis).
  - **Founder Field Notes** (`+ Add Founder Field Note`) preserved across pillar re-runs and clearly separated from external API sources.
  - **Red-Flag & `[DATA GAP]` Dispositions** (`Active` / `Mitigated` / `Dismissed` + founder note).
  - **Dual Scorecard Readout:** `AI Evidence Baseline` vs. `Founder-Adjusted Score` (incorporating per-pillar overrides and mitigated fatal flags), plus an adversarial 18-month Pre-Mortem that explicitly stress-tests founder overrides.
- **Research Stack & Cost Guardrails:**
  - **Arctic Shift** (`$0`) for unprompted Reddit posts and comments (Pillar 3).
  - **DataForSEO** (Organic SERP, Keyword Volume/CPC, Bulk Ranks/DR, Bulk Traffic Estimation) with a 30-day Turso `api_cache` and configurable monthly spend cap.
  - **Google Gemini** (`@google/genai` Interactions API: `gemini-4-hydrogen` / `gemini-4-carbon` with native Google Search Grounding).
  - **Offline Demo Mode (`$0`):** Full deterministic fixture for testing the entire 7-pillar workflow without API keys.
- **Portfolio, Wedge Forking & Executive Exports:**
  - Portfolio dashboard with status filters (`Backlog`, `In Progress`, `GO`, `PIVOT`, `NO-GO`), Pillar 1 Wedge-Split Backlog forking, `Fork as Pivot v2`, and side-by-side `/compare`.
  - Executive Investor Memo (`/concepts/[id]/memo`) with Markdown download (`.md`), native browser Print-to-PDF (`@media print`), optional public read-only share links (`/share/[token]`), and native Google Docs export via OAuth (`drive.file`).

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and configure any desired keys:
   - Leave `TURSO_DATABASE_URL` empty to auto-use local `file:./local.db`.
   - Leave `GEMINI_API_KEY` empty (or toggle **Offline Demo Mode** in `/settings`) to run the complete demo with `$0` API usage.
   - Set `APP_PASSCODE` and `SESSION_SECRET` to enable passcode login protection (strongly recommended before deploying to Vercel).
3. Start the dev server:
   ```bash
   npm run dev
   ```
4. Verify types, tests, and production build:
   ```bash
   npm run typecheck
   npm run test
   npm run build
   ```

## Deploying to Vercel + Turso

1. Provision a free Turso database (`turso db create concept-validator`) and set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in Vercel Environment Variables.
2. Add `APP_PASSCODE`, `SESSION_SECRET`, `GEMINI_API_KEY`, `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD`, and optional `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI` (pointing to `https://<your-domain>/api/integrations/google/callback`).
3. Deploy the `concept-validator/` repo directly to Vercel (`npm run build`). Tables bootstrap automatically on first request via `ensureDbReady()`.
