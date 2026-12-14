import fs from "node:fs/promises";
import path from "node:path";
import { ManualView } from "@/components/ManualView";
import { TopNav } from "@/components/TopNav";
import { getOfflineDemoMode } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function ManualPage() {
  const [offlineDemoMode, markdown] = await Promise.all([
    getOfflineDemoMode(),
    fs.readFile(path.join(process.cwd(), "docs", "user-manual.md"), "utf-8"),
  ]);

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-50">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <ManualView markdown={markdown} />
    </div>
  );
}
