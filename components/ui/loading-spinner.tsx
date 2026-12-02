type LoadingSpinnerProps = {
  size?: "small" | "large";
  className?: string;
};

/** A decorative spinner; its parent supplies the accessible loading label. */
export function LoadingSpinner({
  size = "small",
  className = "",
}: LoadingSpinnerProps) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full border-solid border-border border-t-brand motion-safe:animate-spin ${size === "large" ? "size-12 border-4" : "size-5 border-2"} ${className}`}
    />
  );
}
