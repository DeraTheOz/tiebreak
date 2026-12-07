import { z } from "zod";
import { hasDuplicateOptions, normalizeOptionLabel } from "../utils/options";

export const deadlineSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("manual") }),
  z.strictObject({
    kind: z.literal("relative"),
    durationSeconds: z.number().int().positive(),
  }),
  z.strictObject({
    kind: z.literal("absolute"),
    closesAt: z.iso.datetime({ offset: true }),
  }),
]);

export const pollConfigurationSchema = z
  .strictObject({
    votingMode: z.enum(["single", "multiple"]),
    maxSelections: z.number().int().min(1).max(10),
    identityMode: z.enum(["anonymous", "named"]),
    resultsVisibility: z.enum(["always", "after_vote", "after_close"]),
    allowVoteChanges: z.boolean(),
    allowSuggestions: z.boolean(),
    deadline: deadlineSchema,
    options: z.array(z.string()).min(2).max(10),
  })
  .superRefine((value, context) => {
    if (value.options.some((label) => !normalizeOptionLabel(label))) {
      context.addIssue({
        code: "custom",
        message: "Options cannot be blank.",
        path: ["options"],
      });
    }
    if (hasDuplicateOptions(value.options)) {
      context.addIssue({
        code: "custom",
        message: "Options must be distinct.",
        path: ["options"],
      });
    }
    if (
      value.votingMode === "single"
        ? value.maxSelections !== 1
        : value.maxSelections < 2 || value.maxSelections > value.options.length
    ) {
      context.addIssue({
        code: "custom",
        message: "Selection limit does not match the voting mode and options.",
        path: ["maxSelections"],
      });
    }
  });

export type PollConfiguration = z.infer<typeof pollConfigurationSchema>;

/** New polls start with the six confirmed settings; later rounds inherit or configure their own. */
export const newPollConfigurationDefaults = {
  votingMode: "single",
  maxSelections: 1,
  identityMode: "anonymous",
  resultsVisibility: "after_vote",
  allowVoteChanges: true,
  allowSuggestions: false,
  deadline: { kind: "relative", durationSeconds: 86_400 },
} as const satisfies Omit<PollConfiguration, "options">;
