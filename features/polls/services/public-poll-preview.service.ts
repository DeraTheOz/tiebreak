import "server-only";

import { getDatabase, type Database } from "@/lib/db";
import { findPollBySlug } from "../repositories/polls.repository";
import {
  findLatestRound,
  listRoundOptions,
} from "@/features/rounds/repositories/rounds.repository";

/** M04 exposes only question and choices; voting and results remain M05. */
export async function getPublicPollPreview(slug: string, database?: Database) {
  if (!/^[A-Za-z0-9_-]{24}$/.test(slug)) return null;
  const executor = database ?? getDatabase();

  const poll = await findPollBySlug(executor, slug);
  if (!poll) return null;

  const round = await findLatestRound(executor, poll.id);
  if (!round) return null;

  const options = await listRoundOptions(executor, round.id);

  return {
    question: poll.question,
    description: round.description,
    options: options.map((option) => ({
      label: option.label,
      position: option.position,
    })),
    status: round.status,
    closesAt: round.closesAt?.toISOString() ?? null,
  };
}
