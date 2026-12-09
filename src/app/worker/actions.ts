"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { after } from "next/server";
import { requireUser } from "@/lib/auth";
import { jobInclude } from "@/lib/jobs";
import { jobText, onStatusChanged } from "@/lib/notify";
import { sendText, textsLive } from "@/lib/sms";
import { checklistBlockMessage, checklistLeft } from "@/lib/checklist";

async function canTouch(jobId: string) {
  const s = await requireUser();
  if (s.role === "OWNER") return s;
  const a = await db.jobAssignment.findUnique({ where: { jobId_userId: { jobId, userId: s.uid } } });
  if (!a) throw new Error("Not your job");
  return s;
}

/** Check or uncheck one equipment checklist item, stamping who and when (crew app and owner's job page). */
export async function setChecklistItem(id: string, done: boolean) {
  const item = await db.checklistItem.findUnique({ where: { id } });
  if (!item) return { error: "That item was removed from the checklist. Pull down to refresh." };
  const s = await canTouch(item.jobId);
  await db.checklistItem.update({
    where: { id },
    data: done ? { done: true, doneAt: new Date(), doneById: s.uid } : { done: false, doneAt: null, doneById: null },
  });
  revalidatePath(`/worker/jobs/${item.jobId}`);
  revalidatePath(`/admin/jobs/${item.jobId}`);
}

type Step = "omw" | "start" | "complete";

async function applyStep(jobId: string, step: Step) {
  const s = await canTouch(jobId);
  if (step === "complete") {
    const j = await db.job.findUniqueOrThrow({ where: { id: jobId }, select: { checklistRequired: true, checklist: { select: { done: true } } } });
    const left = checklistLeft(j.checklist);
    if (j.checklistRequired && left) throw new Error(checklistBlockMessage(left));
  }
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
  const id = String(fd.get("id"));
  let blocked = "";
  try {
    await applyStep(id, step);
  } catch (e) {
    if (!(e instanceof Error && e.message.startsWith("The equipment checklist"))) throw e;
    blocked = e.message;
  }
  if (blocked) redirect(`/worker/jobs/${id}?err=${encodeURIComponent(blocked)}`);
}

/**
 * "On my way" from the crew app. With texting connected the text goes straight to the customer;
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
