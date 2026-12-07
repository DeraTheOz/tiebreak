import { describe, expect, it } from "vitest";
import { newPollConfigurationDefaults, pollConfigurationSchema } from "@/features/polls/schemas/configuration";
import {
  hasDuplicateOptions,
  normalizeOptionLabel,
} from "@/features/polls/utils/options";
import {
  validateSelections,
  isRoundAcceptingWrites,
  mayReplaceBallot,
} from "@/features/voting/utils/rules";
import {
  calculateOutcome,
  checkedCount,
  optionPercentage,
} from "@/features/results/utils/calculate";
import {
  mayReopen,
  mayStartRunoff,
  runoffConfiguration,
} from "@/features/rounds/utils/lifecycle";
import { classifyIdempotency, hashMutationRequest } from "@/lib/db/idempotency";

const base = {
  votingMode: "single",
  maxSelections: 1,
  identityMode: "anonymous",
  resultsVisibility: "after_vote",
  allowVoteChanges: true,
  allowSuggestions: false,
  deadline: { kind: "manual" },
  options: ["Tea", "Coffee"],
};

describe("poll configuration", () => {
  it("starts fresh polls with the six confirmed settings", () => {
    expect(newPollConfigurationDefaults).toEqual({
      votingMode: "single",
      maxSelections: 1,
      identityMode: "anonymous",
      resultsVisibility: "after_vote",
      allowVoteChanges: true,
      allowSuggestions: false,
      deadline: { kind: "relative", durationSeconds: 86_400 },
    });
    expect(pollConfigurationSchema.safeParse({
      ...newPollConfigurationDefaults,
      options: ["Tea", "Coffee"],
    }).success).toBe(true);
  });
  it("accepts two through ten distinct options and rejects boundaries", () => {
    expect(pollConfigurationSchema.safeParse(base).success).toBe(true);
    expect(
      pollConfigurationSchema.safeParse({ ...base, options: ["Tea"] }).success,
    ).toBe(false);
    expect(
      pollConfigurationSchema.safeParse({
        ...base,
        options: Array.from({ length: 11 }, (_, i) => String(i)),
      }).success,
    ).toBe(false);
    expect(
      pollConfigurationSchema.safeParse({ ...base, options: [" Tea ", "tea"] })
        .success,
    ).toBe(false);
    expect(
      pollConfigurationSchema.safeParse({
        ...base,
        votingMode: "multiple",
        maxSelections: 3,
      }).success,
    ).toBe(false);
    expect(
      pollConfigurationSchema.safeParse({
        ...base,
        votingMode: "multiple",
        maxSelections: 2,
      }).success,
    ).toBe(true);
  });

  it("normalizes whitespace, case and canonical Unicode", () => {
    expect(normalizeOptionLabel("  CAFÉ  ")).toBe(
      normalizeOptionLabel("cafe\u0301"),
    );
    expect(hasDuplicateOptions(["A  B", "a b"])).toBe(true);
  });
});

describe("voting and lifecycle", () => {
  it("validates selection membership and uniqueness", () => {
    const allowed = new Set(["a", "b"]);
    expect(validateSelections(["a", "b"], allowed, "multiple", 2)).toBe(true);
    expect(validateSelections(["a", "a"], allowed, "multiple", 2)).toBe(false);
    expect(validateSelections(["a", "c"], allowed, "multiple", 2)).toBe(false);
    expect(validateSelections([], allowed, "single", 1)).toBe(false);
    expect(validateSelections(["a", "b"], allowed, "single", 1)).toBe(false);
    expect(mayReplaceBallot(true, false)).toBe(false);
  });

  it("rejects at the deadline, including a post-lock time", () => {
    const deadline = new Date("2026-01-01T00:00:00Z");
    expect(
      isRoundAcceptingWrites(
        "active",
        deadline,
        new Date(deadline.getTime() - 1),
      ),
    ).toBe(true);
    expect(isRoundAcceptingWrites("active", deadline, deadline)).toBe(false);
    expect(isRoundAcceptingWrites("closed", null, deadline)).toBe(false);
  });

  it("allows only latest tied positive runoff; reopening accepts no votes", () => {
    expect(
      mayStartRunoff(
        { status: "closed", roundNumber: 2, ballotCount: 1n, outcome: "tie" },
        2,
        false,
      ),
    ).toBe(true);
    expect(
      mayStartRunoff(
        {
          status: "closed",
          roundNumber: 2,
          ballotCount: 0n,
          outcome: "no_votes",
        },
        2,
        false,
      ),
    ).toBe(false);
    expect(mayReopen({ status: "closed", roundNumber: 2 }, 2, false)).toBe(
      true,
    );
    expect(mayReopen({ status: "closed", roundNumber: 1 }, 2, false)).toBe(
      false,
    );
    expect(
      runoffConfiguration({
        identityMode: "named",
        resultsVisibility: "always",
        allowVoteChanges: true,
      }),
    ).toMatchObject({
      votingMode: "single",
      maxSelections: 1,
      allowSuggestions: false,
      identityMode: "named",
    });
  });
});

describe("results and idempotency", () => {
  it("uses ballots as denominator and exact counts for winner, tie and no votes", () => {
    expect(calculateOutcome(0n, [{ id: "a", selectionCount: 0n }]).kind).toBe(
      "no_votes",
    );
    expect(
      calculateOutcome(2n, [
        { id: "a", selectionCount: 2n },
        { id: "b", selectionCount: 1n },
      ]).kind,
    ).toBe("winner");
    expect(
      calculateOutcome(2n, [
        { id: "a", selectionCount: 2n },
        { id: "b", selectionCount: 2n },
      ]).leaders,
    ).toEqual(["a", "b"]);
    expect(optionPercentage(2n, 2n) + optionPercentage(2n, 2n)).toBe(200);
    expect(optionPercentage(0n, 0n)).toBe(0);
    expect(() => checkedCount(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toThrow();
  });

  it("hashes canonical requests and detects a reused key with changed payload", () => {
    const first = hashMutationRequest("publish", null, { a: 1, b: 2 });
    expect(
      first.equals(hashMutationRequest("publish", null, { b: 2, a: 1 })),
    ).toBe(true);
    expect(classifyIdempotency(null, first)).toBe("new");
    expect(classifyIdempotency(first, first)).toBe("replay");
    expect(
      classifyIdempotency(
        first,
        hashMutationRequest("publish", null, { a: 2 }),
      ),
    ).toBe("conflict");
    expect(() =>
      hashMutationRequest("publish", null, { date: new Date() }),
    ).toThrow();
  });
});
