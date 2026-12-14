import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseManualMarkdown } from "@/components/ManualView";

describe("User Manual parser", () => {
  it("parses docs/user-manual.md into structured blocks and table of contents", () => {
    const md = fs.readFileSync(
      path.join(process.cwd(), "docs", "user-manual.md"),
      "utf-8"
    );
    const { blocks, toc } = parseManualMarkdown(md);

    expect(toc.some((item) => item.text.includes("Part 1"))).toBe(true);
    expect(
      toc.some((item) =>
        item.text.includes("Optimizing Settings for Niche-Directory Discovery")
      )
    ).toBe(true);
    expect(toc.some((item) => item.text.includes("Pillar 5"))).toBe(true);
    expect(toc.some((item) => item.text.includes("Pillar 7"))).toBe(true);

    expect(blocks.some((b) => b.type === "table")).toBe(true);
    expect(blocks.some((b) => b.type === "code")).toBe(true);
    expect(blocks.some((b) => b.type === "blockquote")).toBe(true);
    expect(blocks.some((b) => b.type === "list")).toBe(true);

    const imageBlocks = blocks.filter((b) => b.type === "image");
    expect(imageBlocks.length).toBeGreaterThanOrEqual(15);

    const seenSrcs = new Set<string>();
    for (const img of imageBlocks) {
      expect(img.src.startsWith("/images/manual/")).toBe(true);
      expect(img.alt.trim().length).toBeGreaterThan(10);
      expect(img.caption?.trim().length ?? 0).toBeGreaterThan(10);
      expect(seenSrcs.has(img.src)).toBe(false);
      seenSrcs.add(img.src);

      const diskPath = path.join(process.cwd(), "public", img.src.slice(1));
      expect(fs.existsSync(diskPath)).toBe(true);
      const svgContent = fs.readFileSync(diskPath, "utf-8").trim();
      expect(svgContent.startsWith("<svg")).toBe(true);
      expect(svgContent.endsWith("</svg>")).toBe(true);
    }

    // Ensure every SVG asset in public/images/manual/ is embedded in the manual
    const manualAssets = fs
      .readdirSync(path.join(process.cwd(), "public", "images", "manual"))
      .filter((f) => f.endsWith(".svg"));
    for (const asset of manualAssets) {
      expect(seenSrcs.has(`/images/manual/${asset}`)).toBe(true);
    }

    // Verify all in-app deep-link anchors from WorkspaceClient & DiscoveryClient resolve cleanly
    const tocIds = new Set(toc.map((item) => item.id));
    const requiredAnchors = [
      "optimizing-settings-for-niche-directory-discovery",
      "step-0-concept-intake-framing-concepts-new",
      "pillar-1-founder-market-fit-15",
      "pillar-2-market-timing-why-now-10",
      "pillar-3-real-customer-pain-forum-research-core-needs-25",
      "pillar-4-competition-standout-advantage-15",
      "pillar-5-financial-viability-build-approach-20",
      "pillar-6-customer-growth-retention-platform-risk-15",
      "pillar-7-failure-audit-scorecard-final-call-0-decision-gate",
      "niche-directory-builder-tandem-handoff",
    ];
    for (const anchor of requiredAnchors) {
      expect(tocIds.has(anchor)).toBe(true);
    }
  });
});
