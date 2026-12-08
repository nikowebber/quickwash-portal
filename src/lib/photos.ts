"use server";
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { requireUser } from "./auth";
import { deletePhotos, storePhoto } from "./photoStore";

const MAX_BYTES = 1_500_000; // photos are resized in the browser before upload

async function canUseJob(jobId: string) {
  const s = await requireUser();
  if (s.role !== "OWNER") {
    const a = await db.jobAssignment.findUnique({ where: { jobId_userId: { jobId, userId: s.uid } } });
    if (!a) throw new Error("Not your job");
  }
  return s;
}

function refresh(jobId: string, inspectionId?: string | null) {
  revalidatePath(`/admin/jobs/${jobId}`);
  revalidatePath(`/worker/jobs/${jobId}`);
  if (inspectionId) {
    revalidatePath(`/admin/jobs/${jobId}/inspections/${inspectionId}`);
    revalidatePath(`/worker/jobs/${jobId}/inspections/${inspectionId}`);
  }
}

export async function uploadPhotos(fd: FormData) {
  const jobId = String(fd.get("jobId"));
  const s = await canUseJob(jobId);
  let kind = String(fd.get("kind") ?? "before");
  let inspectionId = String(fd.get("inspectionId") ?? "") || null;
  let markId = String(fd.get("markId") ?? "") || null;
  if (inspectionId) {
    const insp = await db.inspection.findFirst({ where: { id: inspectionId, jobId }, select: { kind: true } });
    if (!insp) inspectionId = markId = null;
    else kind = insp.kind;
  }
  if (markId && !(await db.inspectionMark.findFirst({ where: { id: markId, inspectionId: inspectionId ?? "" } }))) markId = null;
  for (const f of fd.getAll("photo")) {
    if (!(f instanceof File) || !f.type.startsWith("image/") || f.size > MAX_BYTES) continue;
    await storePhoto({ jobId, kind, mime: f.type, bytes: Buffer.from(await f.arrayBuffer()), uploadedBy: s.name, inspectionId, markId });
  }
  refresh(jobId, inspectionId);
}

export async function deletePhoto(fd: FormData) {
  const s = await requireUser();
  const id = String(fd.get("id"));
  const p = await db.jobPhoto.findUniqueOrThrow({ where: { id }, select: { jobId: true, uploadedBy: true, inspectionId: true } });
  if (s.role !== "OWNER" && p.uploadedBy !== s.name) throw new Error("Not allowed");
  await deletePhotos({ id });
  refresh(p.jobId, p.inspectionId);
}
