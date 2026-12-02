"use server";
import { getSettings } from "@/lib/settings";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { JobStatus, VehicleSize } from "@prisma/client";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { fromLocal, toCents } from "@/lib/format";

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

async function defaultChecklist() {
  const st = await getSettings();
  return st.defaultChecklist.split("\n").map((s) => s.trim()).filter(Boolean).map((label, sort) => ({ label, sort }));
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
  await requireOwner();
  let customerId = str(fd, "customerId");
  if (!customerId) {
    const c = await db.customer.create({
      data: { name: str(fd, "newName") ?? "New customer", phone: str(fd, "newPhone"), email: str(fd, "newEmail"), address: str(fd, "newAddress") },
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
  const serviceIds = fd.getAll("serviceId").map(String);
  const services = await db.service.findMany({ where: { id: { in: serviceIds } }, orderBy: [{ isPackage: "desc" }, { sort: "asc" }] });
  const customer = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
  const scheduledAt = parseWhen(fd);
  const assignees = fd.getAll("assignee").map(String);

  const job = await db.job.create({
    data: {
      taxRate: (await getSettings()).defaultTaxRate,
      customerId,
      status: scheduledAt ? "SCHEDULED" : "QUOTE",
      scheduledAt,
      durationMins: Math.max(60, services.reduce((s, x) => s + x.durationMins, 0)),
      address: str(fd, "address") ?? customer.address,
      customerNotes: str(fd, "customerNotes"),
      internalNotes: str(fd, "internalNotes"),
      lineItems: {
        create: services.map((s, i) => ({
          serviceId: s.id, vehicleId, sort: i,
          name: s.isPackage ? `${s.name} (${large ? "Large SUV" : "Sedan/SUV"})` : s.name,
          unitPrice: large && s.priceLarge != null ? s.priceLarge : s.priceStandard,
        })),
      },
      assignments: { create: assignees.map((userId) => ({ userId })) },
      checklist: { create: await defaultChecklist() },
    },
  });
  revalidatePath("/admin", "layout");
  redirect(`/admin/jobs/${job.id}`);
}

export async function updateJobSchedule(fd: FormData) {
  await requireOwner();
  const id = String(fd.get("id"));
  const scheduledAt = parseWhen(fd);
  const job = await db.job.findUniqueOrThrow({ where: { id } });
  await db.job.update({
    where: { id },
    data: {
      scheduledAt,
      durationMins: Number(fd.get("durationMins")) || job.durationMins,
      address: str(fd, "address"),
      status: job.status === "QUOTE" && scheduledAt ? "SCHEDULED" : job.status,
    },
  });
  await db.jobAssignment.deleteMany({ where: { jobId: id } });
  const assignees = fd.getAll("assignee").map(String);
  if (assignees.length) await db.jobAssignment.createMany({ data: assignees.map((userId) => ({ jobId: id, userId })) });
  revalidatePath("/admin", "layout");
}

export async function setJobStatus(fd: FormData) {
  await requireOwner();
  const id = String(fd.get("id"));
  const status = String(fd.get("status")) as JobStatus;
  const now = new Date();
  await db.job.update({
    where: { id },
    data: {
      status,
      startedAt: status === "IN_PROGRESS" ? now : undefined,
      completedAt: status === "COMPLETED" ? now : status === "SCHEDULED" || status === "QUOTE" ? null : undefined,
    },
  });
  revalidatePath("/admin", "layout");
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

export async function addPayment(fd: FormData) {
  await requireOwner();
  const jobId = String(fd.get("jobId"));
  await db.payment.create({
    data: { jobId, amount: toCents(fd.get("amount")), tip: toCents(fd.get("tip")), method: String(fd.get("method") ?? "cash"), title: str(fd, "title"), note: str(fd, "note") },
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
  if (id) await db.user.update({ where: { id }, data: { ...data, ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}) } });
  else await db.user.create({ data: { ...data, passwordHash: await bcrypt.hash(password ?? crypto.randomUUID(), 10) } });
  revalidatePath("/admin/team");
  redirect("/admin/team");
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
  redirect(`/admin/services?edit=${copy.id}`);
}
