import { TopNav } from "@/components/TopNav";
import { DiscoveryClient } from "@/components/DiscoveryClient";
import { listAllConcepts } from "@/lib/concepts";
import {
  getDiscoveryStore,
  getFileSearchConfig,
  getFounderProfilesState,
  getOfflineDemoMode,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function DiscoverPage() {
  const [
    profileStore,
    discoveryStore,
    existingConcepts,
    offlineDemoMode,
    fileSearchConfig,
  ] = await Promise.all([
    getFounderProfilesState(),
    getDiscoveryStore(),
    listAllConcepts(),
    getOfflineDemoMode(),
    getFileSearchConfig(),
  ]);

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-50">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <DiscoveryClient
        profileStore={profileStore}
        initialDiscoveryStore={discoveryStore}
        existingConceptCount={existingConcepts.length}
        offlineDemoMode={offlineDemoMode}
        fileSearchConfig={fileSearchConfig}
      />
    </div>
  );
}
