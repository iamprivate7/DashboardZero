import { getDb, ensureProfile, getProfile } from "@/lib/db";
import { getAuthConfig } from "@/lib/auth";

export function isAdminUser(username: string) {
  const { user } = getAuthConfig();
  if (username === user || username === "admin") return true;
  try {
    const p = getProfile(username);
    return p?.role === "admin" || p?.role === "owner";
  } catch {
    return false;
  }
}

export function ensureOwnerProfile(username: string) {
  const { user } = getAuthConfig();
  const role = username === user ? "owner" : "user";
  try {
    return ensureProfile(username, role);
  } catch {
    return null;
  }
}
