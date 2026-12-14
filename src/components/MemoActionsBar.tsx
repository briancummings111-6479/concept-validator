"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  Link2,
  Loader2,
  Printer,
  Workflow,
} from "lucide-react";
import { DirectoryHandoffModal } from "@/components/DirectoryHandoffModal";
import type { BusinessArchetype } from "@/lib/types";

interface MemoActionsBarProps {
  conceptId: string;
  conceptTitle: string;
  businessArchetype: BusinessArchetype;
  initialShareEnabled: boolean;
  shareToken: string;
  initialGoogleDocUrl: string | null;
  googleDriveConnected: boolean;
}

export function MemoActionsBar({
  conceptId,
  conceptTitle,
  businessArchetype,
  initialShareEnabled,
  shareToken,
  initialGoogleDocUrl,
  googleDriveConnected,
}: MemoActionsBarProps) {
  const [shareEnabled, setShareEnabled] = useState(initialShareEnabled);
  const [togglingShare, setTogglingShare] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exportingDoc, setExportingDoc] = useState(false);
  const [googleDocUrl, setGoogleDocUrl] = useState<string | null>(
    initialGoogleDocUrl
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [handoffOpen, setHandoffOpen] = useState(false);

  async function toggleShare() {
    setTogglingShare(true);
    setError("");
    try {
      const res = await fetch(`/api/concepts/${conceptId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shareEnabled: !shareEnabled }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update share link.");
      const nextState = Boolean(json.concept.shareEnabled);
      setShareEnabled(nextState);
      setMessage(
        nextState
          ? "Public read-only link enabled."
          : "Public read-only link disabled."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Share toggle failed.");
    } finally {
      setTogglingShare(false);
    }
  }

  async function copyShareUrl() {
    const url = `${window.location.origin}/share/${shareToken}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleExportGoogleDoc() {
    setExportingDoc(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch(`/api/concepts/${conceptId}/export/google-doc`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Google Docs export failed.");
      }
      setGoogleDocUrl(json.webViewLink);
      setMessage("Exported native Google Doc to your Drive.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Google Docs export failed."
      );
    } finally {
      setExportingDoc(false);
    }
  }

  return (
    <div className="no-print mx-auto mb-6 w-full min-w-0 max-w-4xl space-y-3">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-4">
        <Link
          href={`/concepts/${conceptId}`}
          className="inline-flex min-h-[34px] items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          Back to Workspace
        </Link>

        <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-center">
          <a
            href={`/api/concepts/${conceptId}/export/markdown`}
            className="inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 sm:px-3"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Download .md</span>
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0 sm:px-3"
          >
            <Printer className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Print / PDF</span>
          </button>

          {googleDriveConnected ? (
            <button
              type="button"
              disabled={exportingDoc}
              onClick={handleExportGoogleDoc}
              className="inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 sm:min-h-0 sm:px-3"
            >
              {exportingDoc ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : (
                <FileUp className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">Google Docs</span>
            </button>
          ) : (
            <Link
              href="/settings"
              className="inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100 sm:min-h-0 sm:px-3"
            >
              <FileUp className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Connect Drive</span>
            </Link>
          )}

          <button
            type="button"
            disabled={togglingShare}
            onClick={toggleShare}
            className={`inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition sm:min-h-0 sm:px-3 ${
              shareEnabled
                ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Link2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{shareEnabled ? "Share: ON" : "Share Link"}</span>
          </button>

          {businessArchetype === "marketplace_directory" && (
            <button
              type="button"
              onClick={() => setHandoffOpen(true)}
              className="col-span-full inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 sm:col-span-1 sm:min-h-0"
            >
              <Workflow className="h-3.5 w-3.5 shrink-0" />
              <span>Directory Builder</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Share URL & Google Doc Banner */}
      {(shareEnabled || googleDocUrl) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-100/70 px-3.5 py-2.5 text-xs sm:px-4">
          {shareEnabled ? (
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <span className="font-semibold text-emerald-800">
                Read-Only Share Link:
              </span>
              <Link
                href={`/share/${shareToken}`}
                target="_blank"
                className="min-w-0 max-w-full break-all font-mono text-blue-700 hover:underline"
              >
                /share/{shareToken}
              </Link>
              <button
                type="button"
                onClick={copyShareUrl}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy URL
                  </>
                )}
              </button>
            </div>
          ) : (
            <div />
          )}

          {googleDocUrl && (
            <a
              href={googleDocUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
            >
              Open Last Exported Google Doc
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800">
          {message}
        </div>
      )}

      {businessArchetype === "marketplace_directory" && (
        <DirectoryHandoffModal
          isOpen={handoffOpen}
          onClose={() => setHandoffOpen(false)}
          conceptId={conceptId}
          conceptTitle={conceptTitle}
        />
      )}
    </div>
  );
}
