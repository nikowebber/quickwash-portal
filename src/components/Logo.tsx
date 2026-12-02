import Image from "next/image";

/** Quickwash wordmark. `light` = white version for dark backgrounds. */
export function Logo({ className = "h-6", light = false }: { className?: string; light?: boolean }) {
  return (
    <Image
      src={light ? "/brand/wordmark-white.png" : "/brand/wordmark.png"}
      alt="Quickwash"
      width={783}
      height={149}
      priority
      className={`w-auto ${className}`}
    />
  );
}

/** Round car badge. */
export function Badge({ className = "h-10 w-10" }: { className?: string }) {
  return <Image src="/brand/badge-192.png" alt="" width={192} height={192} className={className} />;
}
