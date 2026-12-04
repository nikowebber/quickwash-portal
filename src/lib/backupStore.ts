import "server-only";
import { backupName, buildBackup } from "./backup";

/**
 * Daily backups kept in a private bucket in the portal's own Supabase project (Storage, free tier: 1 GB).
 * A backup without photos is a few hundred KB at most, so 30 of them stay far under the free limit.
 * Needs SUPABASE_SERVICE_ROLE_KEY (Supabase > Project Settings > API keys > secret / service_role).
 * The project URL is worked out from DATABASE_URL (pooler user "postgres.<project-ref>"), or set SUPABASE_URL.
 */
const BUCKET = "backups";
export const KEEP = 30;

function cfg() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  let url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "") ?? "";
  if (!url) {
    const ref = process.env.DATABASE_URL?.match(/\/\/postgres\.([a-z0-9]+)[:@]/)?.[1] ?? process.env.DATABASE_URL?.match(/@db\.([a-z0-9]+)\.supabase\.co/)?.[1];
    if (ref) url = `https://${ref}.supabase.co`;
  }
  return { url, key };
}

export const storeReady = () => { const c = cfg(); return Boolean(c.url && c.key); };

async function sb(path: string, init: RequestInit = {}) {
  const { url, key } = cfg();
  const res = await fetch(`${url}/storage/v1${path}`, { ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, ...init.headers }, cache: "no-store" });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Supabase Storage ${res.status}: ${body.slice(0, 200)}`);
  }
  return res;
}

const json = (body: unknown) => ({ method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });

export type StoredBackup = { pathname: string; uploadedAt: Date; size: number };

export async function listBackups(): Promise<StoredBackup[]> {
  let rows: { name: string; created_at?: string; updated_at?: string; metadata?: { size?: number } }[];
  try {
    rows = await (await sb(`/object/list/${BUCKET}`, json({ prefix: "", limit: 1000, offset: 0, sortBy: { column: "name", order: "desc" } }))).json();
  } catch (e) {
    if (String(e).includes("404") || /not ?found/i.test(String(e))) return []; // bucket not created yet
    throw e;
  }
  return rows
    .filter((r) => r.name.endsWith(".zip"))
    .map((r) => ({ pathname: r.name, uploadedAt: new Date(r.updated_at ?? r.created_at ?? Date.now()), size: r.metadata?.size ?? 0 }))
    .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime());
}

async function ensureBucket() {
  try { await sb(`/bucket/${BUCKET}`); } catch {
    await sb("/bucket", json({ id: BUCKET, name: BUCKET, public: false }));
  }
}

export async function saveBackup() {
  await ensureBucket();
  const { buffer, stats } = await buildBackup();
  const name = backupName();
  await sb(`/object/${BUCKET}/${name}`, { method: "POST", body: new Uint8Array(buffer), headers: { "Content-Type": "application/zip", "x-upsert": "true" } });
  const old = (await listBackups()).slice(KEEP);
  if (old.length) await sb(`/object/${BUCKET}`, { ...json({ prefixes: old.map((b) => b.pathname) }), method: "DELETE" });
  return { pathname: name, bytes: buffer.length, ...stats };
}

export async function readBackup(pathname: string) {
  if (!/^quickwash-backup-[\d-]+\.zip$/.test(pathname)) return null;
  try { return (await sb(`/object/${BUCKET}/${pathname}`)).body; } catch { return null; }
}
