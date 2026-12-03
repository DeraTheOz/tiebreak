import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

export const roundKind = pgEnum("round_kind", [
  "original",
  "runoff",
  "reopened",
]);
export const roundStatus = pgEnum("round_status", ["active", "closed"]);
export const votingMode = pgEnum("voting_mode", ["single", "multiple"]);
export const identityMode = pgEnum("identity_mode", ["anonymous", "named"]);
export const resultsVisibility = pgEnum("results_visibility", [
  "always",
  "after_vote",
  "after_close",
]);
export const closureReason = pgEnum("closure_reason", ["manual", "deadline"]);
export const suggestionStatus = pgEnum("suggestion_status", [
  "pending",
  "approved",
  "declined",
]);
export const outcomeKind = pgEnum("outcome_kind", [
  "winner",
  "tie",
  "no_votes",
]);
export const mutationOperation = pgEnum("mutation_operation", [
  "publish",
  "reopen",
  "runoff",
]);

export const polls = pgTable(
  "polls",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    creatorId: uuid("creator_id").notNull(),
    slug: text("slug").notNull().unique(),
    question: text("question").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("polls_question_nonblank", sql`length(btrim(${t.question})) > 0`),
    index("polls_creator_created_idx").on(
      t.creatorId,
      t.createdAt.desc(),
      t.id,
    ),
  ],
);

export const pollRounds = pgTable(
  "poll_rounds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pollId: uuid("poll_id")
      .notNull()
      .references(() => polls.id),
    publicId: text("public_id").notNull().unique(),
    roundNumber: integer("round_number").notNull(),
    sourceRoundId: uuid("source_round_id"),
    kind: roundKind("kind").notNull(),
    status: roundStatus("status").notNull(),
    description: text("description"),
    votingMode: votingMode("voting_mode").notNull(),
    maxSelections: smallint("max_selections").notNull(),
    identityMode: identityMode("identity_mode").notNull(),
    resultsVisibility: resultsVisibility("results_visibility").notNull(),
    allowVoteChanges: boolean("allow_vote_changes").notNull(),
    allowSuggestions: boolean("allow_suggestions").notNull(),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull(),
    closesAt: timestamp("closes_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closureReason: closureReason("closure_reason"),
  },
  (t) => [
    unique("poll_rounds_poll_number_uq").on(t.pollId, t.roundNumber),
    unique("poll_rounds_poll_id_uq").on(t.pollId, t.id),
    foreignKey({
      name: "poll_rounds_source_fk",
      columns: [t.pollId, t.sourceRoundId],
      foreignColumns: [t.pollId, t.id],
    }),
    uniqueIndex("poll_rounds_one_active_idx")
      .on(t.pollId)
      .where(sql`${t.status} = 'active'`),
    index("poll_rounds_active_deadline_idx")
      .on(t.closesAt)
      .where(sql`${t.status} = 'active' AND ${t.closesAt} IS NOT NULL`),
    check("poll_rounds_number_ck", sql`${t.roundNumber} >= 1`),
    check(
      "poll_rounds_source_ck",
      sql`(${t.kind} = 'original' AND ${t.roundNumber} = 1 AND ${t.sourceRoundId} IS NULL) OR (${t.kind} <> 'original' AND ${t.roundNumber} > 1 AND ${t.sourceRoundId} IS NOT NULL)`,
    ),
    check(
      "poll_rounds_selection_ck",
      sql`(${t.votingMode} = 'single' AND ${t.maxSelections} = 1) OR (${t.votingMode} = 'multiple' AND ${t.maxSelections} BETWEEN 2 AND 10)`,
    ),
    check(
      "poll_rounds_runoff_ck",
      sql`${t.kind} <> 'runoff' OR (${t.votingMode} = 'single' AND ${t.allowSuggestions} = false)`,
    ),
    check(
      "poll_rounds_deadline_ck",
      sql`${t.closesAt} IS NULL OR ${t.closesAt} > ${t.openedAt}`,
    ),
    check(
      "poll_rounds_closed_ck",
      sql`(${t.status} = 'active' AND ${t.closedAt} IS NULL AND ${t.closureReason} IS NULL) OR (${t.status} = 'closed' AND ${t.closedAt} IS NOT NULL AND ${t.closureReason} IS NOT NULL AND ${t.closedAt} >= ${t.openedAt})`,
    ),
  ],
);

export const roundOptions = pgTable(
  "round_options",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roundId: uuid("round_id")
      .notNull()
      .references(() => pollRounds.id),
    publicId: text("public_id").notNull().unique(),
    label: text("label").notNull(),
    normalizedLabel: text("normalized_label").notNull(),
    position: smallint("position").notNull(),
    sourceOptionId: uuid("source_option_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("round_options_round_id_uq").on(t.roundId, t.id),
    unique("round_options_round_label_uq").on(t.roundId, t.normalizedLabel),
    unique("round_options_round_position_uq").on(t.roundId, t.position),
    foreignKey({
      name: "round_options_source_fk",
      columns: [t.sourceOptionId],
      foreignColumns: [t.id],
    }),
    check("round_options_position_ck", sql`${t.position} BETWEEN 1 AND 10`),
    check(
      "round_options_label_ck",
      sql`length(btrim(${t.label})) > 0 AND length(${t.normalizedLabel}) > 0`,
    ),
  ],
);

export const participants = pgTable(
  "participants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pollId: uuid("poll_id")
      .notNull()
      .references(() => polls.id),
    credentialHash: bytea("credential_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  },
  (t) => [
    unique("participants_poll_hash_uq").on(t.pollId, t.credentialHash),
    unique("participants_poll_id_uq").on(t.pollId, t.id),
    check(
      "participants_hash_len_ck",
      sql`octet_length(${t.credentialHash}) = 32`,
    ),
  ],
);

export const roundParticipants = pgTable(
  "round_participants",
  {
    roundId: uuid("round_id").notNull(),
    pollId: uuid("poll_id").notNull(),
    participantId: uuid("participant_id").notNull(),
    displayName: text("display_name"),
    avatarSeed: text("avatar_seed"),
    avatarStyle: text("avatar_style"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.roundId, t.participantId] }),
    foreignKey({
      name: "round_participants_round_fk",
      columns: [t.pollId, t.roundId],
      foreignColumns: [pollRounds.pollId, pollRounds.id],
    }),
    foreignKey({
      name: "round_participants_participant_fk",
      columns: [t.pollId, t.participantId],
      foreignColumns: [participants.pollId, participants.id],
    }),
  ],
);

export const ballots = pgTable(
  "ballots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roundId: uuid("round_id").notNull(),
    participantId: uuid("participant_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    revision: integer("revision").notNull().default(1),
  },
  (t) => [
    foreignKey({
      name: "ballots_participant_fk",
      columns: [t.roundId, t.participantId],
      foreignColumns: [
        roundParticipants.roundId,
        roundParticipants.participantId,
      ],
    }),
    unique("ballots_round_participant_uq").on(t.roundId, t.participantId),
    unique("ballots_round_id_uq").on(t.roundId, t.id),
    check("ballots_revision_ck", sql`${t.revision} >= 1`),
  ],
);

export const ballotSelections = pgTable(
  "ballot_selections",
  {
    roundId: uuid("round_id").notNull(),
    ballotId: uuid("ballot_id").notNull(),
    optionId: uuid("option_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.ballotId, t.optionId] }),
    foreignKey({
      name: "ballot_selections_ballot_fk",
      columns: [t.roundId, t.ballotId],
      foreignColumns: [ballots.roundId, ballots.id],
    }),
    foreignKey({
      name: "ballot_selections_option_fk",
      columns: [t.roundId, t.optionId],
      foreignColumns: [roundOptions.roundId, roundOptions.id],
    }),
    index("ballot_selections_round_option_idx").on(t.roundId, t.optionId),
  ],
);

export const suggestions = pgTable(
  "suggestions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    publicId: text("public_id").notNull().unique(),
    roundId: uuid("round_id").notNull(),
    participantId: uuid("participant_id").notNull(),
    label: text("label").notNull(),
    normalizedLabel: text("normalized_label").notNull(),
    status: suggestionStatus("status").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    moderatedAt: timestamp("moderated_at", { withTimezone: true }),
    moderatedBy: uuid("moderated_by"),
    approvedOptionId: uuid("approved_option_id"),
  },
  (t) => [
    foreignKey({
      name: "suggestions_participant_fk",
      columns: [t.roundId, t.participantId],
      foreignColumns: [
        roundParticipants.roundId,
        roundParticipants.participantId,
      ],
    }),
    foreignKey({
      name: "suggestions_option_fk",
      columns: [t.roundId, t.approvedOptionId],
      foreignColumns: [roundOptions.roundId, roundOptions.id],
    }),
    unique("suggestions_approved_option_uq").on(t.approvedOptionId),
    uniqueIndex("suggestions_pending_label_idx")
      .on(t.roundId, t.normalizedLabel)
      .where(sql`${t.status} = 'pending'`),
    index("suggestions_round_status_created_idx").on(
      t.roundId,
      t.status,
      t.createdAt,
    ),
    index("suggestions_round_participant_created_idx").on(
      t.roundId,
      t.participantId,
      t.createdAt,
    ),
    check(
      "suggestions_label_ck",
      sql`length(btrim(${t.label})) > 0 AND length(${t.normalizedLabel}) > 0`,
    ),
    check(
      "suggestions_moderation_ck",
      sql`(${t.status} = 'pending' AND ${t.moderatedAt} IS NULL AND ${t.moderatedBy} IS NULL AND ${t.approvedOptionId} IS NULL) OR (${t.status} = 'approved' AND ${t.moderatedAt} IS NOT NULL AND ${t.moderatedBy} IS NOT NULL AND ${t.approvedOptionId} IS NOT NULL) OR (${t.status} = 'declined' AND ${t.moderatedAt} IS NOT NULL AND ${t.moderatedBy} IS NOT NULL AND ${t.approvedOptionId} IS NULL)`,
    ),
  ],
);

export const roundOutcomes = pgTable(
  "round_outcomes",
  {
    roundId: uuid("round_id")
      .primaryKey()
      .references(() => pollRounds.id),
    ballotCount: bigint("ballot_count", { mode: "bigint" }).notNull(),
    selectionCount: bigint("selection_count", { mode: "bigint" }).notNull(),
    outcomeKind: outcomeKind("outcome_kind").notNull(),
    finalizedAt: timestamp("finalized_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    check(
      "round_outcomes_counts_ck",
      sql`(${t.ballotCount} = 0 AND ${t.selectionCount} = 0 AND ${t.outcomeKind} = 'no_votes') OR (${t.ballotCount} > 0 AND ${t.selectionCount} >= ${t.ballotCount} AND ${t.outcomeKind} IN ('winner','tie'))`,
    ),
  ],
);

export const roundOptionResults = pgTable(
  "round_option_results",
  {
    roundId: uuid("round_id")
      .notNull()
      .references(() => roundOutcomes.roundId),
    optionId: uuid("option_id").notNull(),
    selectionCount: bigint("selection_count", { mode: "bigint" }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.roundId, t.optionId] }),
    foreignKey({
      name: "round_option_results_option_fk",
      columns: [t.roundId, t.optionId],
      foreignColumns: [roundOptions.roundId, roundOptions.id],
    }),
    check("round_option_results_count_ck", sql`${t.selectionCount} >= 0`),
  ],
);

export const mutationRequests = pgTable(
  "mutation_requests",
  {
    creatorId: uuid("creator_id").notNull(),
    operation: mutationOperation("operation").notNull(),
    key: varchar("key", { length: 128 }).notNull(),
    requestHash: bytea("request_hash").notNull(),
    responseReference: jsonb("response_reference")
      .$type<{ pollId: string; roundId: string }>()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.creatorId, t.operation, t.key] }),
    index("mutation_requests_created_idx").on(t.createdAt),
    check(
      "mutation_requests_hash_ck",
      sql`octet_length(${t.requestHash}) = 32`,
    ),
    check(
      "mutation_requests_key_ck",
      sql`length(${t.key}) > 0 AND ${t.key} ~ '^[!-~]+$'`,
    ),
  ],
);
