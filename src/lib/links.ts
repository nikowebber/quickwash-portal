export const telHref = (p?: string | null) => (p ? `tel:${p.replace(/[^\d+]/g, "")}` : undefined);
export const smsHref = (p?: string | null, body?: string) =>
  p ? `sms:${p.replace(/[^\d+]/g, "")}${body ? `?&body=${encodeURIComponent(body)}` : ""}` : undefined;
export const mapsHref = (addr?: string | null) => (addr ? `https://maps.google.com/?q=${encodeURIComponent(addr)}` : undefined);
export const firstName = (n: string) => n.split(" ")[0];
