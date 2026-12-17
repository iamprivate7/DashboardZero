import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";

export default async function Home() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const session = await verifySessionToken(token);
  if (session) redirect("/dashboard");

  return (
    <main className="login-page">
      <div className="login-bg-grid" aria-hidden="true" />
      <div className="login-wrap">
        <div className="brand-mark">
          <img src="/logo-site.png" alt="ZeroMs" className="brand-logo" />
        </div>
        <div className="login-card">
          <div className="login-card-header">
            <p className="eyebrow">Acesso seguro</p>
            <h1>Entrar na sua conta</h1>
            <p className="sub">Guarde e organize seus projetos em um só lugar.</p>
          </div>
          <LoginForm />
        </div>
        <p className="login-foot">Seus arquivos, protegidos e sempre à mão.</p>
      </div>
    </main>
  );
}

