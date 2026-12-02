import type { ComponentProps } from "react";
import { LoadingSpinner } from "./loading-spinner";

type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "quiet" | "destructive";
  pending?: boolean;
};

const variants = {
  primary: "bg-brand text-on-accent enabled:hover:bg-brand-hover",
  secondary: "border border-control-border bg-surface text-foreground enabled:hover:bg-surface-elevated",
  quiet: "text-foreground enabled:hover:bg-surface-elevated",
  destructive: "bg-danger text-on-accent enabled:hover:underline",
};

/** Native button semantics, explicit submit opt-in, and blocked pending actions. */
export function Button({
  variant = "primary",
  pending = false,
  disabled,
  type = "button",
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || props["aria-busy"]}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control px-5 py-2.5 text-base font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]} ${className}`}
    >
      {pending && <LoadingSpinner size="small" />}
      {children}
    </button>
  );
}
