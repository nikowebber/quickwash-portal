"use server";
import { getSettings } from "@/lib/settings";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { JobStatus, VehicleSize } from "@prisma/client";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { fromLocal, localDay, toCents } from "@/lib/format";
import { randomBytes } from "node:crypto";
import { emailLive } from "@/lib/email";
import { sendAccessLink } from "@/lib/loginLinks";
import { onBookingApproved, onBookingDeclined, onJobCreated, onScheduleChanged, onStatusChanged } from "@/lib/notify";
import { applyDefaultRates } from "@/lib/payouts";
import { jobTotals } from "@/lib/jobs";
import { deletePhotos } from "@/lib/photoStore";
import { checklistLeft, checklistRows, parseChecklist, postedChecklist } from "@/lib/checklist";

const str = (fd: FormData, k: string) => {
  const v = String(fd.get(k) ?? "").trim();
  return v || null;
};

function parseWhen(fd: FormData) {
  const date = str(fd, "date");
  const time = str(fd, "time");
  if (!date || !time) return null;
  const [h, m] = time.split(":").map(Number);
  return fromLocal(date, h * 60 + m);
}

/** The equipment checklist for a new job: what the New job form sent, or the default from Preferences. */
async function newJobChecklist(fd: FormData) {
  const st = await getSettings();
  const lines = postedChecklist(fd.get("checklist")) ?? parseChecklist(st.defaultChecklist);
  const required = fd.has("_checklist") ? fd.get("checklistRequired") === "on" : st.checklistRequired;
  return { checklistRequired: required && lines.length > 0, checklist: { create: checklistRows(lines) } };
}

/* ---------- customers ---------- */

export async function saveCustomer(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  const data = {
    name: str(fd, "name") ?? "Unnamed", email: str(fd, "email"), phone: str(fd, "phone"),
    address: str(fd, "address"), city: str(fd, "city"), notes: str(fd, "notes"), source: str(fd, "source"),
  };
  const c = id ? await db.customer.update({ where: { id }, data }) : await db.customer.create({ data });
  revalidatePath("/admin/customers");
  redirect(`/admin/customers/${c.id}`);
}

/** Customer Info / Notes cards on the customer page (no redirect, the card just closes). */
export async function saveCustomerInfo(fd: FormData) {
  await requireOwner();
  const id = String(fd.get("id"));
  if (fd.get("notesOnly")) {
    await db.customer.update({ where: { id }, data: { notes: str(fd, "notes") } });
  } else {
    const before = await db.customer.findUniqueOrThrow({ where: { id }, select: { smsConsent: true } });
    const consent = fd.get("smsConsent") === "on";
    await db.customer.update({
      where: { id },
      data: {
        ...(consent !== before.smsConsent ? { smsConsent: consent, smsConsentAt: new Date(), smsConsentSource: consent ? "staff" : "staff turned off" } : {}),
        name: str(fd, "name") ?? "Unnamed", email: str(fd, "email"), phone: str(fd, "phone"), address: str(fd, "address"),
        source: str(fd, "source"), kind: fd.get("kind") === "business" ? "business" : "person", company: str(fd, "company"),
        creditBalance: toCents(fd.get("creditBalance")),
        taxExempt: fd.get("taxExempt") === "on", remindersOn: fd.get("remindersOn") === "on",
        offersOn: fd.get("offersOn") === "on", reviewsOn: fd.get("reviewsOn") === "on",
      },
    });
  }
  revalidatePath("/admin/customers", "layout");
}

export async function setCustomerStage(fd: FormData) {
  await requireOwner();
  const stage = String(fd.get("stage"));
  if (!["LEAD", "NEW", "CONTACTED", "EXISTING"].includes(stage)) return;
  await db.customer.update({ where: { id: String(fd.get("id")) }, data: { stage } });
  revalidatePath("/admin/customers", "layout");
}

export async function deleteCustomer(fd: FormData) {
  await requireOwner();
  const id = String(fd.get("id"));
  if ((await db.job.count({ where: { customerId: id } })) > 0) return;
  await db.customer.delete({ where: { id } });
  revalidatePath("/admin/customers");
  redirect("/admin/customers");
}

export async function saveVehicle(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  const customerId = String(fd.get("customerId"));
  const data = {
    year: str(fd, "year"), make: str(fd, "make") ?? "", model: str(fd, "model") ?? "",
    color: str(fd, "color"), size: (str(fd, "size") ?? "STANDARD") as VehicleSize, notes: str(fd, "notes"),
  };
  if (id) await db.vehicle.update({ where: { id }, data });
  else await db.vehicle.create({ data: { ...data, customerId } });
  revalidatePath(`/admin/customers/${customerId}`);
}

export async function deleteVehicle(fd: FormData) {
  await requireOwner();
  const v = await db.vehicle.delete({ where: { id: String(fd.get("id")) } });
  revalidatePath(`/admin/customers/${v.customerId}`);
}

/* ---------- jobs ---------- */

export async function createJob(fd: FormData) {
  const me = await requireOwner();
  let customerId = str(fd, "customerId");
  if (!customerId) {
    const c = await db.customer.create({
      data: {
        name: str(fd, "newName") ?? "New customer", phone: str(fd, "newPhone"), email: str(fd, "newEmail"), address: str(fd, "newAddress"),
      },
    });
    customerId = c.id;
  }
  let vehicleId = str(fd, "vehicleId");
  if (!vehicleId && str(fd, "vMake")) {
    const v = await db.vehicle.create({
      data: { customerId, year: str(fd, "vYear"), make: str(fd, "vMake")!, model: str(fd, "vModel") ?? "", color: str(fd, "vColor"), size: (str(fd, "vSize") ?? "STANDARD") as VehicleSize },
    });
    vehicleId = v.id;
  }
  const vehicle = vehicleId ? await db.vehicle.findUnique({ where: { id: vehicleId } }) : null;
  const large = vehicle?.size === "LARGE";
  // Line items as picked on the form (default prices, changed per job when needed); older forms send serviceId only.
  type PostedItem = { serviceId?: string; name?: string; price?: number };
  let posted: PostedItem[] = [];
  try { posted = JSON.parse(String(fd.get("items") ?? "[]")); } catch { posted = []; }
  if (!posted.length) posted = fd.getAll("serviceId").map((id) => ({ serviceId: String(id) }));
  const catalog = await db.service.findMany({ where: { id: { in: posted.map((p) => p.serviceId).filter((x): x is string => Boolean(x)) } } });
  const services = catalog;
  const lineItems = posted.map((p, i) => {
    const s = catalog.find((x) => x.id === p.serviceId);
    const price = typeof p.price === "number" && p.price >= 0 ? Math.round(p.price) : s ? (large && s.priceLarge != null ? s.priceLarge : s.priceStandard) : 0;
    return {
      serviceId: s?.id ?? null, vehicleId, sort: i, unitPrice: price,
      name: s ? (s.isPackage ? `${s.name} (${large ? "Large SUV" : "Sedan/SUV"})` : s.name) : (p.name?.trim() || "Custom item"),
    };
  }).filter((li) => li.serviceId || li.name !== "Custom item" || li.unitPrice > 0);
  type PostedAdj = { type?: string; compById?: string; name?: string; value?: string; mode?: string; note?: string };
  let postedAdj: PostedAdj[] = [];
  try { postedAdj = JSON.parse(String(fd.get("adjustments") ?? "[]")); } catch { postedAdj = []; }
  const people = await db.user.findMany({ where: { id: { in: postedAdj.map((a) => a.compById ?? "") } }, select: { id: true, name: true } });
  const adjustments = postedAdj.map((a) => {
    const value = Math.round((parseFloat(String(a.value ?? "").replace(/[$,%]/g, "")) || 0) * 100);
    const who = a.type === "comp" ? people.find((p) => p.id === a.compById) : undefined;
    return {
      name: who ? `COMP - ${who.name.split(" ")[0]}` : a.name?.trim() || (a.type === "fee" ? "Fee" : "Discount"),
      kind: a.type === "fee" ? "fee" : "discount", mode: a.mode === "percent" ? "percent" : "fixed", value,
      note: a.note?.trim() || null, compById: who?.id ?? null,
    };
  }).filter((a) => a.value > 0);
  const customer = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
  const scheduledAt = parseWhen(fd);
  const assignees = fd.getAll("assignee").map(String);

  const st = await getSettings();
  const job = await db.job.create({
    data: {
      taxRate: st.defaultTaxRate,
      businessRate: st.businessCut,
      customerId,
      status: scheduledAt ? "SCHEDULED" : "QUOTE",
      scheduledAt,
      durationMins: Math.min(24 * 60, Number(fd.get("durationMins")) || 0) || Math.max(60, services.reduce((s, x) => s + x.durationMins, 0)),
      address: str(fd, "address") ?? customer.address,
      customerNotes: str(fd, "customerNotes"),
      internalNotes: str(fd, "internalNotes"),
      lineItems: { create: lineItems },
      adjustments: { create: adjustments },
      assignments: { create: assignees.map((userId) => ({ userId })) },
      ...(await newJobChecklist(fd)),
    },
  });
  await applyDefaultRates(job.id);
  after(() => onJobCreated(job.id, me.uid));
  revalidatePath("/admin", "layout");
  redirect(`/admin/jobs/${job.id}`);
}

export async function updateJobSchedule(fd: FormData) {
  const me = await requireOwner();
  const id = String(fd.get("id"));
  const allDay = fd.get("allDay") === "on";
  const date = str(fd, "date");
  const scheduledAt = allDay && date ? fromLocal(date, 8 * 60) : parseWhen(fd);
  const job = await db.job.findUniqueOrThrow({ where: { id }, include: { assignments: true } });
  const before = { scheduledAt: job.scheduledAt, crew: job.assignments.map((a) => a.userId) };
  const completed = str(fd, "completedAt");
  await db.job.update({
    where: { id },
    data: {
      scheduledAt,
      allDay,
      mobile: fd.has("mobile") ? fd.get("mobile") === "on" : undefined,
      durationMins: Number(fd.get("durationMins")) || job.durationMins,
      address: str(fd, "address"),
      status: job.status === "QUOTE" && scheduledAt ? "SCHEDULED" : job.status,
      // A new time needs a new confirmation from the customer.
      ...((job.scheduledAt?.getTime() ?? null) !== (scheduledAt?.getTime() ?? null) ? { confirmedAt: null } : {}),
      ...(completed ? { completedAt: fromLocal(completed.slice(0, 10), Number(completed.slice(11, 13)) * 60 + Number(completed.slice(14, 16))) } : {}),
    },
  });
  // Crew is picked on the Crew & payouts card now; older forms that still send assignees keep working.
  if (fd.has("crew")) await setJobCrew(id, fd, before.crew);
  after(() => onScheduleChanged(id, before, me.uid));
  revalidatePath("/admin", "layout");
}

/** Line Items card in edit mode: name, qty, price, vehicle and remove for every item, plus the job's tax rate. */
export async function saveLineItems(fd: FormData) {
  await requireOwner();
  const ids = fd.getAll("li").map(String);
  let jobId = "";
  for (const id of ids) {
    if (fd.get(`remove_${id}`) === "on") { jobId = (await db.lineItem.delete({ where: { id } })).jobId; continue; }
    const li = await db.lineItem.update({
      where: { id },
      data: {
        name: str(fd, `name_${id}`) ?? "Item",
        qty: Math.max(1, Number(fd.get(`qty_${id}`)) || 1),
        unitPrice: toCents(fd.get(`price_${id}`)),
        vehicleId: str(fd, `vehicle_${id}`),
      },
    });
    jobId = li.jobId;
  }
  const target = str(fd, "jobId") ?? jobId;
  if (target) {
    await db.job.update({
      where: { id: target },
      data: {
        taxRate: Math.max(0, Number(fd.get("taxRate")) || 0),
        ...(fd.has("discount") ? { discount: toCents(fd.get("discount")) } : {}),
      },
    });
  }
  revalidatePath("/admin", "layout");
}

export async function addAdjustment(fd: FormData) {
  await requireOwner();
  const jobId = String(fd.get("jobId"));
  const type = str(fd, "type") ?? (str(fd, "coupon") ? "coupon" : str(fd, "presetId") ? "preset" : String(fd.get("kind") ?? "discount"));
  const note = str(fd, "note");
  const fail = (m: string) => redirect(`/admin/jobs/${jobId}?adjerr=${encodeURIComponent(m)}`);
  if (type === "coupon") {
    const code = str(fd, "coupon")?.toUpperCase() ?? "";
    const cp = code ? await db.coupon.findUnique({ where: { code } }) : null;
    if (!cp || !cp.active || (cp.expiresAt && cp.expiresAt < new Date()) || (cp.maxUses != null && cp.uses >= cp.maxUses)) fail(`Coupon ${code} isn't valid or has expired.`);
    await db.$transaction([
      db.jobAdjustment.create({ data: { jobId, name: `Coupon ${cp!.code}`, kind: "discount", mode: cp!.mode, value: cp!.value, couponId: cp!.id } }),
      db.coupon.update({ where: { id: cp!.id }, data: { uses: { increment: 1 } } }),
    ]);
  } else if (type === "preset") {
    const p = await db.feeDiscount.findUniqueOrThrow({ where: { id: String(fd.get("presetId")) } });
    await db.jobAdjustment.create({ data: { jobId, name: p.name, kind: p.kind, mode: p.mode, value: p.value, note } });
  } else {
    const mode = fd.get("mode") === "percent" ? "percent" : "fixed";
    const raw = parseFloat(String(fd.get("value") ?? "").replace(/[$,%]/g, ""));
    if (!(raw > 0)) fail("Enter an amount for the adjustment.");
    let name = str(fd, "name") ?? (type === "fee" ? "Fee" : "Discount");
    let compById: string | null = null;
    if (type === "comp") {
      const who = await db.user.findUnique({ where: { id: String(fd.get("compById") ?? "") } });
      if (!who) fail("Pick who is comping it.");
      compById = who!.id;
      name = `COMP - ${who!.name.split(" ")[0]}`;
    }
    await db.jobAdjustment.create({ data: { jobId, name, kind: type === "fee" ? "fee" : "discount", mode, value: Math.round(raw * 100), note, compById } });
  }
  revalidatePath(`/admin/jobs/${jobId}`);
}

export async function removeAdjustment(fd: FormData) {
  await requireOwner();
  const a = await db.jobAdjustment.delete({ where: { id: String(fd.get("id")) } });
  if (a.couponId) await db.coupon.update({ where: { id: a.couponId }, data: { uses: { decrement: 1 } } }).catch(() => {});
  revalidatePath(`/admin/jobs/${a.jobId}`);
}

export async function setJobStatus(fd: FormData) {
  const me = await requireOwner();
  const id = String(fd.get("id"));
  const status = String(fd.get("status")) as JobStatus;
  if (status === "COMPLETED") {
    // Like Urable: a Required checklist has to be fully checked before the job can be Completed.
    const j = await db.job.findUniqueOrThrow({ where: { id }, select: { status: true, checklistRequired: true, checklist: { select: { done: true } } } });
    if (j.status !== "COMPLETED" && j.checklistRequired && checklistLeft(j.checklist)) redirect(`/admin/jobs/${id}?tab=checklist&ckerr=1`);
  }
  const now = new Date();
  await db.job.update({
    where: { id },
    data: {
      status,
      startedAt: status === "IN_PROGRESS" ? now : undefined,
      completedAt: status === "COMPLETED" ? now : status === "SCHEDULED" || status === "QUOTE" ? null : undefined,
    },
  });
  if (status === "COMPLETED") {
    const j = await db.job.findUnique({ where: { id }, select: { customerId: true } });
    if (j) await db.customer.update({ where: { id: j.customerId }, data: { stage: "EXISTING" } });
  }
  after(() => onStatusChanged(id, status, me.uid));
  revalidatePath("/admin", "layout");
}

/** Equipment checklist card on the job page: Required switch plus add/remove/rename/reorder items. Checked items keep their stamp. */
export async function saveJobChecklist(fd: FormData) {
  await requireOwner();
  const jobId = String(fd.get("jobId"));
  const lines = postedChecklist(fd.get("checklist")) ?? [];
  const existing = await db.checklistItem.findMany({ where: { jobId }, select: { id: true } });
  const keep = new Set(lines.map((l) => l.id).filter((x): x is string => Boolean(x) && existing.some((e) => e.id === x)));
  const rows = checklistRows(lines);
  await db.$transaction([
    db.checklistItem.deleteMany({ where: { jobId, id: { notIn: [...keep] } } }),
    ...lines.map((l, i) =>
      l.id && keep.has(l.id)
        ? db.checklistItem.update({ where: { id: l.id }, data: { label: rows[i].label, indent: rows[i].indent, sort: i } })
        : db.checklistItem.create({ data: { jobId, ...rows[i] } })),
    db.job.update({ where: { id: jobId }, data: { checklistRequired: fd.get("checklistRequired") === "on" && lines.length > 0 } }),
  ]);
  revalidatePath(`/admin/jobs/${jobId}`);
  revalidatePath(`/worker/jobs/${jobId}`);
}

export async function updateJobNotes(fd: FormData) {
  await requireOwner();
  await db.job.update({
    where: { id: String(fd.get("id")) },
    data: { customerNotes: str(fd, "customerNotes"), internalNotes: str(fd, "internalNotes") },
  });
  revalidatePath(`/admin/jobs/${fd.get("id")}`);
}

export async function addLineItem(fd: FormData) {
  await requireOwner();
  const jobId = String(fd.get("jobId"));
  const serviceId = str(fd, "serviceId");
  const vehicleId = str(fd, "vehicleId");
  const count = await db.lineItem.count({ where: { jobId } });
  if (serviceId) {
    const s = await db.service.findUniqueOrThrow({ where: { id: serviceId } });
    const v = vehicleId ? await db.vehicle.findUnique({ where: { id: vehicleId } }) : null;
    const large = v?.size === "LARGE";
    await db.lineItem.create({
      data: {
        jobId, serviceId, vehicleId, sort: count,
        name: s.isPackage ? `${s.name} (${large ? "Large SUV" : "Sedan/SUV"})` : s.name,
        unitPrice: large && s.priceLarge != null ? s.priceLarge : s.priceStandard,
      },
    });
  } else {
    await db.lineItem.create({ data: { jobId, vehicleId, sort: count, name: str(fd, "name") ?? "Custom item", unitPrice: toCents(fd.get("price")) } });
  }
  revalidatePath(`/admin/jobs/${jobId}`);
}

export async function updateLineItem(fd: FormData) {
  await requireOwner();
  const li = await db.lineItem.update({
    where: { id: String(fd.get("id")) },
    data: { unitPrice: toCents(fd.get("price")), qty: Math.max(1, Number(fd.get("qty")) || 1) },
  });
  revalidatePath(`/admin/jobs/${li.jobId}`);
}

export async function removeLineItem(fd: FormData) {
  await requireOwner();
  const li = await db.lineItem.delete({ where: { id: String(fd.get("id")) } });
  revalidatePath(`/admin/jobs/${li.jobId}`);
}

export async function updateDiscount(fd: FormData) {
  await requireOwner();
  const id = String(fd.get("id"));
  await db.job.update({
    where: { id },
    data: { discount: toCents(fd.get("discount")), taxRate: Math.round(parseFloat(String(fd.get("taxRate") || "0")) * 100) || 0 },
  });
  revalidatePath(`/admin/jobs/${id}`);
}

/* ---------- commissions & payouts ---------- */

const pct = (v: FormDataEntryValue | null) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));

/** Payouts card on a job: Quickwash's cut and each person's commission rate for this job. */
/** Who is on the job. Keeps the rates of people who stay; newcomers start at their default. */
async function setJobCrew(id: string, fd: FormData, current: string[]) {
  const assignees = [...new Set(fd.getAll("assignee").map(String))];
  await db.jobAssignment.deleteMany({ where: { jobId: id, userId: { notIn: assignees } } });
  const fresh = assignees.filter((u) => !current.includes(u));
  if (fresh.length) await db.jobAssignment.createMany({ data: fresh.map((userId) => ({ jobId: id, userId })) });
  await applyDefaultRates(id);
}

/** Crew & payouts card: who is on the job, Quickwash's cut and each person's %. */
export async function saveJobPayouts(fd: FormData) {
  const me = await requireOwner();
  const id = String(fd.get("id"));
  const businessRate = pct(fd.get("businessRate"));
  if (fd.has("crew")) {
    const prev = await db.job.findUniqueOrThrow({ where: { id }, select: { scheduledAt: true, assignments: { select: { userId: true } } } });
    const before = { scheduledAt: prev.scheduledAt, crew: prev.assignments.map((a) => a.userId) };
    await setJobCrew(id, fd, before.crew);
    after(() => onScheduleChanged(id, before, me.uid));
  }
  const job = await db.job.update({ where: { id }, data: { businessRate }, include: { assignments: { include: { user: true } } } });
  for (const a of job.assignments) {
    const v = fd.get(`rate_${a.userId}`);
    if (v == null || String(v).trim() === "") {
      await db.jobAssignment.update({ where: { jobId_userId: { jobId: id, userId: a.userId } }, data: { rateCustom: false } });
      continue;
    }
    const rate = pct(v);
    const def = job.assignments.length === 1 ? Math.max(0, 100 - businessRate) : a.user.payRate;
    await db.jobAssignment.update({ where: { jobId_userId: { jobId: id, userId: a.userId } }, data: { rate, rateCustom: rate !== def } });
  }
  await applyDefaultRates(id);
  revalidatePath("/admin", "layout");
  revalidatePath("/worker", "layout");
}

export async function recordPayout(fd: FormData) {
  const me = await requireOwner();
  const userId = String(fd.get("userId"));
  const amount = toCents(fd.get("amount"));
  if (amount <= 0) return { error: "Enter an amount." };
  const date = str(fd, "date");
  await db.payout.create({
    data: { userId, amount, method: str(fd, "method") ?? "cash", note: str(fd, "note"), paidAt: date ? fromLocal(date, 12 * 60) : new Date(), createdById: me.uid },
  });
  revalidatePath("/admin/payouts", "layout");
  revalidatePath("/worker", "layout");
}

export async function deletePayout(fd: FormData) {
  await requireOwner();
  await db.payout.delete({ where: { id: String(fd.get("id")) } });
  revalidatePath("/admin/payouts", "layout");
  revalidatePath("/worker", "layout");
}

/** Payouts settings: Quickwash's cut on new jobs, and the date the running tally starts from. */
export async function savePayoutSettings(fd: FormData) {
  await requireOwner();
  const start = str(fd, "payoutsStart");
  await getSettings();
  await db.settings.update({
    where: { id: 1 },
    data: { businessCut: pct(fd.get("businessCut")), ...(start ? { payoutsStart: fromLocal(start, 0) } : {}) },
  });
  revalidatePath("/admin", "layout");
  revalidatePath("/worker", "layout");
}

export async function addPayment(fd: FormData) {
  await requireOwner();
  const jobId = String(fd.get("jobId"));
  const job = await db.job.findUniqueOrThrow({
    where: { id: jobId },
    select: { discount: true, taxRate: true, adjustments: true, customer: { select: { taxExempt: true } }, lineItems: { select: { qty: true, unitPrice: true } }, payments: { select: { status: true, amount: true, refunded: true, tip: true } } },
  });
  // Anything over the amount due is recorded as tip.
  const entered = toCents(fd.get("amount"));
  const amount = Math.min(entered, jobTotals(job).due);
  await db.payment.create({
    data: { jobId, amount, tip: entered - amount, method: String(fd.get("method") ?? "cash"), title: str(fd, "title"), note: str(fd, "note") },
  });
  revalidatePath("/admin", "layout");
}

export async function removePayment(fd: FormData) {
  await requireOwner();
  const p = await db.payment.delete({ where: { id: String(fd.get("id")) } });
  revalidatePath(`/admin/jobs/${p.jobId}`);
}

export async function deleteJob(fd: FormData) {
  await requireOwner();
  await deletePhotos({ jobId: String(fd.get("id")) });
  await db.job.delete({ where: { id: String(fd.get("id")) } });
  revalidatePath("/admin", "layout");
  redirect("/admin/jobs");
}

/* ---------- services ---------- */

export async function saveService(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  const large = str(fd, "priceLarge");
  const data = {
    name: str(fd, "name") ?? "Service",
    description: str(fd, "description"),
    categoryId: String(fd.get("categoryId")),
    priceStandard: toCents(fd.get("priceStandard")),
    priceLarge: large ? toCents(large) : null,
    durationMins: Number(fd.get("durationMins")) || 0,
    isPackage: fd.get("isPackage") === "on",
    bookable: fd.get("bookable") === "on",
    active: fd.get("active") === "on",
  };
  if (id) await db.service.update({ where: { id }, data });
  else await db.service.create({ data: { ...data, sort: 99 } });
  revalidatePath("/admin/services");
  redirect("/admin/services");
}

/** Info card on a service page. New services send you to their page after saving. */
export async function saveServiceInfo(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  const large = str(fd, "priceLarge");
  const data = {
    name: str(fd, "name") ?? "Service",
    description: str(fd, "description"),
    categoryId: String(fd.get("categoryId")),
    priceStandard: toCents(fd.get("priceStandard")),
    priceLarge: large ? toCents(large) : null,
    durationMins: Number(fd.get("durationMins")) || 0,
    commissionRate: Math.max(0, Math.min(100, Number(fd.get("commissionRate")) || 0)),
    jobType: fd.get("jobType") === "shop" ? "shop" : "field",
    isPackage: fd.get("isPackage") === "on",
    bookable: fd.get("bookable") === "on",
    showPhoto: fd.get("showPhoto") === "on",
    active: fd.get("active") === "on",
  };
  revalidatePath("/admin/services", "layout");
  revalidatePath("/book");
  if (id) { await db.service.update({ where: { id }, data }); return; }
  const last = await db.service.aggregate({ where: { categoryId: data.categoryId }, _max: { sort: true } });
  const created = await db.service.create({ data: { ...data, sort: (last._max.sort ?? 0) + 1 } });
  return { go: `/admin/services/${created.id}` };
}

export async function toggleServiceFlag(fd: FormData) {
  await requireOwner();
  const id = String(fd.get("id"));
  const flag = String(fd.get("flag"));
  if (!["bookable", "active"].includes(flag)) return;
  const s = await db.service.findUniqueOrThrow({ where: { id }, select: { bookable: true, active: true } });
  await db.service.update({ where: { id }, data: { [flag]: !s[flag as "bookable" | "active"] } });
  revalidatePath("/admin/services", "layout");
  revalidatePath("/book");
}

export async function uploadServicePhoto(fd: FormData) {
  await requireOwner();
  const id = String(fd.get("id"));
  if (fd.get("remove")) {
    await db.service.update({ where: { id }, data: { photo: null, photoMime: null } });
  } else {
    const f = fd.get("photo");
    if (f instanceof File && f.type.startsWith("image/") && f.size > 0 && f.size < 3_500_000) {
      await db.service.update({ where: { id }, data: { photo: Buffer.from(await f.arrayBuffer()), photoMime: f.type } });
    }
  }
  revalidatePath(`/admin/services/${id}`);
  revalidatePath("/admin/services");
}

/* ---------- team ---------- */

export async function saveUser(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  const password = str(fd, "password");
  const data = {
    name: str(fd, "name") ?? "Team member",
    email: (str(fd, "email") ?? "").toLowerCase(),
    phone: str(fd, "phone"),
    role: (str(fd, "role") ?? "WORKER") as "OWNER" | "WORKER",
    payRate: Number(fd.get("payRate")) || 0,
    color: str(fd, "color") ?? "#6EC1E4",
    active: fd.get("active") === "on",
  };
  if (id) await db.user.update({ where: { id }, data: { ...data, ...(password ? { passwordHash: await bcrypt.hash(password, 10), passwordSetAt: new Date() } : {}) } });
  else await db.user.create({ data: { ...data, passwordHash: await bcrypt.hash(password ?? crypto.randomUUID(), 10), passwordSetAt: password ? new Date() : null } });
  revalidatePath("/admin/team");
  redirect("/admin/team");
}

export async function saveEmployee(fd: FormData) {
  const me = await requireOwner();
  const id = str(fd, "id");
  const data = {
    name: str(fd, "name") ?? "Team member",
    email: (str(fd, "email") ?? "").toLowerCase(),
    phone: str(fd, "phone"),
    role: (fd.get("role") === "OWNER" ? "OWNER" : "WORKER") as "OWNER" | "WORKER",
    payRate: Math.max(0, Math.min(100, Number(fd.get("payRate")) || 0)),
    hourlyRate: toCents(fd.get("hourlyRate")),
    color: str(fd, "color") ?? "#6EC1E4",
    active: fd.get("active") === "on",
    staffNotes: str(fd, "staffNotes"),
  };
  if (id === me.uid && (!data.active || data.role !== "OWNER")) return { error: "You can't disable yourself or remove your own admin access." };
  const clash = await db.user.findFirst({ where: { email: data.email, ...(id ? { NOT: { id } } : {}) } });
  if (clash) return { error: "Another employee already uses that email." };
  revalidatePath("/admin/team", "layout");
  if (id) { await db.user.update({ where: { id }, data }); return; }
  // Password is optional: left blank, they get an invite link and create their own.
  const password = str(fd, "password");
  if (password && password.length < 6) return { error: "Pick a password with at least 6 characters, or leave it blank to send an invite." };
  const u = await db.user.create({
    data: { ...data, passwordHash: await bcrypt.hash(password ?? randomBytes(32).toString("hex"), 10), passwordSetAt: password ? new Date() : null },
  });
  if (!password && data.active && emailLive()) {
    const r = await sendAccessLink(u, me.name);
    return { go: `/admin/team/${u.id}?invite=${r.emailed ? "sent" : "failed"}` };
  }
  return { go: `/admin/team/${u.id}${password ? "" : "?invite=new"}` };
}

/** Make a new invite link (or a reset link if they already have a password) and email it when email is set up. */
export async function sendEmployeeLink(id: string) {
  const me = await requireOwner();
  const u = await db.user.findUnique({ where: { id } });
  if (!u) return { error: "That employee no longer exists." };
  if (!u.active) return { error: "Turn on \"Enabled (can log in)\" first." };
  const r = await sendAccessLink(u, me.name);
  revalidatePath(`/admin/team/${id}`);
  return r;
}

export async function setEmployeePassword(fd: FormData) {
  await requireOwner();
  const password = str(fd, "password");
  if (!password || password.length < 6) return { error: "Pick a password with at least 6 characters." };
  await db.user.update({ where: { id: String(fd.get("id")) }, data: { passwordHash: await bcrypt.hash(password, 10), passwordSetAt: new Date() } });
}

/* ---------- settings ---------- */

export async function saveSettings(fd: FormData) {
  await requireOwner();
  await db.settings.update({
    where: { id: 1 },
    data: {
      businessName: str(fd, "businessName") ?? "Quickwash",
      phone: str(fd, "phone") ?? "",
      email: str(fd, "email") ?? "",
      openHour: Number(fd.get("openHour")),
      closeHour: Number(fd.get("closeHour")),
      slotMins: Number(fd.get("slotMins")) || 30,
      bufferMins: Number(fd.get("bufferMins")) || 0,
      bookingDaysOut: Number(fd.get("bookingDaysOut")) || 30,
      openDays: fd.getAll("openDays").map(String).join(","),
      defaultChecklist: String(fd.get("defaultChecklist") ?? ""),
      address: str(fd, "address") ?? "",
      website: str(fd, "website") ?? "",
      tagline: str(fd, "tagline") ?? "",
      defaultTaxRate: Math.round(parseFloat(String(fd.get("defaultTaxRate") || "0")) * 100) || 0,
      depositType: ["percent", "fixed"].includes(String(fd.get("depositType"))) ? String(fd.get("depositType")) : "none",
      depositValue: String(fd.get("depositType")) === "fixed" ? toCents(fd.get("depositValue")) : Math.max(0, Math.min(100, Number(fd.get("depositValue")) || 0)),
      invoiceTerms: str(fd, "invoiceTerms") ?? "",
      onMyWay: str(fd, "onMyWay") ?? "",
      reminder: str(fd, "reminder") ?? "",
      invoice: str(fd, "invoice") ?? "",
    },
  });
  revalidatePath("/admin", "layout");
}

/* ---------- preferences (Urable's Preferences screens) ---------- */

const PREF_STRINGS = [
  "businessName", "phone", "email", "address", "website", "tagline", "primaryColor", "calDefaultView",
  "msgScheduled", "reminder", "msgCompleted", "msgReview", "msgCanceled", "msgReady", "onMyWay", "invoice", "msgRequested", "msgDeclined",
  "quoteComment", "paymentComment", "tipPercents", "customMethods", "pdfMemo", "invoiceTerms",
  "termsUrl", "privacyUrl", "reviewUrl", "facebookUrl", "instagramUrl", "youtubeUrl", "tiktokUrl", "yelpUrl", "googleUrl",
  "defaultChecklist",
  "confirmTitle", "confirmIntro", "confirmButton", "confirmThanks", "confirmFooter",
] as const;
const PREF_INTS = ["openHour", "closeHour", "slotMins", "bufferMins", "bookingDaysOut", "weekStartsOn", "minNoticeHours", "maxPerSlot"] as const;
const PREF_BOOLS = ["autoTexts", "checklistRequired", "bookingOn", "bookingApproval",
  "confirmOn", "confirmShowPrices", "confirmShowCrew", "confirmShowNotes",
  "hideRevenue", "msgScheduledOn", "reminderOn", "msgCompletedOn", "msgReviewOn", "autoReceipt", "tipsOn",
  "pdfHideAddress", "pdfHideCustomer", "pdfHidePricing", "pdfHideQty", "pdfHideDescription",
] as const;

/**
 * Saves whichever preference fields the card sent. Switches list themselves in `_bools`
 * (an unticked checkbox isn't submitted, so that's how we know to turn it off).
 */
export async function savePrefs(fd: FormData) {
  await requireOwner();
  const data: Record<string, unknown> = {};
  for (const k of PREF_STRINGS) if (fd.has(k)) data[k] = String(fd.get(k) ?? "").trim();
  for (const k of PREF_INTS) if (fd.has(k)) { const n = Number(fd.get(k)); if (Number.isFinite(n)) data[k] = Math.round(n); }
  for (const k of String(fd.get("_bools") ?? "").split(",").filter(Boolean)) if ((PREF_BOOLS as readonly string[]).includes(k)) data[k] = fd.get(k) === "on";
  if (fd.has("_openDays")) data.openDays = fd.getAll("openDays").map(String).join(",");
  if (fd.has("_hours")) Object.assign(data, postedHours(fd));
  if (typeof data.minNoticeHours === "number") data.minNoticeHours = Math.max(0, Math.min(24 * 30, data.minNoticeHours));
  if (typeof data.maxPerSlot === "number") data.maxPerSlot = Math.max(1, Math.min(20, data.maxPerSlot));
  if (typeof data.bookingDaysOut === "number") data.bookingDaysOut = Math.max(1, Math.min(365, data.bookingDaysOut));
  if (typeof data.slotMins === "number") data.slotMins = Math.max(5, Math.min(240, data.slotMins));
  if (fd.has("depositType")) {
    const t = String(fd.get("depositType"));
    data.depositType = ["percent", "fixed"].includes(t) ? t : "none";
    data.depositValue = t === "fixed" ? toCents(fd.get("depositValue")) : Math.max(0, Math.min(100, Number(fd.get("depositValue")) || 0));
  }
  if (typeof data.businessName === "string" && !data.businessName) data.businessName = "Quickwash";
  if (typeof data.primaryColor === "string" && !/^#[0-9a-f]{6}$/i.test(data.primaryColor)) delete data.primaryColor;
  if (typeof data.openHour === "number") data.openHour = Math.max(0, Math.min(23, data.openHour));
  if (typeof data.closeHour === "number") data.closeHour = Math.max(1, Math.min(24, data.closeHour));
  if (typeof data.tipPercents === "string") data.tipPercents = data.tipPercents.split(/[,\s]+/).map(Number).filter((n) => n > 0 && n < 100).join(",");
  await db.settings.update({ where: { id: 1 }, data });
  revalidatePath("/", "layout");
}

export async function uploadLogo(fd: FormData) {
  await requireOwner();
  if (fd.get("remove")) await db.settings.update({ where: { id: 1 }, data: { logo: null, logoMime: null } });
  else {
    const f = fd.get("logo");
    if (f instanceof File && f.type.startsWith("image/") && f.size > 0 && f.size < 3_000_000)
      await db.settings.update({ where: { id: 1 }, data: { logo: Buffer.from(await f.arrayBuffer()), logoMime: f.type } });
  }
  revalidatePath("/", "layout");
}


/* Tax rates */
export async function saveTaxRate(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  const name = str(fd, "name") ?? "Sales tax";
  const rate = Math.round(parseFloat(String(fd.get("rate") ?? "0").replace("%", "")) * 100) || 0;
  const isDefault = fd.get("isDefault") === "on";
  const active = fd.has("active") ? fd.get("active") === "on" : true;
  if (isDefault) await db.taxRate.updateMany({ data: { isDefault: false } });
  const r = id ? await db.taxRate.update({ where: { id }, data: { name, rate, isDefault, active } }) : await db.taxRate.create({ data: { name, rate, isDefault, active } });
  const def = await db.taxRate.findFirst({ where: { isDefault: true, active: true } });
  await db.settings.update({ where: { id: 1 }, data: { defaultTaxRate: def?.rate ?? 0 } });
  void r;
  revalidatePath("/admin", "layout");
}
export async function deleteTaxRate(fd: FormData) {
  await requireOwner();
  await db.taxRate.delete({ where: { id: String(fd.get("id")) } });
  const def = await db.taxRate.findFirst({ where: { isDefault: true, active: true } });
  await db.settings.update({ where: { id: 1 }, data: { defaultTaxRate: def?.rate ?? 0 } });
  revalidatePath("/admin", "layout");
}

/* Saved fees/discounts */
export async function saveFeeDiscount(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  const mode = fd.get("mode") === "percent" ? "percent" : "fixed";
  const raw = parseFloat(String(fd.get("value") ?? "").replace(/[$,%]/g, "")) || 0;
  const data = { name: str(fd, "name") ?? "Discount", kind: fd.get("kind") === "fee" ? "fee" : "discount", mode, value: Math.round(raw * 100) };
  if (id) await db.feeDiscount.update({ where: { id }, data });
  else await db.feeDiscount.create({ data });
  revalidatePath("/admin", "layout");
}
export async function deleteFeeDiscount(fd: FormData) {
  await requireOwner();
  await db.feeDiscount.delete({ where: { id: String(fd.get("id")) } });
  revalidatePath("/admin", "layout");
}

/* Coupons */
export async function saveCoupon(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  const code = (str(fd, "code") ?? "").toUpperCase().replace(/\s+/g, "");
  if (!code) return { error: "Give the coupon a code." };
  const clash = await db.coupon.findFirst({ where: { code, ...(id ? { NOT: { id } } : {}) } });
  if (clash) return { error: `There's already a coupon called ${code}.` };
  const mode = fd.get("mode") === "percent" ? "percent" : "fixed";
  const raw = parseFloat(String(fd.get("value") ?? "").replace(/[$,%]/g, "")) || 0;
  if (!(raw > 0)) return { error: "Enter how much it takes off." };
  const exp = str(fd, "expiresAt");
  const data = {
    code, name: str(fd, "name") ?? code, mode, value: Math.round(raw * 100), active: fd.get("active") === "on",
    expiresAt: exp ? fromLocal(exp, 23 * 60 + 59) : null, maxUses: str(fd, "maxUses") ? Math.max(1, Number(fd.get("maxUses"))) : null,
  };
  if (id) await db.coupon.update({ where: { id }, data });
  else await db.coupon.create({ data });
  revalidatePath("/admin/coupons");
  if (!id) return { go: "/admin/coupons" };
}
export async function deleteCoupon(fd: FormData) {
  await requireOwner();
  await db.coupon.delete({ where: { id: String(fd.get("id")) } });
  revalidatePath("/admin/coupons");
}

/* ---------- categories & service order ---------- */

export async function saveCategory(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  const name = str(fd, "name");
  if (!name) return;
  if (id) await db.serviceCategory.update({ where: { id }, data: { name } });
  else {
    const last = await db.serviceCategory.aggregate({ _max: { sort: true } });
    await db.serviceCategory.create({ data: { name, sort: (last._max.sort ?? 0) + 1 } });
  }
  revalidatePath("/admin/services");
}

export async function deleteCategory(fd: FormData) {
  await requireOwner();
  const id = String(fd.get("id"));
  const count = await db.service.count({ where: { categoryId: id } });
  if (count === 0) await db.serviceCategory.delete({ where: { id } });
  revalidatePath("/admin/services");
}

/** Swap an item with its neighbour. kind = "category" | "service". */
export async function moveItem(fd: FormData) {
  await requireOwner();
  const id = String(fd.get("id"));
  const dir = fd.get("dir") === "up" ? -1 : 1;
  if (fd.get("kind") === "category") {
    const list = await db.serviceCategory.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] });
    await reorder(list, id, dir, (cid, sort) => db.serviceCategory.update({ where: { id: cid }, data: { sort } }));
  } else {
    const svc = await db.service.findUniqueOrThrow({ where: { id } });
    const list = await db.service.findMany({ where: { categoryId: svc.categoryId }, orderBy: [{ sort: "asc" }, { name: "asc" }] });
    await reorder(list, id, dir, (sid, sort) => db.service.update({ where: { id: sid }, data: { sort } }));
  }
  revalidatePath("/admin/services");
}

async function reorder(list: { id: string }[], id: string, dir: number, save: (id: string, sort: number) => Promise<unknown>) {
  const i = list.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await db.$transaction(list.map((x, k) => save(x.id, k) as never));
}

export async function deleteService(fd: FormData) {
  await requireOwner();
  const id = String(fd.get("id"));
  const used = await db.lineItem.count({ where: { serviceId: id } });
  // Keep services that past jobs point to; hide them instead so history stays intact.
  if (used > 0) await db.service.update({ where: { id }, data: { active: false, bookable: false } });
  else await db.service.delete({ where: { id } });
  revalidatePath("/admin/services");
  redirect("/admin/services");
}

export async function duplicateService(fd: FormData) {
  await requireOwner();
  const s = await db.service.findUniqueOrThrow({ where: { id: String(fd.get("id")) } });
  const { id: _id, ...rest } = s;
  void _id;
  const copy = await db.service.create({ data: { ...rest, name: `${s.name} (copy)`, sort: s.sort + 1 } });
  revalidatePath("/admin/services");
  redirect(`/admin/services/${copy.id}`);
}

/* ---------- online booking ---------- */

/** Hours card: one row per weekday (open switch, from, to). Keeps the old single range in step for the calendar grid. */
function postedHours(fd: FormData) {
  const hours: Record<string, [number, number]> = {};
  for (let d = 0; d < 7; d++) {
    const from = Number(fd.get(`from${d}`)), to = Number(fd.get(`to${d}`));
    if (fd.get(`open${d}`) === "on" && Number.isFinite(from) && Number.isFinite(to) && to > from) hours[d] = [from, to];
  }
  const ranges = Object.values(hours);
  return {
    bookingHours: JSON.stringify(hours),
    openDays: Object.keys(hours).join(","),
    ...(ranges.length ? { openHour: Math.floor(Math.min(...ranges.map((r) => r[0])) / 60), closeHour: Math.min(24, Math.ceil(Math.max(...ranges.map((r) => r[1])) / 60)) } : {}),
  };
}

export async function addBookingBlock(fd: FormData) {
  await requireOwner();
  const start = String(fd.get("start") ?? ""), end = String(fd.get("end") || start);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return { error: "Pick a date." };
  await db.bookingBlock.create({ data: { start: start <= end ? start : end, end: start <= end ? end : start, note: String(fd.get("note") ?? "").trim() || null } });
  revalidatePath("/admin/preferences/booking");
}

export async function deleteBookingBlock(fd: FormData) {
  await requireOwner();
  await db.bookingBlock.deleteMany({ where: { id: String(fd.get("id")) } });
  revalidatePath("/admin/preferences/booking");
}

/** Approve or decline an online booking request (Square Appointments' Accept / Decline). */
export async function answerBooking(fd: FormData) {
  await requireOwner();
  const id = String(fd.get("id"));
  const approve = fd.get("answer") === "approve";
  const { count } = await db.job.updateMany({ where: { id, status: "REQUESTED" }, data: { status: approve ? "SCHEDULED" : "CANCELED" } });
  if (count) after(() => (approve ? onBookingApproved(id) : onBookingDeclined(id)));
  revalidatePath("/admin", "layout");
}

/* ---------- calendar: events and open/closed times ---------- */

const KINDS = ["EVENT", "OPEN", "CLOSED"] as const;
const hhmm = (v: FormDataEntryValue | null) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? "")); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };

const addDaysIso = (d: string, n: number) => new Date(new Date(d + "T12:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((new Date(b + "T12:00:00Z").getTime() - new Date(a + "T12:00:00Z").getTime()) / 86400000);

/** The block itself, or it and every later copy of its weekly repeat. */
async function blockScope(id: string, scope: FormDataEntryValue | null) {
  const b = await db.calendarBlock.findUniqueOrThrow({ where: { id } });
  if (scope !== "following" || !b.seriesId) return [b];
  return db.calendarBlock.findMany({ where: { seriesId: b.seriesId, start: { gte: b.start } }, orderBy: { start: "asc" } });
}

/** Add or change an event / open time / closed time from the calendar. New ones can repeat weekly. */
export async function saveCalendarBlock(fd: FormData): Promise<{ error?: string }> {
  await requireOwner();
  const id = String(fd.get("id") ?? "");
  const kind = String(fd.get("kind"));
  if (!KINDS.includes(kind as (typeof KINDS)[number])) return { error: "Pick a type." };
  const date = String(fd.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Pick a date." };
  const allDay = fd.get("allDay") === "on";
  const from = allDay ? 0 : hhmm(fd.get("from")), to = allDay ? 24 * 60 : hhmm(fd.get("to"));
  if (!Number.isFinite(from) || !Number.isFinite(to)) return { error: "Pick a time." };
  if (to <= from) return { error: "End must be after start." };
  const title = String(fd.get("title") ?? "").trim() || null;
  const note = String(fd.get("note") ?? "").trim() || null;
  const at = (d: string) => ({ start: fromLocal(d, from), end: fromLocal(d, to) });
  const data = { kind: kind as (typeof KINDS)[number], title, note, allDay };
  if (id) {
    const rows = await blockScope(id, fd.get("scope"));
    const shift = daysBetween(localDay(rows[0].start), date);
    await db.$transaction(rows.map((r) => db.calendarBlock.update({ where: { id: r.id }, data: { ...data, ...at(addDaysIso(localDay(r.start), shift)) } })));
  } else {
    const weeks = Math.min(52, Math.max(1, Number(fd.get("repeat")) || 1));
    const seriesId = weeks > 1 ? randomBytes(9).toString("hex") : null;
    const dates = Array.from({ length: weeks }, (_, i) => addDaysIso(date, i * 7));
    await db.calendarBlock.createMany({ data: dates.map((d) => ({ ...data, seriesId, ...at(d) })) });
  }
  revalidatePath("/admin/calendar");
  return {};
}

/** Drag on the calendar: new day and start/end minutes for one block. */
export async function moveCalendarBlock(id: string, date: string, from: number, to: number) {
  await requireOwner();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(from >= 0 && to <= 24 * 60 && to > from)) return;
  await db.calendarBlock.update({ where: { id }, data: { start: fromLocal(date, from), end: fromLocal(date, to), allDay: false } });
  revalidatePath("/admin/calendar");
}

export async function deleteCalendarBlock(fd: FormData) {
  await requireOwner();
  const rows = await blockScope(String(fd.get("id")), fd.get("scope"));
  await db.calendarBlock.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
  revalidatePath("/admin/calendar");
}

/** Weekly open hours from the calendar's Hours sheet (same fields as Preferences › Online Booking). */
export async function saveWeekHours(fd: FormData) {
  await requireOwner();
  await db.settings.update({ where: { id: 1 }, data: postedHours(fd) });
  revalidatePath("/", "layout");
}
