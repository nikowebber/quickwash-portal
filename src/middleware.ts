import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, readSession } from "@/lib/session";

export async function middleware(req: NextRequest) {
  const s = await readSession(req.cookies.get(COOKIE)?.value);
  const { pathname } = req.nextUrl;
  if (!s) return NextResponse.redirect(new URL("/login", req.url));
  if (pathname.startsWith("/admin") && s.role !== "OWNER") return NextResponse.redirect(new URL("/worker", req.url));
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*", "/worker/:path*"] };
