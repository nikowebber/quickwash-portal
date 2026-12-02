// Runs `prisma migrate deploy` during the build.
// Supabase's transaction pooler (port 6543) can't run migrations, so use the
// same pooler host in session mode (port 5432) for this step.
import { existsSync } from "node:fs";
import { execSync } from "node:child_process";

if (!process.env.DATABASE_URL && existsSync(".env")) process.loadEnvFile(".env");

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Add it in Vercel → Settings → Environment Variables.");
  process.exit(1);
}
const migrateUrl = process.env.DIRECT_URL || url.replace(/:6543\//, ":5432/").replace(/[?&]pgbouncer=true/, "");
execSync("prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: migrateUrl } });
