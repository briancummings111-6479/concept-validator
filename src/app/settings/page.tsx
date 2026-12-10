import { TopNav } from "@/components/TopNav";
import { SettingsClient } from "@/components/SettingsClient";
import { getCacheStats } from "@/lib/cache";
import { getAllSettingsSnapshot } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ drive_connected?: string; drive_error?: string }>;
}) {
  const [settings, cacheStats, sp] = await Promise.all([
    getAllSettingsSnapshot(),
    getCacheStats(),
    searchParams,
  ]);

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav offlineDemoMode={settings.offlineDemoMode} />
      <SettingsClient
        initialData={{ ...settings, cacheStats }}
        driveConnectedBanner={sp.drive_connected === "1"}
        driveErrorBanner={sp.drive_error ?? null}
      />
    </div>
  );
}
