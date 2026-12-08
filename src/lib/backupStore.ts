import "server-only";
import { backupName, buildBackup } from "./backup";

import { ensureBucket as ensure, json, sb, storeReady } from "./storage";

/**
 * Daily backups kept in a private bucket in the portal's own Supabase project (Storage, free tier: 1 GB).
 * A backup without photos is a few hundred KB at most, so 30 of them stay far under the free limit.
 * Photos are already in Storage (see photoStore.ts), so they aren't copied into the nightly file.
 */
const BUCKET = "backups";
export const KEEP = 30;
export { storeReady };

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

const ensureBucket = () => ensure(BUCKET);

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
