"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

async function canTouch(jobId: string) {
  const s = await requireUser();
  if (s.role === "OWNER") return s;
  const a = await db.jobAssignment.findUnique({ where: { jobId_userId: { jobId, userId: s.uid } } });
  if (!a) throw new Error("Not your job");
  return s;
}

export async function toggleChecklist(fd: FormData) {
  const item = await db.checklistItem.findUniqueOrThrow({ where: { id: String(fd.get("id")) } });
  await canTouch(item.jobId);
  await db.checklistItem.update({ where: { id: item.id }, data: { done: !item.done } });
  revalidatePath(`/worker/jobs/${item.jobId}`);
}

export async function workerStatus(fd: FormData) {
  const jobId = String(fd.get("id"));
  await canTouch(jobId);
  const step = String(fd.get("step"));
  const now = new Date();
  const data =
    step === "omw" ? { onMyWayAt: now } :
    step === "start" ? { status: "IN_PROGRESS" as const, startedAt: now } :
    step === "complete" ? { status: "COMPLETED" as const, completedAt: now } : {};
  await db.job.update({ where: { id: jobId }, data });
  revalidatePath("/worker", "layout");
  revalidatePath("/admin", "layout");
}

export async function addNote(fd: FormData) {
  const jobId = String(fd.get("jobId"));
  const s = await canTouch(jobId);
  const body = String(fd.get("body") ?? "").trim();
  if (body) await db.jobNote.create({ data: { jobId, authorId: s.uid, body } });
  revalidatePath(`/worker/jobs/${jobId}`);
}
