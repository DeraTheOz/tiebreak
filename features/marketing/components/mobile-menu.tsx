"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <div
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
      className="relative sm:hidden">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-sections"
        onClick={() => setOpen(!open)}
        className="flex min-h-11 items-center gap-2 rounded-control border border-control-border px-3 font-bold">
        {open ? (
          <X size={19} aria-hidden="true" />
        ) : (
          <Menu size={19} aria-hidden="true" />
        )}
        Menu
      </button>
      {open && (
        <nav
          id="mobile-sections"
          aria-label="Mobile sections"
          className="absolute right-0 z-10 mt-2 grid min-w-48 rounded-control border border-border bg-surface-elevated p-2 shadow-lg">
          <a
            href="#how-it-works"
            onClick={() => setOpen(false)}
            className="flex min-h-11 items-center rounded-control px-3 hover:bg-surface">
            How it works
          </a>
          <a
            href="#features"
            onClick={() => setOpen(false)}
            className="flex min-h-11 items-center rounded-control px-3 hover:bg-surface">
            Features
          </a>
          <Link
            href="/demo"
            className="flex min-h-11 items-center rounded-control px-3 hover:bg-surface">
            Demo preview
          </Link>
        </nav>
      )}
    </div>
  );
}
