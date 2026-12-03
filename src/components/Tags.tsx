/** Colored tag badges, like Urable's. */
export function TagBadges({ tags, small }: { tags: { id: string; name: string; color: string }[]; small?: boolean }) {
  if (!tags.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <span key={t.id} className={`rounded font-medium text-white ${small ? "px-1.5 py-px text-[11px]" : "px-2 py-0.5 text-[13px]"}`} style={{ background: t.color }}>{t.name}</span>
      ))}
    </div>
  );
}
