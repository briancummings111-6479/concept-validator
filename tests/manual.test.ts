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
    expect(toc.some((item) => item.text.includes("Pillar 5"))).toBe(true);
    expect(toc.some((item) => item.text.includes("Pillar 7"))).toBe(true);

    expect(blocks.some((b) => b.type === "table")).toBe(true);
    expect(blocks.some((b) => b.type === "code")).toBe(true);
    expect(blocks.some((b) => b.type === "blockquote")).toBe(true);
    expect(blocks.some((b) => b.type === "list")).toBe(true);
  });
});
