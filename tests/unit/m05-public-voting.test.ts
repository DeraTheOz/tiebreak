import { describe, expect, it } from "vitest";
import { deriveGuestHash, newGuestCredential, validGuestCredential } from "@/features/participants/utils/guest-credential";
import { ballotSchema } from "@/features/voting/schemas/ballot";
import { validateSelections } from "@/features/voting/utils/rules";
import { calculateOutcome, optionPercentage } from "@/features/results/utils/calculate";

const secret = "a".repeat(32);
const optionIds = ["a".repeat(24), "b".repeat(24), "c".repeat(24)];

describe("public voting inputs and projections", () => {
  it("derives stable poll-scoped hashes without retaining the browser token", () => {
    const credential = newGuestCredential(secret);
    expect(validGuestCredential(credential, secret)).toBe(true);
    const first = deriveGuestHash("poll-one", credential, secret);
    expect(first).toHaveLength(32);
    expect(first.equals(deriveGuestHash("poll-one", credential, secret))).toBe(true);
    expect(first.equals(deriveGuestHash("poll-two", credential, secret))).toBe(false);
    expect(validGuestCredential("short", secret)).toBe(false);
    expect(validGuestCredential(credential.slice(0, -1) + (credential.endsWith("A") ? "B" : "A"), secret)).toBe(false);
    expect(() => deriveGuestHash("poll", credential, "short")).toThrow();
  });

  it("requires bounded, approved named identity and exact revision input", () => {
    const valid = { optionIds: [optionIds[0]], expectedRevision: null,
      identity: { displayName: "Alex", avatarSeed: "seed_123", avatarStyle: "adventurer" } };
    expect(ballotSchema.safeParse(valid).success).toBe(true);
    expect(ballotSchema.safeParse({ ...valid, expectedRevision: -1 }).success).toBe(false);
    expect(ballotSchema.safeParse({ ...valid, identity: { ...valid.identity, displayName: "A\u0000B" } }).success).toBe(false);
    expect(ballotSchema.safeParse({ ...valid, identity: { ...valid.identity, avatarStyle: "unknown" } }).success).toBe(false);
    expect(ballotSchema.safeParse({ ...valid, identity: { ...valid.identity, avatarSeed: "private name" } }).success).toBe(false);
  });

  it("rejects duplicate and out-of-round selections", () => {
    const allowed = new Set(optionIds);
    expect(validateSelections([optionIds[0]], allowed, "single", 1)).toBe(true);
    expect(validateSelections([optionIds[0], optionIds[1]], allowed, "multiple", 2)).toBe(true);
    expect(validateSelections([optionIds[0], optionIds[0]], allowed, "multiple", 2)).toBe(false);
    expect(validateSelections([optionIds[0], "elsewhere"], allowed, "multiple", 2)).toBe(false);
    expect(validateSelections([], allowed, "single", 1)).toBe(false);
  });

  it("uses ballots as the denominator and exact counts for ties", () => {
    const outcome = calculateOutcome(3n, [
      { id: optionIds[0], selectionCount: 2n },
      { id: optionIds[1], selectionCount: 2n },
      { id: optionIds[2], selectionCount: 1n },
    ]);
    expect(outcome.kind).toBe("tie");
    expect(outcome.leaders).toEqual(optionIds.slice(0, 2));
    expect(optionPercentage(2n, 3n)).toBeCloseTo(66.6667, 3);
    expect(optionPercentage(0n, 0n)).toBe(0);
  });
});
