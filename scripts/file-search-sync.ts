import fs from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import {
  createFileSearchStore,
  getFileSearchStore,
  inferMimeTypeFromFileName,
  listFileSearchDocuments,
  SUPPORTED_PLAYBOOK_EXTENSIONS,
  uploadLocalFileToFileSearchStore,
} from "@/lib/clients/file-search";
import { isGeminiConfigured } from "@/lib/clients/gemini";
import { getFileSearchConfig, setFileSearchConfig } from "@/lib/settings";

interface SyncCliOptions {
  dirPath: string | null;
  storeName: string | null;
  createDisplayName: string | null;
  concurrency: number;
  dryRun: boolean;
  force: boolean;
}

function parseArgs(argv: string[]): SyncCliOptions {
  const opts: SyncCliOptions = {
    dirPath: null,
    storeName: null,
    createDisplayName: null,
    concurrency: 3,
    dryRun: false,
    force: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dir" && argv[i + 1]) {
      opts.dirPath = path.resolve(process.cwd(), argv[i + 1]);
      i += 1;
    } else if (arg === "--store" && argv[i + 1]) {
      opts.storeName = argv[i + 1].trim();
      i += 1;
    } else if (arg === "--create" && argv[i + 1]) {
      opts.createDisplayName = argv[i + 1].trim();
      i += 1;
    } else if (arg === "--concurrency" && argv[i + 1]) {
      const n = Number(argv[i + 1]);
      if (Number.isFinite(n) && n >= 1 && n <= 8) {
        opts.concurrency = Math.floor(n);
      }
      i += 1;
    } else if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--force") {
      opts.force = true;
    } else if (!arg.startsWith("-") && !opts.dirPath) {
      opts.dirPath = path.resolve(process.cwd(), arg);
    }
  }

  return opts;
}

function collectFilesRecursively(rootDir: string): {
  supported: { filePath: string; displayName: string; mimeType: string; sizeBytes: number }[];
  unsupported: string[];
} {
  const supported: {
    filePath: string;
    displayName: string;
    mimeType: string;
    sizeBytes: number;
  }[] = [];
  const unsupported: string[] = [];

  function walk(currentDir: string) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!entry.isFile()) continue;

      const mimeType = inferMimeTypeFromFileName(entry.name);
      if (!mimeType) {
        unsupported.push(fullPath);
        continue;
      }
      const stat = fs.statSync(fullPath);
      if (stat.size === 0) {
        unsupported.push(`${fullPath} (empty 0 bytes)`);
        continue;
      }
      if (stat.size > 100 * 1024 * 1024) {
        unsupported.push(`${fullPath} (exceeds 100 MB Gemini File Search limit)`);
        continue;
      }

      const relName = path.relative(rootDir, fullPath).replace(/\\/g, "/");
      supported.push({
        filePath: fullPath,
        displayName: relName,
        mimeType,
        sizeBytes: stat.size,
      });
    }
  }

  walk(rootDir);
  supported.sort((a, b) => a.displayName.localeCompare(b.displayName));
  return { supported, unsupported };
}

async function runPool<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>
): Promise<void> {
  let cursor = 0;
  const runners = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (cursor < items.length) {
        const idx = cursor;
        cursor += 1;
        await worker(items[idx], idx);
      }
    }
  );
  await Promise.all(runners);
}

async function main() {
  loadEnvConfig(process.cwd());
  const opts = parseArgs(process.argv.slice(2));

  if (!opts.dirPath) {
    console.error(
      `Usage: npm run playbook:sync -- --dir "C:\\path\\to\\sources" [--create "Niche Directory Playbook"] [--store fileSearchStores/...] [--concurrency 3] [--dry-run] [--force]`
    );
    console.error(
      `Supported extensions: ${SUPPORTED_PLAYBOOK_EXTENSIONS.join(", ")}`
    );
    process.exit(1);
  }

  if (!fs.existsSync(opts.dirPath) || !fs.statSync(opts.dirPath).isDirectory()) {
    console.error(`Directory not found: ${opts.dirPath}`);
    process.exit(1);
  }

  if (!isGeminiConfigured()) {
    console.error("GEMINI_API_KEY is not set in .env / environment.");
    process.exit(1);
  }

  const { supported, unsupported } = collectFilesRecursively(opts.dirPath);
  console.log(
    `Scanned ${opts.dirPath}: ${supported.length} supported file(s), ${unsupported.length} skipped.`
  );

  if (supported.length === 0) {
    console.log("Nothing to upload.");
    return;
  }

  const savedConfig = await getFileSearchConfig();
  let targetStoreName = opts.storeName || savedConfig.storeName;

  if (!targetStoreName && opts.createDisplayName) {
    if (opts.dryRun) {
      console.log(
        `[dry-run] Would create File Search Store "${opts.createDisplayName}".`
      );
    } else {
      const created = await createFileSearchStore(opts.createDisplayName);
      targetStoreName = created.name;
      await setFileSearchConfig({
        storeName: created.name,
        storeDisplayName: created.displayName,
      });
      console.log(
        `Created & saved File Search Store: ${created.displayName} (${created.name})`
      );
    }
  } else if (!targetStoreName) {
    if (opts.dryRun) {
      console.log(
        `[dry-run] No store configured yet; pass --create "Niche Directory Playbook" on live run.`
      );
    } else {
      const created = await createFileSearchStore("Niche Directory Playbook");
      targetStoreName = created.name;
      await setFileSearchConfig({
        storeName: created.name,
        storeDisplayName: created.displayName,
      });
      console.log(
        `Created & saved default File Search Store: ${created.displayName} (${created.name})`
      );
    }
  }

  const existingNames = new Set<string>();
  if (targetStoreName && !opts.force) {
    const existingDocs = await listFileSearchDocuments(targetStoreName, 1000);
    for (const doc of existingDocs) {
      if (doc.state === "STATE_ACTIVE" || doc.state === "STATE_PENDING") {
        existingNames.add(doc.displayName);
      }
    }
    console.log(
      `Found ${existingNames.size} existing document(s) in ${targetStoreName}.`
    );
  }

  const queue = opts.force
    ? supported
    : supported.filter((f) => !existingNames.has(f.displayName));
  const alreadyPresentCount = supported.length - queue.length;

  console.log(
    `Queued ${queue.length} file(s) to upload (${alreadyPresentCount} already indexed, skipped).`
  );

  if (opts.dryRun) {
    for (const item of queue.slice(0, 25)) {
      console.log(`  [dry-run] Would upload: ${item.displayName} (${item.mimeType})`);
    }
    if (queue.length > 25) {
      console.log(`  ...and ${queue.length - 25} more.`);
    }
    return;
  }

  if (!targetStoreName) {
    throw new Error("No target File Search Store resolved.");
  }

  let succeeded = 0;
  let failed = 0;
  const failures: { file: string; error: string }[] = [];

  await runPool(queue, opts.concurrency, async (item, idx) => {
    const label = `[${idx + 1}/${queue.length}] ${item.displayName}`;
    try {
      await uploadLocalFileToFileSearchStore({
        storeName: targetStoreName,
        filePath: item.filePath,
        displayName: item.displayName,
        mimeType: item.mimeType,
      });
      succeeded += 1;
      console.log(`OK ${label}`);
    } catch (err) {
      failed += 1;
      const msg = err instanceof Error ? err.message : String(err);
      failures.push({ file: item.displayName, error: msg });
      console.error(`ERR ${label}: ${msg}`);
    }
  });

  const storeStatus = await getFileSearchStore(targetStoreName).catch(() => null);
  console.log("\n--- Sync Summary ---");
  console.log(`Store: ${targetStoreName}`);
  console.log(`Uploaded: ${succeeded} | Already indexed: ${alreadyPresentCount} | Failed: ${failed}`);
  if (storeStatus) {
    console.log(
      `Remote store counts -> active: ${storeStatus.activeDocumentsCount}, pending: ${storeStatus.pendingDocumentsCount}, failed: ${storeStatus.failedDocumentsCount}`
    );
  }
  if (failures.length > 0) {
    console.error("\nFailures:");
    for (const f of failures) {
      console.error(`- ${f.file}: ${f.error}`);
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Fatal sync error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
