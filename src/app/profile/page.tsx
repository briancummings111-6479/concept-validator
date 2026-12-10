import { TopNav } from "@/components/TopNav";
import { ProfileClient } from "@/components/ProfileClient";
import { getFounderProfilesState, getOfflineDemoMode } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const [profileStore, offlineDemoMode] = await Promise.all([
    getFounderProfilesState(),
    getOfflineDemoMode(),
  ]);

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <ProfileClient initialStore={profileStore} />
    </div>
  );
}
