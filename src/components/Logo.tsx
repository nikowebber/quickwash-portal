export function Logo({ className = "", light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={`font-display text-xl font-extrabold tracking-tight ${light ? "text-white" : "text-navy"} ${className}`}>
      QUICK<span className="text-sky">WASH</span>
    </span>
  );
}
