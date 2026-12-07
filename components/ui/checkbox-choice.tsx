"use client";

import { Check } from "lucide-react";

export function CheckboxChoice({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex min-h-11 w-full items-center gap-3 rounded-control border px-4 py-2 text-left font-bold transition-colors disabled:opacity-60 ${checked ? "border-brand bg-brand/10 text-foreground" : "border-control-border bg-surface-elevated text-muted hover:bg-surface"}`}>
      <span
        aria-hidden="true"
        className={`flex size-5 shrink-0 items-center justify-center rounded-sm border-2 ${checked ? "border-brand bg-brand text-on-accent" : "border-control-border"}`}>
        {checked && <Check size={14} strokeWidth={3} />}
      </span>
      {label}
    </button>
  );
}
