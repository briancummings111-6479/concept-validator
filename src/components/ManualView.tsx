import { Fragment } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, List } from "lucide-react";

export interface ManualTocItem {
  id: string;
  level: 2 | 3;
  text: string;
}

type ManualListItem = {
  text: string;
  children: { ordered: boolean; items: ManualListItem[] }[];
};

type ManualBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4; id: string; text: string }
  | { type: "hr" }
  | { type: "code"; lang: string; content: string }
  | { type: "image"; alt: string; src: string; caption?: string }
  | { type: "blockquote"; lines: string[] }
  | {
      type: "table";
      headers: string[];
      alignments: ("left" | "center" | "right")[];
      rows: string[][];
    }
  | { type: "list"; ordered: boolean; items: ManualListItem[] }
  | { type: "paragraph"; text: string };

function slugifyHeading(text: string, seen: Map<string, number>): string {
  const base = text
    .toLowerCase()
    .replace(/[`*_~]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const clean = base || "section";
  const count = seen.get(clean) ?? 0;
  seen.set(clean, count + 1);
  return count === 0 ? clean : `${clean}-${count + 1}`;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") || !trimmed.includes("-")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseAlignments(line: string): ("left" | "center" | "right")[] {
  return splitTableRow(line).map((cell) => {
    if (cell.startsWith(":") && cell.endsWith(":")) return "center";
    if (cell.endsWith(":")) return "right";
    return "left";
  });
}

function matchListLine(
  line: string
): { indent: number; ordered: boolean; content: string } | null {
  const m = line.match(/^(\s*)(?:(-|\*)|(\d+)\.)\s+(.+)$/);
  if (!m) return null;
  return {
    indent: m[1].length,
    ordered: Boolean(m[3]),
    content: m[4].trim(),
  };
}

export function parseManualMarkdown(markdown: string): {
  blocks: ManualBlock[];
  toc: ManualTocItem[];
} {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ManualBlock[] = [];
  const toc: ManualTocItem[] = [];
  const seenSlugs = new Map<string, number>();

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: "code", lang, content: codeLines.join("\n") });
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const rawText = headingMatch[2].trim();
      const id = slugifyHeading(rawText, seenSlugs);
      blocks.push({ type: "heading", level, id, text: rawText });
      if (level === 2 || level === 3) {
        toc.push({
          id,
          level,
          text: rawText.replace(/`/g, ""),
        });
      }
      i++;
      continue;
    }

    // Standalone image: ![alt](src) or ![alt](src "Optional caption")
    const imageMatch = trimmed.match(
      /^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]+)")?\)$/
    );
    if (imageMatch) {
      const [, alt, src, caption] = imageMatch;
      blocks.push({
        type: "image",
        alt: alt.trim(),
        src: src.trim(),
        caption: caption?.trim() || undefined,
      });
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    // Table
    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      const alignments = parseAlignments(lines[i + 1]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: "table", headers, alignments, rows });
      continue;
    }

    // Lists (supports 1 level of nested sub-lists cleanly)
    const firstList = matchListLine(line);
    if (firstList) {
      const rootOrdered = firstList.ordered;
      const baseIndent = firstList.indent;
      const items: ManualListItem[] = [];

      while (i < lines.length) {
        const cur = matchListLine(lines[i]);
        if (!cur) break;

        if (cur.indent <= baseIndent && cur.ordered === rootOrdered) {
          items.push({ text: cur.content, children: [] });
          i++;
        } else if (cur.indent > baseIndent && items.length > 0) {
          const parent = items[items.length - 1];
          const subOrdered = cur.ordered;
          const subItems: ManualListItem[] = [];
          while (i < lines.length) {
            const sub = matchListLine(lines[i]);
            if (!sub || sub.indent <= baseIndent) break;
            if (sub.ordered !== subOrdered && subItems.length > 0) break;
            subItems.push({ text: sub.content, children: [] });
            i++;
          }
          parent.children.push({ ordered: subOrdered, items: subItems });
        } else {
          break;
        }
      }

      blocks.push({ type: "list", ordered: rootOrdered, items });
      continue;
    }

    // Paragraph (gather contiguous prose lines)
    const paraLines: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith("#") ||
        next.startsWith("```") ||
        next.startsWith(">") ||
        /^!\[[^\]]*\]\(\S+?(?:\s+"[^"]+")?\)$/.test(next) ||
        /^---+$/.test(next) ||
        (next.startsWith("|") &&
          i + 1 < lines.length &&
          isTableSeparator(lines[i + 1])) ||
        matchListLine(lines[i])
      ) {
        break;
      }
      paraLines.push(next);
      i++;
    }
    blocks.push({ type: "paragraph", text: paraLines.join(" ") });
  }

  return { blocks, toc };
}

function renderInline(text: string, keyPrefix: string) {
  // Split inline code spans first so asterisks inside backticks aren't treated as formatting
  const codeSegments = text.split(/(`[^`]+`)/g);
  return codeSegments.map((seg, idx) => {
    if (seg.startsWith("`") && seg.endsWith("`") && seg.length >= 2) {
      return (
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] text-slate-900 break-words [overflow-wrap:anywhere]"
        >
          {seg.slice(1, -1)}
        </code>
      );
    }

    // Parse links, bold, and italic inside non-code segments
    const tokens = seg.split(
      /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*]+\*)/g
    );
    return (
      <Fragment key={`${keyPrefix}-t-${idx}`}>
        {tokens.map((tok, tIdx) => {
          const linkMatch = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
          if (linkMatch) {
            const [, label, href] = linkMatch;
            if (href.startsWith("/")) {
              return (
                <Link
                  key={`${keyPrefix}-l-${idx}-${tIdx}`}
                  href={href}
                  className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 break-words [overflow-wrap:anywhere]"
                >
                  {label}
                </Link>
              );
            }
            return (
              <a
                key={`${keyPrefix}-a-${idx}-${tIdx}`}
                href={href}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 break-words [overflow-wrap:anywhere]"
              >
                {label}
              </a>
            );
          }

          if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
            return (
              <strong
                key={`${keyPrefix}-b-${idx}-${tIdx}`}
                className="font-semibold text-slate-900"
              >
                {renderInline(tok.slice(2, -2), `${keyPrefix}-bi-${idx}-${tIdx}`)}
              </strong>
            );
          }

          if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
            return (
              <em key={`${keyPrefix}-i-${idx}-${tIdx}`}>
                {renderInline(tok.slice(1, -1), `${keyPrefix}-ii-${idx}-${tIdx}`)}
              </em>
            );
          }

          return <Fragment key={`${keyPrefix}-p-${idx}-${tIdx}`}>{tok}</Fragment>;
        })}
      </Fragment>
    );
  });
}

function renderList(
  ordered: boolean,
  items: ManualListItem[],
  keyPrefix: string,
  nested = false
) {
  const Tag = ordered ? "ol" : "ul";
  const listClass = ordered
    ? nested
      ? "mt-1.5 list-decimal space-y-1 pl-5 text-sm text-slate-700"
      : "list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-700"
    : nested
      ? "mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700"
      : "list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700";

  return (
    <Tag key={keyPrefix} className={listClass}>
      {items.map((item, idx) => (
        <li key={`${keyPrefix}-li-${idx}`}>
          <span>{renderInline(item.text, `${keyPrefix}-item-${idx}`)}</span>
          {item.children.map((sub, subIdx) =>
            renderList(
              sub.ordered,
              sub.items,
              `${keyPrefix}-sub-${idx}-${subIdx}`,
              true
            )
          )}
        </li>
      ))}
    </Tag>
  );
}

export function ManualView({ markdown }: { markdown: string }) {
  const { blocks, toc } = parseManualMarkdown(markdown);

  return (
    <main className="mx-auto w-full max-w-[1280px] px-3.5 py-5 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Portfolio
          </Link>
          <span>·</span>
          <span className="inline-flex items-center gap-1 text-slate-600">
            <BookOpen className="h-3.5 w-3.5 text-blue-700" />
            Operator User Manual
          </span>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <Link
            href="/discover"
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Open Discovery
          </Link>
          <Link
            href="/concepts/new"
            className="rounded-md bg-blue-700 px-3 py-1.5 font-medium text-white shadow-xs transition hover:bg-blue-800"
          >
            + New Concept
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start">
        {/* Table of Contents (Collapsible on mobile, sticky on desktop) */}
        <aside className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs lg:sticky lg:top-20 lg:max-h-[calc(100vh-6.5rem)] lg:overflow-y-auto">
          <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-600 uppercase">
            <List className="h-3.5 w-3.5 text-blue-700" />
            Contents
          </div>
          <nav aria-label="Manual sections" className="space-y-1 text-xs">
            {toc.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className={`block break-words rounded-md px-2 py-1 leading-snug transition hover:bg-slate-50 hover:text-blue-700 ${
                  item.level === 2
                    ? "mt-1.5 font-semibold text-slate-900"
                    : "pl-4 text-slate-600"
                }`}
              >
                {item.text}
              </a>
            ))}
          </nav>
        </aside>

        {/* Manual Content */}
        <article className="min-w-0 space-y-4 break-words rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-8">
          {blocks.map((block, idx) => {
            if (block.type === "hr") {
              return <hr key={idx} className="my-6 border-slate-200" />;
            }

            if (block.type === "heading") {
              if (block.level === 1) {
                return (
                  <h1
                    key={idx}
                    id={block.id}
                    className="border-b border-slate-200 pb-3 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl"
                  >
                    {renderInline(block.text, `h1-${idx}`)}
                  </h1>
                );
              }
              if (block.level === 2) {
                return (
                  <h2
                    key={idx}
                    id={block.id}
                    className="scroll-mt-20 pt-3 text-xl font-bold tracking-tight text-slate-950"
                  >
                    {renderInline(block.text, `h2-${idx}`)}
                  </h2>
                );
              }
              if (block.level === 3) {
                return (
                  <h3
                    key={idx}
                    id={block.id}
                    className="scroll-mt-20 pt-2 text-base font-bold text-slate-900 sm:text-lg"
                  >
                    {renderInline(block.text, `h3-${idx}`)}
                  </h3>
                );
              }
              return (
                <h4
                  key={idx}
                  id={block.id}
                  className="pt-1 text-sm font-bold text-slate-800"
                >
                  {renderInline(block.text, `h4-${idx}`)}
                </h4>
              );
            }

            if (block.type === "code") {
              return (
                <pre
                  key={idx}
                  className="max-w-full overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800"
                >
                  <code>{block.content}</code>
                </pre>
              );
            }

            if (block.type === "image") {
              return (
                <figure
                  key={idx}
                  className="my-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 shadow-2xs"
                >
                  <div className="bg-white p-2 sm:p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={block.src}
                      alt={block.alt}
                      loading="lazy"
                      className="block h-auto w-full rounded-lg border border-slate-100"
                    />
                  </div>
                  {(block.caption || block.alt) && (
                    <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600">
                      <span className="min-w-0 break-words">
                        {block.caption || block.alt}
                      </span>
                      <a
                        href={block.src}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 font-medium text-blue-700 hover:text-blue-900 hover:underline"
                      >
                        Open full size ↗
                      </a>
                    </figcaption>
                  )}
                </figure>
              );
            }

            if (block.type === "blockquote") {
              return (
                <blockquote
                  key={idx}
                  className="min-w-0 break-words rounded-r-lg border-l-4 border-blue-600 bg-blue-50/50 px-4 py-3 text-sm leading-relaxed text-slate-800"
                >
                  {block.lines.map((line, lIdx) => (
                    <p key={lIdx}>{renderInline(line, `bq-${idx}-${lIdx}`)}</p>
                  ))}
                </blockquote>
              );
            }

            if (block.type === "table") {
              return (
                <div
                  key={idx}
                  className="min-w-0 max-w-full overflow-x-auto rounded-lg border border-slate-200"
                >
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                        {block.headers.map((h, hIdx) => (
                          <th
                            key={hIdx}
                            className={`px-3 py-2.5 font-semibold ${
                              block.alignments[hIdx] === "center"
                                ? "text-center"
                                : block.alignments[hIdx] === "right"
                                  ? "text-right"
                                  : "text-left"
                            }`}
                          >
                            {renderInline(h, `th-${idx}-${hIdx}`)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {block.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="align-top">
                          {block.headers.map((_, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-3 py-2.5 text-slate-700 ${
                                block.alignments[cIdx] === "center"
                                  ? "text-center"
                                  : block.alignments[cIdx] === "right"
                                    ? "text-right"
                                    : "text-left"
                              }`}
                            >
                              {renderInline(
                                row[cIdx] ?? "",
                                `td-${idx}-${rIdx}-${cIdx}`
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            }

            if (block.type === "list") {
              return renderList(block.ordered, block.items, `list-${idx}`);
            }

            return (
              <p
                key={idx}
                className="text-sm leading-relaxed text-slate-700"
              >
                {renderInline(block.text, `p-${idx}`)}
              </p>
            );
          })}
        </article>
      </div>
    </main>
  );
}
