import { requireUser } from "@/lib/auth/session";
import ProfilePage from "@/components/ProfilePage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await requireUser();
  return <ProfilePage user={user} />;
}
