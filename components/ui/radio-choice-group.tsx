"use client";

type Choice<T extends string> = { value: T; label: string };

/** A controlled, keyboard-operable radio group with the same focus and selection treatment everywhere. */
export function RadioChoiceGroup<T extends string>({
  label,
  name,
  value,
  options,
  onChange,
  disabled = false,
  columns = false,
}: {
  label: string;
  name: string;
  value: T;
  options: readonly Choice<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  columns?: boolean;
}) {
  function move(event: React.KeyboardEvent<HTMLDivElement>) {
    const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
    const backward = event.key === "ArrowLeft" || event.key === "ArrowUp";

    if (!forward && !backward && event.key !== "Home" && event.key !== "End")
      return;
    event.preventDefault();

    if (disabled) return;
    const current = options.findIndex((option) => option.value === value);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? options.length - 1
          : (current + (forward ? 1 : -1) + options.length) % options.length;
    onChange(options[next].value);
    event.currentTarget
      .querySelectorAll<HTMLButtonElement>("[role=radio]")
      [next]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={move}
      className={columns ? "grid gap-2 sm:grid-cols-2" : "grid gap-2"}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          name={name}
          aria-checked={value === option.value}
          tabIndex={value === option.value ? 0 : -1}
          disabled={disabled}
          onClick={() => onChange(option.value)}
          className={`flex min-h-11 items-center gap-3 rounded-control border px-4 py-2 text-left font-bold transition-colors disabled:opacity-60 ${value === option.value ? "border-brand bg-brand/10 text-foreground" : "border-control-border bg-surface-elevated text-muted hover:bg-surface"}`}>
          <span
            aria-hidden="true"
            className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${value === option.value ? "border-brand" : "border-control-border"}`}>
            {value === option.value && (
              <span className="size-2 rounded-full bg-brand" />
            )}
          </span>
          {option.label}
        </button>
      ))}
    </div>
  );
}
