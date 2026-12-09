import { z } from "zod";

const publicId = z.string().regex(/^[A-Za-z0-9_-]{24}$/);

export const ballotSchema = z.strictObject({
  optionIds: z.array(publicId).min(1).max(10),
  expectedRevision: z.number().int().positive().safe().nullable(),
  identity: z
    .strictObject({
      displayName: z
        .string()
        .trim()
        .min(1)
        .max(40)
        .refine((value) => !/[\u0000-\u001f\u007f]/.test(value)),
      avatarSeed: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
      avatarStyle: z.literal("adventurer"),
    })
    .optional(),
});

export type BallotInput = z.infer<typeof ballotSchema>;
