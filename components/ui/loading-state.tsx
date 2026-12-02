import { LoadingSpinner } from "./loading-spinner";

/** A stable page-level fallback for route loading and streamed session checks. */
export function LoadingState({ label }: { label: string }) {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-10">
      <div role="status" className="flex flex-col items-center gap-4">
        <LoadingSpinner size="large" />
        <p className="font-display text-xl text-foreground">{label}</p>
      </div>
    </main>
  );
}
