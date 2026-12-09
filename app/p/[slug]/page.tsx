import { configuredAppOrigin } from "@/lib/http/app-origin";
import { PublicPollScreen } from "@/features/voting/components/public-poll-screen";

export const instant = false;

export default async function PublicPollPage({ params }: PageProps<"/p/[slug]">) {
  const { slug } = await params;
  return <PublicPollScreen slug={slug} shareUrl={`${configuredAppOrigin()}/p/${encodeURIComponent(slug)}`} />;
}
