"use server";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { planImport, runImport, type ImportPlan } from "@/lib/urableImport";

export type ImportState =
  | { step: "start"; error?: string }
  | { step: "preview"; plan: ImportPlan }
  | { step: "done"; result: Awaited<ReturnType<typeof runImport>> };

// The form sends the files' text (kept in the page between Preview and Import).
async function readFiles(fd: FormData) {
  const c = String(fd.get("customersText") ?? ""), j = String(fd.get("jobsText") ?? "");
  if (!c.trim() || !j.trim()) throw new Error("Pick both files: the Customers export and the Jobs export.");
  return [c, j] as const;
}

export async function importAction(_prev: ImportState, fd: FormData): Promise<ImportState> {
  await requireOwner();
  try {
    const [customers, jobs] = await readFiles(fd);
    if (fd.get("mode") === "import") {
      const result = await runImport(customers, jobs, fd.getAll("skip").map(String));
      revalidatePath("/admin", "layout");
      return { step: "done", result };
    }
    return { step: "preview", plan: await planImport(customers, jobs) };
  } catch (e) {
    return { step: "start", error: e instanceof Error ? e.message : "Something went wrong reading the files." };
  }
}
