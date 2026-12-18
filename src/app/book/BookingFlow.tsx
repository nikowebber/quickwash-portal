"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { SMS_CONSENT_TEXT, SMS_TERMS_PATH } from "@/lib/consent";
import { format } from "date-fns";
import { moneyShort as money } from "@/lib/format";
import { minsLabel } from "@/lib/time";
import { getSlots, submitBooking } from "./actions";
import { AddressInput } from "@/components/AddressInput";
import { isStaleDeploy } from "@/lib/staleDeploy";
import { scrollParentTo } from "./EmbedResize";
import { allowedWith } from "@/lib/addons";

type Svc = { id: string; name: string; description: string | null; priceStandard: number; priceLarge: number | null; isPackage: boolean; durationMins: number; requiresIds: string[] };

export function BookingFlow({ services, days: dayList, phone, business = "Quickwash", embed = false, approval = true }: { services: Svc[]; days: string[]; phone: string; business?: string; embed?: boolean; approval?: boolean }) {
  const packages = services.filter((s) => s.isPackage);
  const [pkg, setPkg] = useState<string>("");
  const addons = services.filter((s) => !s.isPackage && allowedWith(s, [pkg]));
  const [size, setSize] = useState<"STANDARD" | "LARGE">("STANDARD");
  const [extras, setExtras] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<number[] | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<number | null>(null);
  const [appointment, setAppointment] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);
  const doneRef = useRef<HTMLDivElement>(null);
  const [pending, start] = useTransition();
  const ids = useMemo(() => (pkg ? [pkg, ...extras] : []), [pkg, extras]);
  const price = (s: Svc) => (size === "LARGE" && s.priceLarge != null ? s.priceLarge : s.priceStandard);
  const total = services.filter((s) => ids.includes(s.id)).reduce((t, s) => t + price(s), 0);

  const days = useMemo(() => dayList.map((d) => new Date(d + "T12:00:00")), [dayList]);

  useEffect(() => {
    if (!date || !ids.length) return;
    setSlots(null);
    setMinutes(null);
    getSlots(date, ids).then(setSlots);
  }, [date, ids]);

  useEffect(() => { if (done && embed) scrollParentTo(doneRef.current); }, [done, embed]);

  if (done)
    return (
      <div ref={doneRef} className="card p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-600">✓</div>
        <h2 className="mt-4 text-2xl font-bold text-navy">{requested ? "Request sent!" : "You're booked!"}</h2>
        <p className="mt-2 text-slate-600">
          {format(new Date(date + "T12:00:00"), "EEEE, MMMM d")} at {minsLabel(minutes!)}. {requested ? "We'll text you once it's approved." : "We'll text you to confirm the location before we arrive."}
        </p>
        {appointment && !requested && <a href={appointment} target={embed ? "_blank" : undefined} className="btn-primary mt-5">View your appointment</a>}
        <p className="mt-1 text-sm text-slate-400">Booking #{done} · Questions? Text {phone}</p>
      </div>
    );

  function submit(fd: FormData) {
    setError("");
    start(async () => {
      let r: Awaited<ReturnType<typeof submitBooking>>;
      try {
        r = await submitBooking({
        serviceIds: ids, size, date, minutes: minutes!,
        name: String(fd.get("name")), phone: String(fd.get("phone")), email: String(fd.get("email") ?? ""),
        address: String(fd.get("address")), addressConfirmed: fd.get("addressConfirmed") === "on", year: String(fd.get("year") ?? ""), make: String(fd.get("make")),
        model: String(fd.get("model") ?? ""), color: String(fd.get("color") ?? ""), notes: String(fd.get("notes") ?? ""),
        website: String(fd.get("website") ?? ""),
        });
      } catch (err) {
        setError(isStaleDeploy(err) ? "This page is out of date. Please reload it and book again." : "Couldn't book. Check your connection and try again.");
        return;
      }
      if (r.ok) { setDone(r.number); setAppointment(r.appointment); setRequested(r.requested); }
      else setError(r.error);
    });
  }

  return (
    <div className="space-y-4">
      <Step n={1} title="Choose your package">
        <div className="mb-3 inline-flex rounded-lg bg-slate-100 p-1 text-sm">
          {(["STANDARD", "LARGE"] as const).map((s) => (
            <button key={s} type="button" onClick={() => setSize(s)} className={`rounded-md px-4 py-1.5 font-medium ${size === s ? "bg-white text-navy shadow" : "text-slate-500"}`}>
              {s === "STANDARD" ? "Sedan / Coupe / SUV" : "Large SUV / Truck"}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {packages.map((p) => (
            <button key={p.id} type="button" onClick={() => { setPkg(p.id); setExtras((xs) => xs.filter((x) => { const a = services.find((y) => y.id === x); return a && allowedWith(a, [p.id]); })); }} className={`rounded-xl p-4 text-left ring-2 transition ${pkg === p.id ? "bg-navy text-white ring-navy" : "bg-white ring-slate-200 hover:ring-sky"}`}>
              <div className="font-display font-bold">{p.name}</div>
              <div className={`font-display text-2xl font-extrabold ${pkg === p.id ? "text-gold" : "text-navy"}`}>{money(price(p))}</div>
              <p className={`mt-1 text-xs leading-relaxed ${pkg === p.id ? "text-white/75" : "text-slate-500"}`}>{p.description}</p>
            </button>
          ))}
        </div>
      </Step>

      {pkg && addons.length > 0 && (
        <Step n={2} title="Add-ons (optional)">
          <div className="grid gap-2 sm:grid-cols-2">
            {addons.map((a) => (
              <label key={a.id} className={`flex cursor-pointer gap-3 rounded-lg p-3 ring-1 ${extras.includes(a.id) ? "bg-sky/10 ring-sky-600" : "ring-slate-200"}`}>
                <input type="checkbox" className="mt-1" checked={extras.includes(a.id)} onChange={(e) => setExtras(e.target.checked ? [...extras, a.id] : extras.filter((x) => x !== a.id))} />
                <span className="flex-1">
                  <span className="flex justify-between font-medium text-navy"><span>{a.name}</span><span>+{money(price(a))}</span></span>
                  {a.description && <span className="block text-xs text-slate-500">{a.description}</span>}
                </span>
              </label>
            ))}
          </div>
        </Step>
      )}

      {pkg && (
        <Step n={3} title="Pick a day & time">
          {days.length === 0 && <p className="text-sm text-slate-500">No open days right now. Text {phone}.</p>}
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
            {days.map((d) => {
              const iso = format(d, "yyyy-MM-dd");
              return (
                <button key={iso} type="button" onClick={() => setDate(iso)} className={`w-16 shrink-0 rounded-lg py-2 text-center ring-1 ${date === iso ? "bg-navy text-white ring-navy" : "bg-white ring-slate-200"}`}>
                  <div className="text-[11px] uppercase opacity-70">{format(d, "EEE")}</div>
                  <div className="font-display text-xl font-bold">{format(d, "d")}</div>
                  <div className="text-[11px] opacity-70">{format(d, "MMM")}</div>
                </button>
              );
            })}
          </div>
          {date && (
            <div className="mt-3">
              {slots === null ? <p className="text-sm text-slate-400">Checking availability…</p>
                : slots.length === 0 ? <p className="text-sm text-slate-500">We&apos;re fully booked that day. Please try another.</p>
                : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {slots.map((m) => (
                      <button key={m} type="button" onClick={() => setMinutes(m)} className={`rounded-md py-2 text-sm font-medium ring-1 ${minutes === m ? "bg-gold text-navy ring-gold-600" : "bg-white ring-slate-200 hover:ring-sky"}`}>{minsLabel(m)}</button>
                    ))}
                  </div>
                )}
            </div>
          )}
        </Step>
      )}

      {minutes !== null && (
        <Step n={4} title="Your details">
          <form action={submit} className="grid gap-3 sm:grid-cols-2">
            <input name="name" required placeholder="Full name *" className="input" autoComplete="name" />
            <div>
              <input name="phone" required type="tel" placeholder="Mobile phone *" className="input w-full" autoComplete="tel" />
              <p className="mt-1 px-1 text-[11px] leading-snug text-slate-400">{SMS_CONSENT_TEXT(business)} <a href={SMS_TERMS_PATH} target="_blank" className="underline">Terms</a> · <a href="/privacy" target="_blank" className="underline">Privacy</a></p>
            </div>
            <input name="email" type="email" placeholder="Email" className="input sm:col-span-2" autoComplete="email" />
            <div className="sm:col-span-2"><AddressInput name="address" required strict placeholder="Where should we come? (street, town) *" /></div>
            <div className="grid grid-cols-4 gap-2 sm:col-span-2">
              <input name="year" placeholder="Year" className="input" inputMode="numeric" />
              <input name="make" required placeholder="Make *" className="input" />
              <input name="model" placeholder="Model" className="input" />
              <input name="color" placeholder="Color" className="input" />
            </div>
            <textarea name="notes" rows={2} placeholder="Anything we should know? Gate code, pet hair, water access…" className="input sm:col-span-2" />
            <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-4 sm:col-span-2">
              <div>
                <div className="text-sm text-slate-500">{format(new Date(date + "T12:00:00"), "EEE, MMM d")} · {minsLabel(minutes)}</div>
                <div className="font-display text-2xl font-extrabold text-navy">{money(total)}</div>
                <div className="text-xs text-slate-400">Pay after the service</div>
              </div>
              <button className="btn-gold px-8 py-3 text-base" disabled={pending}>{pending ? "Sending…" : approval ? "Request booking" : "Book it"}</button>
            </div>
            {error && <p className="text-sm text-rose-600 sm:col-span-2">{error}</p>}
          </form>
        </Step>
      )}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="mb-3 flex items-center gap-2 font-bold text-navy">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold text-xs text-navy">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}
