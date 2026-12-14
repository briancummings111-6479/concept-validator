import { notFound } from "next/navigation";
import { TopNav } from "@/components/TopNav";
import { MemoActionsBar } from "@/components/MemoActionsBar";
import { MemoDocument } from "@/components/MemoDocument";
import { getConceptById } from "@/lib/concepts";
import {
  getGoogleDriveRefreshToken,
  getOfflineDemoMode,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function ConceptMemoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [concept, offlineDemoMode, driveToken] = await Promise.all([
    getConceptById(id),
    getOfflineDemoMode(),
    getGoogleDriveRefreshToken(),
  ]);

  if (!concept) {
    notFound();
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-50 print:overflow-visible print:bg-white">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <main className="w-full min-w-0 px-3.5 py-5 sm:px-6 sm:py-8 print:p-0">
        <MemoActionsBar
          conceptId={concept.id}
          conceptTitle={concept.title}
          businessArchetype={concept.businessArchetype}
          initialShareEnabled={concept.shareEnabled}
          shareToken={concept.shareToken}
          initialGoogleDocUrl={concept.googleDocUrl}
          googleDriveConnected={Boolean(driveToken)}
        />
        <MemoDocument concept={concept} />
      </main>
    </div>
  );
}
