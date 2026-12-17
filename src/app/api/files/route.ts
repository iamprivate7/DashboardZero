import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { list, del } from "@vercel/blob";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";

export async function GET() {
  const cookieStore = await cookies();
  const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({
      files: [],
      warning: "BLOB_READ_WRITE_TOKEN não configurado. Configure no Vercel para habilitar uploads.",
    });
  }

  try {
    const [p1, p2] = await Promise.all([
      list({ prefix: "projects/", limit: 1000 }),
      list({ prefix: "zeroms/", limit: 1000 }),
    ]);
    const blobs = [...p1.blobs, ...p2.blobs];
    const files = blobs
      .map((b) => ({
        url: b.url,
        pathname: b.pathname,
        size: b.size,
        uploadedAt: b.uploadedAt,
        downloadUrl: b.downloadUrl,
      }))
      .sort((a, b) => +new Date(b.uploadedAt) - +new Date(a.uploadedAt));
    // dedupe by url
    const seen = new Set<string>();
    const unique = files.filter((f) => { if (seen.has(f.url)) return false; seen.add(f.url); return true; });
    return NextResponse.json({ files: unique });

  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao listar arquivos.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const cookieStore = await cookies();
  const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  let body: { url?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }

  if (!body.url) {
    return NextResponse.json({ error: "URL obrigatória." }, { status: 400 });
  }

  try {
    await del(body.url);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao excluir.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
