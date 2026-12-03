/** Tag pills: a dot in the tag's color and its name. */
export function TagBadges({ tags, small }: { tags: { id: string; name: string; color: string }[]; small?: boolean }) {
  if (!tags.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <span key={t.id} className={`inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white font-medium text-ink ${small ? "px-2 text-[11px] leading-[18px]" : "px-2.5 py-0.5 text-[13px]"}`}>
          <span className="h-2 w-2 rounded-full" style={{ background: t.color }} />{t.name}
        </span>
      ))}
    </div>
  );
}
