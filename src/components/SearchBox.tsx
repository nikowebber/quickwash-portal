import { Icon } from "./Icon";

/** Compact search field for list panels (submits as ?q=). */
export function SearchBox({ placeholder, defaultValue, hidden, autoFocus }: { placeholder: string; defaultValue?: string; hidden?: Record<string, string>; autoFocus?: boolean }) {
  return (
    <form className="relative w-full sm:w-64">
      <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input name="q" defaultValue={defaultValue} placeholder={placeholder} autoFocus={autoFocus} className="w-full rounded bg-[#f4f5f8] py-2 pl-8 pr-3 text-base outline-none ring-1 ring-transparent focus:bg-white focus:ring-brand sm:text-sm" />
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
    </form>
  );
}
