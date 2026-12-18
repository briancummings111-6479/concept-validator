"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Workflow,
  X,
} from "lucide-react";
import type {
  DirectoryBuilderChannel,
  DirectoryBuilderManifest,
  DirectoryBuilderPlayMode,
} from "@/lib/types";

interface DirectoryHandoffModalProps {
  isOpen: boolean;
  onClose: () => void;
  conceptId: string;
  conceptTitle: string;
}

const PLAY_MODE_LABEL: Record<DirectoryBuilderPlayMode, string> = {
  game_1_traffic: "Game 1 · High-Traffic / RPM",
  game_2_leadgen: "Game 2 · High-Ticket Lead-Gen",
  digital_guide_led: "Digital-Guide-Led (Sub-10k Viable)",
  hybrid: "Hybrid Stack",
};

const CHANNEL_LABEL: Record<DirectoryBuilderChannel, string> = {
  display_ads: "Programmatic Display Ads",
  affiliate: "Affiliate Partners",
  digital_guide: "Digital Guide PDF",
  lead_gen_listings: "Paid / Featured Listings",
};

function encodeManifestForUrlHashClient(
  manifest: DirectoryBuilderManifest
): string {
  const json = JSON.stringify(manifest);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function DirectoryHandoffModal({
  isOpen,
  onClose,
  conceptId,
  conceptTitle,
}: DirectoryHandoffModalProps) {
  const [loading, setLoading] = useState(false);
  const [source, setSource] = useState<"ai_refined" | "deterministic" | null>(
    null
  );
  const [warnings, setWarnings] = useState<string[]>([]);
  const [manifest, setManifest] = useState<DirectoryBuilderManifest | null>(
    null
  );
  const [jsonText, setJsonText] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [showJsonEditor, setShowJsonEditor] = useState(false);

  const [builderUrl, setBuilderUrl] = useState("http://localhost:5173");
  const [savingUrl, setSavingUrl] = useState(false);
  const [urlSaved, setUrlSaved] = useState(false);

  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadManifest = useCallback(
    async (refineWithAi: boolean) => {
      setLoading(true);
      setError(null);
      setJsonError(null);
      try {
        const res = await fetch(
          `/api/concepts/${conceptId}/export/directory-manifest`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refineWithAi }),
          }
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to generate manifest.");
        }
        setManifest(data.manifest);
        setJsonText(JSON.stringify(data.manifest, null, 2));
        setSource(data.source ?? "deterministic");
        setWarnings(Array.isArray(data.warnings) ? data.warnings : []);
        if (typeof data.directoryBuilderUrl === "string" && data.directoryBuilderUrl) {
          setBuilderUrl(data.directoryBuilderUrl);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not compile Directory Builder manifest."
        );
      } finally {
        setLoading(false);
      }
    },
    [conceptId]
  );

  useEffect(() => {
    if (!isOpen) return;
    void loadManifest(true);
  }, [isOpen, loadManifest]);

  const activeManifest = useMemo(() => {
    if (!jsonText.trim()) return manifest;
    try {
      const parsed = JSON.parse(jsonText) as DirectoryBuilderManifest;
      if (parsed && typeof parsed === "object" && parsed.project_slug) {
        return parsed;
      }
      return manifest;
    } catch {
      return manifest;
    }
  }, [jsonText, manifest]);

  function handleJsonChange(next: string) {
    setJsonText(next);
    try {
      const parsed = JSON.parse(next) as DirectoryBuilderManifest;
      if (!parsed.project_slug || !parsed.title || !Array.isArray(parsed.sweaty_data_attributes)) {
        setJsonError(
          "Manifest JSON must include project_slug, title, and sweaty_data_attributes."
        );
        return;
      }
      setJsonError(null);
      setManifest(parsed);
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : "Invalid JSON syntax");
    }
  }

  async function handleSaveBuilderUrl() {
    setSavingUrl(true);
    setUrlSaved(false);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ directoryBuilderUrl: builderUrl }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save URL.");
      if (json.directoryBuilderUrl) {
        setBuilderUrl(json.directoryBuilderUrl);
      }
      setUrlSaved(true);
      setTimeout(() => setUrlSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save URL.");
    } finally {
      setSavingUrl(false);
    }
  }

  function handleDownloadJson() {
    if (!activeManifest) return;
    const payload = jsonError
      ? JSON.stringify(activeManifest, null, 2)
      : jsonText || JSON.stringify(activeManifest, null, 2);
    const blob = new Blob([payload], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeManifest.project_slug}-directory-manifest.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleCopyJson() {
    if (!activeManifest) return;
    const payload = jsonError
      ? JSON.stringify(activeManifest, null, 2)
      : jsonText || JSON.stringify(activeManifest, null, 2);
    await navigator.clipboard.writeText(payload);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleOpenInBuilder() {
    if (!activeManifest) return;
    const baseUrl = (builderUrl || "http://localhost:5173")
      .trim()
      .replace(/\/+$/, "");
    const encoded = encodeManifestForUrlHashClient(activeManifest);
    window.open(
      `${baseUrl}/#cv_manifest=${encoded}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="directory-handoff-title"
    >
      <div className="flex max-h-[92vh] w-full min-w-0 max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-3.5 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                <Workflow className="h-3 w-3 shrink-0" />
                Niche-Directory-Builder Handoff
              </span>
              {source === "ai_refined" && (
                <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-800">
                  <Sparkles className="h-3 w-3 shrink-0" />
                  AI-Refined from Pillars 4–7
                </span>
              )}
              {source === "deterministic" && (
                <span className="inline-flex max-w-full items-center rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  Deterministic Extraction ($0)
                </span>
              )}
            </div>
            <h2
              id="directory-handoff-title"
              className="mt-1.5 break-words text-base font-bold text-slate-900 sm:text-lg"
            >
              Export Blueprint: {conceptTitle}
            </h2>
            <p className="break-words text-xs text-slate-600">
              Compiles your monetization play, 1-state MVD scope, sweaty data
              schema, and offer configs into{" "}
              <code className="break-words font-mono text-[11px] text-slate-800">
                ConceptValidatorManifest
              </code>
              .
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-w-0 flex-1 space-y-4 overflow-y-auto px-3.5 py-3 text-xs sm:px-5 sm:py-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-800">
              {error}
            </div>
          )}

          {warnings.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-amber-900">
              {warnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-slate-600">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
              <p className="text-sm font-medium">
                Compiling Niche Directory Builder manifest...
              </p>
              <p className="text-xs text-slate-400">
                Extracting Pillars 4–7 &amp; Step 0 brief into schema-ready JSON
              </p>
            </div>
          ) : activeManifest ? (
            <>
              {/* Play Mode + Guardrails */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 break-words">
                  <div className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    Monetization Architecture
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900">
                    {PLAY_MODE_LABEL[activeManifest.monetization_play]}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeManifest.enabled_channels.map((ch) => (
                      <span
                        key={ch}
                        className="max-w-full break-words rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-900"
                      >
                        {CHANNEL_LABEL[ch]}
                      </span>
                    ))}
                  </div>
                  {activeManifest.sensitive_topic_no_ads && (
                    <div className="mt-2.5 flex items-center gap-1.5 rounded-md bg-red-50 px-2 py-1 text-[11px] font-medium text-red-800">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                      <span>YMYL / Sensitive-Topic Ad Suppression Active</span>
                    </div>
                  )}
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 break-words">
                  <div className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    1-Region MVD Launch Scope
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900">
                    {activeManifest.mvd_scope.region_label} ·{" "}
                    {activeManifest.mvd_scope.target_listing_count} listings
                  </div>
                  <div className="mt-1 text-slate-600">
                    URL Pattern:{" "}
                    <code className="inline-block max-w-full break-all rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-800 ring-1 ring-slate-200">
                      {activeManifest.mvd_scope.url_pattern}
                    </code>
                  </div>
                  <div className="mt-2 text-[11px] text-slate-600">
                    BaaS Embeddable Badges:{" "}
                    <strong className="text-slate-900">
                      {activeManifest.offer_configs.has_listed_websites_for_badges
                        ? "Enabled (Listed businesses have sites)"
                        : "Off (Unmanned / public sites)"}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Sweaty Data Schema */}
              <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    Sweaty Data Schema ({activeManifest.sweaty_data_attributes.length}{" "}
                    Attributes)
                  </div>
                  <span className="max-w-full break-all font-mono text-[11px] text-slate-400">
                    slug: {activeManifest.project_slug}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {activeManifest.sweaty_data_attributes.map((attr) => (
                    <div
                      key={attr.key}
                      className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-slate-900">
                          {attr.label}
                        </div>
                        <div className="truncate font-mono text-[10px] text-slate-500">
                          {attr.key}
                        </div>
                      </div>
                      <span className="shrink-0 rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                        {attr.type}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Offers & Queries */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 break-words">
                  <div className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    Offer &amp; Revenue Configs
                  </div>
                  {activeManifest.offer_configs.digital_guide && (
                    <div className="mt-2 rounded-lg border border-violet-200 bg-violet-50/60 px-2.5 py-2">
                      <div className="text-[11px] font-semibold text-violet-900">
                        Digital Guide Product ($
                        {activeManifest.offer_configs.digital_guide.price_usd})
                      </div>
                      <div className="text-slate-700">
                        {activeManifest.offer_configs.digital_guide.title}
                      </div>
                    </div>
                  )}
                  <div className="mt-2">
                    <div className="text-[11px] font-medium text-slate-500">
                      Affiliate Partners:
                    </div>
                    {activeManifest.offer_configs.affiliate_partners.length >
                    0 ? (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {activeManifest.offer_configs.affiliate_partners.map(
                          (partner) => (
                            <span
                              key={partner}
                              className="max-w-full break-words rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-800"
                            >
                              {partner}
                            </span>
                          )
                        )}
                      </div>
                    ) : (
                      <div className="mt-1 text-slate-400">
                        None configured
                      </div>
                    )}
                  </div>
                  {activeManifest.advertiser_prospects &&
                    activeManifest.advertiser_prospects.length > 0 && (
                      <div className="mt-2.5 border-t border-slate-100 pt-2">
                        <div className="text-[11px] font-medium text-slate-500">
                          Direct Sponsor Prospects (Google Ads):
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {activeManifest.advertiser_prospects.map((domain) => (
                            <span
                              key={domain}
                              className="max-w-full break-words rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-900 ring-1 ring-emerald-200"
                            >
                              {domain}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 break-words">
                  <div className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    Seed Buyer Queries ({activeManifest.target_queries.length})
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeManifest.target_queries.map((q) => (
                      <span
                        key={q}
                        className="max-w-full break-words rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700"
                      >
                        {q}
                      </span>
                    ))}
                  </div>
                  {activeManifest.tool_or_magnet_ideas &&
                    activeManifest.tool_or_magnet_ideas.length > 0 && (
                      <div className="mt-2.5 border-t border-slate-100 pt-2">
                        <div className="text-[11px] font-medium text-slate-500">
                          Tool / Link Magnet Ideas:
                        </div>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-slate-700">
                          {activeManifest.tool_or_magnet_ideas.map((idea) => (
                            <li key={idea} className="break-words">
                              {idea}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                </div>
              </div>

              {/* Extraction Refresh & JSON Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void loadManifest(true)}
                    disabled={loading}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Sparkles className="h-3 w-3 text-indigo-600" />
                    Re-run AI Refinement
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadManifest(false)}
                    disabled={loading}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Deterministic ($0)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowJsonEditor((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  {showJsonEditor ? "Hide Raw JSON" : "Inspect / Edit JSON"}
                </button>
              </div>

              {showJsonEditor && (
                <div className="space-y-1.5">
                  <textarea
                    rows={12}
                    value={jsonText}
                    onChange={(e) => handleJsonChange(e.target.value)}
                    spellCheck={false}
                    className="w-full rounded-xl border border-slate-300 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300 focus:border-emerald-500 focus:outline-none"
                  />
                  {jsonError && (
                    <div className="text-[11px] font-medium text-red-700">
                      JSON validation warning: {jsonError}
                    </div>
                  )}
                </div>
              )}

              {/* Builder URL Bar */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Target Directory Builder URL
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="url"
                    value={builderUrl}
                    onChange={(e) => setBuilderUrl(e.target.value)}
                    placeholder="http://localhost:5173"
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                  />
                  <button
                    type="button"
                    disabled={savingUrl}
                    onClick={() => void handleSaveBuilderUrl()}
                    className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                  >
                    {urlSaved ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Saved
                      </>
                    ) : savingUrl ? (
                      "Saving..."
                    ) : (
                      "Save Default URL"
                    )}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Download <code>.json</code> or copy JSON and paste inside{" "}
                  <strong>Niche-Directory-Builder → Import</strong>, or open
                  directly with <code>#cv_manifest=</code>.
                </p>
              </div>
            </>
          ) : null}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-3.5 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:w-auto"
          >
            Close
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!activeManifest || loading}
              onClick={handleDownloadJson}
              className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 sm:flex-none sm:px-3.5"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span>Download .json</span>
            </button>

            <button
              type="button"
              disabled={!activeManifest || loading}
              onClick={() => void handleCopyJson()}
              className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 sm:flex-none sm:px-3.5"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>Copied JSON</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                  <span>Copy Manifest JSON</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!activeManifest || loading}
              onClick={handleOpenInBuilder}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-800 disabled:opacity-50 sm:w-auto"
            >
              <span>Open in Directory Builder</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
