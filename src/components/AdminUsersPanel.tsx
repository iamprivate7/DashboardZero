"use client";

import { useState } from "react";

type UserRow = {
  id: number;
  username: string;
  email: string;
  created_at: string;
  role: string;
  display_name: string | null;
};

export function AdminUsersPanel({ initialUsers, ownerUsername }: { initialUsers: UserRow[]; ownerUsername: string }) {
  const [users, setUsers] = useState<UserRow[]>(initialUsers);
  const [saving, setSaving] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function setRole(username: string, role: "user" | "admin") {
    setSaving(username); setMsg(null); setErr(null);
    try {
      const res = await fetch("/api/admin/users/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao atualizar.");
      setUsers((prev) => prev.map((u) => (u.username === username ? { ...u, role } : u)));
      setMsg(`Cargo de ${username} atualizado para ${role === "admin" ? "Admin" : "Membro"}.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro ao atualizar cargo.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <section className="dropzone">
      <div className="dropzone-top">
        <div>
          <h2 className="section-title">Usuários registrados</h2>
          <p className="section-sub">Total: {users.length} • Emails e cargos (senhas ficam criptografadas e não são exibidas).</p>
        </div>
      </div>

      {msg && <div className="banner banner-ok" style={{ marginBottom: 14 }}>{msg}</div>}
      {err && <div className="banner banner-error" style={{ marginBottom: 14 }}>{err}</div>}

      {users.length === 0 ? (
        <div className="empty">
          <p className="empty-title">Nenhum usuário registrado</p>
          <p className="empty-sub">Quando alguém criar conta, vai aparecer aqui.</p>
        </div>
      ) : (
        <div className="file-list">
          <div className="file-list-head admin-head-2">
            <span>ID</span>
            <span>Usuário</span>
            <span>Email</span>
            <span>Criado em</span>
            <span>Cargo</span>
            <span>Ação</span>
          </div>
          {users.map((u) => {
            const isOwner = u.username === ownerUsername || u.role === "owner";
            const roleLabel = isOwner ? "Owner" : u.role === "admin" ? "Admin" : "Membro";
            return (
              <div className="file-row admin-row-2" key={u.id}>
                <span className="file-meta">{u.id}</span>
                <div className="admin-user-cell">
                  <span className="file-name" title={u.username}>{u.username}</span>
                  <span className="host-meta">{u.display_name || u.username}</span>
                </div>
                <span className="file-meta" title={u.email} style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{u.email}</span>
                <span className="file-meta" title={u.created_at} style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{u.created_at}</span>
                <span className={`role-chip role-${isOwner ? "owner" : u.role === "admin" ? "admin" : "user"}`}>{roleLabel}</span>
                <div>
                  {isOwner ? (
                    <span className="file-meta">—</span>
                  ) : u.role === "admin" ? (
                    <button className="btn-secondary btn-small" disabled={saving === u.username} onClick={() => setRole(u.username, "user")}>
                      {saving === u.username ? "..." : "Remover admin"}
                    </button>
                  ) : (
                    <button className="btn-primary btn-small" disabled={saving === u.username} onClick={() => setRole(u.username, "admin")}>
                      {saving === u.username ? "..." : "Tornar admin"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="footnote" style={{ marginTop: 16 }}>
        <strong>Segurança:</strong> senhas são armazenadas com hash forte (scrypt) e nunca são exibidas no painel.
      </p>
    </section>
  );
}



