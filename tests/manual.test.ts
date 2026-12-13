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
    expect(imageBlocks.length).toBeGreaterThanOrEqual(3);
    for (const img of imageBlocks) {
      expect(img.src.startsWith("/images/")).toBe(true);
      const diskPath = path.join(process.cwd(), "public", img.src.slice(1));
      expect(fs.existsSync(diskPath)).toBe(true);
    }
  });
});
