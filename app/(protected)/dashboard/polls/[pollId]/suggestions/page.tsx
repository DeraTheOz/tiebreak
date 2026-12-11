import { notFound } from "next/navigation";
import { requireVerifiedCreator } from "@/lib/auth/session";
import { getPollManagement } from "@/features/polls/services/poll-management.service";
import { ModerationQueue } from "@/features/suggestions/components/moderation-queue";

export const metadata = { title: "Review suggestions" };
export const instant = false;

export default async function SuggestionsPage({
  params,
}: PageProps<"/dashboard/polls/[pollId]/suggestions">) {
  const { pollId } = await params;
  const creator = await requireVerifiedCreator(
    `/dashboard/polls/${pollId}/suggestions`,
  );
  const management = await getPollManagement(creator.id, pollId);
  if (!management) notFound();

  return (
    <ModerationQueue
      creatorId={creator.id}
      pollId={pollId}
      roundId={management.round.id}
    />
  );
}
