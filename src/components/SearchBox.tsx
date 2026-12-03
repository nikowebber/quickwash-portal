import { Icon } from "./Icon";

/** Search field for list pages (submits as ?q=). */
export function SearchBox({ placeholder, defaultValue, hidden, autoFocus }: { placeholder: string; defaultValue?: string; hidden?: Record<string, string>; autoFocus?: boolean }) {
  return (
    <form className="relative w-full sm:w-72">
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input name="q" type="search" defaultValue={defaultValue} placeholder={placeholder} autoFocus={autoFocus} className="h-9 w-full rounded-md border border-[#eaeaea] bg-white pl-9 pr-3 text-base outline-none transition placeholder:text-[#8f8f8f] focus:border-[#a1a1a1] focus:ring-2 focus:ring-black/5 sm:text-sm" />
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
    </form>
  );
}
