import { headers } from "next/headers";
import { TopNav } from "@/components/TopNav";
import { SettingsClient } from "@/components/SettingsClient";
import { getCacheStats } from "@/lib/cache";
import { getGoogleRedirectUri } from "@/lib/clients/google-drive";
import { getAllSettingsSnapshot } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ drive_connected?: string; drive_error?: string }>;
}) {
  const [settings, cacheStats, sp, hdrs] = await Promise.all([
    getAllSettingsSnapshot(),
    getCacheStats(),
    searchParams,
    headers(),
  ]);

  const forwardedHost = hdrs.get("x-forwarded-host") || hdrs.get("host");
  const forwardedProto = hdrs.get("x-forwarded-proto") || "https";
  const requestOrigin = forwardedHost
    ? `${forwardedProto}://${forwardedHost}`
    : undefined;
  const googleRedirectUri = getGoogleRedirectUri(requestOrigin);

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-50">
      <TopNav offlineDemoMode={settings.offlineDemoMode} />
      <SettingsClient
        initialData={{ ...settings, cacheStats }}
        driveConnectedBanner={sp.drive_connected === "1"}
        driveErrorBanner={sp.drive_error ?? null}
        googleRedirectUri={googleRedirectUri}
      />
    </div>
  );
}
