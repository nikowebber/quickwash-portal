import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { SCOPES, squareConfig } from "@/lib/square";

/** Step 1 of connecting Square: send the owner to Square's sign-in and permission screen. */
export async function GET(req: NextRequest) {
  const s = await getSession();
  if (s?.role !== "OWNER") return NextResponse.redirect(new URL("/login", req.url));
  const cfg = squareConfig();
  if (!cfg.configured) return NextResponse.redirect(new URL("/admin/integrations?error=not_configured", req.url));
  if (cfg.keyProblem) return NextResponse.redirect(new URL("/admin/integrations?error=bad_keys", req.url));
  const state = randomBytes(16).toString("hex");
  const url = new URL(`${cfg.base}/oauth2/authorize`);
  url.searchParams.set("client_id", cfg.appId);
  url.searchParams.set("scope", SCOPES.join(" "));
  url.searchParams.set("session", "false");
  url.searchParams.set("state", state);
  const res = NextResponse.redirect(url);
  res.cookies.set("sq_state", state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 600, path: "/" });
  return res;
}
