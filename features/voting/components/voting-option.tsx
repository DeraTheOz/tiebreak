type Props = {
  id: string;
  label: string;
  mode: "single" | "multiple";
  checked: boolean;
  disabled: boolean;
  onChange: () => void;
};

export function VotingOption({
  id,
  label,
  mode,
  checked,
  disabled,
  onChange,
}: Props) {
  return (
    <label
      className={`flex min-h-14 cursor-pointer items-center gap-4 rounded-control border px-4 py-3 transition-colors focus-within:outline-3 focus-within:outline-focus ${checked ? "border-highlight bg-surface-elevated" : "border-border bg-surface hover:border-control-border"} ${disabled ? "cursor-not-allowed opacity-60" : ""}`}>
      <input
        className="sr-only"
        type={mode === "single" ? "radio" : "checkbox"}
        name="vote-option"
        value={id}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        aria-label={label}
      />
      <span
        aria-hidden="true"
        className={`flex size-6 shrink-0 items-center justify-center border-2 ${mode === "single" ? "rounded-full" : "rounded-md"} ${checked ? "border-highlight bg-highlight text-on-accent" : "border-control-border"}`}>
        {checked && <Check aria-hidden="true" size={15} strokeWidth={3} />}
      </span>
      <span className="min-w-0 wrap-break-word text-base font-bold">
        {label}
      </span>
    </label>
  );
}
import { Check } from "lucide-react";
