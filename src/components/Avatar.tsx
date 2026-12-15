/** A person's round profile picture, or their first initial on their calendar color when they have none. */
export type AvatarUser = { id: string; name: string; color: string; avatarAt?: Date | string | null };

export const avatarSrc = (u: { id: string; avatarAt?: Date | string | null }) =>
  u.avatarAt ? `/api/avatar/${u.id}?v=${new Date(u.avatarAt).getTime()}` : null;

export function Avatar({ user, className = "h-9 w-9 text-sm" }: { user: AvatarUser; className?: string }) {
  const src = avatarSrc(user);
  if (src) {
    return <img src={src} alt={user.name} title={user.name} className={`shrink-0 rounded-full bg-slate-100 object-cover ${className}`} />;
  }
  return (
    <span title={user.name} className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${className}`} style={{ background: user.color }}>
      {user.name.trim().slice(0, 1).toUpperCase()}
    </span>
  );
}
