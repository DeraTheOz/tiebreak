import { z } from "zod";
import { cleanOptionLabel } from "@/features/polls/utils/options";

export const suggestionInputSchema = z.strictObject({
  label: z
    .string()
    .max(100)
    .refine(
      (value) => cleanOptionLabel(value).length > 0,
      "Enter a suggestion.",
    ),
});

export const approvalInputSchema = z.strictObject({
  acknowledgeFairness: z.boolean(),
});
export const declineInputSchema = z.strictObject({});
