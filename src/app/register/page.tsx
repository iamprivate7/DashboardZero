import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { RegisterForm } from "@/components/RegisterForm";

export default async function RegisterPage() {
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
            <p className="eyebrow">Criar conta</p>
            <h1>Crie sua conta</h1>
            <p className="sub">Registre-se para acessar sua gaveta de projetos.</p>
          </div>
          <RegisterForm />
        </div>
        <p className="login-foot">Crie sua conta para começar.</p>
      </div>
    </main>
  );
}

