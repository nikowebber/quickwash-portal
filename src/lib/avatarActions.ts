"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

const MAX_BYTES = 1_000_000;

/** Anyone can change their own picture; the owner can change anyone's. */
async function allowed(userId: string) {
  const s = await requireUser();
  return s.uid === userId || s.role === "OWNER";
}

export async function setAvatar(fd: FormData): Promise<{ error?: string } | void> {
  const userId = String(fd.get("userId") ?? "");
  const f = fd.get("photo");
  if (!userId || !(await allowed(userId))) return { error: "Not allowed" };
  if (!(f instanceof File) || !f.size) return { error: "Pick a photo" };
  if (f.size > MAX_BYTES || !f.type.startsWith("image/")) return { error: "That photo is too big" };
  const data = new Uint8Array(await f.arrayBuffer());
  await db.$transaction([
    db.userAvatar.upsert({ where: { userId }, create: { userId, data, mime: f.type }, update: { data, mime: f.type } }),
    db.user.update({ where: { id: userId }, data: { avatarAt: new Date() } }),
  ]);
  revalidatePath("/", "layout");
}

export async function removeAvatar(userId: string) {
  if (!(await allowed(userId))) return;
  await db.$transaction([
    db.userAvatar.deleteMany({ where: { userId } }),
    db.user.update({ where: { id: userId }, data: { avatarAt: null } }),
  ]);
  revalidatePath("/", "layout");
}
