import "server-only";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getDatabase, type Database } from "@/lib/db";
import {
  findOwnedPoll,
  findPollBySlug,
} from "@/features/polls/repositories/polls.repository";
import { inPollTransaction } from "@/features/polls/services/poll-transaction";
import {
  findLatestRound,
  findRoundByPublicId,
  listRoundOptions,
  appendRoundOption,
} from "@/features/rounds/repositories/rounds.repository";
import { finalizeExpiredRound } from "@/features/rounds/services/finalize-round";
import {
  findParticipant,
  createRoundParticipant,
} from "@/features/participants/repositories/participants.repository";
import { guestHashForPoll } from "@/features/participants/utils/guest-credential";
import { countRoundResults } from "@/features/results/repositories/results.repository";
import {
  cleanOptionLabel,
  normalizeOptionLabel,
} from "@/features/polls/utils/options";
import {
  approvalInputSchema,
  declineInputSchema,
  suggestionInputSchema,
} from "../schemas/suggestion";
import {
  approveSuggestion,
  countRoundSuggestions,
  createSuggestion,
  declineSuggestion,
  findPendingLabel,
  findSuggestionByPublicId,
  listModerationSuggestions,
  listOwnSuggestions,
} from "../repositories/suggestions.repository";

export class SuggestionError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code);
  }
}

const validLocator = (value: string) => /^[A-Za-z0-9_-]{24}$/.test(value);
const publicId = () => randomBytes(18).toString("base64url");

async function publicContext(
  slug: string,
  credential: string | undefined,
  database: Database,
) {
  if (!validLocator(slug)) throw new SuggestionError("NOT_FOUND", 404);
  const poll = await findPollBySlug(database, slug);
  if (!poll) throw new SuggestionError("NOT_FOUND", 404);
  const hash = guestHashForPoll(poll.id, credential);
  if (!hash) throw new SuggestionError("GUEST_REQUIRED", 401);
  const participant = await findParticipant(database, poll.id, hash);
  if (!participant) throw new SuggestionError("GUEST_REQUIRED", 401);
  return { poll, participant };
}

async function ownerContext(
  creatorId: string,
  pollId: string,
  database: Database,
) {
  if (
    !z.uuid().safeParse(creatorId).success ||
    !z.uuid().safeParse(pollId).success
  )
    throw new SuggestionError("NOT_FOUND", 404);
  const poll = await findOwnedPoll(database, pollId, creatorId);
  if (!poll) throw new SuggestionError("NOT_FOUND", 404);
  return poll;
}

/** A suggestion-only guest gets a round record without creating a ballot or named identity. */
export async function submitSuggestion(
  slug: string,
  roundId: string,
  credential: string | undefined,
  raw: unknown,
  database: Database = getDatabase(),
) {
  if (!validLocator(roundId)) throw new SuggestionError("NOT_FOUND", 404);
  const parsed = suggestionInputSchema.safeParse(raw);
  if (!parsed.success) throw new SuggestionError("VALIDATION_ERROR", 422);
  const { poll, participant } = await publicContext(slug, credential, database);
  const label = cleanOptionLabel(parsed.data.label);
  const normalizedLabel = normalizeOptionLabel(label);
  const result = await inPollTransaction(
    poll.id,
    async (tx, checkedAt) => {
      const round = await findLatestRound(tx, poll.id);
      if (!round) return { error: new SuggestionError("NOT_FOUND", 404) };
      await finalizeExpiredRound(tx, poll.id, round.id, checkedAt);
      if (round.publicId !== roundId)
        return { error: new SuggestionError("ROUND_CHANGED", 409) };
      if (
        round.status !== "active" ||
        (round.closesAt && checkedAt >= round.closesAt)
      )
        return { error: new SuggestionError("ROUND_CLOSED", 409) };
      if (!round.allowSuggestions)
        return { error: new SuggestionError("SUGGESTIONS_DISABLED", 403) };
      const options = await listRoundOptions(tx, round.id);
      if (options.length >= 10)
        return { error: new SuggestionError("OPTION_LIMIT_REACHED", 409) };
      if (options.some((option) => option.normalizedLabel === normalizedLabel))
        return { error: new SuggestionError("DUPLICATE_OPTION", 409) };
      if (await findPendingLabel(tx, round.id, normalizedLabel))
        return { error: new SuggestionError("DUPLICATE_SUGGESTION", 409) };
      await createRoundParticipant(tx, {
        pollId: poll.id,
        roundId: round.id,
        participantId: participant.id,
        displayName: null,
        avatarSeed: null,
        avatarStyle: null,
      });
      const suggestion = await createSuggestion(tx, {
        publicId: publicId(),
        roundId: round.id,
        participantId: participant.id,
        label,
        normalizedLabel,
      });
      return {
        data: {
          id: suggestion.publicId,
          label: suggestion.label,
          status: "pending" as const,
          createdAt: suggestion.createdAt.toISOString(),
        },
      };
    },
    database,
  );
  if ("error" in result) throw result.error;
  return result.data;
}

/** The cookie identifies the only participant whose suggestions may be projected. */
export async function getMySuggestions(
  slug: string,
  roundId: string,
  credential: string | undefined,
  database: Database = getDatabase(),
) {
  if (!validLocator(roundId)) throw new SuggestionError("NOT_FOUND", 404);
  const { poll, participant } = await publicContext(slug, credential, database);
  return inPollTransaction(
    poll.id,
    async (tx, checkedAt) => {
      const latest = await findLatestRound(tx, poll.id);
      if (latest) await finalizeExpiredRound(tx, poll.id, latest.id, checkedAt);
      const round = await findRoundByPublicId(tx, poll.id, roundId);
      if (!round) throw new SuggestionError("NOT_FOUND", 404);
      const rows = await listOwnSuggestions(tx, round.id, participant.id);
      return {
        roundId,
        roundClosed:
          round.status === "closed" ||
          !!(round.closesAt && checkedAt >= round.closesAt),
        items: rows.map((row) => ({
          id: row.publicId,
          label: row.label,
          status: row.status,
          createdAt: row.createdAt.toISOString(),
          moderatedAt: row.moderatedAt?.toISOString() ?? null,
          actionable:
            row.status === "pending" &&
            round.status === "active" &&
            (!round.closesAt || checkedAt < round.closesAt),
        })),
      };
    },
    database,
  );
}

export async function getModerationQueue(
  creatorId: string,
  pollId: string,
  roundId: string,
  status: "pending" | "approved" | "declined",
  page: number,
  database: Database = getDatabase(),
) {
  if (!validLocator(roundId)) throw new SuggestionError("NOT_FOUND", 404);
  const poll = await ownerContext(creatorId, pollId, database);
  return inPollTransaction(
    poll.id,
    async (tx, checkedAt) => {
      const latest = await findLatestRound(tx, poll.id);
      if (latest) await finalizeExpiredRound(tx, poll.id, latest.id, checkedAt);
      const round = await findRoundByPublicId(tx, poll.id, roundId);
      if (!round) throw new SuggestionError("NOT_FOUND", 404);
      const rows = await listModerationSuggestions(
        tx,
        round.id,
        status,
        21,
        (page - 1) * 20,
      );
      const options = await listRoundOptions(tx, round.id);
      const counts = await countRoundSuggestions(tx, round.id);
      const ballotCount = await countRoundResults(tx, round.id);
      const canModerate =
        latest?.id === round.id &&
        round.status === "active" &&
        (!round.closesAt || checkedAt < round.closesAt);
      return {
        poll: { id: poll.id, question: poll.question },
        round: {
          id: round.publicId,
          number: round.roundNumber,
          status: round.status,
          identityMode: round.identityMode,
          canModerate,
          optionCount: options.length,
          capacity: 10,
          fairnessWarning:
            ballotCount.ballotCount > 0n && !round.allowVoteChanges,
        },
        counts,
        items: rows.slice(0, 20).map((row) => ({
          id: row.publicId,
          label: row.label,
          status: row.status,
          createdAt: row.createdAt.toISOString(),
          moderatedAt: row.moderatedAt?.toISOString() ?? null,
          attribution:
            round.identityMode === "named" && row.displayName
              ? {
                  displayName: row.displayName,
                  avatarSeed: row.avatarSeed,
                  avatarStyle: row.avatarStyle,
                }
              : null,
        })),
        page,
        hasMore: rows.length > 20,
      };
    },
    database,
  );
}

/** All eligibility checks and the option insertion share the poll lock with ballots and closure. */
export async function moderateSuggestion(
  creatorId: string,
  pollId: string,
  roundId: string,
  suggestionId: string,
  decision: "approve" | "decline",
  raw: unknown,
  database: Database = getDatabase(),
) {
  if (!validLocator(roundId) || !validLocator(suggestionId))
    throw new SuggestionError("NOT_FOUND", 404);
  const parsed =
    decision === "approve" ? approvalInputSchema.safeParse(raw) : null;
  if (
    decision === "approve"
      ? !parsed?.success
      : !declineInputSchema.safeParse(raw).success
  )
    throw new SuggestionError("VALIDATION_ERROR", 422);
  const poll = await ownerContext(creatorId, pollId, database);
  const result = await inPollTransaction(
    poll.id,
    async (tx, checkedAt) => {
      const latest = await findLatestRound(tx, poll.id);
      if (!latest) return { error: new SuggestionError("NOT_FOUND", 404) };
      await finalizeExpiredRound(tx, poll.id, latest.id, checkedAt);
      const round = await findRoundByPublicId(tx, poll.id, roundId);
      if (!round) return { error: new SuggestionError("NOT_FOUND", 404) };
      const suggestion = await findSuggestionByPublicId(
        tx,
        round.id,
        suggestionId,
      );
      if (!suggestion) return { error: new SuggestionError("NOT_FOUND", 404) };
      if (suggestion.status !== "pending") {
        if (
          (decision === "approve" && suggestion.status === "approved") ||
          (decision === "decline" && suggestion.status === "declined")
        ) {
          const option = suggestion.approvedOptionId
            ? (await listRoundOptions(tx, round.id)).find(
                (item) => item.id === suggestion.approvedOptionId,
              )
            : null;
          if (decision === "approve" && !option)
            throw new Error("APPROVED_SUGGESTION_MISSING_OPTION");
          return {
            data:
              decision === "approve"
                ? {
                    suggestion: {
                      id: suggestion.publicId,
                      status: "approved" as const,
                    },
                    option: option
                      ? {
                          id: option.publicId,
                          label: option.label,
                          position: option.position,
                        }
                      : null,
                  }
                : {
                    suggestion: {
                      id: suggestion.publicId,
                      status: "declined" as const,
                    },
                  },
          };
        }
        return { error: new SuggestionError("SUGGESTION_RESOLVED", 409) };
      }
      if (latest.id !== round.id)
        return { error: new SuggestionError("ROUND_CHANGED", 409) };
      if (
        round.status !== "active" ||
        (round.closesAt && checkedAt >= round.closesAt)
      )
        return { error: new SuggestionError("ROUND_CLOSED", 409) };
      if (decision === "decline") {
        await declineSuggestion(tx, suggestion.id, creatorId, checkedAt);
        return {
          data: {
            suggestion: {
              id: suggestion.publicId,
              status: "declined" as const,
            },
          },
        };
      }
      const options = await listRoundOptions(tx, round.id);
      if (options.length >= 10)
        return { error: new SuggestionError("OPTION_LIMIT_REACHED", 409) };
      if (
        options.some(
          (option) => option.normalizedLabel === suggestion.normalizedLabel,
        )
      )
        return { error: new SuggestionError("DUPLICATE_OPTION", 409) };
      const counts = await countRoundResults(tx, round.id);
      if (
        counts.ballotCount > 0n &&
        !round.allowVoteChanges &&
        !(parsed?.success && parsed.data.acknowledgeFairness)
      )
        return {
          error: new SuggestionError("FAIRNESS_CONFIRMATION_REQUIRED", 409),
        };
      const option = await appendRoundOption(tx, {
        publicId: publicId(),
        roundId: round.id,
        label: suggestion.label,
        normalizedLabel: suggestion.normalizedLabel,
        position: options.length + 1,
      });
      await approveSuggestion(
        tx,
        suggestion.id,
        option.id,
        creatorId,
        checkedAt,
      );
      return {
        data: {
          suggestion: { id: suggestion.publicId, status: "approved" as const },
          option: {
            id: option.publicId,
            label: option.label,
            position: option.position,
          },
        },
      };
    },
    database,
  );
  if ("error" in result) throw result.error;
  return result.data;
}
