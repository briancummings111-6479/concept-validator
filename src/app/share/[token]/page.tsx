import { notFound } from "next/navigation";
import { MemoDocument } from "@/components/MemoDocument";
import { getConceptByShareToken } from "@/lib/concepts";

export const dynamic = "force-dynamic";

export default async function SharedMemoPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const concept = await getConceptByShareToken(token);

  if (!concept) {
    notFound();
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-100 px-3.5 py-5 sm:px-6 sm:py-8 print:overflow-visible print:bg-white print:p-0">
      <MemoDocument concept={concept} isPublicShare />
    </div>
  );
}
