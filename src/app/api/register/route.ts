import { NextResponse } from "next/server";
import { createUser, findUserByEmail, findUserByUsername } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { getAuthConfig } from "@/lib/auth";

export const runtime = "nodejs";

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Simple in-memory rate limit (best-effort per server instance)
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
  if (!rateLimit(`reg:${ip}`, 10, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Muitas tentativas. Tente novamente mais tarde." }, { status: 429 });
  }

  let body: { username?: string; email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }

  const username = (body.username || "").trim();
  const email = (body.email || "").trim().toLowerCase();
  const password = body.password || "";

  if (!username || !email || !password) {
    return NextResponse.json({ error: "Preencha usuário, email e senha." }, { status: 400 });
  }
  if (username.length < 3 || username.length > 24) {
    return NextResponse.json({ error: "Usuário deve ter entre 3 e 24 caracteres." }, { status: 400 });
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(username)) {
    return NextResponse.json({ error: "Usuário só pode conter letras, números, ponto, _ ou -." }, { status: 400 });
  }
  const { user: adminUser } = getAuthConfig();
  const reserved = ["admin", "owner", "root", "system", "administrator", adminUser.toLowerCase()];
  if (reserved.includes(username.toLowerCase())) {
    return NextResponse.json({ error: "Este nome de usuário não está disponível." }, { status: 400 });
  }
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Email inválido." }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: "A senha deve ter pelo menos 8 caracteres." }, { status: 400 });
  }

  try {
    if (findUserByUsername(username)) {
      return NextResponse.json({ error: "Não foi possível criar a conta." }, { status: 409 });
    }
    if (findUserByEmail(email)) {
      return NextResponse.json({ error: "Não foi possível criar a conta." }, { status: 409 });
    }
    const passwordHash = hashPassword(password);
    createUser({ username, email, password: passwordHash });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Erro ao registrar." }, { status: 500 });
  }
}
