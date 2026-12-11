import { notFound } from "next/navigation";
import { requireVerifiedCreator } from "@/lib/auth/session";
import { getOwnedPollSummary } from "@/features/polls/services/poll-read.service";
import { PollManagementScreen } from "@/features/polls/components/poll-management-screen";
import { publicPollUrl } from "@/features/polls/utils/share-url";
import { configuredAppOrigin } from "@/lib/http/app-origin";

export const metadata = { title: "Manage poll" };
export const instant = false;

export default async function PollManagementPage({
  params,
}: PageProps<"/dashboard/polls/[pollId]">) {
  const { pollId } = await params;
  const creator = await requireVerifiedCreator(`/dashboard/polls/${pollId}`);
  const summary = await getOwnedPollSummary(creator.id, pollId);
  if (!summary) notFound();

  return (
    <PollManagementScreen
      creatorId={creator.id}
      pollId={pollId}
      publicUrl={publicPollUrl(configuredAppOrigin(), summary.slug)}
    />
  );
}
