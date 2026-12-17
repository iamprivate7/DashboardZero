import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySessionToken, getAuthConfig } from "@/lib/auth";
import { listUsersWithRoles, ensureProfile } from "@/lib/db";
import { isAdminUser } from "@/lib/admin";
import { AdminUsersPanel } from "@/components/AdminUsersPanel";

export const runtime = "nodejs";

export default async function AdminPage() {
  const cookieStore = await cookies();
  const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) redirect("/");
  if (!isAdminUser(session.u)) redirect("/dashboard");

  const { user: owner } = getAuthConfig();
  let users: { id: number; username: string; email: string; created_at: string; role: string; display_name: string | null }[] = [];
  let error: string | null = null;
  try {
    ensureProfile(owner, "owner");
    ensureProfile(session.u, session.u === owner ? "owner" : "user");
    users = listUsersWithRoles().map((u) => ({
      id: u.id,
      username: u.username,
      email: u.email,
      created_at: u.created_at,
      role: u.role,
      display_name: u.display_name,
    }));
  } catch {
    error = "Erro ao carregar dados.";
  }

  const total = users.length;
  const admins = users.filter((u) => u.role === "admin" || u.role === "owner" || u.username === owner).length;
  const members = Math.max(0, total - admins);

  return (
    <main className="main" style={{ paddingTop: 28 }}>
      <div className="page-header">
        <div>
          <p className="eyebrow">Painel administrativo</p>
          <h1 className="page-title">Dashboard Admin</h1>
          <p className="page-sub">Gerencie usuários registrados, veja emails e defina quem é admin.</p>
        </div>
        <a className="btn-secondary" href="/dashboard">Voltar ao dashboard</a>
      </div>

      <section className="stats">
        <div className="stat-card"><span className="stat-label">Usuários registrados</span><span className="stat-value">{total}</span></div>
        <div className="stat-card"><span className="stat-label">Admins / Owner</span><span className="stat-value">{admins}</span></div>
        <div className="stat-card"><span className="stat-label">Membros</span><span className="stat-value">{members}</span></div>
        <div className="stat-card"><span className="stat-label">Sessão</span><span className="stat-value" style={{ fontSize: "1.1rem" }}>{session.u}</span></div>
      </section>

      {error && <div className="banner banner-error">{error}</div>}

      <AdminUsersPanel initialUsers={users} ownerUsername={owner} />
    </main>
  );
}
