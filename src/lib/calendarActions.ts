"use server";
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { requireUser } from "./auth";
import { newCalendarToken } from "./calendarFeed";

/** Replace the signed-in person's calendar link. The old link stops working right away. */
export async function resetCalendarLink() {
  const s = await requireUser();
  await db.user.update({ where: { id: s.uid }, data: { calendarToken: newCalendarToken() } });
  revalidatePath("/admin/integrations");
  revalidatePath("/worker");
}
