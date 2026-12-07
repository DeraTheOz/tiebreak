import { DashboardWorkspace } from "@/features/dashboard/components/dashboard-workspace";
import { requireVerifiedCreator } from "@/lib/auth/session";

export const metadata = { title: "Dashboard" };

// The layout's auth redirect can prevent instant validation from reaching this page.
// Remove this workaround when https://github.com/vercel/next.js/issues/98711 is resolved.
export const instant = false;

export default async function DashboardPage() {
  const creator = await requireVerifiedCreator();
  return <DashboardWorkspace creatorId={creator.id} name={creator.name} />;
}
