"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Database,
  FileText,
  Save,
  ShieldAlert,
  Trash2,
  Unplug,
} from "lucide-react";
import { PILLAR_TITLES } from "@/lib/pillars/definitions";
import type { FounderProfile, ScorecardWeights } from "@/lib/types";

interface SettingsPayload {
  founderProfile: FounderProfile;
  monthlySpendCapUsd: number;
  offlineDemoMode: boolean;
  defaultWeights: ScorecardWeights;
  googleDriveConnected: boolean;
  googleDriveFolderId: string;
  envStatus: {
    geminiConfigured: boolean;
    dataforseoConfigured: boolean;
    googleOauthConfigured: boolean;
    tursoRemote: boolean;
  };
  cacheStats: {
    totalEntries: number;
    activeEntries: number;
    dataforseoEntries: number;
    arcticShiftEntries: number;
    monthlyDataForSeoSpendUsd: number;
  };
}

interface SettingsClientProps {
  initialData: SettingsPayload;
  driveConnectedBanner?: boolean;
  driveErrorBanner?: string | null;
  googleRedirectUri: string;
}

export function SettingsClient({
  initialData,
  driveConnectedBanner,
  driveErrorBanner,
  googleRedirectUri,
}: SettingsClientProps) {
  const [profile, setProfile] = useState<FounderProfile>(
    initialData.founderProfile
  );
  const [spendCap, setSpendCap] = useState<number>(
    initialData.monthlySpendCapUsd
  );
  const [offlineMode, setOfflineMode] = useState<boolean>(
    initialData.offlineDemoMode
  );
  const [weights, setWeights] = useState<ScorecardWeights>(
    initialData.defaultWeights
  );
  const [folderId, setFolderId] = useState<string>(
    initialData.googleDriveFolderId
  );
  const [driveConnected, setDriveConnected] = useState<boolean>(
    initialData.googleDriveConnected
  );
  const [cacheStats, setCacheStats] = useState(initialData.cacheStats);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(driveErrorBanner || null);

  const weightTotal =
    weights[1] + weights[2] + weights[3] + weights[4] + weights[5] + weights[6];

  async function handleSave() {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          founderProfile: profile,
          monthlySpendCapUsd: Number(spendCap),
          offlineDemoMode: offlineMode,
          defaultWeights: weights,
          googleDriveFolderId: folderId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      setWeights(json.defaultWeights);
      setCacheStats(json.cacheStats);
      setMessage("Settings saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePurge(action: "purge_expired" | "purge_all") {
    setMessage(null);
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    if (res.ok) {
      setCacheStats(json.cacheStats);
      setMessage(`Cleared ${json.removed} cached API entries.`);
    }
  }

  async function handleDisconnectDrive() {
    const res = await fetch("/api/integrations/google/disconnect", {
      method: "POST",
    });
    if (res.ok) {
      setDriveConnected(false);
      setMessage("Disconnected Google Drive.");
    }
  }

  const salesOptions: {
    key: keyof FounderProfile["sales_willingness"];
    label: string;
    desc: string;
  }[] = [
    {
      key: "passive_affiliate_ads",
      label: "Passive Affiliate & Display Ads",
      desc: "Zero outbound sales calls; traffic & content monetization.",
    },
    {
      key: "inbound_self_serve",
      label: "Inbound Self-Serve Checkout",
      desc: "Stripe self-serve subscriptions, trials, or automated claims.",
    },
    {
      key: "warm_network_outreach",
      label: "Warm Network & B2B Partnerships",
      desc: "Intros via existing relationships, consultants, or channel partners.",
    },
    {
      key: "cold_outbound_sales",
      label: "Cold Outbound Sales (Email / Phone)",
      desc: "Active prospecting and cold calling SMB owners.",
    },
    {
      key: "high_touch_enterprise",
      label: "High-Touch Enterprise Sales",
      desc: "Multi-month procurement cycles, custom security reviews, demos.",
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Operator Settings & Founder Profile
          </h1>
          <p className="text-sm text-slate-600">
            Your reusable founder profile pre-fills Step 0 and calibrates Pillar 1
            &amp; Pillar 6 against how you actually want to operate.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-800 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save All Settings"}
        </button>
      </div>

      {driveConnectedBanner && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          Google Drive connected! You can now export any Investor Memo as a native
          Google Doc.
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Environment Status Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: "Gemini API",
            ok: initialData.envStatus.geminiConfigured,
          },
          {
            label: "DataForSEO",
            ok: initialData.envStatus.dataforseoConfigured,
          },
          {
            label: "Google OAuth Env",
            ok: initialData.envStatus.googleOauthConfigured,
          },
          {
            label: initialData.envStatus.tursoRemote
              ? "Turso Cloud DB"
              : "Local libSQL DB",
            ok: true,
          },
        ].map((item) => (
          <div
            key={item.label}
            className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs"
          >
            <span className="font-medium text-slate-700">{item.label}</span>
            <span
              className={`rounded-full px-2 py-0.5 font-medium ${
                item.ok
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {item.ok ? "Ready" : "Not Set"}
            </span>
          </div>
        ))}
      </div>

      {/* Section 1: Reusable Founder Profile */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">
          1. Reusable Founder Profile
        </h2>
        <p className="mb-4 text-xs text-slate-500">
          Automatically feeds Step 0 Intake and Pillar 1 Founder-Market Fit (can
          still be overridden per concept).
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Founder Name
            </label>
            <input
              type="text"
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Time Budget (hrs/wk)
              </label>
              <input
                type="number"
                min={1}
                max={80}
                value={profile.time_budget_hours_wk}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    time_budget_hours_wk: Number(e.target.value) || 0,
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Test Capital ($)
              </label>
              <input
                type="number"
                min={0}
                step={250}
                value={profile.capital_budget_usd}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    capital_budget_usd: Number(e.target.value) || 0,
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Skills &amp; Unfair Advantages
            </label>
            <textarea
              rows={2}
              value={profile.skills_summary}
              onChange={(e) =>
                setProfile({ ...profile, skills_summary: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Domain Networks &amp; Audience Access
            </label>
            <textarea
              rows={2}
              value={profile.domain_networks}
              onChange={(e) =>
                setProfile({ ...profile, domain_networks: e.target.value })
              }
              placeholder="e.g., Workforce development directors, regional small business owners, healthcare clinic ops..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Operating Constraints &amp; Guardrails
            </label>
            <textarea
              rows={2}
              value={profile.hard_constraints}
              onChange={(e) =>
                setProfile({ ...profile, hard_constraints: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-5 border-t border-slate-100 pt-4">
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-600 uppercase">
            Sales &amp; Operating Willingness Profile
          </h3>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {salesOptions.map((opt) => (
              <label
                key={opt.key}
                className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={profile.sales_willingness[opt.key]}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      sales_willingness: {
                        ...profile.sales_willingness,
                        [opt.key]: e.target.checked,
                      },
                    })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
                />
                <div>
                  <div className="text-xs font-medium text-slate-900">
                    {opt.label}
                  </div>
                  <div className="text-[11px] text-slate-500">{opt.desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>
      </section>

      {/* Section 2: Research Spend Guardrails & Offline Mode */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              2. API Spend Guardrails, Cache &amp; Offline Demo Mode
            </h2>
            <p className="text-xs text-slate-500">
              Arctic Shift is free; DataForSEO responses cache for 30 days in
              Turso so repeat runs cost $0.00.
            </p>
          </div>
          <div className="rounded-lg bg-slate-100 px-3 py-1.5 text-right text-xs">
            <div className="text-slate-500">Month-to-Date DataForSEO</div>
            <div className="font-semibold text-slate-900">
              ${cacheStats.monthlyDataForSeoSpendUsd.toFixed(4)} / $
              {Number(spendCap).toFixed(2)}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Monthly DataForSEO Spend Cap (USD)
            </label>
            <input
              type="number"
              min={0}
              step={0.5}
              value={spendCap}
              onChange={(e) => setSpendCap(Number(e.target.value) || 0)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
            <input
              type="checkbox"
              checked={offlineMode}
              onChange={(e) => setOfflineMode(e.target.checked)}
              className="h-4 w-4 rounded border-amber-400 text-amber-700"
            />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-medium text-amber-950">
                <ShieldAlert className="h-4 w-4 text-amber-700" />
                Offline Demo Mode ($0 API Calls)
              </div>
              <div className="text-xs text-amber-800">
                Uses deterministic fixtures across all 7 pillars for demos and
                dry-run testing.
              </div>
            </div>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-slate-700">
            <Database className="h-4 w-4 text-slate-500" />
            <span>
              <strong>{cacheStats.activeEntries}</strong> active cached responses (
              {cacheStats.dataforseoEntries} DataForSEO ·{" "}
              {cacheStats.arcticShiftEntries} Arctic Shift)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handlePurge("purge_expired")}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
            >
              Purge Expired
            </button>
            <button
              type="button"
              onClick={() => handlePurge("purge_all")}
              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 font-medium text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All Cache
            </button>
          </div>
        </div>
      </section>

      {/* Section 3: Default Scorecard Weights */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              3. Default Pillar Scorecard Weights
            </h2>
            <p className="text-xs text-slate-500">
              Applied to new concepts (auto-normalized to 100% on save; can also
              be tuned per concept).
            </p>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              Math.abs(weightTotal - 100) < 0.1
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-800"
            }`}
          >
            Total: {weightTotal}%
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {([1, 2, 3, 4, 5, 6] as const).map((num) => (
            <div
              key={num}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
            >
              <label className="mb-1 block text-xs font-medium text-slate-700">
                P{num}: {PILLAR_TITLES[num]}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={weights[num]}
                  onChange={(e) =>
                    setWeights({
                      ...weights,
                      [num]: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-20 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm"
                />
                <span className="text-xs text-slate-500">%</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 4: Google Docs / Drive Export */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <FileText className="h-4 w-4 text-blue-700" />
              4. Google Docs / Drive Export
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Separate OAuth connection (`drive.file` scope only) to export any
              Investor Memo as a native editable Google Doc.
            </p>
          </div>

          {driveConnected ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Connected
              </span>
              <button
                type="button"
                onClick={handleDisconnectDrive}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Unplug className="h-3.5 w-3.5" />
                Disconnect
              </button>
            </div>
          ) : initialData.envStatus.googleOauthConfigured ? (
            <a
              href="/api/integrations/google/connect"
              className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100"
            >
              Connect Google Drive
            </a>
          ) : (
            <span
              title="Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in environment variables first"
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-400"
            >
              Connect Google Drive (Env Not Set)
            </span>
          )}
        </div>

        {!initialData.envStatus.googleOauthConfigured && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
            Add <code className="font-mono font-semibold">GOOGLE_CLIENT_ID</code>{" "}
            and{" "}
            <code className="font-mono font-semibold">GOOGLE_CLIENT_SECRET</code>{" "}
            to your deployment environment variables, then redeploy. In Google
            Cloud Console, register this Authorized Redirect URI:{" "}
            <code className="mt-1 block break-all rounded bg-white/80 px-2 py-1 font-mono text-[11px] text-slate-800">
              {googleRedirectUri}
            </code>
          </div>
        )}

        <div className="mt-4">
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Optional Target Google Drive Folder ID
          </label>
          <input
            type="text"
            value={folderId}
            onChange={(e) => setFolderId(e.target.value)}
            placeholder="Leave blank to save in Drive root, or paste folder ID from Drive URL"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </section>
    </div>
  );
}
