import type { ComponentProps } from "react";

/** Neutral surface; callers provide appropriate headings and landmarks. */
export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return (
    <div
      className={`rounded-card border border-border bg-surface ${className}`}
      {...props}
    />
  );
}
