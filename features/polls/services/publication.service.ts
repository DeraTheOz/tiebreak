import "server-only";

import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { getDatabase, type Database } from "@/lib/db";
import { inTransaction } from "@/lib/db/transaction";
import { hashMutationRequest, classifyIdempotency } from "@/lib/db/idempotency";
import { sampleDatabaseClock } from "../repositories/polls.repository";
import {
  findMutationRequest,
  reservePublication,
} from "../repositories/idempotency.repository";
import {
  findPublicationReference,
  insertPublication,
} from "../repositories/publication.repository";
import { createPollSchema, idempotencyKeySchema } from "../schemas/publication";

export class PublicationError extends Error {
  constructor(
    public readonly code:
      "VALIDATION_ERROR" | "IDEMPOTENCY_CONFLICT" | "NOT_FOUND",
    public readonly status: number,
  ) {
    super(code);
  }
}

const publicId = () => randomBytes(18).toString("base64url");

/** A ledger row and every domain row commit together; duplicate keys serialize on the ledger PK. */
export async function publishPoll(
  actorId: string,
  rawPayload: unknown,
  rawKey: string,
  database: Database = getDatabase(),
) {
  if (
    !z.uuid().safeParse(actorId).success ||
    !idempotencyKeySchema.safeParse(rawKey).success
  )
    throw new PublicationError("VALIDATION_ERROR", 422);

  const parsed = createPollSchema.safeParse(rawPayload);
  if (!parsed.success) throw new PublicationError("VALIDATION_ERROR", 422);

  const payload = parsed.data;
  const hash = hashMutationRequest("publish", null, payload);

  return inTransaction(async (tx) => {
    const pollId = randomUUID();
    const roundId = randomUUID();
    const reserved = await reservePublication(tx, {
      creatorId: actorId,
      key: rawKey,
      requestHash: hash,
      pollId,
      roundId,
    });

    if (!reserved) {
      const existing = await findMutationRequest(
        tx,
        actorId,
        "publish",
        rawKey,
      );
      if (!existing) throw new Error("MISSING_PUBLICATION_LEDGER");

      if (classifyIdempotency(existing.requestHash, hash) !== "replay")
        throw new PublicationError("IDEMPOTENCY_CONFLICT", 409);
      const result = await findPublicationReference(
        tx,
        actorId,
        existing.responseReference.pollId,
        existing.responseReference.roundId,
      );

      if (!result) throw new PublicationError("NOT_FOUND", 404);

      return {
        pollId: result.pollId,
        slug: result.slug,
        roundId: result.roundPublicId,
        roundNumber: result.roundNumber,
        openedAt: result.openedAt.toISOString(),
        closesAt: result.closesAt?.toISOString() ?? null,
      };
    }

    const openedAt = await sampleDatabaseClock(tx);
    const closesAt =
      payload.deadline.kind === "manual"
        ? null
        : payload.deadline.kind === "duration"
          ? new Date(openedAt.getTime() + payload.deadline.seconds * 1000)
          : new Date(payload.deadline.at);

    if (
      closesAt &&
      (!Number.isFinite(closesAt.getTime()) || closesAt <= openedAt)
    )
      throw new PublicationError("VALIDATION_ERROR", 422);

    const slug = publicId();
    const roundPublicId = publicId();

    await insertPublication(tx, {
      pollId,
      roundId,
      creatorId: actorId,
      slug,
      roundPublicId,
      optionPublicIds: payload.options.map(publicId),
      payload,
      openedAt,
      closesAt,
    });

    return {
      pollId,
      slug,
      roundId: roundPublicId,
      roundNumber: 1 as const,
      openedAt: openedAt.toISOString(),
      closesAt: closesAt?.toISOString() ?? null,
    };
  }, database);
}
