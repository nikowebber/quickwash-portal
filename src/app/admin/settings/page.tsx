import { redirect } from "next/navigation";

// Settings moved into Preferences (like Urable).
export default function SettingsPage() {
  redirect("/admin/preferences");
}
