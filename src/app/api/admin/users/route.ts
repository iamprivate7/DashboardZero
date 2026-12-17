import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { listUsersWithRoles, ensureProfile } from "@/lib/db";
import { isAdminUser } from "@/lib/admin";
import { getAuthConfig } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  const cookieStore = await cookies();
  const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  if (!isAdminUser(session.u)) {
    return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
  }

  try {
    const { user } = getAuthConfig();
    ensureProfile(user, "owner");
    ensureProfile(session.u, session.u === user ? "owner" : "user");
    const users = listUsersWithRoles().map((u) => ({
      id: u.id,
      username: u.username,
      email: u.email,
      created_at: u.created_at,
      role: u.role,
      display_name: u.display_name,
    }));
    return NextResponse.json({ users });
  } catch {
    return NextResponse.json({ error: "Erro ao listar usuários." }, { status: 500 });
  }
}
