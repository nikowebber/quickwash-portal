import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { readBackup } from "@/lib/backupStore";

export const dynamic = "force-dynamic";

/** Download one of the automatic daily backups. Owner only. */
export async function GET(req: NextRequest) {
  if ((await getSession())?.role !== "OWNER") return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const pathname = req.nextUrl.searchParams.get("p") ?? "";
  const body = await readBackup(pathname);
  if (!body) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${pathname.split("/").pop()}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
