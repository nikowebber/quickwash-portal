import { PrismaClient } from "@prisma/client";

// Supabase's transaction pooler (port 6543) needs Prisma's pgbouncer mode.
function datasourceUrl() {
  const url = process.env.DATABASE_URL;
  if (!url || !url.includes(":6543/") || url.includes("pgbouncer=true")) return url;
  return url + (url.includes("?") ? "&" : "?") + "pgbouncer=true&connection_limit=1";
}

// Image bytes are only loaded where they're served (the /api/media routes ask for them by name).
const make = () => new PrismaClient({ datasourceUrl: datasourceUrl(), omit: { service: { photo: true }, settings: { logo: true } } });
const g = globalThis as unknown as { prisma?: ReturnType<typeof make> };
export const db = g.prisma ?? make();
if (process.env.NODE_ENV !== "production") g.prisma = db;
