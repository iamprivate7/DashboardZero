import { NextResponse } from "next/server";
import { createSessionToken, getAuthConfig, SESSION_COOKIE } from "@/lib/auth";
import { findUserByUsername, ensureProfile, updateUserPassword } from "@/lib/db";
import { hashPassword, isPasswordHashed, verifyPassword } from "@/lib/password";

export const runtime = "nodejs";

const hits = new Map<string, { count: number; resetAt: number }>();
function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const cur = hits.get(key);
  if (!cur || now > cur.resetAt) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  cur.count += 1;
  return cur.count <= limit;
}
function getIp(req: Request) {
  const f = req.headers.get("x-forwarded-for");
  return (f?.split(",")[0] || "local").trim();
}

export async function POST(request: Request) {
  const ip = getIp(request);
  if (!rateLimit(`login:${ip}`, 20, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Muitas tentativas. Tente novamente mais tarde." }, { status: 429 });
  }

  let body: { username?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }

  const username = (body.username || "").trim();
  const password = body.password || "";
  const { user: adminUser, password: adminPassword } = getAuthConfig();

  if (!username || !password) {
    return NextResponse.json({ error: "Preencha usuário e senha." }, { status: 400 });
  }

  let ok = false;
  let role: "owner" | "admin" | "user" = "user";

  // Admin/env login (owner). Compare directly; env secret is server-side only.
  if (username === adminUser && password === adminPassword) {
    ok = true;
    role = "owner";
  } else {
    try {
      const dbUser = findUserByUsername(username);
      if (dbUser && verifyPassword(password, dbUser.password)) {
        ok = true;
        // upgrade legacy plaintext password to scrypt hash
        if (!isPasswordHashed(dbUser.password)) {
          updateUserPassword(username, hashPassword(password));
        }
        const profile = ensureProfile(username, "user");
        role = (profile?.role as any) || "user";
      }
    } catch {
      // ignore
    }
  }

  if (!ok) {
    return NextResponse.json({ error: "Usuário ou senha incorretos." }, { status: 401 });
  }

  if (role === "owner") {
    try { ensureProfile(username, "owner"); } catch {}
  }

  const token = await createSessionToken(username);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
