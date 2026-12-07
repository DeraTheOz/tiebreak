import { notFound } from "next/navigation";
import { requireVerifiedCreator } from "@/lib/auth/session";
import { getOwnedPollSummary } from "@/features/polls/services/poll-read.service";
import { publicPollUrl } from "@/features/polls/utils/share-url";
import { configuredAppOrigin } from "@/lib/http/app-origin";
import { ShareConfirmation } from "@/features/polls/components/share-confirmation";

export const metadata = { title: "Share your poll" };
export const instant = false;

export default async function PublishedPage({ params }: PageProps<"/dashboard/polls/[pollId]/published">) {
  const { pollId } = await params;
  const creator = await requireVerifiedCreator(`/dashboard/polls/${pollId}/published`);
  const summary = await getOwnedPollSummary(creator.id, pollId);
  if (!summary) notFound();
  return <ShareConfirmation summary={summary} url={publicPollUrl(configuredAppOrigin(), summary.slug)} />;
}
