import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionToken, getAuthConfig } from "@/lib/auth";
import { ensureProfile, getDb, updateProfile, getProfile } from "@/lib/db";
import { isAdminUser } from "@/lib/admin";

export const runtime = "nodejs";

export async function GET() {
  const cookieStore = await cookies();
  const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });

  const { user: adminUser } = getAuthConfig();
  const defaultRole = session.u === adminUser ? "owner" : "user";

  try {
    getDb();
    const profile = ensureProfile(session.u, defaultRole);
    const resolvedRole = isAdminUser(session.u) ? (profile.role || defaultRole) : (profile.role || "user");
    return NextResponse.json({
      username: session.u,
      displayName: profile.display_name || session.u,
      avatarData: profile.avatar_data || null,
      role: resolvedRole,
    });
  } catch {
    const fallbackRole = session.u === adminUser ? "owner" : "user";
    return NextResponse.json({
      username: session.u,
      displayName: session.u,
      avatarData: null,
      role: fallbackRole,
    });
  }
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });

  let body: { displayName?: string; avatarData?: string | null };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }

  const displayName = (body.displayName ?? "").trim();
  if (displayName && displayName.length < 2) {
    return NextResponse.json({ error: "Nome muito curto." }, { status: 400 });
  }
  if (displayName && displayName.length > 32) {
    return NextResponse.json({ error: "Nome muito longo (máx 32)." }, { status: 400 });
  }

  let avatarData: string | null | undefined = undefined;
  if (body.avatarData !== undefined) {
    if (body.avatarData === null || body.avatarData === "") {
      avatarData = null;
    } else if (typeof body.avatarData === "string" && body.avatarData.startsWith("data:image/")) {
      // limit to ~1.5MB data url
      if (body.avatarData.length > 1_500_000) {
        return NextResponse.json({ error: "Imagem muito grande (máx ~1MB)." }, { status: 400 });
      }
      avatarData = body.avatarData;
    } else {
      return NextResponse.json({ error: "Imagem inválida." }, { status: 400 });
    }
  }

  const { user: adminUser } = getAuthConfig();
  const role = session.u === adminUser ? "owner" : "user";

  try {
    getDb();
    ensureProfile(session.u, role);
    const updated = updateProfile(session.u, {
      display_name: displayName || undefined,
      avatar_data: avatarData,
    });
    const resolvedRole = isAdminUser(session.u) ? (updated?.role || role) : (updated?.role || "user");
    return NextResponse.json({
      ok: true,
      username: session.u,
      displayName: updated?.display_name || session.u,
      avatarData: updated?.avatar_data || null,
      role: resolvedRole,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Erro ao salvar perfil.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
