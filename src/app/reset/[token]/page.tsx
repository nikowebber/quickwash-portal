import type { Metadata } from "next";
import { LinkPage } from "@/app/invite/LinkPage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reset password | Quickwash", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  return <LinkPage token={(await params).token} kind="reset" />;
}
