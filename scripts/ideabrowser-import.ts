import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { importIdeaBrowserReport } from "@/lib/ideabrowser";
import { ARCHETYPE_LABELS } from "@/lib/pillars/definitions";
import type { ConceptStatus } from "@/lib/types";

interface CliOptions {
  inputPath: string;
  useStdin: boolean;
  status: ConceptStatus;
  notify: boolean;
  dryRun: boolean;
  useSmartIntake: boolean;
  notifyError: string | null;
}

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    inputPath: path.resolve(process.cwd(), ".cache/ideabrowser-latest.json"),
    useStdin: false,
    status: "backlog",
    notify: true,
    dryRun: false,
    useSmartIntake: true,
    notifyError: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--input" && argv[i + 1]) {
      opts.inputPath = path.resolve(process.cwd(), argv[i + 1]);
      i += 1;
    } else if (arg === "--stdin") {
      opts.useStdin = true;
    } else if (arg === "--status" && argv[i + 1]) {
      const val = argv[i + 1] as ConceptStatus;
      if (["backlog", "in_progress", "go", "pivot", "no_go"].includes(val)) {
        opts.status = val;
      }
      i += 1;
    } else if (arg === "--no-notify") {
      opts.notify = false;
    } else if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--no-smart-intake") {
      opts.useSmartIntake = false;
    } else if (arg === "--notify-error" && argv[i + 1]) {
      opts.notifyError = argv[i + 1];
      i += 1;
    }
  }

  return opts;
}

function sendWindowsNotification(params: {
  title: string;
  message: string;
  url?: string;
}): { sent: boolean; error?: string } {
  if (process.platform !== "win32") {
    return { sent: false, error: "Windows notifications are only supported on win32." };
  }

  const scriptPath = path.resolve(process.cwd(), "scripts/notify-windows.ps1");
  const args = [
    "-NoProfile",
    "-ExecutionPolicy",
    "Bypass",
    "-File",
    scriptPath,
    "-Title",
    params.title,
    "-Message",
    params.message,
  ];
  if (params.url) {
    args.push("-Url", params.url);
  }

  try {
    execFileSync("powershell.exe", args, {
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 15000,
    });
    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function readInputJson(opts: CliOptions): Promise<unknown> {
  const raw = opts.useStdin
    ? fs.readFileSync(0, "utf8")
    : fs.readFileSync(opts.inputPath, "utf8");
  return JSON.parse(raw);
}

async function main() {
  loadEnvConfig(process.cwd());
  const opts = parseArgs(process.argv.slice(2));

  if (opts.notifyError) {
    const notifyResult = opts.notify
      ? sendWindowsNotification({
          title: "IdeaBrowser Daily Import Needs Attention",
          message: opts.notifyError,
          url: "https://www.ideabrowser.com/idea-of-the-day",
        })
      : { sent: false };
    console.log(
      JSON.stringify(
        {
          ok: false,
          status: "error_notified",
          error: opts.notifyError,
          notificationSent: notifyResult.sent,
          notificationError: notifyResult.error,
        },
        null,
        2
      )
    );
    return;
  }

  const inputPayload = await readInputJson(opts);
  const result = await importIdeaBrowserReport(inputPayload, {
    status: opts.status,
    useSmartIntake: opts.useSmartIntake,
    dryRun: opts.dryRun,
  });

  let notificationSent = false;
  let notificationError: string | undefined;

  if (opts.notify && !opts.dryRun) {
    const archetypeLabel =
      ARCHETYPE_LABELS[result.concept.businessArchetype] ||
      result.concept.businessArchetype;

    if (result.status === "created") {
      const notifyRes = sendWindowsNotification({
        title: "Concept Validator: New IdeaBrowser Portfolio Item",
        message: `${result.concept.title} (${archetypeLabel}) added to Backlog.`,
        url: result.conceptUrl,
      });
      notificationSent = notifyRes.sent;
      notificationError = notifyRes.error;
    } else {
      const notifyRes = sendWindowsNotification({
        title: "Concept Validator: IdeaBrowser Already Imported",
        message: `"${result.concept.title}" is already in your portfolio.`,
        url: result.conceptUrl,
      });
      notificationSent = notifyRes.sent;
      notificationError = notifyRes.error;
    }
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        status: result.status,
        dryRun: opts.dryRun,
        conceptId: result.concept.id,
        title: result.concept.title,
        portfolioStatus: result.concept.status,
        businessArchetype: result.concept.businessArchetype,
        conceptUrl: result.conceptUrl,
        usedSmartIntake: result.usedSmartIntake,
        duplicateReason: result.duplicateReason,
        warning: result.warning,
        brief: result.concept.brief,
        notificationSent,
        notificationError,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(
    JSON.stringify(
      {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      },
      null,
      2
    )
  );
  process.exit(1);
});
