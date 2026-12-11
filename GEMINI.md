# CONCEPT-VALIDATOR: Layer 2 Room Context (ICM Architecture)

## 1. Workspace Purpose & Position
`c:/Users/brian/apps/concept-validator/` is an independent Git repository inside the `c:/Users/brian/apps/` Master Polyrepo Hub.
It is a standalone, Vercel-hosted Next.js + Turso (libSQL + Drizzle) web application for validating any business concept (SaaS, services, agencies, marketplaces, info products, or directories) through a 7-pillar, evidence-backed, founder-judgment-first workflow.

Niche-directory-specific SEO benchmarking remains isolated in `c:/Users/brian/apps/directory-scout/`.

---

## 2. Folder Map
```text
c:/Users/brian/apps/concept-validator/
├── GEMINI.md                  # Layer 2 Room Router & Data Invariants
├── .geminiignore              # Blocks .env*, *.db, .next/, node_modules/
├── .env.example               # Required environment variables (no secrets)
├── drizzle.config.ts          # Drizzle Kit config for Turso / local libSQL
├── drizzle/                   # Generated SQL migrations
├── data/
│   └── schemas/               # Token-safe fixture and schema reference docs
├── docs/
│   ├── concept-validator-spec-v2.md # Approved Lean v2 product & architecture spec
│   └── initial-build-context.md     # Handover summary + link to initial build conversation
├── src/
│   ├── proxy.ts               # Single-user passcode gate (bypasses /login, /share/*)
│   ├── db/                    # Drizzle client & 5-table schema
│   ├── lib/
│   │   ├── auth.ts            # HMAC-SHA256 passcode cookie helpers
│   │   ├── crypto.ts          # AES-256-GCM encryption for Drive refresh token
│   │   ├── cache.ts           # 30-day Turso API cache & spend tracking
│   │   ├── scoring.ts         # Deterministic 100-point scorecard & verdict logic
│   │   ├── clients/           # Gemini, DataForSEO, Arctic Shift, Google Drive, Fixtures
│   │   ├── pillars/           # Pillar definitions, prompts, carry-forward runner
│   │   └── export/            # Markdown & Google Doc HTML renderers
│   ├── app/                   # Next.js App Router pages & API routes
│   └── components/            # 3-Zone Investor Workspace, Portfolio, Compare UI
└── tests/                     # Vitest automated unit & integration tests
```

---

## 3. Room Invariants
1. **Polyrepo Isolation:** Never modify `directory-scout/`, `niche_validator_2/`, or sibling repos when working inside `concept-validator/`.
2. **Evidence + Founder Judgment Separation:** Keep external verified evidence (`arctic_shift_reddit`, `dataforseo_serp`, `dataforseo_metrics`, `gemini_web_grounding`) clearly distinguished from founder-asserted field notes (`founder_field_note`) and score overrides. Never fabricate statistics or quotes; emit explicit `[DATA GAP]` records instead.
3. **Never Read Secrets or Raw DB Files:** Never read `.env*` or `*.db` files into AI context. Inspect `src/db/schema.ts` and `data/schemas/` instead.
4. **Spend Protection & Caching:** Every DataForSEO call must check the 30-day Turso `api_cache` first and enforce `monthly_spend_cap_usd` before live network execution.

---

## 4. Initial Build Conversation & Spec Reference
All future conversations in `c:/Users/brian/apps/concept-validator/` can access the original design decisions, post-spec iterations, and raw build conversation here:
- **In-Repo Spec & Handover:** Read [docs/concept-validator-spec-v2.md](docs/concept-validator-spec-v2.md) and [docs/initial-build-context.md](docs/initial-build-context.md).
- **Original Antigravity Conversation (`Concept Validator — Initial Build`):**
  - Conversation ID: `dbcfcc03-40fb-486b-af53-97554364ae3a` (started under parent project `bc5710a3-ee27-4481-a091-a61025450ddf`; `projectId` is immutable in Antigravity).
  - Compact transcript: `C:\Users\brian\.gemini\antigravity\brain\dbcfcc03-40fb-486b-af53-97554364ae3a\.system_generated\logs\transcript.jsonl`
  - Full transcript: `C:\Users\brian\.gemini\antigravity\brain\dbcfcc03-40fb-486b-af53-97554364ae3a\.system_generated\logs\transcript_full.jsonl`
  - Read `transcript.jsonl` (or grep it) when detailed rationale from the initial build is needed, never copying any raw tokens or secrets into the repo.
