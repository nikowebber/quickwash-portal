import type { Metadata } from "next";
import { LinkPage } from "../LinkPage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Create your password | Quickwash", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  return <LinkPage token={(await params).token} kind="invite" />;
}
