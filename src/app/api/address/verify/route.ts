import { NextResponse } from "next/server";
import { checkAddress } from "@/lib/address";

// Used by the address fields (booking page, jobs, customers) to confirm an address is real.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  if (q.length > 300) return NextResponse.json({ status: "notfound" });
  return NextResponse.json(await checkAddress(q));
}
