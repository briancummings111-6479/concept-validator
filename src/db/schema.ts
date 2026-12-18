import {
  sqliteTable,
  text,
  integer,
  real,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";

export const concepts = sqliteTable(
  "concepts",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    status: text("status").notNull().default("in_progress"), // backlog | in_progress | go | pivot | no_go
    founderDesignation: text("founder_designation"), // promising | approved | rejected | null
    businessArchetype: text("business_archetype").notNull().default("other"),
    parentConceptId: text("parent_concept_id"),
    forkReason: text("fork_reason"), // wedge_split | pivot_v2 | model_pivot | null
    rawIntakeText: text("raw_intake_text").notNull().default(""),
    conceptBriefJson: text("concept_brief_json"), // JSON: ConceptBrief
    conceptGoalsJson: text("concept_goals_json"), // JSON: ConceptGoals
    modelRevision: integer("model_revision").notNull().default(1),
    pivotHistoryJson: text("pivot_history_json").notNull().default("[]"), // JSON: ModelPivotEntry[]
    founderOverrideText: text("founder_override_text"),
    scorecardWeightsJson: text("scorecard_weights_json"), // JSON: ScorecardWeights
    aiBaselineScore: real("ai_baseline_score"),
    adjustedScore: real("adjusted_score"),
    aiVerdict: text("ai_verdict"), // GO | PIVOT | NO-GO
    founderVerdict: text("founder_verdict"), // GO | PIVOT | NO-GO
    founderConvictionMemo: text("founder_conviction_memo"),
    shareToken: text("share_token").notNull(),
    shareEnabled: integer("share_enabled", { mode: "boolean" })
      .notNull()
      .default(false),
    googleDocUrl: text("google_doc_url"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("concepts_share_token_idx").on(table.shareToken),
    index("concepts_status_idx").on(table.status),
  ]
);

export const pillarRuns = sqliteTable(
  "pillar_runs",
  {
    id: text("id").primaryKey(),
    conceptId: text("concept_id")
      .notNull()
      .references(() => concepts.id, { onDelete: "cascade" }),
    pillarNumber: integer("pillar_number").notNull(), // 1..7
    status: text("status").notNull().default("ready"), // ready | draft | reviewed
    founderContextInput: text("founder_context_input"),
    proposedQueriesJson: text("proposed_queries_json"), // JSON: PillarQueryPlan
    executedQueriesJson: text("executed_queries_json"), // JSON: PillarQueryPlan
    evidenceBundleJson: text("evidence_bundle_json").notNull().default("[]"), // JSON: EvidenceItem[]
    synthesisJson: text("synthesis_json"), // JSON: PillarSynthesis | Pillar7Synthesis
    operatorTakeawayMd: text("operator_takeaway_md"),
    founderConviction: text("founder_conviction"), // high | uncertain | red_flag | null
    redFlagsJson: text("red_flags_json").notNull().default("[]"), // JSON: RedFlagItem[]
    dataGapsJson: text("data_gaps_json").notNull().default("[]"), // JSON: DataGapItem[]
    aiScore: real("ai_score"),
    founderScoreOverride: real("founder_score_override"),
    overrideReason: text("override_reason"),
    evaluatedModelRevision: integer("evaluated_model_revision"),
    staleReason: text("stale_reason"),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("pillar_runs_concept_pillar_idx").on(
      table.conceptId,
      table.pillarNumber
    ),
  ]
);

export const pillarMessages = sqliteTable(
  "pillar_messages",
  {
    id: text("id").primaryKey(),
    conceptId: text("concept_id")
      .notNull()
      .references(() => concepts.id, { onDelete: "cascade" }),
    pillarNumber: integer("pillar_number").notNull(), // 0..7
    role: text("role").notNull(), // user | assistant | system
    content: text("content").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("pillar_messages_concept_pillar_idx").on(
      table.conceptId,
      table.pillarNumber,
      table.createdAt
    ),
  ]
);

export const apiCache = sqliteTable(
  "api_cache",
  {
    cacheKey: text("cache_key").primaryKey(),
    provider: text("provider").notNull(), // dataforseo | arctic_shift
    endpoint: text("endpoint").notNull(),
    requestSummary: text("request_summary").notNull(),
    responseJson: text("response_json").notNull(),
    costUsd: real("cost_usd").notNull().default(0),
    fetchedAt: integer("fetched_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
  },
  (table) => [
    index("api_cache_provider_fetched_idx").on(table.provider, table.fetchedAt),
    index("api_cache_expires_idx").on(table.expiresAt),
  ]
);

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  valueJson: text("value_json").notNull(),
  isEncrypted: integer("is_encrypted", { mode: "boolean" })
    .notNull()
    .default(false),
  updatedAt: integer("updated_at").notNull(),
});

export type ConceptRow = typeof concepts.$inferSelect;
export type PillarRunRow = typeof pillarRuns.$inferSelect;
export type PillarMessageRow = typeof pillarMessages.$inferSelect;
export type ApiCacheRow = typeof apiCache.$inferSelect;
export type AppSettingRow = typeof appSettings.$inferSelect;
