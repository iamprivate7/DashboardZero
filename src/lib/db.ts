import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

export type UserRow = {
  id: number;
  username: string;
  email: string;
  password: string;
  created_at: string;
};

export type ProfileRow = {
  username: string;
  display_name: string;
  avatar_data: string | null;
  role: string;
};

export type UserWithRole = {
  id: number;
  username: string;
  email: string;
  created_at: string;
  role: string;
  display_name: string | null;
};

type SqliteDb = {
  exec: (sql: string) => void;
  prepare: (sql: string) => {
    run: (...args: unknown[]) => { lastInsertRowid: number | bigint };
    get: (...args: unknown[]) => unknown;
    all: (...args: unknown[]) => unknown[];
  };
};

function getDbPath() {
  const custom = process.env.DATABASE_PATH;
  if (custom) return custom;
  if (process.env.VERCEL) return path.join("/tmp", "zeroms.db");
  const dir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, "app.db");
}

let _db: SqliteDb | null = null;

function loadDatabaseSync(): new (path: string) => SqliteDb {
  const req = createRequire(import.meta.url);
  const mod = req("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDb };
  return mod.DatabaseSync;
}

export function getDb(): SqliteDb {
  if (_db) return _db;
  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const DatabaseSync = loadDatabaseSync();
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS profiles (
      username TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      avatar_data TEXT,
      role TEXT NOT NULL DEFAULT 'user'
    );
  `);
  _db = db;
  return db;
}

export function createUser(input: { username: string; email: string; password: string }) {
  const db = getDb();
  const stmt = db.prepare(
    "INSERT INTO users (username, email, password, created_at) VALUES (?, ?, ?, datetime('now'))"
  );
  const info = stmt.run(input.username, input.email, input.password);
  const p = db.prepare("INSERT OR IGNORE INTO profiles (username, display_name, role) VALUES (?, ?, ?)");
  p.run(input.username, input.username, "user");
  return Number(info.lastInsertRowid);
}

export function findUserByUsername(username: string): UserRow | undefined {
  const db = getDb();
  const stmt = db.prepare("SELECT id, username, email, password, created_at FROM users WHERE username = ?");
  const row = stmt.get(username) as UserRow | undefined;
  return row ? { ...row } : undefined;
}

export function findUserByEmail(email: string): UserRow | undefined {
  const db = getDb();
  const stmt = db.prepare("SELECT id, username, email, password, created_at FROM users WHERE email = ?");
  const row = stmt.get(email) as UserRow | undefined;
  return row ? { ...row } : undefined;
}

export function listUsers(): UserRow[] {
  const db = getDb();
  const stmt = db.prepare("SELECT id, username, email, password, created_at FROM users ORDER BY id DESC");
  return (stmt.all() as unknown as UserRow[]).map((r) => ({ ...r }));
}

export function getProfile(username: string): ProfileRow | undefined {
  const db = getDb();
  const stmt = db.prepare("SELECT username, display_name, avatar_data, role FROM profiles WHERE username = ?");
  const row = stmt.get(username) as ProfileRow | undefined;
  return row ? { ...row } : undefined;
}

export function ensureProfile(username: string, role = "user") {
  const db = getDb();
  const existing = getProfile(username);
  if (existing) {
    if (role === "owner" && existing.role !== "owner") {
      db.prepare("UPDATE profiles SET role = ? WHERE username = ?").run(role, username);
      return { ...existing, role };
    }
    return existing;
  }
  db.prepare("INSERT OR IGNORE INTO profiles (username, display_name, role) VALUES (?, ?, ?)").run(username, username, role);
  return getProfile(username)!;
}

export function updateProfile(username: string, data: { display_name?: string; avatar_data?: string | null }) {
  const db = getDb();
  ensureProfile(username);
  if (data.display_name !== undefined) {
    db.prepare("UPDATE profiles SET display_name = ? WHERE username = ?").run(data.display_name, username);
  }
  if (data.avatar_data !== undefined) {
    db.prepare("UPDATE profiles SET avatar_data = ? WHERE username = ?").run(data.avatar_data, username);
  }
  return getProfile(username);
}

export function listUsersWithRoles(): UserWithRole[] {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT u.id, u.username, u.email, u.created_at,
           COALESCE(p.role, 'user') as role,
           p.display_name as display_name
    FROM users u
    LEFT JOIN profiles p ON p.username = u.username
    ORDER BY u.id DESC
  `);
  return (stmt.all() as unknown as UserWithRole[]).map((r) => ({ ...r }));
}

export function setUserRole(username: string, role: "user" | "admin") {
  const db = getDb();
  ensureProfile(username, "user");
  db.prepare("UPDATE profiles SET role = ? WHERE username = ?").run(role, username);
  return getProfile(username);
}

export function updateUserPassword(username: string, hashedPassword: string) {
  const db = getDb();
  db.prepare("UPDATE users SET password = ? WHERE username = ?").run(hashedPassword, username);
}
