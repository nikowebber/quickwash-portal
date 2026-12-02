"use server";
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { requireUser } from "./auth";

const MAX_BYTES = 1_500_000; // photos are resized in the browser before upload

export async function uploadPhotos(fd: FormData) {
  const s = await requireUser();
  const jobId = String(fd.get("jobId"));
  if (s.role !== "OWNER") {
    const a = await db.jobAssignment.findUnique({ where: { jobId_userId: { jobId, userId: s.uid } } });
    if (!a) throw new Error("Not your job");
  }
  const kind = String(fd.get("kind") ?? "before");
  for (const f of fd.getAll("photo")) {
    if (!(f instanceof File) || !f.type.startsWith("image/") || f.size > MAX_BYTES) continue;
    await db.jobPhoto.create({ data: { jobId, kind, mime: f.type, data: Buffer.from(await f.arrayBuffer()), uploadedBy: s.name } });
  }
  revalidatePath(`/admin/jobs/${jobId}`);
  revalidatePath(`/worker/jobs/${jobId}`);
}

export async function deletePhoto(fd: FormData) {
  const s = await requireUser();
  const p = await db.jobPhoto.findUniqueOrThrow({ where: { id: String(fd.get("id")) }, select: { jobId: true, uploadedBy: true } });
  if (s.role !== "OWNER" && p.uploadedBy !== s.name) throw new Error("Not allowed");
  await db.jobPhoto.delete({ where: { id: String(fd.get("id")) } });
  revalidatePath(`/admin/jobs/${p.jobId}`);
  revalidatePath(`/worker/jobs/${p.jobId}`);
}
