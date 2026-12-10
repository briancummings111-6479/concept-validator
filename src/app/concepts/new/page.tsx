import { TopNav } from "@/components/TopNav";
import { IntakeClient } from "@/components/IntakeClient";
import {
  getFounderProfilesState,
  getOfflineDemoMode,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function NewConceptPage() {
  const [profileStore, offlineDemoMode] = await Promise.all([
    getFounderProfilesState(),
    getOfflineDemoMode(),
  ]);

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <IntakeClient profileStore={profileStore} />
    </div>
  );
}
