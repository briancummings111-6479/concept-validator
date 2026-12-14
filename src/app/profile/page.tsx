import { TopNav } from "@/components/TopNav";
import { ProfileClient } from "@/components/ProfileClient";
import { getFounderProfilesState, getOfflineDemoMode } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ profile?: string }>;
}) {
  const [{ profile }, profileStore, offlineDemoMode] = await Promise.all([
    searchParams,
    getFounderProfilesState(),
    getOfflineDemoMode(),
  ]);

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-50">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <ProfileClient
        initialStore={profileStore}
        initialProfileId={profile}
      />
    </div>
  );
}
