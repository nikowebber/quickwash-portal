import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "./db";
import { ensureBucket, json, sb, storeReady } from "./storage";

/**
 * Where job and inspection photos live.
 * With SUPABASE_SERVICE_ROLE_KEY set: the private "photos" bucket in Supabase Storage (free 1 GB, separate
 * from the 500 MB database). Without it, in the database like before. Photos are shrunk in the browser to
 * about 150-250 KB each (PhotoUploader), so 1 GB holds roughly 5,000 of them.
 */
const BUCKET = "photos";
export const FREE_BYTES = 1_000_000_000;

export async function storePhoto(input: { jobId: string; kind: string; mime: string; bytes: Buffer; uploadedBy: string; inspectionId?: string | null; markId?: string | null }) {
  const { bytes, ...rest } = input;
  const base = { ...rest, inspectionId: rest.inspectionId || null, markId: rest.markId || null, size: bytes.length };
  if (!storeReady()) return db.jobPhoto.create({ data: { ...base, data: new Uint8Array(bytes) }, select: { id: true } });
  await ensureBucket(BUCKET);
  const path = `${input.jobId}/${randomUUID()}.jpg`;
  await sb(`/object/${BUCKET}/${path}`, { method: "POST", body: new Uint8Array(bytes), headers: { "Content-Type": input.mime, "x-upsert": "true" } });
  try {
    return await db.jobPhoto.create({ data: { ...base, path }, select: { id: true } });
  } catch (e) {
    await removeStored([path]).catch(() => {});
    throw e;
  }
}

/** The photo's bytes, from Storage or the database. */
export async function photoBytes(p: { path: string | null; data?: Uint8Array | null }): Promise<Buffer | null> {
  if (p.data) return Buffer.from(p.data);
  if (!p.path || !storeReady()) return null;
  try { return Buffer.from(await (await sb(`/object/${BUCKET}/${p.path}`)).arrayBuffer()); } catch { return null; }
}

export async function removeStored(paths: (string | null)[]) {
  const list = paths.filter(Boolean) as string[];
  if (!list.length || !storeReady()) return;
  for (let i = 0; i < list.length; i += 500) {
    await sb(`/object/${BUCKET}`, { ...json({ prefixes: list.slice(i, i + 500) }), method: "DELETE" });
  }
}

/** Deletes photo rows and their files in Storage. */
export async function deletePhotos(where: { id?: string; jobId?: string; inspectionId?: string; markId?: string }) {
  const rows = await db.jobPhoto.findMany({ where, select: { id: true, path: true } });
  if (!rows.length) return;
  await removeStored(rows.map((r) => r.path)).catch((e) => console.error("photo cleanup", e));
  await db.jobPhoto.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
}

/** Moves photos still kept in the database into Storage, a batch at a time (runs with the nightly backup). */
export async function movePhotosToStorage(limit = 100) {
  if (!storeReady()) return { moved: 0, left: await db.jobPhoto.count({ where: { path: null } }) };
  await ensureBucket(BUCKET);
  const rows = await db.jobPhoto.findMany({ where: { path: null, data: { not: null } }, select: { id: true, jobId: true, mime: true, data: true }, take: limit });
  let moved = 0;
  for (const r of rows) {
    const path = `${r.jobId}/${randomUUID()}.jpg`;
    try {
      await sb(`/object/${BUCKET}/${path}`, { method: "POST", body: new Uint8Array(r.data!), headers: { "Content-Type": r.mime, "x-upsert": "true" } });
      await db.jobPhoto.update({ where: { id: r.id }, data: { path, data: null, size: r.data!.length } });
      moved++;
    } catch (e) { console.error("move photo", r.id, e); }
  }
  return { moved, left: await db.jobPhoto.count({ where: { path: null } }) };
}

export async function photoUsage() {
  const [inStorage, inDb] = await Promise.all([
    db.jobPhoto.aggregate({ where: { path: { not: null } }, _sum: { size: true }, _count: true }),
    db.jobPhoto.aggregate({ where: { path: null }, _sum: { size: true }, _count: true }),
  ]);
  return {
    storageReady: storeReady(),
    count: inStorage._count + inDb._count,
    bytes: (inStorage._sum.size ?? 0) + (inDb._sum.size ?? 0),
    inDb: inDb._count,
    inDbBytes: inDb._sum.size ?? 0,
  };
}
