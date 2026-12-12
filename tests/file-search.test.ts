import { createClient } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ensureDbReady, resetDbForTests } from "@/db";
import { inferMimeTypeFromFileName } from "@/lib/clients/file-search";
import {
  generateStructuredJson,
  setGeminiClientForTests,
} from "@/lib/clients/gemini";
import { createConceptRecord } from "@/lib/concepts";
import { runConceptDiscovery } from "@/lib/discovery";
import { runPillarEvaluation } from "@/lib/pillars/runner";
import {
  getFileSearchConfig,
  setFileSearchConfig,
  setOfflineDemoMode,
} from "@/lib/settings";

const ORIGINAL_GEMINI_KEY = process.env.GEMINI_API_KEY;

beforeEach(async () => {
  const client = createClient({ url: ":memory:" });
  resetDbForTests(client);
  await ensureDbReady();
  setGeminiClientForTests(null);
});

afterEach(() => {
  setGeminiClientForTests(null);
  if (ORIGINAL_GEMINI_KEY === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = ORIGINAL_GEMINI_KEY;
  }
});

describe("Gemini File Search configuration & MIME inference", () => {
  it("persists FileSearchConfig with safe defaults", async () => {
    const initial = await getFileSearchConfig();
    expect(initial).toEqual({
      storeName: "",
      storeDisplayName: "",
      useInDirectoryDiscovery: true,
      useInDirectoryPillars: false,
    });

    const updated = await setFileSearchConfig({
      storeName: "fileSearchStores/niche-dir-abc123",
      storeDisplayName: "Niche Directory Playbook",
      useInDirectoryPillars: true,
    });

    expect(updated.storeName).toBe("fileSearchStores/niche-dir-abc123");
    expect(updated.useInDirectoryDiscovery).toBe(true);
    expect(updated.useInDirectoryPillars).toBe(true);
  });

  it("infers canonical MIME types and rejects unsupported binary media", () => {
    expect(inferMimeTypeFromFileName("playbook.md", "application/octet-stream")).toBe(
      "text/markdown"
    );
    expect(inferMimeTypeFromFileName("guide.pdf")).toBe("application/pdf");
    expect(inferMimeTypeFromFileName("notes.txt")).toBe("text/plain");
    expect(inferMimeTypeFromFileName("video.mp4", "video/mp4")).toBeNull();
  });
});

describe("Gemini File Search tool wiring & citations", () => {
  it("combines google_search and file_search tools and extracts file citations", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    let capturedTools: unknown = null;

    setGeminiClientForTests({
      interactions: {
        create: async (params) => {
          capturedTools = params.tools;
          return {
            status: "completed",
            output_text: JSON.stringify({ ok: true }),
            steps: [
              {
                type: "model_output",
                content: [
                  {
                    type: "text",
                    text: "grounded",
                    annotations: [
                      {
                        type: "file_citation",
                        file_name: "01-directory-monetization.md",
                        document_uri:
                          "fileSearchStores/dir-1/documents/doc-1",
                        page_number: 4,
                      },
                      {
                        type: "url_citation",
                        url: "https://example.com/directory-report",
                        title: "Example Directory Report",
                      },
                    ],
                  },
                ],
              },
            ],
          };
        },
      },
    });

    const result = await generateStructuredJson<{ ok: boolean }>({
      tier: "fast",
      systemInstruction: "Return JSON",
      prompt: "Check directory playbook",
      useGoogleSearch: true,
      fileSearchStoreNames: ["fileSearchStores/dir-1"],
    });

    expect(capturedTools).toEqual([
      { type: "google_search" },
      {
        type: "file_search",
        file_search_store_names: ["fileSearchStores/dir-1"],
      },
    ]);
    expect(result.data).toEqual({ ok: true });
    expect(result.citations).toHaveLength(1);
    expect(result.citations[0].source_url).toBe(
      "https://example.com/directory-report"
    );
    expect(result.fileCitations).toEqual([
      {
        fileName: "01-directory-monetization.md",
        documentUri: "fileSearchStores/dir-1/documents/doc-1",
        pageNumber: 4,
      },
    ]);
  });

  it("auto-attaches File Search only on niche_directory discovery runs when enabled", async () => {
    await setOfflineDemoMode(false);
    process.env.GEMINI_API_KEY = "test-key";
    await setFileSearchConfig({
      storeName: "fileSearchStores/dir-playbook-1",
      storeDisplayName: "Niche Directory Playbook",
      useInDirectoryDiscovery: true,
    });

    const recordedCalls: { tools: unknown; system: string }[] = [];
    setGeminiClientForTests({
      interactions: {
        create: async (params) => {
          recordedCalls.push({
            tools: params.tools ?? [],
            system: String(params.system_instruction ?? ""),
          });
          return {
            status: "completed",
            output_text: JSON.stringify({
              search_summary: "Grounded in directory playbook.",
              ideas: [
                {
                  title: "Municipal Wastewater Operator Prep Directory",
                  one_liner:
                    "State-by-state exam prep & licensed plant directory for wastewater operators.",
                  business_archetype: "marketplace_directory",
                  product_shape: "niche_directory",
                  single_wedge_focus:
                    "State certification reciprocity lookup + study guides.",
                  why_it_fits_you: "High-intent lookup with weak incumbents.",
                  inbound_distribution_hook: "Programmatic state exam pages.",
                  first_14_day_test: "Seed 50 state reciprocity pages.",
                  biggest_risk: "Low traffic ceiling in small states.",
                  estimated_monthly_ceiling: "$1,000-$2,500/mo",
                  time_to_first_dollar: "45 days",
                  draft_brief: {
                    target_customer: "Wastewater operators",
                    core_problem_hypothesis: "Fragmented state reciprocity PDFs",
                    delivery_mechanism: "Searchable directory + $19 study guide",
                    monetization_model: "Digital guide + affiliate gear",
                    founder_background: "Programmatic SEO",
                  },
                },
              ],
            }),
            steps: [
              {
                type: "model_output",
                content: [
                  {
                    type: "text",
                    text: "ok",
                    annotations: [
                      {
                        type: "file_citation",
                        file_name: "sweaty-data-directories.pdf",
                        page_number: 2,
                      },
                    ],
                  },
                ],
              },
            ],
          };
        },
      },
    });

    // 1. niche_directory attaches file_search
    const dirResult = await runConceptDiscovery({
      strategy: "niche_directory",
      ideaCount: 3,
      useWebGrounding: false,
    });
    expect(recordedCalls[0].tools).toEqual([
      {
        type: "file_search",
        file_search_store_names: ["fileSearchStores/dir-playbook-1"],
      },
    ]);
    expect(recordedCalls[0].system).toContain("DIRECTORY KNOWLEDGE BASE");
    expect(dirResult.session.used_file_search).toBe(true);
    expect(dirResult.session.file_citations).toEqual([
      {
        fileName: "sweaty-data-directories.pdf",
        documentUri: undefined,
        pageNumber: 2,
      },
    ]);

    // 2. non-directory balanced strategy does not attach file_search by default
    const balancedResult = await runConceptDiscovery({
      strategy: "balanced",
      ideaCount: 3,
      useWebGrounding: false,
    });
    expect(recordedCalls[1].tools).toEqual([]);
    expect(balancedResult.session.used_file_search).toBe(false);
  });

  it("attaches File Search on marketplace_directory pillar runs when enabled and stores notebook_playbook evidence", async () => {
    await setOfflineDemoMode(false);
    process.env.GEMINI_API_KEY = "test-key";
    await setFileSearchConfig({
      storeName: "fileSearchStores/dir-playbook-1",
      storeDisplayName: "Niche Directory Playbook",
      useInDirectoryDiscovery: true,
      useInDirectoryPillars: true,
    });

    const concept = await createConceptRecord({
      title: "Specialty Septic Inspector Directory",
      status: "in_progress",
      businessArchetype: "marketplace_directory",
      brief: {
        target_customer: "Rural homebuyers needing certified septic inspectors",
        core_problem_hypothesis: "County registries are buried in PDFs",
        delivery_mechanism: "Searchable county directory",
        monetization_model: "Lead-gen + featured listings",
        founder_background: "Data scraping and SEO",
      },
    });

    let capturedTools: unknown = null;
    setGeminiClientForTests({
      interactions: {
        create: async (params) => {
          capturedTools = params.tools ?? [];
          return {
            status: "completed",
            output_text: JSON.stringify({
              ai_score: 78,
              synthesis: {
                headline: "Strong founder-directory fit.",
                summary: "Matches lean data automation strengths.",
                key_findings: [
                  {
                    heading: "Directory Fit",
                    bullets: ["Public county registry seedable quickly."],
                    external_vs_founder: "mixed",
                  },
                ],
                ai_score_rationale: "Clean asymmetric data wedge.",
              },
              red_flags: [],
              data_gaps: [],
            }),
            steps: [
              {
                type: "model_output",
                content: [
                  {
                    type: "text",
                    text: "grounded",
                    annotations: [
                      {
                        type: "file_citation",
                        file_name: "septic-and-trades-benchmarks.md",
                      },
                    ],
                  },
                ],
              },
            ],
          };
        },
      },
    });

    const res = await runPillarEvaluation({
      conceptId: concept.id,
      pillarNumber: 1,
    });

    expect(capturedTools).toEqual([
      {
        type: "file_search",
        file_search_store_names: ["fileSearchStores/dir-playbook-1"],
      },
    ]);
    const p1 = res.concept?.pillars.find((p) => p.pillarNumber === 1);
    expect(
      p1?.evidence.some((e) => e.source_type === "notebook_playbook")
    ).toBe(true);
  });
});
