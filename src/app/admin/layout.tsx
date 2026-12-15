import { requireOwner } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { AdminShell } from "./AdminShell";
import { logout } from "../login/actions";
import { pushConfig } from "@/lib/push";
import { PushBanner } from "@/components/PushSetup";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await requireOwner();
  const [settings, user] = await Promise.all([getSettings(), db.user.findUnique({ where: { id: s.uid }, select: { id: true, name: true, color: true, avatarAt: true } })]);
  const me = user ?? { id: s.uid, name: s.name, color: "#6EC1E4", avatarAt: null };
  // Branding > Primary Color recolors the header and buttons.
  const brand = /^#[0-9a-f]{6}$/i.test(settings.primaryColor) ? settings.primaryColor : "#3a87de";
  return (
    <div className="theme-mono min-h-dvh bg-canvas font-sans" style={{ ["--color-brand" as string]: brand, ["--color-brand-700" as string]: `color-mix(in srgb, ${brand} 82%, black)` }}>
      <AdminShell me={me} business={settings.businessName} logout={logout} banner={<PushBanner publicKey={pushConfig().publicKey} settingsHref="/admin/preferences/notifications" />}>{children}</AdminShell>
    </div>
  );
}
