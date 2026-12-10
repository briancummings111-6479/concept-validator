import { TopNav } from "@/components/TopNav";
import { IntakeClient } from "@/components/IntakeClient";
import { getFounderProfile, getOfflineDemoMode } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function NewConceptPage() {
  const [founderProfile, offlineDemoMode] = await Promise.all([
    getFounderProfile(),
    getOfflineDemoMode(),
  ]);

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <IntakeClient founderProfile={founderProfile} />
    </div>
  );
}
