import { describe, expect, it } from "vitest";
import { suggestionInputSchema, approvalInputSchema, declineInputSchema } from "@/features/suggestions/schemas/suggestion";
import { cleanOptionLabel, normalizeOptionLabel } from "@/features/polls/utils/options";

describe("M06 suggestion input", () => {
  it("uses the same display and duplicate normalization as voting options", () => {
    expect(cleanOptionLabel("  Café   au lait  ")).toBe("Café au lait");
    expect(normalizeOptionLabel("  CAFE\u0301   AU LAIT ")).toBe("café au lait");
    expect(suggestionInputSchema.safeParse({ label: "   " }).success).toBe(false);
    expect(suggestionInputSchema.safeParse({ label: "x".repeat(101) }).success).toBe(false);
    expect(suggestionInputSchema.safeParse({ label: "Park", status: "approved" }).success).toBe(false);
  });

  it("requires explicit fairness acknowledgement and an empty decline body", () => {
    expect(approvalInputSchema.safeParse({}).success).toBe(false);
    expect(approvalInputSchema.safeParse({ acknowledgeFairness: "true" }).success).toBe(false);
    expect(approvalInputSchema.safeParse({ acknowledgeFairness: false }).success).toBe(true);
    expect(declineInputSchema.safeParse({ status: "approved" }).success).toBe(false);
  });
});
