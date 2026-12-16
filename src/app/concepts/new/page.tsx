import { TopNav } from "@/components/TopNav";
import { IntakeClient, type IntakePrefill } from "@/components/IntakeClient";
import {
  findDiscoveryIdea,
  getDirectoryPlaysKeyStatus,
  getFounderProfilesState,
  getOfflineDemoMode,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function NewConceptPage(props: {
  searchParams?: Promise<{ discoveryId?: string; ideaId?: string }>;
}) {
  const searchParams = (await props.searchParams) ?? {};
  const [profileStore, offlineDemoMode, discoveryMatch, dpStatus] =
    await Promise.all([
      getFounderProfilesState(),
      getOfflineDemoMode(),
      searchParams.discoveryId && searchParams.ideaId
        ? findDiscoveryIdea(searchParams.discoveryId, searchParams.ideaId)
        : Promise.resolve(null),
      getDirectoryPlaysKeyStatus(),
    ]);

  let initialPrefill: IntakePrefill | undefined;
  if (discoveryMatch) {
    const { idea, session } = discoveryMatch;
    initialPrefill = {
      title: idea.title,
      archetype: idea.business_archetype,
      profileId: idea.draft_brief.founder_profile_id || session.profile_id,
      rawNotes: [
        idea.one_liner,
        `Single-Focus Scope: ${idea.single_wedge_focus}`,
        `How Customers Find It: ${idea.inbound_distribution_hook}`,
        `First 14-Day Proof Test: ${idea.first_14_day_test}`,
        `Biggest Risk: ${idea.biggest_risk}`,
      ]
        .filter(Boolean)
        .join("\n\n"),
      brief: idea.draft_brief,
    };
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-50">
      <TopNav offlineDemoMode={offlineDemoMode} />
      <IntakeClient
        profileStore={profileStore}
        initialPrefill={initialPrefill}
        directoryPlaysConnected={dpStatus.connected}
      />
    </div>
  );
}
