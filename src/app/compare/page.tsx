import { TopNav } from "@/components/TopNav";
import { CompareClient } from "@/components/CompareClient";
import { getConceptsByIds, listAllConcepts } from "@/lib/concepts";
import { getOfflineDemoMode } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  const sp = await searchParams;
  const ids = (sp.ids ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const [offlineDemoMode, selected, allConcepts] = await Promise.all([
    getOfflineDemoMode(),
    ids.length > 0 ? getConceptsByIds(ids) : Promise.resolve([]),
    ids.length === 0 ? listAllConcepts() : Promise.resolve([]),
  ]);

  const items = selected.length > 0 ? selected : allConcepts.slice(0, 4);

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-50">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <CompareClient items={items} />
    </div>
  );
}
