import { notFound } from "next/navigation";
import { TopNav } from "@/components/TopNav";
import { WorkspaceClient } from "@/components/workspace/WorkspaceClient";
import { getConceptById } from "@/lib/concepts";
import { getFounderProfilesState, getOfflineDemoMode } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function ConceptWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pillar?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const [concept, offlineDemoMode, profileStore] = await Promise.all([
    getConceptById(id),
    getOfflineDemoMode(),
    getFounderProfilesState(),
  ]);

  if (!concept) {
    notFound();
  }

  const parsedPillar = sp.pillar !== undefined ? Number(sp.pillar) : 1;
  const initialPillar =
    Number.isInteger(parsedPillar) && parsedPillar >= 0 && parsedPillar <= 7
      ? parsedPillar
      : 1;

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-50">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <WorkspaceClient
        initialConcept={concept}
        offlineDemoMode={offlineDemoMode}
        profileStore={profileStore}
        initialPillar={initialPillar}
      />
    </div>
  );
}
