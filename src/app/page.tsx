import { TopNav } from "@/components/TopNav";
import { PortfolioClient } from "@/components/PortfolioClient";
import { listAllConcepts } from "@/lib/concepts";
import { getCacheStats } from "@/lib/cache";
import {
  getMonthlyGeminiSpendCapUsd,
  getMonthlySpendCapUsd,
  getOfflineDemoMode,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [
    concepts,
    cacheStats,
    monthlyCapUsd,
    monthlyGeminiCapUsd,
    offlineDemoMode,
  ] = await Promise.all([
    listAllConcepts(),
    getCacheStats(),
    getMonthlySpendCapUsd(),
    getMonthlyGeminiSpendCapUsd(),
    getOfflineDemoMode(),
  ]);

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-50">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <PortfolioClient
        initialConcepts={concepts}
        monthlySpendUsd={cacheStats.monthlyDataForSeoSpendUsd}
        monthlyCapUsd={monthlyCapUsd}
        monthlyGeminiSpendUsd={cacheStats.monthlyGeminiSpendUsd}
        monthlyGeminiCapUsd={monthlyGeminiCapUsd}
        offlineDemoMode={offlineDemoMode}
      />
    </div>
  );
}
