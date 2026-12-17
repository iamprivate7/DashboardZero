import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionToken, getAuthConfig } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import { setUserRole, ensureProfile, getProfile } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  if (!isAdminUser(session.u)) return NextResponse.json({ error: "Acesso negado." }, { status: 403 });

  let body: { username?: string; role?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Requisição inválida." }, { status: 400 }); }

  const username = (body.username || "").trim();
  const role = body.role === "admin" ? "admin" : body.role === "user" ? "user" : null;
  if (!username || !role) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });

  const { user: owner } = getAuthConfig();
  if (username === owner) return NextResponse.json({ error: "Não é possível alterar o cargo do owner." }, { status: 400 });

  try {
    ensureProfile(username, "user");
    const current = getProfile(username);
    if (current?.role === "owner") return NextResponse.json({ error: "Não é possível alterar o cargo do owner." }, { status: 400 });
    const updated = setUserRole(username, role);
    return NextResponse.json({ ok: true, username, role: updated?.role || role });
  } catch {
    return NextResponse.json({ error: "Erro ao atualizar cargo." }, { status: 500 });
  }
}
