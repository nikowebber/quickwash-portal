"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { saveBackup } from "@/lib/backupStore";

export async function backupNow() {
  await requireOwner();
  let err: string | undefined;
  try { await saveBackup(); } catch (e) { err = e instanceof Error ? e.message : "Backup failed."; }
  revalidatePath("/admin/backups");
  redirect(`/admin/backups${err ? `?err=${encodeURIComponent(err)}` : "?saved=1"}`);
}
