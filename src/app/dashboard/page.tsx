import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import { DashboardClient } from "@/components/DashboardClient";

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) redirect("/");

  const isAdmin = isAdminUser(session.u);
  return <DashboardClient username={session.u} isAdmin={isAdmin} />;
}
