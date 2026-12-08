import "server-only";

/**
 * Talks to Supabase Storage in the portal's own Supabase project (free tier: 1 GB of files,
 * separate from the 500 MB database). Used for nightly backups and job/inspection photos.
 * Needs SUPABASE_SERVICE_ROLE_KEY (Supabase > Project Settings > API keys > secret / service_role).
 * The project URL is worked out from DATABASE_URL (pooler user "postgres.<project-ref>"), or set SUPABASE_URL.
 */
function cfg() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  let url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "") ?? "";
  if (!url) {
    const ref = process.env.DATABASE_URL?.match(/\/\/postgres\.([a-z0-9]+)[:@]/)?.[1] ?? process.env.DATABASE_URL?.match(/@db\.([a-z0-9]+)\.supabase\.co/)?.[1];
    if (ref) url = `https://${ref}.supabase.co`;
  }
  return { url, key };
}

export const storeReady = () => { const c = cfg(); return Boolean(c.url && c.key); };

export async function sb(path: string, init: RequestInit = {}) {
  const { url, key } = cfg();
  const res = await fetch(`${url}/storage/v1${path}`, { ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, ...init.headers }, cache: "no-store" });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Supabase Storage ${res.status}: ${body.slice(0, 200)}`);
  }
  return res;
}

export const json = (body: unknown) => ({ method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });

const made = new Set<string>();
/** Creates a private bucket the first time it's used. */
export async function ensureBucket(bucket: string) {
  if (made.has(bucket)) return;
  try { await sb(`/bucket/${bucket}`); } catch {
    try { await sb("/bucket", json({ id: bucket, name: bucket, public: false })); } catch (e) {
      if (!/already exists|409|Duplicate/i.test(String(e))) throw e;
    }
  }
  made.add(bucket);
}
