"use client";
import { useFormStatus } from "react-dom";

export function ConfirmSubmit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="btn btn-primary h-12 w-full text-base">
      {pending ? "Confirming…" : label}
    </button>
  );
}
