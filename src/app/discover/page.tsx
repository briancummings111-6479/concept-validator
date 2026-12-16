import { TopNav } from "@/components/TopNav";
import { DiscoveryClient } from "@/components/DiscoveryClient";
import { listAllConcepts } from "@/lib/concepts";
import {
  getDirectoryPlaysKeyStatus,
  getDiscoveryStore,
  getFileSearchConfig,
  getFounderProfilesState,
  getOfflineDemoMode,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function DiscoverPage(props: {
  searchParams?: Promise<{ mode?: string }>;
}) {
  const searchParams = (await props.searchParams) ?? {};
  const [
    profileStore,
    discoveryStore,
    existingConcepts,
    offlineDemoMode,
    fileSearchConfig,
    dpStatus,
  ] = await Promise.all([
    getFounderProfilesState(),
    getDiscoveryStore(),
    listAllConcepts(),
    getOfflineDemoMode(),
    getFileSearchConfig(),
    getDirectoryPlaysKeyStatus(),
  ]);

  const initialMode =
    searchParams.mode === "directoryplays" ? "directoryplays" : "ai";

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-50">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <DiscoveryClient
        profileStore={profileStore}
        initialDiscoveryStore={discoveryStore}
        existingConceptCount={existingConcepts.length}
        offlineDemoMode={offlineDemoMode}
        fileSearchConfig={fileSearchConfig}
        directoryPlaysConnected={dpStatus.connected}
        directoryPlaysKeyPreview={dpStatus.maskedPreview}
        initialMode={initialMode}
      />
    </div>
  );
}
