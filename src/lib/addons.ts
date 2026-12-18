/** Add-ons and fees can be locked to main services ("Only with"). Empty list = allowed on any job. */
export type Lockable = { id: string; requiresIds: string[] };

export const allowedWith = (s: Lockable, pickedIds: Iterable<string>) => {
  if (!s.requiresIds.length) return true;
  const picked = new Set(pickedIds);
  return s.requiresIds.some((id) => picked.has(id));
};

/** Keep only the services whose main service is also picked. */
export const dropLocked = <T extends Lockable>(list: T[]) => {
  const ids = list.map((s) => s.id);
  return list.filter((s) => allowedWith(s, ids));
};
