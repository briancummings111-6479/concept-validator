import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";

let _client: Client | null = null;
let _db: LibSQLDatabase<typeof schema> | null = null;
let _initialized = false;
let _initPromise: Promise<void> | null = null;

export function getLibsqlClient(): Client {
  if (!_client) {
    const url = process.env.TURSO_DATABASE_URL || "file:./local.db";
    const authToken = process.env.TURSO_AUTH_TOKEN || undefined;
    _client = createClient({ url, authToken });
  }
  return _client;
}

export function getDb(): LibSQLDatabase<typeof schema> {
  if (!_db) {
    _db = drizzle(getLibsqlClient(), { schema });
  }
  return _db;
}

export function resetDbForTests(customClient?: Client): void {
  if (_client && !customClient) {
    _client.close();
  }
  _client = customClient ?? null;
  _db = customClient ? drizzle(customClient, { schema }) : null;
  _initialized = false;
  _initPromise = null;
}

const BOOTSTRAP_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS concepts (
    id TEXT PRIMARY KEY NOT NULL,
    slug TEXT NOT NULL,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'in_progress',
    founder_designation TEXT,
    business_archetype TEXT NOT NULL DEFAULT 'other',
    parent_concept_id TEXT,
    fork_reason TEXT,
    raw_intake_text TEXT NOT NULL DEFAULT '',
    concept_brief_json TEXT,
    concept_goals_json TEXT,
    model_revision INTEGER NOT NULL DEFAULT 1,
    pivot_history_json TEXT NOT NULL DEFAULT '[]',
    founder_override_text TEXT,
    scorecard_weights_json TEXT,
    ai_baseline_score REAL,
    adjusted_score REAL,
    ai_verdict TEXT,
    founder_verdict TEXT,
    founder_conviction_memo TEXT,
    share_token TEXT NOT NULL,
    share_enabled INTEGER NOT NULL DEFAULT 0,
    google_doc_url TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS concepts_share_token_idx ON concepts (share_token)`,
  `CREATE INDEX IF NOT EXISTS concepts_status_idx ON concepts (status)`,
  `CREATE TABLE IF NOT EXISTS pillar_runs (
    id TEXT PRIMARY KEY NOT NULL,
    concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    pillar_number INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'ready',
    founder_context_input TEXT,
    proposed_queries_json TEXT,
    executed_queries_json TEXT,
    evidence_bundle_json TEXT NOT NULL DEFAULT '[]',
    synthesis_json TEXT,
    operator_takeaway_md TEXT,
    founder_conviction TEXT,
    red_flags_json TEXT NOT NULL DEFAULT '[]',
    data_gaps_json TEXT NOT NULL DEFAULT '[]',
    ai_score REAL,
    founder_score_override REAL,
    override_reason TEXT,
    evaluated_model_revision INTEGER,
    stale_reason TEXT,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS pillar_runs_concept_pillar_idx ON pillar_runs (concept_id, pillar_number)`,
  `CREATE TABLE IF NOT EXISTS pillar_messages (
    id TEXT PRIMARY KEY NOT NULL,
    concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    pillar_number INTEGER NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS pillar_messages_concept_pillar_idx ON pillar_messages (concept_id, pillar_number, created_at)`,
  `CREATE TABLE IF NOT EXISTS api_cache (
    cache_key TEXT PRIMARY KEY NOT NULL,
    provider TEXT NOT NULL,
    endpoint TEXT NOT NULL,
    request_summary TEXT NOT NULL,
    response_json TEXT NOT NULL,
    cost_usd REAL NOT NULL DEFAULT 0,
    fetched_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS api_cache_provider_fetched_idx ON api_cache (provider, fetched_at)`,
  `CREATE INDEX IF NOT EXISTS api_cache_expires_idx ON api_cache (expires_at)`,
  `CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY NOT NULL,
    value_json TEXT NOT NULL,
    is_encrypted INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  )`,
];

export async function ensureDbReady(): Promise<LibSQLDatabase<typeof schema>> {
  const db = getDb();
  if (_initialized) return db;
  if (!_initPromise) {
    _initPromise = (async () => {
      const client = getLibsqlClient();
      await client.execute("PRAGMA foreign_keys = ON");
      for (const stmt of BOOTSTRAP_STATEMENTS) {
        await client.execute(stmt);
      }
      // Idempotent column migrations for existing databases
      const conceptTableInfo = await client.execute("PRAGMA table_info(concepts)");
      const conceptCols = new Set(conceptTableInfo.rows.map((row) => String(row.name)));
      if (!conceptCols.has("founder_designation")) {
        await client.execute(
          "ALTER TABLE concepts ADD COLUMN founder_designation TEXT"
        );
      }
      if (!conceptCols.has("concept_goals_json")) {
        await client.execute(
          "ALTER TABLE concepts ADD COLUMN concept_goals_json TEXT"
        );
      }
      if (!conceptCols.has("model_revision")) {
        await client.execute(
          "ALTER TABLE concepts ADD COLUMN model_revision INTEGER NOT NULL DEFAULT 1"
        );
      }
      if (!conceptCols.has("pivot_history_json")) {
        await client.execute(
          "ALTER TABLE concepts ADD COLUMN pivot_history_json TEXT NOT NULL DEFAULT '[]'"
        );
      }
      await client.execute(
        "CREATE INDEX IF NOT EXISTS concepts_designation_idx ON concepts (founder_designation)"
      );

      const pillarTableInfo = await client.execute("PRAGMA table_info(pillar_runs)");
      const pillarCols = new Set(pillarTableInfo.rows.map((row) => String(row.name)));
      if (!pillarCols.has("evaluated_model_revision")) {
        await client.execute(
          "ALTER TABLE pillar_runs ADD COLUMN evaluated_model_revision INTEGER"
        );
      }
      if (!pillarCols.has("stale_reason")) {
        await client.execute(
          "ALTER TABLE pillar_runs ADD COLUMN stale_reason TEXT"
        );
      }
      _initialized = true;
    })().catch((err) => {
      _initPromise = null;
      throw err;
    });
  }
  await _initPromise;
  return db;
}
