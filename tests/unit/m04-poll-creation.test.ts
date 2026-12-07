import { describe, expect, it } from "vitest";
import { createPollSchema } from "@/features/polls/schemas/publication";
import { localDeadlineToIso } from "@/features/polls/utils/local-deadline";
import { publicationAttempt } from "@/features/polls/utils/publication-attempt";
import { publicPollUrl } from "@/features/polls/utils/share-url";

const valid = {
  question: "Where to eat?",
  description: null,
  options: [{ label: "Pizza" }, { label: "Tacos" }],
  config: { votingMode: "single", maxSelections: 1, identityMode: "anonymous", resultsVisibility: "after_vote", allowVoteChanges: true, allowSuggestions: false },
  deadline: { kind: "duration", seconds: 86400 },
};

describe("M04 publication inputs", () => {
  it("accepts confirmed defaults and rejects duplicate or empty options", () => {
    expect(createPollSchema.safeParse(valid).success).toBe(true);
    expect(createPollSchema.safeParse({ ...valid, options: [{ label: " Café " }, { label: "cafe\u0301" }] }).success).toBe(false);
    expect(createPollSchema.safeParse({ ...valid, options: [{ label: "" }, { label: "Tacos" }] }).success).toBe(false);
  });

  it("keeps selection limits and deadline variants consistent", () => {
    expect(createPollSchema.safeParse({ ...valid, config: { ...valid.config, votingMode: "multiple", maxSelections: 3 } }).success).toBe(false);
    expect(createPollSchema.safeParse({ ...valid, config: { ...valid.config, votingMode: "multiple", maxSelections: 2 } }).success).toBe(true);
    expect(createPollSchema.safeParse({ ...valid, deadline: { kind: "manual" } }).success).toBe(true);
    expect(createPollSchema.safeParse({ ...valid, deadline: { kind: "duration", seconds: 5 } }).success).toBe(false);
  });

  it("bounds approved text lengths", () => {
    expect(createPollSchema.safeParse({ ...valid, question: "x".repeat(151) }).success).toBe(false);
    expect(createPollSchema.safeParse({ ...valid, description: "x".repeat(501) }).success).toBe(false);
    expect(createPollSchema.safeParse({ ...valid, options: [{ label: "x".repeat(101) }, { label: "Tacos" }] }).success).toBe(false);
  });

  it("keeps a key for equivalent retries and rotates it when the payload changes", () => {
    const first = publicationAttempt(null, "one", () => "key-one");
    expect(publicationAttempt(first, "one", () => "wrong")).toBe(first);
    expect(publicationAttempt(first, "two", () => "key-two").key).toBe("key-two");
  });

  it("constructs public URLs only from the trusted origin", () => {
    expect(publicPollUrl("https://tiebreak.example", "abc_123")).toBe("https://tiebreak.example/p/abc_123");
    expect(() => publicPollUrl("https://evil.example/path", "abc_123")).toThrow();
    expect(() => publicPollUrl("https://tiebreak.example", "../escape")).toThrow();
  });

  it("rejects invalid custom local times", () => {
    expect(localDeadlineToIso("not-a-date")).toBeNull();
    expect(localDeadlineToIso("2020-01-01T10:00", new Date("2021-01-01"))).toBeNull();
  });
});
