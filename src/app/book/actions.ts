"use server";
import { checklistRows, parseChecklist } from "@/lib/checklist";
import { after } from "next/server";
import { onNewBooking } from "@/lib/notify";
import { getSettings } from "@/lib/settings";
import { z } from "zod";
import { db } from "@/lib/db";
import { dropLocked } from "@/lib/addons";
import { fromLocal } from "@/lib/format";
import { openSlots } from "@/lib/availability";
import { checkAddress } from "@/lib/address";
import { appointmentPath, newAppointmentToken } from "@/lib/appointment";

async function durationFor(serviceIds: string[]) {
  const s = dropLocked(await db.service.findMany({ where: { id: { in: serviceIds }, bookable: true, active: true } }));
  return { services: s, duration: Math.max(60, s.reduce((t, x) => t + x.durationMins, 0)) };
}

export async function getSlots(date: string, serviceIds: string[]) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  const { duration } = await durationFor(serviceIds);
  return openSlots(date, duration);
}

const Booking = z.object({
  serviceIds: z.array(z.string()).min(1),
  size: z.enum(["STANDARD", "LARGE"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  minutes: z.number().int(),
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(30),
  email: z.string().trim().email().max(200).optional().or(z.literal("")),
  address: z.string().trim().min(5).max(300),
  addressConfirmed: z.boolean().optional(), // ticked "This address is correct" after the map couldn't find it
  year: z.string().trim().max(4).optional(),
  make: z.string().trim().min(1).max(50),
  model: z.string().trim().max(50).optional(),
  color: z.string().trim().max(30).optional(),
  notes: z.string().trim().max(1000).optional(),
  website: z.string().max(0).optional(), // honeypot
});

export type BookingInput = z.infer<typeof Booking>;

export async function submitBooking(input: BookingInput): Promise<{ ok: true; number: number; appointment: string; requested: boolean } | { ok: false; error: string }> {
  const parsed = Booking.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please fill in all required fields." };
  const b = parsed.data;
  if (!b.addressConfirmed && (await checkAddress(b.address)).status === "notfound")
    return { ok: false, error: "We couldn't find that address on the map. Check the house number, street and town, or tick \"This address is correct\"." };
  const st = await getSettings();
  if (!st.bookingOn) return { ok: false, error: `Online booking is closed. Text ${st.phone}.` };
  const { services, duration } = await durationFor(b.serviceIds);
  if (!services.some((s) => s.isPackage)) return { ok: false, error: "Please choose a package." };
  const slots = await openSlots(b.date, duration);
  if (!slots.includes(b.minutes)) return { ok: false, error: "Sorry, that time was just taken. Please pick another." };

  const digits = b.phone.replace(/\D/g, "").slice(-10);
  const existing = (await db.customer.findMany({ where: { phone: { not: null } } })).find((c) => c.phone!.replace(/\D/g, "").slice(-10) === digits)
    ?? (b.email ? await db.customer.findFirst({ where: { email: { equals: b.email, mode: "insensitive" } } }) : null);
  const customer = existing
    ? await db.customer.update({ where: { id: existing.id }, data: { email: existing.email ?? (b.email || null), address: existing.address ?? b.address } })
    : await db.customer.create({ data: { name: b.name, phone: b.phone, email: b.email || null, address: b.address, source: "Online booking" } });
  // Booking with a phone number is the text opt-in (see the line under the phone field). Someone who texted STOP or was turned off stays off.
  if (!existing || existing.smsConsent) {
    await db.customer.update({ where: { id: customer.id }, data: { smsConsent: true, smsConsentAt: new Date(), smsConsentSource: "online booking" } });
  }
  const vehicle = await db.vehicle.create({ data: { customerId: customer.id, year: b.year || null, make: b.make, model: b.model ?? "", color: b.color || null, size: b.size } });
  const large = b.size === "LARGE";
  const ordered = [...services].sort((a, c) => Number(c.isPackage) - Number(a.isPackage));

  const job = await db.job.create({
    data: {
      taxRate: st.defaultTaxRate,
      customerId: customer.id,
      status: st.bookingApproval ? "REQUESTED" : "SCHEDULED",
      source: "online",
      confirmToken: newAppointmentToken(),
      scheduledAt: fromLocal(b.date, b.minutes),
      durationMins: duration,
      address: b.address,
      customerNotes: b.notes || null,
      lineItems: {
        create: ordered.map((s, i) => ({
          serviceId: s.id, vehicleId: vehicle.id, sort: i,
          name: s.isPackage ? `${s.name} (${large ? "Large SUV" : "Sedan/SUV"})` : s.name,
          unitPrice: large && s.priceLarge != null ? s.priceLarge : s.priceStandard,
        })),
      },
      checklist: { create: checklistRows(parseChecklist(st.defaultChecklist)) },
      checklistRequired: st.checklistRequired && parseChecklist(st.defaultChecklist).length > 0,
    },
  });
  after(() => onNewBooking(job.id));
  return { ok: true, number: job.number, appointment: appointmentPath(job.confirmToken!), requested: job.status === "REQUESTED" };
}
