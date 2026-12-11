import { PrismaClient } from "@prisma/client";

// Supabase's transaction pooler (port 6543) needs Prisma's pgbouncer mode.
// 5 connections lets a page's queries run side by side instead of one after another.
function datasourceUrl() {
  const url = process.env.DATABASE_URL;
  if (!url || !url.includes(":6543/")) return url;
  const u = new URL(url);
  u.searchParams.set("pgbouncer", "true");
  u.searchParams.set("connection_limit", "5");
  return u.toString();
}

// Image bytes are only loaded where they're served (the /api/media routes ask for them by name).
const make = () => new PrismaClient({ datasourceUrl: datasourceUrl(), omit: { service: { photo: true }, settings: { logo: true } } });
const g = globalThis as unknown as { prisma?: ReturnType<typeof make> };
export const db = g.prisma ?? make();
if (process.env.NODE_ENV !== "production") g.prisma = db;
