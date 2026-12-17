"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { upload } from "@vercel/blob/client";

type BlobFile = {
  url: string;
  pathname: string;
  size: number;
  uploadedAt: string;
  downloadUrl: string;
};

type Tab = "dashboard" | "gaveta" | "hospedagem";
type Profile = { username: string; displayName: string; avatarData: string | null; role: string };

function formatBytes(bytes: number) {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}
function formatDate(iso: string) {
  try { return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }); } catch { return iso; }
}
function displayNameFromPath(pathname: string) {
  const base = pathname.replace(/^projects\//, "");
  return base.replace(/-[A-Za-z0-9]{20,}(?=\.[^.]+$)/, "");
}
function kindOf(name: string) {
  const m = name.match(/\.([^.]+)$/);
  const ext = m ? m[1].toLowerCase() : "";
  if (ext === "zip") return "zip";
  if (ext === "exe") return "exe";
  return "file";
}
function getGreeting() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return "Bom dia";
  if (h >= 12 && h < 18) return "Boa tarde";
  return "Boa noite";
}

export function DashboardClient({ username, isAdmin }: { username: string; isAdmin: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("dashboard");
  const [files, setFiles] = useState<BlobFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ name: string; pct: number } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);

  const [profile, setProfile] = useState<Profile>({ username, displayName: username, avatarData: null, role: "user" });
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [editName, setEditName] = useState(username);
  const [editAvatar, setEditAvatar] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [greeting, setGreeting] = useState("Olá");

  useEffect(() => { setGreeting(getGreeting()); }, []);

  const loadProfile = useCallback(async () => {
    try {
      const res = await fetch("/api/profile", { cache: "no-store" });
      const data = await res.json();
      if (res.ok) {
        setProfile({
          username: data.username || username,
          displayName: data.displayName || data.username || username,
          avatarData: data.avatarData || null,
          role: data.role || "user",
        });
        setEditName(data.displayName || data.username || username);
        setEditAvatar(data.avatarData || null);
      }
    } catch { /* ignore */ }
  }, [username]);

  useEffect(() => { loadProfile(); }, [loadProfile]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const loadFiles = useCallback(async (opts?: { preserveMessages?: boolean }) => {
    setLoading(true);
    if (!opts?.preserveMessages) setError(null);
    try {
      const res = await fetch("/api/files", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao carregar.");
      setFiles(data.files || []);
      setWarning(data.warning || null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar arquivos.");
    } finally {
      setLoading(false);
    }
  }, []);

  // server gate is source of truth; use profile.role after load to avoid locking admins due to stale client prop
  const effectiveAdmin = isAdmin || profile.role === "admin" || profile.role === "owner";
  useEffect(() => { if (effectiveAdmin) loadFiles(); else setLoading(false); }, [loadFiles, effectiveAdmin]);
  useEffect(() => {
    if (folderRef.current) {
      folderRef.current.setAttribute("webkitdirectory", "");
      folderRef.current.setAttribute("directory", "");
    }
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => displayNameFromPath(f.pathname).toLowerCase().includes(q));
  }, [files, query]);

  const hostFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = files.filter((f) => { const k = kindOf(f.pathname); return k === "exe" || k === "zip"; });
    if (!q) return base;
    return base.filter((f) => displayNameFromPath(f.pathname).toLowerCase().includes(q));
  }, [files, query]);

  const stats = useMemo(() => {
    const totalSize = files.reduce((a, f) => a + f.size, 0);
    const zips = files.filter((f) => kindOf(f.pathname) === "zip").length;
    const exes = files.filter((f) => kindOf(f.pathname) === "exe").length;
    return { count: files.length, totalSize, zips, exes };
  }, [files]);

  async function handleLogout() {
    try {
      await fetch("/api/logout", { method: "POST" });
    } catch {
      // ignore and force navigation
    } finally {
      window.location.href = "/";
    }
  }

  function pickFiles() { inputRef.current?.click(); }
  function pickFolder() { folderRef.current?.click(); }

  async function uploadFiles(fileList: FileList | File[]) {
    if (!effectiveAdmin) { setError("Acesso negado."); return; }
    const items = Array.from(fileList);
    if (items.length === 0) return;
    setError(null); setNotice(null); setUploading(true);
    let ok = 0; let fail = 0;
    for (let i = 0; i < items.length; i++) {
      const file = items[i];
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
      const path = rel && rel.length > 0 ? rel : file.name;
      const safePath = path.replace(/[^a-zA-Z0-9._\-\/ ]/g, "_");
      const pathname = `projects/${safePath}`;
      setUploadProgress({ name: path, pct: Math.round((i / items.length) * 100) });
      try {
        await upload(pathname, file, {
          access: "public",
          handleUploadUrl: "/api/upload",
          onUploadProgress: ({ percentage }) => {
            const overall = Math.round(((i + percentage / 100) / items.length) * 100);
            setUploadProgress({ name: path, pct: overall });
          },
        });
        ok++;
      } catch (e) {
        console.error("upload failed", e);
        fail++;
        if (fail === 1) {
          const msg = e instanceof Error ? e.message : String(e);
          setError(msg || "Falha no upload.");
        }
      }
    }
    setUploading(false); setUploadProgress(null);
    if (ok > 0) setNotice(`${ok} arquivo(s) enviado(s) com sucesso${fail ? `, ${fail} falharam` : ""}.`);
    if (fail > 0 && ok === 0 && !error) setError("Não foi possível enviar os arquivos. Verifique a configuração do Blob na Vercel.");
    await loadFiles({ preserveMessages: true });
  }
  function onInputChange(e: React.ChangeEvent<HTMLInputElement>) { if (e.target.files) uploadFiles(e.target.files); e.target.value = ""; }
  function onDrop(e: React.DragEvent) { e.preventDefault(); setDragOver(false); if (e.dataTransfer.files?.length) uploadFiles(e.dataTransfer.files); }

  async function handleDelete(file: BlobFile) {
    const name = displayNameFromPath(file.pathname);
    if (!confirm(`Excluir "${name}"? Essa ação não pode ser desfeita.`)) return;
    setDeleting(file.url); setError(null);
    try {
      const res = await fetch("/api/files", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: file.url }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao excluir.");
      setFiles((prev) => prev.filter((f) => f.url !== file.url));
      setNotice(`"${name}" foi excluído.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Erro ao excluir."); }
    finally { setDeleting(null); }
  }
  async function copyLink(file: BlobFile) {
    const link = file.downloadUrl || file.url;
    try { await navigator.clipboard.writeText(link); setCopied(file.url); setTimeout(() => setCopied((v) => (v === file.url ? null : v)), 1800); }
    catch { setError("Não foi possível copiar o link."); }
  }

  function onAvatarPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith("image/")) { setProfileMsg("Selecione uma imagem."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const max = 256;
        let { width, height } = img;
        if (width > height) { if (width > max) { height = Math.round(height * (max / width)); width = max; } }
        else { if (height > max) { width = Math.round(width * (max / height)); height = max; } }
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, width, height);
        setEditAvatar(canvas.toDataURL("image/jpeg", 0.85));
        setProfileMsg(null);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(f);
    e.target.value = "";
  }

  async function saveProfile() {
    setSavingProfile(true); setProfileMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: editName, avatarData: editAvatar }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao salvar.");
      setProfile({ username: data.username, displayName: data.displayName, avatarData: data.avatarData, role: data.role });
      setProfileMsg("Perfil salvo!");
      setTimeout(() => setProfileOpen(false), 700);
    } catch (e) {
      setProfileMsg(e instanceof Error ? e.message : "Erro ao salvar perfil.");
    } finally {
      setSavingProfile(false);
    }
  }

  const tabs: { id: Tab; label: string }[] = effectiveAdmin
    ? [
        { id: "dashboard", label: "Dashboard" },
        { id: "gaveta", label: "Gaveta" },
        { id: "hospedagem", label: "Hospedagem" },
      ]
    : [{ id: "dashboard", label: "Dashboard" }];

  const shownName = profile.displayName || profile.username;
  const avatarLetter = (shownName || "U").slice(0, 1).toUpperCase();
  const roleLabel = profile.role === "owner" ? "Owner" : profile.role === "admin" ? "Admin" : "Membro";

  return (
    <div className="app">
      <header className="topbar topbar-with-tabs">
        <div className="topbar-left">
          <img src="/logo-site.png" alt="ZeroMs" className="brand-logo small" />
        </div>

        <nav className="top-tabs" role="tablist" aria-label="Seções">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={`top-tab ${tab === t.id ? "active" : ""}`}
              onClick={() => { setTab(t.id); setQuery(""); setError(null); setNotice(null); }}>
              <span className="top-tab-label">{t.label}</span>
              <span className="top-tab-bar" aria-hidden="true" />
            </button>
          ))}
        </nav>

        <div className="topbar-right">
          {effectiveAdmin && (
            <button className="btn-ghost admin-top-btn" onClick={() => router.push("/admin")} title="Painel Admin">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3 20 6v5c0 5.25-3.4 8.74-8 10-4.6-1.26-8-4.75-8-10V6l8-3Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/><path d="m9 12 2 2 4-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
              <span className="btn-ghost-text">Admin</span>
            </button>
          )}

          <div className="user-menu-wrap" ref={menuRef}>
            <button className="user-pill user-pill-btn" onClick={() => setMenuOpen((v) => !v)} aria-haspopup="menu" aria-expanded={menuOpen}>
              <span className="user-avatar">
                {profile.avatarData ? <img src={profile.avatarData} alt="" /> : avatarLetter}
              </span>
              <span className="user-name">{shownName}</span>
              <svg className={`chevron ${menuOpen ? "open" : ""}`} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
            </button>

            {menuOpen && (
              <div className="user-dropdown" role="menu">
                <div className="user-dropdown-head">
                  <span className="user-dropdown-name">{shownName}</span>
                  <span className="user-dropdown-role">{roleLabel}</span>
                </div>
                <button className="menu-item" role="menuitem" onClick={() => { setMenuOpen(false); setEditName(profile.displayName); setEditAvatar(profile.avatarData); setProfileMsg(null); setProfileOpen(true); }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 21a8 8 0 0 0-16 0" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/><circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.6"/></svg>
                  Perfil
                </button>
                <button className="menu-item danger" role="menuitem" onClick={handleLogout}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/><path d="M16 17l5-5-5-5M21 12H9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  Encerrar sessão
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="main">
        <div className="festive-banner">
          <span className="banner-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 2 3 7l9 5 9-5-9-5Z" fill="currentColor" opacity=".9"/><path d="m3 12 9 5 9-5" stroke="currentColor" strokeWidth="1.5" opacity=".7"/><path d="m3 17 9 5 9-5" stroke="currentColor" strokeWidth="1.5" opacity=".45"/></svg>
          </span>
          <span>Seus projetos protegidos no ZeroMs.</span>
        </div>

        <div key={tab} className="tab-content">
        {tab === "dashboard" && (
          <>
            <section className="welcome-panel">
              <div className="welcome-left">
                <span className="welcome-avatar">
                  {profile.avatarData ? <img src={profile.avatarData} alt="" /> : avatarLetter}
                </span>
                <div>
                  <p className="eyebrow">Dashboard</p>
                  <h1 className="page-title welcome-title">{greeting}, <span className="welcome-name">{shownName}</span></h1>
                  <p className="page-sub">{effectiveAdmin ? "Bem-vindo ao seu espaço no ZeroMs. Aqui você vê o resumo da sua conta." : "Sua conta está conectada."}</p>
                </div>
              </div>
              <div className="welcome-pill">
                <span className="status-dot" aria-hidden="true" />
                {roleLabel}
              </div>
            </section>

            {effectiveAdmin ? (
              <>
                <section className="stats">
                  <div className="stat-card"><span className="stat-label">Total de arquivos</span><span className="stat-value">{stats.count}</span></div>
                  <div className="stat-card"><span className="stat-label">Espaço usado</span><span className="stat-value">{formatBytes(stats.totalSize)}</span></div>
                  <div className="stat-card"><span className="stat-label">Arquivos .zip</span><span className="stat-value">{stats.zips}</span></div>
                  <div className="stat-card"><span className="stat-label">Arquivos .exe</span><span className="stat-value">{stats.exes}</span></div>
                </section>

                <section className="dropzone">
                  <div className="dropzone-top">
                    <div>
                      <h2 className="section-title">Resumo rápido</h2>
                      <p className="section-sub">Acesse suas áreas principais.</p>
                    </div>
                  </div>
                  <div className="quick-actions">
                    <button className="quick-card" onClick={() => setTab("gaveta")}>
                      <span className="quick-card-icon" aria-hidden="true">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7.5Z" stroke="currentColor" strokeWidth="1.6"/><path d="M3 9h18M9 13h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
                      </span>
                      <span className="quick-card-title">Gaveta</span>
                      <span className="quick-card-desc">Guarde e organize seus projetos, pastas e arquivos.</span>
                    </button>
                    <button className="quick-card" onClick={() => setTab("hospedagem")}>
                      <span className="quick-card-icon" aria-hidden="true">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M12 3v10m0 0 4-4m-4 4-4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/><path d="M4 17v2h16v-2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
                      </span>
                      <span className="quick-card-title">Hospedagem</span>
                      <span className="quick-card-desc">Veja links públicos dos seus .zip e .exe para download.</span>
                    </button>
                    <button className="quick-card" onClick={() => { setMenuOpen(false); setEditName(profile.displayName); setEditAvatar(profile.avatarData); setProfileMsg(null); setProfileOpen(true); }}>
                      <span className="quick-card-icon" aria-hidden="true">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M20 21a8 8 0 0 0-16 0" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/><circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.6"/></svg>
                      </span>
                      <span className="quick-card-title">Perfil</span>
                      <span className="quick-card-desc">Altere seu nome de exibição e sua foto.</span>
                    </button>
                  </div>
                </section>
              </>
            ) : (
              <section className="dropzone">
                <div className="empty">
                  <p className="empty-title">Acesso restrito</p>
                  <p className="empty-sub">Sua conta não tem permissão de administrador. Aguarde um admin liberar o acesso.</p>
                </div>
              </section>
            )}
          </>
        )}

        {tab === "gaveta" && (
          <>
            <section className="page-header">
              <div>
                <p className="eyebrow">Seus projetos</p>
                <h1 className="page-title">Gaveta</h1>
                <p className="page-sub">Guarde seus projetos aqui. Envie arquivos .zip, .exe ou pastas inteiras.</p>
              </div>
              <div className="header-actions">
                <button className="btn-secondary" onClick={pickFolder} disabled={uploading}>Enviar pasta</button>
                <button className="btn-primary" onClick={pickFiles} disabled={uploading}>Enviar arquivos</button>
              </div>
              <input ref={inputRef} type="file" multiple accept=".zip,.exe,*/*" onChange={onInputChange} style={{ display: "none" }} />
              <input ref={folderRef} type="file" multiple onChange={onInputChange} style={{ display: "none" }} />
            </section>

            {warning && (
              <div className="banner banner-warn">
                <div><strong>Configuração necessária.</strong> {warning} <span className="banner-hint">Na Vercel, crie um Blob Store e conecte ao projeto (isso define <code>BLOB_READ_WRITE_TOKEN</code>).</span></div>
              </div>
            )}
            {error && <div className="banner banner-error" role="alert">{error}</div>}
            {notice && <div className="banner banner-ok">{notice}</div>}
            {uploading && uploadProgress && (
              <div className="upload-bar-wrap">
                <div className="upload-bar-info"><span>Enviando: <strong>{uploadProgress.name}</strong></span><span>{uploadProgress.pct}%</span></div>
                <div className="upload-bar"><div className="upload-bar-fill" style={{ width: `${uploadProgress.pct}%` }} /></div>
              </div>
            )}

            <section className={`dropzone ${dragOver ? "drag-over" : ""}`} onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={onDrop}>
              <div className="dropzone-top">
                <div><h2 className="section-title">Arquivos guardados</h2><p className="section-sub">Arraste e solte arquivos ou pastas aqui para enviar.</p></div>
                <div className="search-wrap">
                  <svg className="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.6"/><path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
                  <input className="search-input" placeholder="Buscar arquivo..." value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
              </div>

              {loading ? (
                <div className="empty"><span className="spinner big" aria-hidden="true" /><p>Carregando arquivos...</p></div>
              ) : filtered.length === 0 ? (
                <div className="empty">
                  <div className="empty-icon"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" stroke="currentColor" strokeWidth="1.4"/></svg></div>
                  <p className="empty-title">{query ? "Nenhum arquivo encontrado" : "Nenhum projeto ainda"}</p>
                  <p className="empty-sub">{query ? "Tente outro termo de busca." : "Envie seu primeiro .zip, .exe ou pasta para começar."}</p>
                  {!query && <button className="btn-primary" onClick={pickFiles} style={{ marginTop: 8 }}>Enviar arquivos</button>}
                </div>
              ) : (
                <div className="file-list">
                  <div className="file-list-head"><span className="col-name">Nome</span><span className="col-size">Tamanho</span><span className="col-date">Enviado em</span><span className="col-actions">Ações</span></div>
                  {filtered.map((file) => {
                    const name = displayNameFromPath(file.pathname);
                    const kind = kindOf(name);
                    return (
                      <div className="file-row" key={file.url}>
                        <div className="col-name file-name-cell">
                          <span className={`file-badge badge-${kind}`}>{kind === "zip" ? "ZIP" : kind === "exe" ? "EXE" : "FILE"}</span>
                          <span className="file-name" title={name}>{name}</span>
                        </div>
                        <span className="col-size file-meta">{formatBytes(file.size)}</span>
                        <span className="col-date file-meta">{formatDate(file.uploadedAt)}</span>
                        <div className="col-actions file-actions">
                          <a className="btn-icon" href={file.downloadUrl || file.url} target="_blank" rel="noreferrer" title="Baixar">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/><path d="M5 17v2h14v-2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
                          </a>
                          <button className="btn-icon danger" onClick={() => handleDelete(file)} disabled={deleting === file.url} title="Excluir">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {tab === "hospedagem" && (
          <>
            <section className="page-header">
              <div>
                <p className="eyebrow">Hospedagem de arquivos</p>
                <h1 className="page-title">Hospedagem</h1>
                <p className="page-sub">Gerencie os arquivos disponíveis para download/hospedagem. Copie o link público de cada arquivo.</p>
              </div>
              <div className="header-actions">
                <button className="btn-primary" onClick={() => { setTab("gaveta"); setTimeout(pickFiles, 100); }}>Enviar arquivos</button>
              </div>
            </section>

            {error && <div className="banner banner-error" role="alert">{error}</div>}
            {notice && <div className="banner banner-ok">{notice}</div>}

            <section className="dropzone">
              <div className="dropzone-top">
                <div><h2 className="section-title">Arquivos hospedados</h2><p className="section-sub">Seus .zip e .exe ficam disponíveis com link público para download.</p></div>
                <div className="search-wrap">
                  <svg className="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.6"/><path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
                  <input className="search-input" placeholder="Buscar hospedagem..." value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
              </div>

              <div className="host-note">
                <span className="host-note-dot" aria-hidden="true" />
                <p><strong>Disponível para download.</strong> A Vercel hospeda os arquivos com link público, mas não executa binários <code>.exe</code> como processo. Para rodar um .exe 24/7 é preciso um VPS Windows.</p>
              </div>

              {loading ? (
                <div className="empty"><span className="spinner big" aria-hidden="true" /><p>Carregando...</p></div>
              ) : hostFiles.length === 0 ? (
                <div className="empty">
                  <div className="empty-icon"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3v10m0 0 4-4m-4 4-4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/><path d="M5 17v2h14v-2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg></div>
                  <p className="empty-title">Nada hospedado ainda</p>
                  <p className="empty-sub">Envie um .zip ou .exe na Gaveta e ele aparecerá aqui para compartilhar.</p>
                  <button className="btn-primary" onClick={() => setTab("gaveta")} style={{ marginTop: 8 }}>Ir para Gaveta</button>
                </div>
              ) : (
                <div className="host-list">
                  {hostFiles.map((file) => {
                    const name = displayNameFromPath(file.pathname);
                    const kind = kindOf(name);
                    const link = file.downloadUrl || file.url;
                    return (
                      <div className="host-card" key={file.url}>
                        <div className="host-card-top">
                          <div className="host-card-name">
                            <span className={`file-badge badge-${kind}`}>{kind === "zip" ? "ZIP" : "EXE"}</span>
                            <div className="host-name-wrap">
                              <span className="file-name" title={name}>{name}</span>
                              <span className="host-meta">{formatBytes(file.size)} • {formatDate(file.uploadedAt)}</span>
                            </div>
                          </div>
                          <span className="host-status"><span className="host-status-dot" />Online</span>
                        </div>
                        <div className="host-link-row">
                          <input className="host-link-input" value={link} readOnly onFocus={(e) => e.target.select()} />
                          <button className="btn-secondary btn-copy" onClick={() => copyLink(file)}>{copied === file.url ? "Copiado!" : "Copiar link"}</button>
                          <a className="btn-primary btn-open" href={link} target="_blank" rel="noreferrer">Abrir</a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
        </div>
      </main>

      {profileOpen && (
        <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setProfileOpen(false); }}>
          <div className="modal-card" role="dialog" aria-modal="true" aria-label="Perfil">
            <div className="modal-head">
              <div>
                <p className="eyebrow">Sua conta</p>
                <h2 className="section-title">Perfil</h2>
              </div>
              <button className="btn-icon" onClick={() => setProfileOpen(false)} aria-label="Fechar">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
              </button>
            </div>

            <div className="profile-edit">
              <div className="profile-avatar-col">
                <div className="profile-avatar-preview">
                  {editAvatar ? <img src={editAvatar} alt="Avatar" /> : <span>{(editName || username).slice(0,1).toUpperCase()}</span>}
                </div>
                <input ref={avatarInputRef} type="file" accept="image/*" onChange={onAvatarPick} style={{ display: "none" }} />
                <div className="profile-avatar-actions">
                  <button className="btn-secondary btn-small" onClick={() => avatarInputRef.current?.click()} type="button">Trocar foto</button>
                  {editAvatar && <button className="btn-ghost btn-small" onClick={() => setEditAvatar(null)} type="button">Remover</button>}
                </div>
              </div>

              <div className="profile-fields">
                <label className="field">
                  <span className="label">Nome de exibição</span>
                  <div className="input-wrap">
                    <input className="input" value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={32} placeholder="Seu nome" />
                  </div>
                  <span className="field-hint">Esse nome aparece na dashboard (ex: "{greeting}, {editName || "..."}").</span>
                </label>
                <div className="field">
                  <span className="label">Usuário (login)</span>
                  <div className="input-wrap readonly"><input className="input" value={profile.username} readOnly /></div>
                </div>
                <div className="field">
                  <span className="label">Cargo</span>
                  <div className="role-badge">{roleLabel}</div>
                </div>
              </div>
            </div>

            {profileMsg && <p className={`profile-msg ${profileMsg.includes("salvo") ? "ok" : "err"}`}>{profileMsg}</p>}

            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setProfileOpen(false)} type="button">Cancelar</button>
              <button className="btn-primary" onClick={saveProfile} disabled={savingProfile} type="button">{savingProfile ? "Salvando..." : "Salvar perfil"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



