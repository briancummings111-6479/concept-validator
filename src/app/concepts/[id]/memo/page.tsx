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
    <div className="min-h-screen bg-slate-50 print:bg-white">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <main className="px-4 py-8 sm:px-6 print:p-0">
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
