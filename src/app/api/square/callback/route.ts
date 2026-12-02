import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { SquareError, exchangeToken, listLocations, saveTokens, sq } from "@/lib/square";

/** Step 2: Square sends the owner back here with a one-time code we trade for tokens. */
export async function GET(req: NextRequest) {
  const back = (q: string) => {
    const res = NextResponse.redirect(new URL(`/admin/integrations?${q}`, req.url));
    res.cookies.delete("sq_state");
    return res;
  };
  const s = await getSession();
  if (s?.role !== "OWNER") return NextResponse.redirect(new URL("/login", req.url));
  const p = req.nextUrl.searchParams;
  if (p.get("error")) return back(`error=${encodeURIComponent(p.get("error_description") ?? p.get("error") ?? "denied")}`);
  const state = req.cookies.get("sq_state")?.value;
  if (!state || state !== p.get("state")) return back("error=state");
  try {
    const t = await exchangeToken({ grant_type: "authorization_code", code: p.get("code") ?? "" });
    await saveTokens(t);
    const [merchant, locations] = await Promise.all([
      sq<{ merchant: { business_name?: string } }>(`/v2/merchants/${t.merchant_id}`).catch(() => null),
      listLocations(),
    ]);
    await db.squareConnection.update({
      where: { id: 1 },
      data: { merchantName: merchant?.merchant.business_name ?? null, locationId: locations[0]?.id ?? null, locationName: locations[0]?.name ?? null },
    });
    return back("connected=1");
  } catch (e) {
    console.error("Square connect failed", e);
    const status = e instanceof SquareError ? e.status : 0;
    // A 401 on the token exchange means the app secret (or app ID) in Vercel is wrong.
    if (status === 401) return back("error=bad_secret");
    return back(`error=connect_failed&detail=${encodeURIComponent(e instanceof Error ? e.message.slice(0, 200) : "")}`);
  }
}
