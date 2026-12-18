# Turso (libSQL) Schema Reference — Concept Validator

Source of truth: [src/db/schema.ts](../../src/db/schema.ts)

All five tables are auto-bootstrapped via `CREATE TABLE IF NOT EXISTS` in [src/db/index.ts](../../src/db/index.ts) and also defined in Drizzle ORM for migrations (`npm run db:push`).

## Tables

### 1. `concepts`
Stores each business concept, its Step 0 brief, archetype, dual scores, founder final call, and public sharing toggle.
- `id` (TEXT PK), `slug`, `title`, `status` (`backlog | in_progress | go | pivot | no_go`)
- `business_archetype` (`b2b_ops_mso | ai_saas | service_agency | marketplace_directory | info_community | other`)
- `parent_concept_id` (self-reference for `wedge_split` / `pivot_v2` / `model_pivot`), `fork_reason`
- `raw_intake_text`, `concept_brief_json`, `founder_override_text`
- `concept_goals_json` (optional per-concept overrides for monetization flexibility, income goal, payback horizon, billing models, product shapes, sales willingness, and custom goal statement)
- `model_revision` (integer revision counter starting at `1`, incremented on material business model/goal pivots)
- `pivot_history_json` (`ModelPivotEntry[]` audit log with before/after snapshots, trigger pillar, reason, and affected pillars)
- `scorecard_weights_json` (JSON map of Pillars `1..6` summing to 100)
- `ai_baseline_score`, `adjusted_score`, `ai_verdict`, `founder_verdict`, `founder_conviction_memo`
- `share_token` (UNIQUE), `share_enabled` (INTEGER boolean), `google_doc_url`
- `created_at`, `updated_at` (epoch ms)

### 2. `pillar_runs`
One pre-seeded row per `(concept_id, pillar_number)` for Pillars `1..7` (cascade-deleted with `concepts`).
- `id` (TEXT PK), `concept_id` (FK -> `concepts.id`), `pillar_number` (`1..7`), `status` (`ready | draft | reviewed`)
- `founder_context_input` (pre-run founder hypothesis/private context)
- `proposed_queries_json`, `executed_queries_json` (`PillarQueryPlan`)
- `evidence_bundle_json` (`EvidenceItem[]` — external evidence + `founder_field_note` entries)
- `synthesis_json` (`PillarSynthesis | Pillar7Synthesis`)
- `operator_takeaway_md`, `founder_conviction` (`high | uncertain | red_flag | null`)
- `red_flags_json` (`RedFlagItem[]` with `active | mitigated | dismissed` dispositions & founder notes)
- `data_gaps_json` (`DataGapItem[]` with dispositions & founder notes)
- `ai_score`, `founder_score_override`, `override_reason`, `updated_at`
- `evaluated_model_revision` (integer concept revision active when this pillar was last evaluated or acknowledged)
- `stale_reason` (nullable plain-English reason when an upstream business model/goal shift flagged this pillar for re-evaluation)

### 3. `pillar_messages`
Scoped AI Challenger chat transcripts per `(concept_id, pillar_number)`.
- `id` (TEXT PK), `concept_id` (FK -> `concepts.id`), `pillar_number`, `role` (`user | assistant`), `content`, `created_at`

### 4. `api_cache`
30-day SHA-256 request cache for DataForSEO and Arctic Shift, plus month-to-date DataForSEO spend tracking (`SUM(cost_usd)`).
- `cache_key` (TEXT PK), `provider` (`dataforseo | arctic_shift`), `endpoint`, `response_json`, `cost_usd` (REAL), `fetched_at`, `expires_at`

### 5. `app_settings`
Key-value store for global founder profile, default scorecard weights, monthly DataForSEO spend cap, Offline Demo Mode flag, and AES-256-GCM encrypted Google Drive refresh token.
- `key` (TEXT PK), `value_json`, `is_encrypted` (INTEGER boolean), `updated_at`
