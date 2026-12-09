"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "./Icon";

/**
 * An address box that suggests real addresses as you type and then checks the
 * address is a real place.
 *  - Suggestions: Photon (photon.komoot.io), free, no key, OpenStreetMap data, biased to Fairfield County.
 *  - Check: /api/address/verify, which asks the free US Census geocoder.
 * With `strict` (public booking page), an address that can't be found needs a
 * "This address is correct" tick, sent as `<name>Confirmed=on`.
 */
type Check =
  | { status: "idle" | "checking" | "error" }
  | { status: "notfound" }
  | { status: "ok"; address: string; lat: number; lng: number };

type Suggestion = { label: string; hasNumber: boolean };

const STATES: Record<string, string> = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE",
  "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA",
  Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN",
  Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ",
  "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR",
  Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT",
  Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY",
};

type PhotonProps = {
  housenumber?: string; street?: string; name?: string; osm_key?: string; city?: string; town?: string; village?: string;
  district?: string; locality?: string; county?: string; state?: string; postcode?: string; countrycode?: string;
};

/** Turns Photon results into one-line US addresses. Keeps the house number the person typed when the map only knows the street. */
export function toSuggestions(features: { properties: PhotonProps }[], typed: string): Suggestion[] {
  const typedNumber = typed.trim().match(/^(\d+[A-Za-z]?)\s/)?.[1];
  const out: Suggestion[] = [];
  for (const { properties: p } of features) {
    if (p.countrycode && p.countrycode !== "US") continue;
    const street = p.street ?? (p.osm_key === "highway" ? p.name : undefined);
    if (!street) continue;
    const number = p.housenumber ?? typedNumber;
    const town = p.city ?? p.town ?? p.village ?? p.locality ?? p.district ?? p.county;
    const state = p.state ? STATES[p.state] ?? p.state : undefined;
    const label = [`${number ? number + " " : ""}${street}`, town, [state, p.postcode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    if (!out.some((s) => s.label === label)) out.push({ label, hasNumber: Boolean(number) });
  }
  return out.slice(0, 5);
}

/** Same address apart from case, punctuation, a missing ZIP or a spelled-out street type. */
function sameAddress(a: string, b: string) {
  const norm = (s: string) =>
    s.toLowerCase().replace(/\b\d{5}(-\d{4})?\b/g, "").replace(/\bstreet\b/g, "st").replace(/\bavenue\b/g, "ave").replace(/\broad\b/g, "rd")
      .replace(/\bdrive\b/g, "dr").replace(/\blane\b/g, "ln").replace(/\bcourt\b/g, "ct").replace(/\bplace\b/g, "pl").replace(/\bboulevard\b/g, "blvd")
      .replace(/\bconnecticut\b/g, "ct").replace(/[^a-z0-9]/g, "");
  return norm(a) === norm(b) || norm(a).startsWith(norm(b)) || norm(b).startsWith(norm(a));
}

export function AddressInput({
  name, defaultValue = "", placeholder, required, label, className = "input", strict, autoComplete = "street-address",
}: { name: string; defaultValue?: string; placeholder?: string; required?: boolean; label?: string; className?: string; strict?: boolean; autoComplete?: string }) {
  const [value, setValue] = useState(defaultValue);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [check, setCheck] = useState<Check>({ status: "idle" });
  const [confirmed, setConfirmed] = useState(false);
  const checkedFor = useRef(defaultValue.trim()); // an address that was already saved isn't re-checked until it changes
  const typing = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  // Suggestions while typing.
  useEffect(() => {
    if (!typing.current) return;
    const q = value.trim();
    if (q.length < 4) { setItems([]); return; }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q, limit: "8", lang: "en", lat: "41.1", lon: "-73.45" });
        const r = await fetch(`https://photon.komoot.io/api/?${params}`, { signal: ctrl.signal });
        if (!r.ok) return;
        const data = await r.json();
        const list = toSuggestions(data.features ?? [], q);
        setItems(list);
        setActive(-1);
        // Answers that arrive after the person left the field stay closed.
        setOpen(list.length > 0 && document.activeElement === inputRef.current);
      } catch { /* offline or cancelled: just no suggestions */ }
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [value]);

  async function verify(text: string) {
    const q = text.trim();
    if (!q) { checkedFor.current = ""; setCheck({ status: "idle" }); return; }
    if (q === checkedFor.current) return;
    checkedFor.current = q;
    setConfirmed(false);
    setCheck({ status: "checking" });
    try {
      const r = await fetch(`/api/address/verify?q=${encodeURIComponent(q)}`);
      const data = (await r.json()) as Check;
      if (checkedFor.current === q) setCheck(data);
    } catch {
      if (checkedFor.current === q) setCheck({ status: "error" });
    }
  }

  function pick(s: Suggestion) {
    typing.current = false;
    setValue(s.label);
    setItems([]);
    setOpen(false);
    verify(s.label);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || !items.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => (i + 1) % items.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (i <= 0 ? items.length - 1 : i - 1)); }
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(items[active]); }
    else if (e.key === "Escape") setOpen(false);
  }

  const input = (
    <input
      ref={inputRef}
      name={name}
      value={value}
      required={required}
      placeholder={placeholder}
      autoComplete={autoComplete}
      className={label ? undefined : `${className} w-full`}
      role="combobox"
      aria-expanded={open}
      aria-controls={listId}
      aria-autocomplete="list"
      onChange={(e) => { typing.current = true; setValue(e.target.value); if (check.status !== "idle" && e.target.value.trim() !== checkedFor.current) setCheck({ status: "idle" }); }}
      onKeyDown={onKeyDown}
      onFocus={() => items.length && setOpen(true)}
      onBlur={() => { typing.current = false; setTimeout(() => { setOpen(false); verify(value); }, 150); }}
    />
  );

  const mapLink = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

  return (
    <div className="relative">
      {label ? <label className="field"><span>{label}</span>{input}</label> : input}
      {open && items.length > 0 && (
        <ul id={listId} role="listbox" className="absolute left-0 right-0 z-30 mt-1 overflow-hidden rounded-lg bg-white text-left shadow-lg ring-1 ring-slate-200">
          {items.map((s, i) => (
            <li key={s.label} role="option" aria-selected={i === active}>
              <button
                type="button"
                className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-ink ${i === active ? "bg-slate-100" : "hover:bg-slate-50"}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(s)}
              >
                <Icon name="pin" className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{s.label.split(", ")[0]}</span>
                  <span className="block truncate text-xs text-muted">{s.label.split(", ").slice(1).join(", ")}</span>
                </span>
              </button>
            </li>
          ))}
          <li className="border-t border-slate-100 px-3 py-1 text-right text-[10px] text-slate-400">© OpenStreetMap contributors</li>
        </ul>
      )}
      <div aria-live="polite" className="text-left">
        {check.status === "checking" && <p className="mt-1 px-1 text-xs text-slate-400">Checking address…</p>}
        {check.status === "ok" && (sameAddress(value, check.address) ? (
          <p className="mt-1 flex items-center gap-1 px-1 text-xs text-emerald-700">
            <Icon name="check" className="h-3.5 w-3.5" /> Address found
            <a href={mapLink(check.address)} target="_blank" rel="noreferrer" className="ml-1 text-slate-500 underline">View map</a>
          </p>
        ) : (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 px-1 text-xs text-slate-600">
            <span className="flex items-center gap-1 text-emerald-700"><Icon name="check" className="h-3.5 w-3.5" /> Found:</span>
            <span className="font-medium text-ink">{check.address}</span>
            <button type="button" className="font-semibold text-brand underline" onClick={() => { typing.current = false; checkedFor.current = check.address; setValue(check.address); }}>Use this</button>
          </p>
        ))}
        {check.status === "notfound" && (
          <div className="mt-1 rounded-md bg-amber-50 px-2.5 py-2 text-xs text-amber-800 ring-1 ring-amber-200">
            We couldn&apos;t find this address on the map. Check the house number, street and town.
            {strict && (
              <label className="mt-1.5 flex items-center gap-2 font-medium">
                <input type="checkbox" name={`${name}Confirmed`} checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="h-4 w-4" />
                This address is correct
              </label>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
