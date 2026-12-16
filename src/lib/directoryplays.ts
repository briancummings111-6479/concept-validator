import { and, eq } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import { pillarRuns } from "@/db/schema";
import { fetchDirectoryPlayByIdFromApi } from "@/lib/clients/directoryplays";
import {
  createConceptRecord,
  getConceptById,
  listAllConcepts,
  type HydratedConcept,
} from "@/lib/concepts";
import {
  buildConceptDraftFromDirectoryPlay,
  extractDirectoryPlaysSlug,
  normalizePlayTitle,
  type DirectoryPlaysPlay,
  type DirectoryPlaysRecommendation,
} from "@/lib/directoryplays-parser";
import {
  getDirectoryPlaysKeyStatus,
  getFounderProfilesState,
} from "@/lib/settings";
import type { ConceptStatus } from "@/lib/types";

export interface DirectoryPlaysImportResult {
  status: "created" | "duplicate";
  concept: HydratedConcept;
  recommendation: DirectoryPlaysRecommendation;
  seededPillars: number[];
  upgradedFromApi: boolean;
  fromApiCache: boolean;
  duplicateReason?: string;
}

export function findDuplicateDirectoryPlayConcept(
  existingConcepts: HydratedConcept[],
  play: DirectoryPlaysPlay
): { concept: HydratedConcept; reason: string } | null {
  const incomingSlug =
    extractDirectoryPlaysSlug(play.id) || extractDirectoryPlaysSlug(play.link);
  const incomingNormTitle = normalizePlayTitle(play.title);

  for (const existing of existingConcepts) {
    const raw = existing.rawIntakeText || "";

    if (
      incomingSlug &&
      (raw.toLowerCase().includes(`#play-${incomingSlug}`) ||
        raw.toLowerCase().includes(`**directoryplays slug:** ${incomingSlug}`))
    ) {
      return {
        concept: existing,
        reason: `Matched existing DirectoryPlays slug "${incomingSlug}".`,
      };
    }

    if (normalizePlayTitle(existing.title) === incomingNormTitle) {
      return {
        concept: existing,
        reason: `Matched existing portfolio concept "${existing.title}".`,
      };
    }

    const origMatch = raw.match(
      /^\s*-\s*\*\*Original DirectoryPlays Title:\*\*\s*(.+)$/im
    );
    if (origMatch && normalizePlayTitle(origMatch[1]) === incomingNormTitle) {
      return {
        concept: existing,
        reason: `Matched existing DirectoryPlays title "${origMatch[1].trim()}".`,
      };
    }
  }

  return null;
}

export async function importDirectoryPlayToPortfolio(
  inputPlay: DirectoryPlaysPlay,
  options?: {
    status?: ConceptStatus;
    profileId?: string | null;
    fetchFullIfConnected?: boolean;
    allowDuplicate?: boolean;
  }
): Promise<DirectoryPlaysImportResult> {
  let play = inputPlay;
  let upgradedFromApi = false;
  let fromApiCache = false;

  // If the incoming play is a CSV/list summary and API is connected, upgrade to the full brief (30d cached)
  const slug =
    extractDirectoryPlaysSlug(play.id) || extractDirectoryPlaysSlug(play.link);
  if (
    options?.fetchFullIfConnected !== false &&
    play.sourceFormat !== "full_play_json" &&
    slug
  ) {
    const keyStatus = await getDirectoryPlaysKeyStatus();
    if (keyStatus.connected) {
      try {
        const fetched = await fetchDirectoryPlayByIdFromApi(slug);
        play = {
          ...fetched.play,
          // Preserve CSV/list flags if full play omitted them
          grewFast: fetched.play.grewFast || play.grewFast,
          saved: fetched.play.saved ?? play.saved,
          link: fetched.play.link || play.link,
        };
        upgradedFromApi = true;
        fromApiCache = fetched.fromCache;
      } catch {
        // Gracefully proceed with the CSV/list data if API lookup fails or hits rate limit
      }
    }
  }

  const [existingConcepts, profileStore] = await Promise.all([
    listAllConcepts(),
    getFounderProfilesState(),
  ]);

  const selectedProfile =
    (options?.profileId
      ? profileStore.profiles.find((p) => p.id === options.profileId)
      : null) ??
    profileStore.profiles.find((p) => p.id === profileStore.activeProfileId) ??
    profileStore.profiles[0];

  const draft = buildConceptDraftFromDirectoryPlay(
    play,
    selectedProfile.skills_summary,
    selectedProfile.id
  );

  if (!options?.allowDuplicate) {
    const duplicate = findDuplicateDirectoryPlayConcept(existingConcepts, play);
    if (duplicate) {
      return {
        status: "duplicate",
        concept: duplicate.concept,
        recommendation: draft.recommendation,
        seededPillars: [],
        upgradedFromApi,
        fromApiCache,
        duplicateReason: duplicate.reason,
      };
    }
  }

  const created = await createConceptRecord({
    title: draft.title,
    status: options?.status ?? "in_progress",
    businessArchetype: draft.businessArchetype,
    rawIntakeText: draft.rawIntakeText,
    brief: draft.brief,
    founderOverrideText: draft.founderOverrideText,
  });

  // Pre-seed Pillars 3, 4, 5, and 6 in Turso so Research Queries & Field Notes are ready immediately
  const db = await ensureDbReady();
  const now = Date.now();
  const seededPillars: number[] = [];

  await Promise.all([
    db
      .update(pillarRuns)
      .set({
        founderContextInput: draft.pillarSeeds[3].founderContextInput,
        updatedAt: now,
      })
      .where(
        and(
          eq(pillarRuns.conceptId, created.id),
          eq(pillarRuns.pillarNumber, 3)
        )
      )
      .then(() => seededPillars.push(3)),

    db
      .update(pillarRuns)
      .set({
        founderContextInput: draft.pillarSeeds[4].founderContextInput,
        proposedQueriesJson: JSON.stringify(draft.pillarSeeds[4].proposedQueries),
        evidenceBundleJson: JSON.stringify(draft.pillarSeeds[4].evidence),
        updatedAt: now,
      })
      .where(
        and(
          eq(pillarRuns.conceptId, created.id),
          eq(pillarRuns.pillarNumber, 4)
        )
      )
      .then(() => seededPillars.push(4)),

    db
      .update(pillarRuns)
      .set({
        founderContextInput: draft.pillarSeeds[5].founderContextInput,
        evidenceBundleJson: JSON.stringify(draft.pillarSeeds[5].evidence),
        updatedAt: now,
      })
      .where(
        and(
          eq(pillarRuns.conceptId, created.id),
          eq(pillarRuns.pillarNumber, 5)
        )
      )
      .then(() => seededPillars.push(5)),

    db
      .update(pillarRuns)
      .set({
        founderContextInput: draft.pillarSeeds[6].founderContextInput,
        updatedAt: now,
      })
      .where(
        and(
          eq(pillarRuns.conceptId, created.id),
          eq(pillarRuns.pillarNumber, 6)
        )
      )
      .then(() => seededPillars.push(6)),
  ]);

  seededPillars.sort((a, b) => a - b);
  const reloaded = (await getConceptById(created.id)) ?? created;

  return {
    status: "created",
    concept: reloaded,
    recommendation: draft.recommendation,
    seededPillars,
    upgradedFromApi,
    fromApiCache,
  };
}
