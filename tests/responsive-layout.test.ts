import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function readWorkspaceFile(relativePath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relativePath), "utf-8");
}

function collectFiles(dirRelative: string, ext: string): string[] {
  const root = path.join(process.cwd(), dirRelative);
  const results: string[] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.name.endsWith(ext)) {
        results.push(fullPath);
      }
    }
  }

  walk(root);
  return results;
}

describe("mobile responsive layout guardrails", () => {
  it("clips root horizontal overflow while keeping sticky ancestors and constraining mobile form controls in globals.css", () => {
    const css = readWorkspaceFile("src/app/globals.css");

    expect(css).toMatch(/html,\s*body\s*\{[^}]*max-width:\s*100%;[^}]*overflow-x:\s*clip;/s);
    expect(css).toMatch(
      /@media\s*\(max-width:\s*767px\)\s*\{[^}]*max-width:\s*100%;[^}]*min-width:\s*0;/s
    );
    expect(css).toMatch(/pre\s*\{[^}]*max-width:\s*100%;[^}]*overflow-x:\s*auto;/s);
    expect(css).toMatch(/select\s*\{[^}]*max-width:\s*100%;/s);
  });

  it("wraps every App Router page in a full-width, horizontally clipped container", () => {
    const pageFiles = collectFiles("src/app", "page.tsx");
    expect(pageFiles.length).toBeGreaterThanOrEqual(10);

    for (const filePath of pageFiles) {
      const src = fs.readFileSync(filePath, "utf-8");
      const rel = path.relative(process.cwd(), filePath).replaceAll("\\", "/");
      expect(src, `${rel} should include w-full`).toContain("w-full");
      expect(src, `${rel} should include overflow-x-clip`).toContain("overflow-x-clip");
    }

    // Printable memo routes must restore overflow during printing
    expect(readWorkspaceFile("src/app/concepts/[id]/memo/page.tsx")).toContain(
      "print:overflow-visible"
    );
    expect(readWorkspaceFile("src/app/share/[token]/page.tsx")).toContain(
      "print:overflow-visible"
    );
  });

  it("bounds header, workspace sticky stepper, and horizontal pill strips so flex/grid tracks cannot exceed phone width", () => {
    const topNav = readWorkspaceFile("src/components/TopNav.tsx");
    expect(topNav).toContain("w-full overflow-x-clip");
    expect(topNav).toContain("min-w-0 flex-1");
    expect(topNav).toContain("block truncate");

    const workspace = readWorkspaceFile("src/components/workspace/WorkspaceClient.tsx");
    expect(workspace).toContain("w-full max-w-[1440px] flex-col lg:flex-row");
    expect(workspace).toContain("sticky top-14 z-20 w-full min-w-0 max-w-full");
    expect(workspace).toContain("flex max-w-full flex-nowrap");
    expect(workspace).toContain("w-full min-w-0 flex-1");

    const evidencePanel = readWorkspaceFile(
      "src/components/workspace/EvidenceTabsPanel.tsx"
    );
    expect(evidencePanel).toContain("min-w-0 overflow-hidden");
    expect(evidencePanel).toContain("sm:mx-0 sm:px-0");

    const portfolio = readWorkspaceFile("src/components/PortfolioClient.tsx");
    expect(portfolio).toContain("min-w-0 max-w-full");
    expect(portfolio).toContain("sm:mx-0 sm:px-0");

    const profile = readWorkspaceFile("src/components/ProfileClient.tsx");
    expect(profile).toContain("grid-cols-1 gap-5 lg:grid-cols-12");
    expect(profile).toContain("aside className=\"min-w-0");
    expect(profile).toContain("section className=\"min-w-0");
    expect(profile).toContain("min-w-0 max-w-full");
  });

  it("keeps desktop multi-column views single-column on phones and wraps long identifiers/URLs", () => {
    const responsiveGridChecks: Array<[string, string]> = [
      ["src/components/DiscoveryClient.tsx", "grid-cols-1 gap-6 lg:grid-cols-12"],
      ["src/components/IntakeClient.tsx", "grid-cols-1 gap-6 lg:grid-cols-12"],
      ["src/components/SettingsClient.tsx", "grid-cols-1 gap-6 lg:grid-cols-12"],
      [
        "src/components/ManualView.tsx",
        "grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]",
      ],
      ["src/components/workspace/Pillar7Panel.tsx", "grid-cols-1 gap-4 sm:grid-cols-2"],
      ["src/components/workspace/QueryPreviewPanel.tsx", "grid-cols-1 gap-3 sm:grid-cols-2"],
      ["src/components/workspace/MarketServiceCard.tsx", "grid-cols-1 gap-3 sm:grid-cols-2"],
      [
        "src/components/workspace/MonetizationLikelihoodCard.tsx",
        "grid grid-cols-1 gap-3 sm:grid-cols-2",
      ],
      ["src/components/DirectoryHandoffModal.tsx", "grid grid-cols-1 gap-3 sm:grid-cols-2"],
      ["src/components/MemoDocument.tsx", "grid-cols-1 gap-4 sm:grid-cols-2"],
    ];

    for (const [relPath, expectedClass] of responsiveGridChecks) {
      const src = readWorkspaceFile(relPath);
      expect(src, `${relPath} missing "${expectedClass}"`).toContain(expectedClass);
    }

    // Long resource identifiers / share tokens / URL patterns must allow breaking inside phone containers
    expect(readWorkspaceFile("src/components/MemoActionsBar.tsx")).toContain(
      "min-w-0 max-w-full break-all"
    );
    expect(readWorkspaceFile("src/components/SettingsClient.tsx")).toContain(
      "break-all"
    );
    expect(readWorkspaceFile("src/components/DirectoryHandoffModal.tsx")).toContain(
      "break-all"
    );
    expect(readWorkspaceFile("src/components/MemoDocument.tsx")).toContain(
      "[overflow-wrap:anywhere]"
    );
    expect(readWorkspaceFile("src/components/workspace/ChallengerDrawer.tsx")).toContain(
      "max-w-full flex-col overflow-x-hidden"
    );
  });
});
