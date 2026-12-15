"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { removeAvatar, setAvatar } from "@/lib/avatarActions";
import { Avatar, type AvatarUser } from "./Avatar";
import { Icon } from "./Icon";

const SIDE = 400;

/** Crops the picked photo to a centered square, 400x400 JPEG (about 30-60 KB). */
async function squareJpeg(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const out = Math.min(SIDE, side);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = out;
  canvas.getContext("2d")!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, out, out);
  bmp.close();
  return new Promise((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.85));
}

/** Tap the picture to choose a new one. */
export function AvatarPicker({ user, size = "h-20 w-20 text-3xl", compact = false }: { user: AvatarUser; size?: string; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function pick(f: File | undefined) {
    if (!f) return;
    setBusy(true); setErr("");
    try {
      const fd = new FormData();
      fd.set("userId", user.id);
      fd.set("photo", new File([await squareJpeg(f)], "avatar.jpg", { type: "image/jpeg" }));
      const r = await setAvatar(fd);
      if (r?.error) setErr(r.error); else router.refresh();
    } catch {
      setErr("Couldn't read that photo");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    await removeAvatar(user.id);
    setBusy(false);
    router.refresh();
  }

  return (
    <div className={`flex items-center ${compact ? "gap-2" : "gap-4"}`}>
      <button type="button" onClick={() => input.current?.click()} disabled={busy} className="relative shrink-0" aria-label="Change profile picture">
        <Avatar user={user} className={size} />
        <span className={`absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full border-2 border-white bg-ink text-white ${compact ? "h-5 w-5" : "h-7 w-7"}`}>
          {busy ? <span className="h-2.5 w-2.5 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Icon name="camera" className={compact ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} />}
        </span>
      </button>
      {compact ? err && <span className="text-sm text-rose-600">{err}</span> : <div className="flex flex-col items-start gap-1">
        <button type="button" onClick={() => input.current?.click()} disabled={busy} className="btn-text px-0">{user.avatarAt ? "Change photo" : "Add photo"}</button>
        {user.avatarAt && <button type="button" onClick={remove} disabled={busy} className="btn-text px-0 text-rose-600">Remove</button>}
        {err && <span className="text-sm text-rose-600">{err}</span>}
      </div>}
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}
