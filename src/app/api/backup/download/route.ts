import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { backupName, buildBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** "Download everything" on the Backups page. Owner only. */
export async function GET(req: NextRequest) {
  if ((await getSession())?.role !== "OWNER") return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { buffer } = await buildBackup({ includePhotos: req.nextUrl.searchParams.get("photos") === "1" });
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${backupName()}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
