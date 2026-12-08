"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "./db";
import { requireUser } from "./auth";
import { deletePhotos } from "./photoStore";
import { DAMAGE_TYPES } from "./inspectionTypes";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** The signed-in user, if they may work on this job (owner, or crew assigned to it). */
async function forJob(jobId: string) {
  const s = await requireUser();
  if (s.role !== "OWNER" && !(await db.jobAssignment.findUnique({ where: { jobId_userId: { jobId, userId: s.uid } } }))) throw new Error("Not your job");
  return s;
}

async function forInspection(id: string) {
  const insp = await db.inspection.findUniqueOrThrow({ where: { id }, select: { id: true, jobId: true, createdBy: true } });
  const s = await forJob(insp.jobId);
  return { s, insp };
}

const home = (role: string, jobId: string) => (role === "OWNER" ? `/admin/jobs/${jobId}` : `/worker/jobs/${jobId}`);

function refresh(jobId: string, id?: string) {
  revalidatePath(`/admin/jobs/${jobId}`);
  revalidatePath(`/worker/jobs/${jobId}`);
  if (id) {
    revalidatePath(`/admin/jobs/${jobId}/inspections/${id}`);
    revalidatePath(`/worker/jobs/${jobId}/inspections/${id}`);
  }
}

export async function startInspection(fd: FormData) {
  const jobId = str(fd, "jobId");
  const s = await forJob(jobId);
  const kind = str(fd, "kind") === "after" ? "after" : "before";
  let vehicleId = str(fd, "vehicleId") || null;
  if (!vehicleId) {
    const li = await db.lineItem.findFirst({ where: { jobId, vehicleId: { not: null } }, orderBy: { sort: "asc" }, select: { vehicleId: true } });
    vehicleId = li?.vehicleId ?? null;
  }
  const insp = await db.inspection.create({ data: { jobId, kind, vehicleId, createdBy: s.name } });
  refresh(jobId);
  redirect(`${home(s.role, jobId)}/inspections/${insp.id}`);
}

export async function saveInspectionDetails(fd: FormData) {
  const { insp } = await forInspection(str(fd, "id"));
  const vehicleId = fd.has("vehicleId") ? str(fd, "vehicleId") || null : undefined;
  await db.inspection.update({ where: { id: insp.id }, data: { notes: str(fd, "notes") || null, ...(vehicleId !== undefined ? { vehicleId } : {}) } });
  refresh(insp.jobId, insp.id);
}

export async function addMark(input: { inspectionId: string; x: number; y: number; type: string; note: string }) {
  const { s, insp } = await forInspection(input.inspectionId);
  const type = DAMAGE_TYPES.some((d) => d.key === input.type) ? input.type : "other";
  const clamp = (n: number) => Math.max(0, Math.min(100, Number(n) || 0));
  const m = await db.inspectionMark.create({ data: { inspectionId: insp.id, x: clamp(input.x), y: clamp(input.y), type, note: input.note.trim() || null, createdBy: s.name } });
  refresh(insp.jobId, insp.id);
  return m.id;
}

export async function deleteMark(fd: FormData) {
  const m = await db.inspectionMark.findUniqueOrThrow({ where: { id: str(fd, "id") }, select: { id: true, inspectionId: true } });
  const { insp } = await forInspection(m.inspectionId);
  await deletePhotos({ markId: m.id });
  await db.inspectionMark.delete({ where: { id: m.id } });
  refresh(insp.jobId, insp.id);
}

export async function signInspection(input: { id: string; name: string; dataUrl: string }) {
  const { insp } = await forInspection(input.id);
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(input.dataUrl) || input.dataUrl.length > 200_000) throw new Error("Bad signature");
  await db.inspection.update({ where: { id: insp.id }, data: { signature: input.dataUrl, signedName: input.name.trim() || null, signedAt: new Date() } });
  refresh(insp.jobId, insp.id);
}

export async function clearSignature(fd: FormData) {
  const { insp } = await forInspection(str(fd, "id"));
  await db.inspection.update({ where: { id: insp.id }, data: { signature: null, signedName: null, signedAt: null } });
  refresh(insp.jobId, insp.id);
}

export async function setInspectionDone(fd: FormData) {
  const { s, insp } = await forInspection(str(fd, "id"));
  const done = str(fd, "done") === "1";
  await db.inspection.update({ where: { id: insp.id }, data: done ? { completedAt: new Date(), completedBy: s.name } : { completedAt: null, completedBy: null } });
  refresh(insp.jobId, insp.id);
  if (done) redirect(home(s.role, insp.jobId) + (s.role === "OWNER" ? "?tab=inspections" : ""));
}

export async function deleteInspection(fd: FormData) {
  const { s, insp } = await forInspection(str(fd, "id"));
  if (s.role !== "OWNER" && insp.createdBy !== s.name) throw new Error("Only the owner or the person who started it can delete it");
  await deletePhotos({ inspectionId: insp.id });
  await db.inspection.delete({ where: { id: insp.id } });
  refresh(insp.jobId);
  redirect(home(s.role, insp.jobId) + (s.role === "OWNER" ? "?tab=inspections" : ""));
}
