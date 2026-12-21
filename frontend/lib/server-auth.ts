// Server-only helper for SSR pages (uses next/headers, so never import it from a 'use client' file).
import { cookies } from 'next/headers';

function decodeSub(token: string): string | null {
  try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub ?? null; } catch { return null; }
}
const read = (v?: string) => { if (!v) return ''; try { return decodeURIComponent(v); } catch { return v; } };

/** Identity of the visitor on the server: the same token / user id that `setSession()` stored in cookies. */
export function getServerAuth(): { userId: string; headers: Record<string, string> } {
  const jar = cookies();
  const token = read(jar.get('token')?.value);
  if (token) return { userId: decodeSub(token) ?? 'unknown', headers: { Authorization: `Bearer ${token}` } };
  const userId = process.env.NEXT_PUBLIC_ENABLE_DEV_LOGIN === 'true' ? read(jar.get('userId')?.value) || 'local-demo-user' : ''; // same default as lib/api.ts
  return { userId, headers: userId ? { 'x-user-id': userId } : {} }; // x-user-id is only honoured when DEV_BYPASS_AUTH=true
}
