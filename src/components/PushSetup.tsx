"use client";
import { useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription, sendTestPush } from "@/lib/pushActions";

type State = "loading" | "off" | "on" | "denied" | "install" | "unsupported" | "unconfigured";

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
const deviceName = () => {
  const ua = navigator.userAgent;
  const os = /iphone/i.test(ua) ? "iPhone" : /ipad/i.test(ua) ? "iPad" : /android/i.test(ua) ? "Android" : /mac/i.test(ua) ? "Mac" : /windows/i.test(ua) ? "Windows" : "Device";
  const br = /edg\//i.test(ua) ? "Edge" : /chrome|crios/i.test(ua) ? "Chrome" : /firefox|fxios/i.test(ua) ? "Firefox" : /safari/i.test(ua) ? "Safari" : "";
  return [os, br].filter(Boolean).join(" · ");
};

async function registration() {
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

function usePush(publicKey: string) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!publicKey) return setState("unconfigured");
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) return setState(isIOS() && !standalone() ? "install" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await registration();
      const sub = await reg.pushManager.getSubscription();
      if (sub && Notification.permission === "granted") {
        // Re-save on every open: covers a rotated subscription or someone else logging in on this phone.
        savePushSubscription(sub.toJSON() as never, deviceName()).catch(() => {});
        setState("on");
      } else setState("off");
    })().catch(() => setState("unsupported"));
  }, [publicKey]);

  async function enable() {
    setBusy(true); setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = await registration();
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) }));
      const r = await savePushSubscription(sub.toJSON() as never, deviceName());
      if (!r.ok) throw new Error("save");
      setState("on");
      await sendTestPush();
      setMsg("Alerts are on. We just sent a test alert to this phone.");
    } catch {
      setMsg("Couldn't turn on alerts. Please try again.");
    } finally { setBusy(false); }
  }

  async function disable() {
    setBusy(true); setMsg(null);
    try {
      const reg = await registration();
      const sub = await reg.pushManager.getSubscription();
      if (sub) { await removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
      setState("off");
    } finally { setBusy(false); }
  }

  async function test() {
    setBusy(true); setMsg(null);
    try {
      const r = await sendTestPush();
      setMsg(r.sent ? "Test alert sent. It should pop up in a few seconds." : "No alert went out. Turn alerts off and on again.");
    } finally { setBusy(false); }
  }

  return { state, busy, msg, enable, disable, test };
}

function InstallSteps() {
  return (
    <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">
      <li>Open this page in <b className="text-ink">Safari</b>.</li>
      <li>Tap the <b className="text-ink">Share</b> button (square with an arrow), then <b className="text-ink">Add to Home Screen</b>.</li>
      <li>Open Quickwash from the new home-screen icon and come back here to turn on alerts.</li>
    </ol>
  );
}

/** Full card for Preferences > Notifications and the crew app. */
export function PushCard({ publicKey, isOwner }: { publicKey: string; isOwner: boolean }) {
  const p = usePush(publicKey);
  return (
    <div className="space-y-2">
      {p.state === "loading" && <p className="text-sm text-muted">Checking this phone…</p>}
      {p.state === "unconfigured" && (
        <p className="text-sm text-muted">{isOwner ? "Push alerts need two keys added in Vercel first (see Integrations)." : "Alerts aren't set up yet. Ask the owner."}</p>
      )}
      {p.state === "install" && (<><p className="text-[15px]">On iPhone, alerts only work from the home-screen app.</p><InstallSteps /></>)}
      {p.state === "unsupported" && <p className="text-sm text-muted">This browser can&apos;t get alerts. On iPhone, use the home-screen app (iOS 16.4 or newer). On Android, use Chrome.</p>}
      {p.state === "denied" && (
        <p className="text-sm text-muted">Alerts are blocked on this phone. On iPhone go to <b className="text-ink">Settings › Notifications › Quickwash</b> and allow them. On Android, tap the lock icon next to the address, then <b className="text-ink">Permissions › Notifications</b>.</p>
      )}
      {p.state === "off" && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex-1 text-[15px]">Alerts are off on this phone.</p>
          <button type="button" onClick={p.enable} disabled={p.busy} className="btn-primary">{p.busy ? "Turning on…" : "Turn on alerts"}</button>
        </div>
      )}
      {p.state === "on" && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex-1 text-[15px] font-medium text-emerald-700">Alerts are on for this phone.</p>
          <button type="button" onClick={p.test} disabled={p.busy} className="btn-ghost">Send test</button>
          <button type="button" onClick={p.disable} disabled={p.busy} className="btn-text">Turn off</button>
        </div>
      )}
      {p.msg && <p className="text-sm text-muted">{p.msg}</p>}
    </div>
  );
}

/** Small prompt at the top of the app until alerts are on (or dismissed). */
export function PushBanner({ publicKey, settingsHref }: { publicKey: string; settingsHref?: string }) {
  const p = usePush(publicKey);
  const [hidden, setHidden] = useState(true);
  useEffect(() => { setHidden(localStorage.getItem("qw-push-banner") === "hide"); }, []);
  if (hidden || !(p.state === "off" || p.state === "install")) return null;
  const close = () => { localStorage.setItem("qw-push-banner", "hide"); setHidden(true); };
  return (
    <div className="mb-3 rounded-lg border border-[#eaeaea] bg-white p-3 text-sm">
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <div className="font-medium text-ink">Get alerts for new jobs and changes</div>
          {p.state === "install" ? <InstallSteps /> : <p className="text-muted">Turn on push alerts for this phone. You can choose which ones{settingsHref ? " in Preferences" : ""}.</p>}
        </div>
        <button type="button" onClick={close} aria-label="Dismiss" className="px-1 text-lg leading-none text-muted">×</button>
      </div>
      {p.state === "off" && (
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={p.enable} disabled={p.busy} className="btn-primary">{p.busy ? "Turning on…" : "Turn on alerts"}</button>
          <button type="button" onClick={close} className="btn-text">Not now</button>
        </div>
      )}
      {p.msg && <p className="mt-2 text-muted">{p.msg}</p>}
    </div>
  );
}
