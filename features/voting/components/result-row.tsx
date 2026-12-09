type Props = {
  label: string;
  count: number;
  ballotCount: number;
  selected: boolean;
  leader: boolean;
  closed: boolean;
  tied: boolean;
};

export function ResultRow({
  label,
  count,
  ballotCount,
  selected,
  leader,
  closed,
  tied,
}: Props) {
  const percentage = ballotCount ? (count / ballotCount) * 100 : 0;
  const display = Math.round(percentage);

  return (
    <li className="rounded-control border border-border bg-surface px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1 wrap-break-word font-bold">
          {label}{" "}
          {selected && (
            <span className="text-sm text-highlight">· Your pick</span>
          )}{" "}
          {leader && count > 0 && (
            <span className="text-sm text-success">
              ·{" "}
              {closed
                ? tied
                  ? "Tied winner"
                  : "Winner"
                : tied
                  ? "Tied lead"
                  : "Leading"}
            </span>
          )}
        </div>
        <div className="shrink-0 font-extrabold tabular-nums">
          {display}% <span className="text-sm text-muted">({count})</span>
        </div>
      </div>
      <div
        className="mt-3 h-3 overflow-hidden rounded-full bg-surface-elevated"
        aria-hidden="true">
        <div
          className={`h-full rounded-full ${leader && count > 0 ? "bg-highlight" : "bg-active"}`}
          style={{ width: `${Math.min(100, percentage)}%` }}
        />
      </div>
      <span className="sr-only">
        {count} of {ballotCount} ballots selected this option.
      </span>
    </li>
  );
}
