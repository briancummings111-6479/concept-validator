import { TopNav } from "@/components/TopNav";
import { PortfolioClient } from "@/components/PortfolioClient";
import { listAllConcepts } from "@/lib/concepts";
import { getCacheStats } from "@/lib/cache";
import { getMonthlySpendCapUsd, getOfflineDemoMode } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [concepts, cacheStats, monthlyCapUsd, offlineDemoMode] =
    await Promise.all([
      listAllConcepts(),
      getCacheStats(),
      getMonthlySpendCapUsd(),
      getOfflineDemoMode(),
    ]);

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-50">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <PortfolioClient
        initialConcepts={concepts}
        monthlySpendUsd={cacheStats.monthlyDataForSeoSpendUsd}
        monthlyCapUsd={monthlyCapUsd}
        offlineDemoMode={offlineDemoMode}
      />
    </div>
  );
}
