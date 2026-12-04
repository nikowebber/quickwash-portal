import "server-only";
import { del, get, list, put } from "@vercel/blob";
import { backupName, buildBackup } from "./backup";

/** Daily backups kept in a private Vercel Blob store (Vercel > Storage > Blob, access Private). */
const PREFIX = "backups/";
export const KEEP = 30;

export const blobReady = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

export async function listBackups() {
  const { blobs } = await list({ prefix: PREFIX, limit: 1000 });
  return blobs.sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime());
}

export async function saveBackup() {
  const { buffer, stats } = await buildBackup();
  const blob = await put(`${PREFIX}${backupName()}`, buffer, { access: "private", contentType: "application/zip", allowOverwrite: true, addRandomSuffix: false });
  const old = (await listBackups()).slice(KEEP);
  if (old.length) await del(old.map((b) => b.url));
  return { pathname: blob.pathname, bytes: buffer.length, ...stats };
}

export async function readBackup(pathname: string) {
  if (!pathname.startsWith(PREFIX) || pathname.includes("..")) return null;
  const r = await get(pathname, { access: "private" });
  return r?.statusCode === 200 ? r : null;
}
