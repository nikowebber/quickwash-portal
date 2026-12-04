"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { after } from "next/server";
import { requireUser } from "@/lib/auth";
import { jobInclude } from "@/lib/jobs";
import { jobText, onStatusChanged } from "@/lib/notify";
import { sendText, textsLive } from "@/lib/sms";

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

type Step = "omw" | "start" | "complete";

async function applyStep(jobId: string, step: Step) {
  const s = await canTouch(jobId);
  const now = new Date();
  const data =
    step === "omw" ? { onMyWayAt: now } :
    step === "start" ? { status: "IN_PROGRESS" as const, startedAt: now } :
    { status: "COMPLETED" as const, completedAt: now };
  const job = await db.job.update({ where: { id: jobId }, data });
  after(() => onStatusChanged(jobId, job.status, s.uid, step));
  revalidatePath("/worker", "layout");
  revalidatePath("/admin", "layout");
  return s;
}

export async function workerStatus(fd: FormData) {
  const step = String(fd.get("step"));
  if (step !== "omw" && step !== "start" && step !== "complete") return;
  await applyStep(String(fd.get("id")), step);
}

/**
 * "On my way" from the crew app. With Twilio set up the text goes straight to the customer;
 * otherwise the button opens the phone's Messages app like before (texted: false).
 */
export async function onMyWay(jobId: string): Promise<{ texted: boolean; error?: string }> {
  const s = await applyStep(jobId, "omw");
  if (!textsLive()) return { texted: false };
  const j = await db.job.findUniqueOrThrow({ where: { id: jobId }, include: jobInclude });
  const r = await sendText({ to: j.customer.phone, body: await jobText(j, "onMyWay"), kind: "onMyWay", customerId: j.customerId, jobId, sentById: s.uid });
  return r.ok ? { texted: true } : { texted: false, error: r.error };
}

export async function addNote(fd: FormData) {
  const jobId = String(fd.get("jobId"));
  const s = await canTouch(jobId);
  const body = String(fd.get("body") ?? "").trim();
  if (body) await db.jobNote.create({ data: { jobId, authorId: s.uid, body } });
  revalidatePath(`/worker/jobs/${jobId}`);
}
