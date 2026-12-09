import "server-only";

import type { Database } from "@/lib/db";
import { getDatabase } from "@/lib/db";
import { findPollBySlug } from "@/features/polls/repositories/polls.repository";
import { inPollTransaction } from "@/features/polls/services/poll-transaction";
import {
  findLatestRound,
  listRoundOptions,
} from "@/features/rounds/repositories/rounds.repository";
import { finalizeExpiredRound } from "@/features/rounds/services/finalize-round";
import {
  findParticipant,
  findRoundParticipant,
  createParticipant,
  createRoundParticipant,
} from "@/features/participants/repositories/participants.repository";
import {
  deriveGuestHash,
  validGuestCredential,
} from "@/features/participants/utils/guest-credential";
import {
  findBallot,
  listBallotSelections,
  createBallot,
  replaceBallotSelections,
} from "../repositories/ballots.repository";
import {
  countRoundResults,
  findFinalOutcome,
  listFinalOptionResults,
} from "@/features/results/repositories/results.repository";
import {
  calculateOutcome,
  checkedCount,
} from "@/features/results/utils/calculate";
import { validateSelections } from "../utils/rules";
import { ballotSchema } from "../schemas/ballot";
import type { Transaction } from "@/lib/db/transaction";

export class PublicVotingError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code);
  }
}

const validSlug = (value: string) => /^[A-Za-z0-9_-]{24}$/.test(value);

function guestHash(pollId: string, credential: string | undefined) {
  if (!credential) return null;
  const secret = process.env.GUEST_CREDENTIAL_SECRET;
  if (!secret || secret.length < 32)
    throw new Error("GUEST_SECRET_NOT_CONFIGURED");
  if (!validGuestCredential(credential, secret)) return null;
  return deriveGuestHash(pollId, credential!, secret);
}

async function projectCurrent(
  tx: Transaction,
  poll: NonNullable<Awaited<ReturnType<typeof findPollBySlug>>>,
  round: NonNullable<Awaited<ReturnType<typeof findLatestRound>>>,
  checkedAt: Date,
  credential: string | undefined,
) {
  const options = await listRoundOptions(tx, round.id);
  const hash = guestHash(poll.id, credential);
  const participant = hash ? await findParticipant(tx, poll.id, hash) : null;
  const ownBallot = participant
    ? await findBallot(tx, round.id, participant.id)
    : null;
  const selections = ownBallot
    ? await listBallotSelections(tx, round.id, ownBallot.id)
    : [];
  const ownIdentity = participant
    ? await findRoundParticipant(tx, round.id, participant.id)
    : null;
  const closed = round.status === "closed";
  const canVote = !closed && !ownBallot;
  const canChangeVote = !closed && !!ownBallot && round.allowVoteChanges;
  const visible =
    closed ||
    round.resultsVisibility === "always" ||
    (round.resultsVisibility === "after_vote" && !!ownBallot);
  let results:
    | { state: "locked" }
    | {
        state: "visible";
        ballotCount: number;
        selectionCount: number;
        options: { id: string; selectionCount: number }[];
        leaderIds: string[];
        outcome: "winner" | "tie" | "no_votes" | null;
      } = { state: "locked" };

  if (visible) {
    const counts = closed
      ? await (async () => {
          const outcome = await findFinalOutcome(tx, round.id);
          if (!outcome) throw new Error("CLOSED_ROUND_MISSING_OUTCOME");
          const optionResults = await listFinalOptionResults(tx, round.id);
          return {
            ballotCount: BigInt(outcome.ballotCount),
            options: optionResults.map((item) => ({
              id: item.optionId,
              selectionCount: BigInt(item.selectionCount),
            })),
          };
        })()
      : await countRoundResults(tx, round.id);

    const outcome = calculateOutcome(counts.ballotCount, counts.options);
    const byId = new Map(
      counts.options.map((item) => [item.id, item.selectionCount]),
    );

    results = {
      state: "visible",
      ballotCount: checkedCount(outcome.ballotCount),
      selectionCount: checkedCount(outcome.selectionCount),
      options: options.map((option) => ({
        id: option.publicId,
        selectionCount: checkedCount(byId.get(option.id) ?? 0n),
      })),
      leaderIds: options
        .filter((option) => outcome.leaders.includes(option.id))
        .map((option) => option.publicId),
      outcome: closed ? outcome.kind : null,
    };
  }

  return {
    slug: poll.slug,
    question: poll.question,
    round: {
      id: round.publicId,
      number: round.roundNumber,
      kind: round.kind,
      status: round.status,
      description: round.description,
      openedAt: round.openedAt.toISOString(),
      closesAt: round.closesAt?.toISOString() ?? null,
      closedAt: round.closedAt?.toISOString() ?? null,
      config: {
        votingMode: round.votingMode,
        maxSelections: round.maxSelections,
        identityMode: round.identityMode,
        resultsVisibility: round.resultsVisibility,
        allowVoteChanges: round.allowVoteChanges,
        allowSuggestions: round.allowSuggestions,
      },
      options: options.map((option) => ({
        id: option.publicId,
        label: option.label,
        position: option.position,
      })),
    },
    serverTime: checkedAt.toISOString(),
    viewer: {
      hasBallot: !!ownBallot,
      ballot: ownBallot
        ? {
            optionIds: options
              .filter((option) =>
                selections.some((item) => item.optionId === option.id),
              )
              .map((option) => option.publicId),
            revision: ownBallot.revision,
          }
        : null,
      identity:
        ownIdentity?.displayName &&
        ownIdentity.avatarSeed &&
        ownIdentity.avatarStyle
          ? {
              displayName: ownIdentity.displayName,
              avatarSeed: ownIdentity.avatarSeed,
              avatarStyle: ownIdentity.avatarStyle,
            }
          : null,
      canVote,
      canChangeVote,
      canSuggest: !closed && round.allowSuggestions,
    },
    results,
  };
}

/** The lock keeps round state, own ballot and aggregate counts in one consistent read. */
export async function getCurrentPublicPoll(
  slug: string,
  credential?: string,
  database: Database = getDatabase(),
) {
  if (!validSlug(slug)) throw new PublicVotingError("NOT_FOUND", 404);
  const poll = await findPollBySlug(database, slug);
  if (!poll) throw new PublicVotingError("NOT_FOUND", 404);

  return inPollTransaction(
    poll.id,
    async (tx, checkedAt) => {
      let round = await findLatestRound(tx, poll.id);
      if (!round) throw new PublicVotingError("NOT_FOUND", 404);
      await finalizeExpiredRound(tx, poll.id, round.id, checkedAt);
      round = await findLatestRound(tx, poll.id);
      if (!round) throw new PublicVotingError("NOT_FOUND", 404);
      return projectCurrent(tx, poll, round, checkedAt, credential);
    },
    database,
  );
}

export async function initializeGuest(
  slug: string,
  credential: string,
  database: Database = getDatabase(),
) {
  if (!validSlug(slug)) throw new PublicVotingError("NOT_FOUND", 404);
  const poll = await findPollBySlug(database, slug);
  if (!poll) throw new PublicVotingError("NOT_FOUND", 404);

  const hash = guestHash(poll.id, credential);
  if (!hash) throw new PublicVotingError("GUEST_REQUIRED", 401);

  await inPollTransaction(
    poll.id,
    (tx) => createParticipant(tx, poll.id, hash),
    database,
  );

  return { recognized: true as const };
}

/** A rejected expired write returns after the transaction commits the final snapshot. */
export async function submitPublicBallot(
  slug: string,
  publicRoundId: string,
  credential: string | undefined,
  rawInput: unknown,
  database: Database = getDatabase(),
) {
  if (!validSlug(slug) || !validSlug(publicRoundId))
    throw new PublicVotingError("NOT_FOUND", 404);

  const parsed = ballotSchema.safeParse(rawInput);
  if (!parsed.success) throw new PublicVotingError("VALIDATION_ERROR", 422);

  const poll = await findPollBySlug(database, slug);
  if (!poll) throw new PublicVotingError("NOT_FOUND", 404);

  const hash = guestHash(poll.id, credential);
  if (!hash) throw new PublicVotingError("GUEST_REQUIRED", 401);

  const input = parsed.data;
  const result = await inPollTransaction(
    poll.id,
    async (tx, checkedAt) => {
      const round = await findLatestRound(tx, poll.id);
      if (!round) return { error: new PublicVotingError("NOT_FOUND", 404) };

      await finalizeExpiredRound(tx, poll.id, round.id, checkedAt);
      if (round.publicId !== publicRoundId)
        return { error: new PublicVotingError("ROUND_CHANGED", 409) };

      if (
        round.status !== "active" ||
        (round.closesAt && checkedAt >= round.closesAt)
      )
        return { error: new PublicVotingError("ROUND_CLOSED", 409) };

      const participant = await findParticipant(tx, poll.id, hash);
      if (!participant)
        return { error: new PublicVotingError("GUEST_REQUIRED", 401) };

      const options = await listRoundOptions(tx, round.id);
      const selected = input.optionIds.map(
        (publicId) =>
          options.find((option) => option.publicId === publicId)?.id ?? "",
      );

      if (
        !validateSelections(
          selected,
          new Set(options.map((option) => option.id)),
          round.votingMode,
          round.maxSelections,
        )
      )
        return { error: new PublicVotingError("VALIDATION_ERROR", 422) };

      const oldBallot = await findBallot(tx, round.id, participant.id);
      const identity = await findRoundParticipant(tx, round.id, participant.id);
      if (round.identityMode === "anonymous" && input.identity)
        return { error: new PublicVotingError("VALIDATION_ERROR", 422) };

      if (
        round.identityMode === "named" &&
        !identity?.displayName &&
        !input.identity
      )
        return { error: new PublicVotingError("VALIDATION_ERROR", 422) };

      if (
        identity?.displayName &&
        input.identity &&
        (identity.displayName !== input.identity.displayName ||
          identity.avatarSeed !== input.identity.avatarSeed ||
          identity.avatarStyle !== input.identity.avatarStyle)
      )
        return { error: new PublicVotingError("FORBIDDEN", 403) };

      let created = false;
      if (!oldBallot) {
        if (input.expectedRevision !== null)
          return {
            error: new PublicVotingError("BALLOT_REVISION_CONFLICT", 409),
          };

        await createRoundParticipant(tx, {
          pollId: poll.id,
          roundId: round.id,
          participantId: participant.id,
          displayName: input.identity?.displayName ?? null,
          avatarSeed: input.identity?.avatarSeed ?? null,
          avatarStyle: input.identity?.avatarStyle ?? null,
        });
        await createBallot(tx, round.id, participant.id, selected);
        created = true;
      } else {
        const previous = await listBallotSelections(tx, round.id, oldBallot.id);
        const same =
          previous.length === selected.length &&
          previous.every((item) => selected.includes(item.optionId));

        if (!same) {
          if (!round.allowVoteChanges)
            return {
              error: new PublicVotingError("VOTE_CHANGES_DISABLED", 403),
            };

          if (input.expectedRevision !== oldBallot.revision)
            return {
              error: new PublicVotingError("BALLOT_REVISION_CONFLICT", 409),
            };

          await replaceBallotSelections(
            tx,
            oldBallot.id,
            round.id,
            oldBallot.revision,
            selected,
            checkedAt,
          );
        }
      }
      return {
        created,
        data: await projectCurrent(tx, poll, round, checkedAt, credential),
      };
    },
    database,
  );

  if ("error" in result) throw result.error;
  return result;
}
