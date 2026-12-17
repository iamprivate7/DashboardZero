import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";

export async function POST(request: Request): Promise<NextResponse> {
  const cookieStore = await cookies();
  const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  if (!isAdminUser(session.u)) {
    return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "Blob não configurado no servidor (BLOB_READ_WRITE_TOKEN ausente). Conecte um Blob Store na Vercel." }, { status: 500 });
  }

  const body = (await request.json()) as HandleUploadBody;

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname /*, clientPayload */) => {
        const safeName = pathname.replace(/[^a-zA-Z0-9._\-\/ ]/g, "_");
        if (!safeName.startsWith("projects/")) {
          throw new Error("Caminho de upload inválido.");
        }
        return {
          // No content-type restriction so folders/zips/exes and arbitrary project files are accepted.
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ user: session.u, name: safeName }),
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        console.log("Upload completed", blob.pathname, tokenPayload);
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro no upload.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
