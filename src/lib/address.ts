import "server-only";

/**
 * Checks that an address is a real place, using the free US Census Bureau geocoder
 * (no API key, no account). It knows every US street and its house-number ranges.
 * https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html
 */
export type AddressCheck =
  | { status: "ok"; address: string; lat: number; lng: number }
  | { status: "notfound" }
  | { status: "error" }; // the lookup service didn't answer: don't block anyone over it

const CENSUS = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress";

/** "12 MAIN ST, STAMFORD, CT, 06901" -> "12 Main St, Stamford, CT 06901" */
export function tidyCensusAddress(matched: string) {
  const parts = matched.split(",").map((p) => p.trim()).filter(Boolean);
  const title = (s: string) =>
    s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase())
      // Keep directions and ordinals the way people write them: NE, 3rd.
      .replace(/\b(Ne|Nw|Se|Sw)\b/g, (m) => m.toUpperCase())
      .replace(/\b(\d+)(St|Nd|Rd|Th)\b/g, (_, n, s) => n + s.toLowerCase());
  if (parts.length >= 4) {
    const [street, city, state, zip] = parts.slice(-4);
    return `${[...parts.slice(0, -4), street].map(title).join(", ")}, ${title(city)}, ${state.toUpperCase()} ${zip}`;
  }
  return parts.map(title).join(", ");
}

const cache = new Map<string, { at: number; value: AddressCheck }>();

export async function checkAddress(raw: string): Promise<AddressCheck> {
  const q = raw.replace(/\s+/g, " ").trim();
  if (q.length < 5 || !/\d/.test(q)) return { status: "notfound" }; // needs at least a house number
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.value;
  try {
    const url = `${CENSUS}?${new URLSearchParams({ address: q, benchmark: "Public_AR_Current", format: "json" })}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) return { status: "error" };
    const data = (await res.json()) as { result?: { addressMatches?: { matchedAddress: string; coordinates: { x: number; y: number } }[] } };
    const m = data.result?.addressMatches?.[0];
    const value: AddressCheck = m ? { status: "ok", address: tidyCensusAddress(m.matchedAddress), lat: m.coordinates.y, lng: m.coordinates.x } : { status: "notfound" };
    if (cache.size > 500) cache.clear();
    cache.set(key, { at: Date.now(), value });
    return value;
  } catch {
    return { status: "error" };
  }
}
