import Link from "next/link";
import { db } from "@/lib/db";
import { fmtDate, fmtTime } from "@/lib/format";
import { storeReady, KEEP, listBackups } from "@/lib/backupStore";
import { Icon } from "@/components/Icon";
import { FREE_BYTES, photoUsage } from "@/lib/photoStore";
import { backupNow, movePhotosNow } from "./actions";

export const dynamic = "force-dynamic";

const size = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

export default async function BackupsPage({ searchParams }: { searchParams: Promise<{ err?: string; saved?: string }> }) {
  const { err, saved } = await searchParams;
  const [customers, jobs, payments] = await Promise.all([db.customer.count(), db.job.count(), db.payment.count()]);
  const ready = storeReady();
  const photos = await photoUsage();
  const pct = Math.min(100, (photos.bytes / FREE_BYTES) * 100);
  // ~200 KB a photo until there are enough real ones to average
  const avg = photos.count >= 50 ? photos.bytes / photos.count : 200_000;
  const room = Math.max(0, Math.floor((FREE_BYTES - photos.bytes) / avg));
  let backups: Awaited<ReturnType<typeof listBackups>> = [];
  let listErr: string | null = null;
  if (ready) { try { backups = await listBackups(); } catch (e) { listErr = e instanceof Error ? e.message : "Couldn't read backups."; } }
  const last = backups[0];

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="page-title px-1">Backups &amp; Imports</h1>
      <p className="px-1 text-sm text-muted">A copy of all your customers, vehicles, jobs, payments and settings. The spreadsheets open in Excel, Numbers or Google Sheets.</p>
      {err && <div className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">{err}</div>}
      {saved && <div className="rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Backup saved.</div>}

      <section className="card p-4">
        <h2 className="h-card">Download everything</h2>
        <p className="mt-1 text-sm text-muted">{customers} customers, {jobs} jobs and {payments} payments, as one .zip file.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href="/api/backup/download" className="btn-primary"><Icon name="doc" className="h-4 w-4" /> Download backup</a>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="h-card">Photos</h2>
        <p className="mt-1 text-sm text-muted">
          {ready
            ? "Job and inspection photos are kept privately in your Supabase project's file storage (free up to 1 GB, separate from the database). Only you and the crew on that job can see them."
            : "Photos are kept in the database for now. Turn on daily backups below and new photos go to your Supabase project's free 1 GB file storage instead."}
        </p>
        <div className="mt-3 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-ink" style={{ width: `${Math.max(pct, photos.count ? 1 : 0)}%` }} /></div>
        <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-sm">
          <span><b>{photos.count.toLocaleString()}</b> photos · {size(photos.bytes)} of 1 GB</span>
          <span className="text-muted">Room for about {room.toLocaleString()} more</span>
        </div>
        {ready && photos.inDb > 0 && (
          <form action={movePhotosNow} className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            {photos.inDb} older photo{photos.inDb === 1 ? " is" : "s are"} still in the database ({size(photos.inDbBytes)}). They move over by themselves each night, or <button className="font-semibold underline">move them now</button>.
          </form>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <a href="/api/backup/photos" className="btn-ghost"><Icon name="download" className="h-4 w-4" /> Download all photos</a>
          <a href={`/api/backup/photos?year=${new Date().getFullYear()}`} className="btn-text px-2">Just {new Date().getFullYear()}</a>
        </div>
        <p className="mt-2 text-xs text-muted">The nightly backup doesn&apos;t copy photos (they&apos;d fill the free space fast). Download them here every so often to keep your own copy.</p>
      </section>

      <section className="card">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="h-card">Automatic daily backups</h2>
          <span className={`chip ${ready && !listErr ? (last ? "bg-ok text-white" : "bg-warn text-ink") : "bg-slate-200 text-slate-600"}`}>{!ready ? "Off" : listErr ? "Problem" : last ? "On" : "Waiting for first"}</span>
        </div>
        <div className="p-4 text-sm">
          {!ready ? (
            <div className="space-y-2">
              <p>Turn on a free backup every night at 3 AM, kept for {KEEP} days, stored privately in your Supabase project (free storage, nothing new to pay for). One time setup:</p>
              <ol className="list-decimal space-y-1 pl-5 text-muted">
                <li>In Supabase, open your project, then <b className="text-ink">Project Settings</b> &gt; <b className="text-ink">API Keys</b>, and copy the <b className="text-ink">secret</b> (service_role) key.</li>
                <li>In Vercel, add it under Settings &gt; Environment Variables as <b className="text-ink">SUPABASE_SERVICE_ROLE_KEY</b> (Production), then redeploy.</li>
              </ol>
            </div>
          ) : listErr ? (
            <p className="text-rose-700">{listErr}</p>
          ) : (
            <>
              <p className="text-muted">{last ? `Last backup ${fmtDate(last.uploadedAt, "MMM d")} at ${fmtTime(last.uploadedAt)}. ` : "The first one runs tonight. "}Runs every night; the last {KEEP} are kept.</p>
              <form action={backupNow} className="mt-3"><button className="btn-ghost">Back up now</button></form>
              {backups.length > 0 && (
                <ul className="mt-3 divide-y divide-slate-100 rounded-md border border-slate-200">
                  {backups.map((b) => (
                    <li key={b.pathname} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span>{fmtDate(b.uploadedAt, "EEE, MMM d, yyyy")} <span className="text-muted">· {fmtTime(b.uploadedAt)} · {size(b.size)}</span></span>
                      <a href={`/api/backup/file?p=${encodeURIComponent(b.pathname)}`} className="btn-text">Download</a>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </section>

      <section className="card p-4">
        <h2 className="h-card">Import from Urable</h2>
        <p className="mt-1 text-sm text-muted">Bring customers, vehicles, jobs, crew and payments over from Urable&apos;s Customers and Jobs exports. You see a preview first, and it&apos;s safe to run again.</p>
        <Link href="/admin/import" className="btn-ghost mt-3">Open import</Link>
      </section>
    </div>
  );
}
