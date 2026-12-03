import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { DetailHeader } from "@/components/DetailHeader";
import { EditCard, Field, FlagRow, InfoRow, Toggle } from "@/components/EditCard";
import { saveEmployee, setEmployeePassword } from "../../actions";

export const dynamic = "force-dynamic";

export default async function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const isNew = id === "new";
  const u = isNew ? null : await db.user.findUnique({ where: { id } });
  if (!isNew && !u) notFound();
  return (
    <div>
      <DetailHeader title={u?.name ?? "New Employee"} back="/admin/team" />
      <div className="mx-auto max-w-3xl space-y-3">
        <EditCard
          title="Employee Info"
          action={saveEmployee}
          startOpen={isNew}
          view={u && (
            <>
              <InfoRow label="Name">{u.name}</InfoRow>
              <InfoRow label="Phone Number">{u.phone}</InfoRow>
              <InfoRow label="Email (login)">{u.email}</InfoRow>
              <InfoRow label="Hourly Rate">{u.hourlyRate ? `${money(u.hourlyRate)}/hr` : ""}</InfoRow>
              <InfoRow label="Commission Rate">{u.payRate ? `${u.payRate}% of each job` : ""}</InfoRow>
              <InfoRow label="Role">{u.role === "OWNER" ? "Admin (full access)" : "Crew (crew app: their own jobs only)"}</InfoRow>
              <div className="flex items-center justify-between border-b border-slate-100 py-2.5"><span className="text-[15px]">Calendar color</span><span className="h-6 w-6 rounded-full" style={{ background: u.color }} /></div>
              <FlagRow label="Enabled (can log in)" on={u.active} />
              <InfoRow label="Notes">{u.staffNotes}</InfoRow>
            </>
          )}
          form={
            <>
              {u && <input type="hidden" name="id" value={u.id} />}
              <Field label="Name"><input name="name" required defaultValue={u?.name} /></Field>
              <Field label="Phone Number"><input name="phone" type="tel" defaultValue={u?.phone ?? ""} /></Field>
              <Field label="Email (they log in with this)"><input name="email" type="email" required defaultValue={u?.email} /></Field>
              {isNew && <Field label="Password (6+ characters)"><input name="password" type="password" minLength={6} required autoComplete="new-password" /></Field>}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Hourly Rate ($)"><input name="hourlyRate" inputMode="decimal" defaultValue={u?.hourlyRate ? (u.hourlyRate / 100).toFixed(2) : ""} /></Field>
                <Field label="Commission Rate (%)"><input name="payRate" type="number" min={0} max={100} defaultValue={u?.payRate ?? 0} /></Field>
              </div>
              <Field label="Role"><select name="role" defaultValue={u?.role ?? "WORKER"}><option value="WORKER">Crew</option><option value="OWNER">Admin</option></select></Field>
              <Field label="Calendar color"><input name="color" type="color" defaultValue={u?.color ?? "#6EC1E4"} className="h-12 !p-1" /></Field>
              <Toggle name="active" label="Enabled (can log in)" defaultChecked={u?.active ?? true} />
              <Field label="Notes"><textarea name="staffNotes" rows={3} defaultValue={u?.staffNotes ?? ""} /></Field>
            </>
          }
        />
        {u && (
          <EditCard
            title="Password"
            action={setEmployeePassword}
            view={<p className="text-[15px] text-muted">Tap the pencil to set a new password for {u.name.split(" ")[0]}.</p>}
            form={<><input type="hidden" name="id" value={u.id} /><Field label="New password (6+ characters)"><input name="password" type="password" minLength={6} required autoComplete="new-password" /></Field></>}
          />
        )}
      </div>
    </div>
  );
}
