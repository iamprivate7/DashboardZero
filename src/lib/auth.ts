export const SESSION_COOKIE = "ph_session";

export function getAuthConfig() {
  const user = process.env.APP_USER || "admin";
  const password = process.env.APP_PASSWORD || "admin123";
  const secret = process.env.SESSION_SECRET || "dev-secret-change-me";
  return { user, password, secret };
}

function toHex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmac(message: string, secret: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return toHex(sig);
}

export async function createSessionToken(username: string) {
  const { secret } = getAuthConfig();
  const payload = JSON.stringify({ u: username, iat: Date.now() });
  const b64 = btoa(unescape(encodeURIComponent(payload)));
  const sig = await hmac(b64, secret);
  return `${b64}.${sig}`;
}

export async function verifySessionToken(token: string | undefined | null) {
  if (!token) return null;
  const { secret } = getAuthConfig();
  const [b64, sig] = token.split(".");
  if (!b64 || !sig) return null;
  const expected = await hmac(b64, secret);
  if (sig.length !== expected.length) return null;
  let ok = true;
  for (let i = 0; i < sig.length; i++) {
    if (sig.charCodeAt(i) !== expected.charCodeAt(i)) ok = false;
  }
  if (!ok) return null;
  try {
    const payload = JSON.parse(decodeURIComponent(escape(atob(b64))));
    if (!payload?.u) return null;
    // 7 day expiry
    if (Date.now() - payload.iat > 7 * 24 * 60 * 60 * 1000) return null;
    return payload as { u: string; iat: number };
  } catch {
    return null;
  }
}
