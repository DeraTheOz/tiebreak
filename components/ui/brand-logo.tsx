import Image from "next/image";
import Link from "next/link";

/** The full brand lockup uses the supplied mark, never the favicon asset. */
export function BrandLogo({
  href = "/",
  priority = false,
}: {
  href?: string;
  priority?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-label="Tiebreak home"
      className="inline-flex min-h-11 items-center gap-2.5 rounded-control font-display text-2xl font-semibold tracking-tight text-foreground">
      <span className="relative size-8 shrink-0 overflow-hidden">
        <Image
          src="/logo.png"
          alt=""
          width={74}
          height={74}
          priority={priority}
          className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2"
        />
      </span>
      <span>tiebreak</span>
    </Link>
  );
}
