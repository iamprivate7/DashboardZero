"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export function RegisterForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Falha ao registrar.");
        return;
      }
      setSuccess(true);
      setTimeout(() => {
        router.push("/");
      }, 1200);
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className={`form ${success ? "form-success" : ""}`} onSubmit={onSubmit}>
      <label className="field">
        <span className="label">Usuário</span>
        <div className="input-wrap">
          <span className="input-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path d="M20 21a8 8 0 0 0-16 0" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
              <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.6"/>
            </svg>
          </span>
          <input className="input" type="text" placeholder="Seu usuário" value={username} onChange={(e) => setUsername(e.target.value)} required disabled={loading || success} />
        </div>
      </label>

      <label className="field">
        <span className="label">Email</span>
        <div className="input-wrap">
          <span className="input-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path d="M4 6h16v12H4z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/>
              <path d="m4 7 8 6 8-6" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </span>
          <input className="input" type="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={loading || success} />
        </div>
      </label>

      <label className="field">
        <span className="label">Senha</span>
        <div className="input-wrap">
          <span className="input-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <rect x="4" y="10" width="16" height="11" rx="2.5" stroke="currentColor" strokeWidth="1.6"/>
              <path d="M8 10V7a4 4 0 1 1 8 0v3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
            </svg>
          </span>
          <input className="input" type="password" placeholder="Crie uma senha" value={password} onChange={(e) => setPassword(e.target.value)} required disabled={loading || success} />
        </div>
      </label>

      {error && <p className="error-msg" role="alert">{error}</p>}

      <button className={`btn-primary ${success ? "btn-success" : ""}`} type="submit" disabled={loading || success}>
        {success ? "Conta criada!" : loading ? <span className="btn-loading"><span className="spinner" aria-hidden="true" />Criando conta...</span> : "Criar conta"}
      </button>

      {success && <p className="success-msg">Registro concluído! Redirecionando para o login...</p>}

      <p className="form-link-row">Já tem conta? <Link href="/">Entrar</Link></p>
    </form>
  );
}
