import type { CreatePollInput } from "../schemas/publication";

export function PollPreview({ values }: { values: CreatePollInput }) {
  return (
    <aside
      aria-label="Local poll preview"
      className="rounded-card border border-border bg-surface p-6">
      <p className="text-sm font-extrabold uppercase tracking-wider text-success">
        Preview · not a live poll
      </p>
      <h2 className="mt-4 wrap-break-word text-3xl">
        {values.question.trim() || "Your question will appear here"}
      </h2>
      {values.description && (
        <p className="mt-3 whitespace-pre-wrap text-muted">
          {values.description}
        </p>
      )}
      <p className="mt-5 text-sm text-muted">
        {values.config.votingMode === "single"
          ? "Choose one option"
          : `Choose up to ${values.config.maxSelections} options`}
      </p>
      <div className="mt-3 grid gap-2" aria-hidden="true">
        {values.options.map((option, index) => (
          <div
            key={index}
            className="min-h-11 rounded-control border border-border bg-surface-elevated px-4 py-3">
            {option.label.trim() || `Option ${index + 1}`}
          </div>
        ))}
      </div>
      <p className="mt-5 text-sm text-muted">
        {values.config.identityMode === "anonymous"
          ? "Participants vote anonymously."
          : "Participants enter a name and avatar when voting."}
      </p>
      <p className="mt-2 text-sm text-muted">
        {values.config.resultsVisibility === "always"
          ? "Results are always visible."
          : values.config.resultsVisibility === "after_vote"
            ? "Results appear after voting."
            : "Results appear after closure."}
      </p>
      <p className="mt-2 text-sm text-muted">
        This preview cannot submit a ballot.
      </p>
    </aside>
  );
}
