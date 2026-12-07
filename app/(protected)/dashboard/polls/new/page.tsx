import { PollCreationForm } from "@/features/polls/components/poll-creation-form";
import { requireVerifiedCreator } from "@/lib/auth/session";

export const metadata = { title: "Create a poll" };
export const instant = false;

export default async function NewPollPage() {
  const creator = await requireVerifiedCreator("/dashboard/polls/new");
  return <PollCreationForm creatorId={creator.id} />;
}
