/** A selection must be unique, present in this round, and within its mode's bound. */
export function validateSelections(
  selected: readonly string[],
  allowed: ReadonlySet<string>,
  votingMode: "single" | "multiple",
  maxSelections: number,
) {
  if (
    selected.length < 1 ||
    selected.length > maxSelections ||
    (votingMode === "single" && selected.length !== 1)
  )
    return false;

  return (
    new Set(selected).size === selected.length &&
    selected.every((id) => allowed.has(id))
  );
}

export function mayReplaceBallot(
  hasBallot: boolean,
  allowVoteChanges: boolean,
) {
  return !hasBallot || allowVoteChanges;
}

export function isRoundAcceptingWrites(
  status: "active" | "closed",
  closesAt: Date | null,
  checkedAt: Date,
) {
  return (
    status === "active" &&
    (closesAt === null || checkedAt.getTime() < closesAt.getTime())
  );
}
