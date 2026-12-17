"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Falha ao entrar.");
        return;
      }
      setSuccess(true);
      setTimeout(() => {
        router.push("/dashboard");
        router.refresh();
      }, 900);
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
          <input
            className="input"
            type="text"
            name="username"
            autoComplete="username"
            placeholder="Seu usuário"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            disabled={loading || success}
          />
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
          <input
            className="input"
            type="password"
            name="password"
            autoComplete="current-password"
            placeholder="Sua senha"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={loading || success}
          />
        </div>
      </label>

      {error && <p className="error-msg" role="alert">{error}</p>}

      <button className={`btn-primary ${success ? "btn-success" : ""}`} type="submit" disabled={loading || success}>
        {success ? (
          <span className="btn-loading">
            <span className="success-check" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="m5 12 4.5 4.5L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </span>
            Entrando...
          </span>
        ) : loading ? (
          <span className="btn-loading">
            <span className="spinner" aria-hidden="true" />
            Verificando...
          </span>
        ) : (
          "Entrar"
        )}
      </button>

      {success && <p className="success-msg">Login confirmado! Redirecionando...</p>}

      <p className="form-link-row">Não tem conta? <Link href="/register">Criar conta</Link></p>
    </form>
  );
}
