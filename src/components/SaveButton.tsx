"use client";
import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "./Icon";

// Kept outside the component: the page refreshes after saving and can remount this button.
let submittedAt = 0;

/** Submit button that shows "Saving…" then "Saved" after the server action finishes. */
export function SaveButton({ label = "Save", className = "btn-primary" }: { label?: string; className?: string }) {
  const { pending } = useFormStatus();
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (pending) { submittedAt = Date.now(); return; }
    if (submittedAt && Date.now() - submittedAt < 15000) {
      submittedAt = 0;
      setSaved(true);
      const t = setTimeout(() => setSaved(false), 2500);
      return () => clearTimeout(t);
    }
  }, [pending]);
  return (
    <button disabled={pending} className={`${className} ${saved ? "!bg-ok" : ""}`}>
      <Icon name="check" className="h-4 w-4" /> {pending ? "Saving…" : saved ? "Saved" : label}
    </button>
  );
}
