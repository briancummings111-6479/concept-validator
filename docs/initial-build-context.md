# Concept Validator — Initial Build Conversation & Handover Context

This document bridges `c:/Users/brian/apps/concept-validator/` with the original Antigravity build thread where the application was designed, implemented, deployed, and iterated.

---

## 1. Original Conversation Reference

Because Antigravity binds each conversation's `metadata.projectId` immutably at creation time, the initial build thread lives under the parent `c:/Users/brian/apps/` project rather than this standalone `concept-validator/` project. Any future conversation in this folder can access the full history using these identifiers and paths:

- **Conversation Title:** `Concept Validator — Initial Build`
- **Conversation ID / Link:** [Concept Validator — Initial Build](conversation://dbcfcc03-40fb-486b-af53-97554364ae3a) (`dbcfcc03-40fb-486b-af53-97554364ae3a`)
- **Originating Project ID:** `bc5710a3-ee27-4481-a091-a61025450ddf` (`c:/Users/brian/apps/`)
- **Tags:** `concept-validator`
- **Active Window:** `2026-12-10T15:24:56Z` → `2026-12-11T03:58:36Z`
- **Local Transcript Paths (on this machine):**
  - Compact transcript: `C:\Users\brian\.gemini\antigravity\brain\dbcfcc03-40fb-486b-af53-97554364ae3a\.system_generated\logs\transcript.jsonl`
  - Full transcript (for truncated fields): `C:\Users\brian\.gemini\antigravity\brain\dbcfcc03-40fb-486b-af53-97554364ae3a\.system_generated\logs\transcript_full.jsonl`
  - Original Spec v1 artifact: `C:\Users\brian\.gemini\antigravity\brain\dbcfcc03-40fb-486b-af53-97554364ae3a\concept_validator_spec_v1.md`
  - Original Spec v2 artifact (mirrored in-repo at [concept-validator-spec-v2.md](concept-validator-spec-v2.md)): `C:\Users\brian\.gemini\antigravity\brain\dbcfcc03-40fb-486b-af53-97554364ae3a\concept_validator_spec_v2.md`

> [!WARNING]
> **Security Hygiene:** Never copy API keys, Turso tokens, or OAuth secrets from historical logs into repo files or prompts. Read `.env.example` and `src/db/schema.ts` instead.

---

## 2. Lineage & Key Design Decisions (From `/grill-me` Discovery)

The app was shaped after reviewing sibling validation tools in `c:/Users/brian/apps/` (`Niche Validator`, `niche_validator_2`, `directory-scout`) and pruning `v1` → `v2` against overbuilding:

1. **Polyrepo Isolation:** `concept-validator/` is a general-purpose business validation app; `directory-scout/` remains isolated for directory-specific SEO benchmarking.
2. **Evidence vs. Founder Judgment Separation:** External data (`arctic_shift_reddit`, `dataforseo_serp`, `dataforseo_metrics`, `gemini_web_grounding`) is kept strictly distinct from founder inputs (`founder_field_note`, pre-run hypotheses, red-flag dispositions, and pillar score overrides), which carry forward into downstream pillars and Pillar 7's Pre-Mortem.
3. **Lean 5-Table Schema:** Consolidated into `concepts`, `pillar_runs`, `pillar_messages`, `api_cache` (30-day cache + monthly spend ledger), and `app_settings` (encrypted Drive token, spend cap, offline toggle, default weights, profiles).
4. **Non-Blocking Navigation & Cost Guardrails:** All 7 pillars are clickable without rigid lockouts, with an Editable Query Preview showing cache hits and estimated DataForSEO cost before live calls execute, plus Offline Demo Mode (`$0`).

---

## 3. Initial Build & Post-Spec Evolution (Commits `183d27a` → `6d0157f`)

All work from `Concept Validator — Initial Build` landed on `main` (`https://github.com/briancummings111-6479/concept-validator.git`) and is deployed to `https://concept-validator.vercel.app`:

| Commit | Summary | Key Files / Notes |
| :--- | :--- | :--- |
| `183d27a` | **Initial 7-pillar underwriting app** | Full Next.js + Turso/Drizzle schema, passcode auth (`src/proxy.ts`), Step 0 intake, Pillars 1–7, 3-Zone Workspace, `/compare`, `/concepts/[id]/memo`, `/share/[token]`, `/settings`, and Vitest suite. |
| `9042680` | Ignore `.vercel` directory | Added `.vercel` to `.gitignore`. |
| `793e9fb` | Upgrade Gemini reasoning model default | Switched default reasoning model to `gemini-4-carbon` in `src/lib/clients/gemini.ts`, `.env.example`, `README.md`. |
| `237ffc0` | Fix Google Drive OAuth redirect origin on production | Fixed production origin detection vs `localhost` in Google OAuth connect/callback routes and `google-drive.ts`; configured Google Cloud OAuth consent/redirect for `https://concept-validator.vercel.app/api/integrations/google/callback`. |
| `516dce0` | **Dedicated `/profile` page & multi-profile presets** | Moved Founder Profile management to `/profile` (`ProfileClient.tsx`, `/api/profiles`) with multi-profile save/load and Step 0 preset picker. |
| `1528b41` | **Gemini retry & model fallback resilience** | Added retries and fallback to the fast model on transient failed/empty Interactions API responses (`gemini.ts`, `tests/gemini-resilience.test.ts`). |
| `fd2d5ec` | **Automatic mobile detection & mobile-optimized UI** | Added `DeviceProvider.tsx`, `src/lib/device.ts`, `CompareClient.tsx`, mobile top bar & slide-down nav, and responsive workspace/memo layouts across all routes (`tests/device.test.ts`). |
| `f62f844` | **Mobile typography scale bump** | Increased mobile font sizing in `globals.css` and key components for readability. |
| `6d0157f` | **Dark mode across mobile & desktop** | Added `ThemeProvider.tsx`, zero-flash SSR/system theme sync (`cv_theme` cookie + `localStorage`), header/login toggles, and `@media not print` `html.dark` styling in `globals.css` (preserving light print PDFs). |
