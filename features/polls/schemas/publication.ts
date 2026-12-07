import { z } from "zod";
import { hasDuplicateOptions, cleanOptionLabel } from "../utils/options";

export const publicationDeadlineSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("manual") }),
  z.strictObject({
    kind: z.literal("duration"),
    seconds: z.union([z.literal(3600), z.literal(86400), z.literal(604800)]),
  }),
  z.strictObject({
    kind: z.literal("absolute"),
    at: z.iso.datetime({ offset: true }),
  }),
]);

/** The same strict request shape validates the browser form and server boundary. */
export const createPollSchema = z
  .strictObject({
    question: z.string().trim().min(1, "Enter a question.").max(150),
    description: z.string().trim().max(500).nullable(),
    options: z
      .array(z.strictObject({ label: z.string().max(100) }))
      .min(2)
      .max(10),
    config: z.strictObject({
      votingMode: z.enum(["single", "multiple"]),
      maxSelections: z.number().int().min(1).max(10),
      identityMode: z.enum(["anonymous", "named"]),
      resultsVisibility: z.enum(["always", "after_vote", "after_close"]),
      allowVoteChanges: z.boolean(),
      allowSuggestions: z.boolean(),
    }),
    deadline: publicationDeadlineSchema,
  })
  .superRefine((value, context) => {
    const labels = value.options.map((option) => option.label);

    if (labels.some((label) => !cleanOptionLabel(label)))
      context.addIssue({
        code: "custom",
        path: ["options"],
        message: "Enter every option.",
      });

    if (hasDuplicateOptions(labels))
      context.addIssue({
        code: "custom",
        path: ["options"],
        message: "Options must be distinct.",
      });

    if (
      value.config.votingMode === "single"
        ? value.config.maxSelections !== 1
        : value.config.maxSelections < 2 ||
          value.config.maxSelections > labels.length
    )
      context.addIssue({
        code: "custom",
        path: ["config", "maxSelections"],
        message: "Choose a valid selection limit.",
      });
  });

export type CreatePollInput = z.infer<typeof createPollSchema>;

export const idempotencyKeySchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[!-~]+$/);
