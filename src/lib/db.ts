import { PrismaClient } from "@prisma/client";

// Supabase's transaction pooler (port 6543) needs Prisma's pgbouncer mode.
function datasourceUrl() {
  const url = process.env.DATABASE_URL;
  if (!url || !url.includes(":6543/") || url.includes("pgbouncer=true")) return url;
  return url + (url.includes("?") ? "&" : "?") + "pgbouncer=true&connection_limit=1";
}

const g = globalThis as unknown as { prisma?: PrismaClient };
export const db = g.prisma ?? new PrismaClient({ datasourceUrl: datasourceUrl() });
if (process.env.NODE_ENV !== "production") g.prisma = db;
