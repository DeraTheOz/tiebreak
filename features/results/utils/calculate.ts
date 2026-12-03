export type Outcome = "winner" | "tie" | "no_votes";

/** Use exact counts for ranking; percentages are display-only and can exceed 100% in total. */
export function calculateOutcome(
  ballotCount: bigint,
  options: readonly { id: string; selectionCount: bigint }[],
) {
  if (
    ballotCount < 0n ||
    options.some(
      (option) =>
        option.selectionCount < 0n || option.selectionCount > ballotCount,
    )
  ) {
    throw new RangeError("Invalid result counts.");
  }

  const selectionCount = options.reduce(
    (sum, option) => sum + option.selectionCount,
    0n,
  );

  if (ballotCount === 0n) {
    if (selectionCount !== 0n)
      throw new RangeError("Selections require ballots.");
    return {
      kind: "no_votes" as Outcome,
      leaders: [] as string[],
      ballotCount,
      selectionCount,
    };
  }

  if (selectionCount < ballotCount)
    throw new RangeError("Every ballot requires a selection.");

  const max = options.reduce(
    (high, option) =>
      option.selectionCount > high ? option.selectionCount : high,
    0n,
  );
  const leaders = options
    .filter((option) => option.selectionCount === max)
    .map((option) => option.id);

  return {
    kind: (leaders.length === 1 ? "winner" : "tie") as Outcome,
    leaders,
    ballotCount,
    selectionCount,
  };
}

/** Reject values that JSON numbers cannot represent exactly. */
export function checkedCount(value: bigint) {
  if (value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER))
    throw new RangeError("Count exceeds safe JSON range.");
  return Number(value);
}

export function optionPercentage(selectionCount: bigint, ballotCount: bigint) {
  if (ballotCount === 0n) return 0;
  return (checkedCount(selectionCount) / checkedCount(ballotCount)) * 100;
}
