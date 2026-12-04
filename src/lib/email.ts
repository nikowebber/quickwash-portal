import "server-only";

/**
 * Email through Resend (resend.com). Turns on by itself once RESEND_API_KEY is set in Vercel.
 * EMAIL_FROM is the sender, e.g. "Quickwash <team@quickwashct.com>"; its domain must be verified in Resend.
 * Until then the portal shows a "Copy invite link" button instead of emailing.
 */
export function emailConfig() {
  const key = process.env.RESEND_API_KEY?.trim() || "";
  const from = process.env.EMAIL_FROM?.trim() || "Quickwash <team@quickwashct.com>";
  let problem: string | null = null;
  if (key && !key.startsWith("re_")) problem = "RESEND_API_KEY should start with re_.";
  return { configured: Boolean(key && !problem), key, from, problem };
}

export const emailLive = () => emailConfig().configured;

/** Send one email. Never throws. */
export async function sendEmail(to: string, subject: string, text: string, html: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const cfg = emailConfig();
  if (!cfg.configured) return { ok: false, error: "Email isn't set up yet." };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: cfg.from, to: [to], subject, text, html }),
    });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    return { ok: false, error: body?.message ?? `Resend said ${res.status}.` };
  } catch {
    return { ok: false, error: "Couldn't reach the email service." };
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Simple branded email: a few paragraphs and one big button. */
export function buttonEmail(paragraphs: string[], button: { label: string; url: string }, footer: string) {
  const text = [...paragraphs, `${button.label}: ${button.url}`, footer].join("\n\n");
  const html = `<!doctype html><html><body style="margin:0;background:#fafafa;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#171717">
<div style="max-width:480px;margin:0 auto;padding:32px 20px">
<div style="background:#fff;border:1px solid #ebebeb;border-radius:8px;padding:28px">
<div style="font-weight:700;font-size:18px;margin-bottom:16px">Quickwash</div>
${paragraphs.map((p) => `<p style="font-size:15px;line-height:1.5;margin:0 0 14px">${esc(p)}</p>`).join("")}
<p style="margin:22px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#171717;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 20px;border-radius:6px">${esc(button.label)}</a></p>
<p style="font-size:13px;line-height:1.5;color:#666;margin:0">${esc(footer)}</p>
</div></div></body></html>`;
  return { text, html };
}
