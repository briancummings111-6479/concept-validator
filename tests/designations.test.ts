import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it } from "vitest";
import { ensureDbReady, resetDbForTests } from "@/db";
import { createConceptRecord, getConceptById } from "@/lib/concepts";
import { PATCH } from "@/app/api/concepts/[id]/route";

describe("founder concept designations", () => {
  beforeEach(() => {
    const client = createClient({ url: ":memory:" });
    resetDbForTests(client);
  });

  it("migrates legacy concepts tables without founder_designation column", async () => {
    const client = createClient({ url: ":memory:" });
    await client.execute(`CREATE TABLE concepts (
      id TEXT PRIMARY KEY NOT NULL,
      slug TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'in_progress',
      business_archetype TEXT NOT NULL DEFAULT 'other',
      parent_concept_id TEXT,
      fork_reason TEXT,
      raw_intake_text TEXT NOT NULL DEFAULT '',
      concept_brief_json TEXT,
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
    )`);
    await client.execute({
      sql: `INSERT INTO concepts (id, slug, title, status, share_token, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: ["legacy-1", "legacy-one", "Legacy Concept", "backlog", "tok-1", 1, 1],
    });

    resetDbForTests(client);
    await ensureDbReady();

    const loaded = await getConceptById("legacy-1");
    expect(loaded).not.toBeNull();
    expect(loaded?.status).toBe("backlog");
    expect(loaded?.founderDesignation).toBeNull();
  });

  it("persists, updates, and clears founderDesignation without altering status", async () => {
    await ensureDbReady();
    const created = await createConceptRecord({
      title: "Permit Alert Pro",
      status: "backlog",
      founderDesignation: "promising",
    });

    expect(created.status).toBe("backlog");
    expect(created.founderDesignation).toBe("promising");

    for (const nextDesignation of ["approved", "rejected", null] as const) {
      const req = new Request(`http://localhost/api/concepts/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ founderDesignation: nextDesignation }),
      });
      const res = await PATCH(req, { params: Promise.resolve({ id: created.id }) });
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        concept: { status: string; founderDesignation: string | null };
      };
      expect(json.concept.status).toBe("backlog");
      expect(json.concept.founderDesignation).toBe(nextDesignation);
    }

    const badReq = new Request(`http://localhost/api/concepts/${created.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ founderDesignation: "maybe" }),
    });
    const badRes = await PATCH(badReq, {
      params: Promise.resolve({ id: created.id }),
    });
    expect(badRes.status).toBe(400);
  });
});
