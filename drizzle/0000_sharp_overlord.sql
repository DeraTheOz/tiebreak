CREATE TYPE "public"."closure_reason" AS ENUM('manual', 'deadline');--> statement-breakpoint
CREATE TYPE "public"."identity_mode" AS ENUM('anonymous', 'named');--> statement-breakpoint
CREATE TYPE "public"."mutation_operation" AS ENUM('publish', 'reopen', 'runoff');--> statement-breakpoint
CREATE TYPE "public"."outcome_kind" AS ENUM('winner', 'tie', 'no_votes');--> statement-breakpoint
CREATE TYPE "public"."results_visibility" AS ENUM('always', 'after_vote', 'after_close');--> statement-breakpoint
CREATE TYPE "public"."round_kind" AS ENUM('original', 'runoff', 'reopened');--> statement-breakpoint
CREATE TYPE "public"."round_status" AS ENUM('active', 'closed');--> statement-breakpoint
CREATE TYPE "public"."suggestion_status" AS ENUM('pending', 'approved', 'declined');--> statement-breakpoint
CREATE TYPE "public"."voting_mode" AS ENUM('single', 'multiple');--> statement-breakpoint
CREATE TABLE "ballot_selections" (
	"round_id" uuid NOT NULL,
	"ballot_id" uuid NOT NULL,
	"option_id" uuid NOT NULL,
	CONSTRAINT "ballot_selections_ballot_id_option_id_pk" PRIMARY KEY("ballot_id","option_id")
);
--> statement-breakpoint
CREATE TABLE "ballots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"round_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "ballots_round_participant_uq" UNIQUE("round_id","participant_id"),
	CONSTRAINT "ballots_round_id_uq" UNIQUE("round_id","id"),
	CONSTRAINT "ballots_revision_ck" CHECK ("ballots"."revision" >= 1)
);
--> statement-breakpoint
CREATE TABLE "mutation_requests" (
	"creator_id" uuid NOT NULL,
	"operation" "mutation_operation" NOT NULL,
	"key" varchar(128) NOT NULL,
	"request_hash" "bytea" NOT NULL,
	"response_reference" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mutation_requests_creator_id_operation_key_pk" PRIMARY KEY("creator_id","operation","key"),
	CONSTRAINT "mutation_requests_hash_ck" CHECK (octet_length("mutation_requests"."request_hash") = 32),
	CONSTRAINT "mutation_requests_key_ck" CHECK (length("mutation_requests"."key") > 0 AND "mutation_requests"."key" ~ '^[!-~]+$')
);
--> statement-breakpoint
CREATE TABLE "participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"poll_id" uuid NOT NULL,
	"credential_hash" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone,
	CONSTRAINT "participants_poll_hash_uq" UNIQUE("poll_id","credential_hash"),
	CONSTRAINT "participants_poll_id_uq" UNIQUE("poll_id","id"),
	CONSTRAINT "participants_hash_len_ck" CHECK (octet_length("participants"."credential_hash") = 32)
);
--> statement-breakpoint
CREATE TABLE "poll_rounds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"poll_id" uuid NOT NULL,
	"public_id" text NOT NULL,
	"round_number" integer NOT NULL,
	"source_round_id" uuid,
	"kind" "round_kind" NOT NULL,
	"status" "round_status" NOT NULL,
	"description" text,
	"voting_mode" "voting_mode" NOT NULL,
	"max_selections" smallint NOT NULL,
	"identity_mode" "identity_mode" NOT NULL,
	"results_visibility" "results_visibility" NOT NULL,
	"allow_vote_changes" boolean NOT NULL,
	"allow_suggestions" boolean NOT NULL,
	"opened_at" timestamp with time zone NOT NULL,
	"closes_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"closure_reason" "closure_reason",
	CONSTRAINT "poll_rounds_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "poll_rounds_poll_number_uq" UNIQUE("poll_id","round_number"),
	CONSTRAINT "poll_rounds_poll_id_uq" UNIQUE("poll_id","id"),
	CONSTRAINT "poll_rounds_number_ck" CHECK ("poll_rounds"."round_number" >= 1),
	CONSTRAINT "poll_rounds_source_ck" CHECK (("poll_rounds"."kind" = 'original' AND "poll_rounds"."round_number" = 1 AND "poll_rounds"."source_round_id" IS NULL) OR ("poll_rounds"."kind" <> 'original' AND "poll_rounds"."round_number" > 1 AND "poll_rounds"."source_round_id" IS NOT NULL)),
	CONSTRAINT "poll_rounds_selection_ck" CHECK (("poll_rounds"."voting_mode" = 'single' AND "poll_rounds"."max_selections" = 1) OR ("poll_rounds"."voting_mode" = 'multiple' AND "poll_rounds"."max_selections" BETWEEN 2 AND 10)),
	CONSTRAINT "poll_rounds_runoff_ck" CHECK ("poll_rounds"."kind" <> 'runoff' OR ("poll_rounds"."voting_mode" = 'single' AND "poll_rounds"."allow_suggestions" = false)),
	CONSTRAINT "poll_rounds_deadline_ck" CHECK ("poll_rounds"."closes_at" IS NULL OR "poll_rounds"."closes_at" > "poll_rounds"."opened_at"),
	CONSTRAINT "poll_rounds_closed_ck" CHECK (("poll_rounds"."status" = 'active' AND "poll_rounds"."closed_at" IS NULL AND "poll_rounds"."closure_reason" IS NULL) OR ("poll_rounds"."status" = 'closed' AND "poll_rounds"."closed_at" IS NOT NULL AND "poll_rounds"."closure_reason" IS NOT NULL AND "poll_rounds"."closed_at" >= "poll_rounds"."opened_at"))
);
--> statement-breakpoint
CREATE TABLE "polls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"creator_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"question" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "polls_slug_unique" UNIQUE("slug"),
	CONSTRAINT "polls_question_nonblank" CHECK (length(btrim("polls"."question")) > 0)
);
--> statement-breakpoint
CREATE TABLE "round_option_results" (
	"round_id" uuid NOT NULL,
	"option_id" uuid NOT NULL,
	"selection_count" bigint NOT NULL,
	CONSTRAINT "round_option_results_round_id_option_id_pk" PRIMARY KEY("round_id","option_id"),
	CONSTRAINT "round_option_results_count_ck" CHECK ("round_option_results"."selection_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "round_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"round_id" uuid NOT NULL,
	"public_id" text NOT NULL,
	"label" text NOT NULL,
	"normalized_label" text NOT NULL,
	"position" smallint NOT NULL,
	"source_option_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "round_options_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "round_options_round_id_uq" UNIQUE("round_id","id"),
	CONSTRAINT "round_options_round_label_uq" UNIQUE("round_id","normalized_label"),
	CONSTRAINT "round_options_round_position_uq" UNIQUE("round_id","position"),
	CONSTRAINT "round_options_position_ck" CHECK ("round_options"."position" BETWEEN 1 AND 10),
	CONSTRAINT "round_options_label_ck" CHECK (length(btrim("round_options"."label")) > 0 AND length("round_options"."normalized_label") > 0)
);
--> statement-breakpoint
CREATE TABLE "round_outcomes" (
	"round_id" uuid PRIMARY KEY NOT NULL,
	"ballot_count" bigint NOT NULL,
	"selection_count" bigint NOT NULL,
	"outcome_kind" "outcome_kind" NOT NULL,
	"finalized_at" timestamp with time zone NOT NULL,
	CONSTRAINT "round_outcomes_counts_ck" CHECK (("round_outcomes"."ballot_count" = 0 AND "round_outcomes"."selection_count" = 0 AND "round_outcomes"."outcome_kind" = 'no_votes') OR ("round_outcomes"."ballot_count" > 0 AND "round_outcomes"."selection_count" >= "round_outcomes"."ballot_count" AND "round_outcomes"."outcome_kind" IN ('winner','tie')))
);
--> statement-breakpoint
CREATE TABLE "round_participants" (
	"round_id" uuid NOT NULL,
	"poll_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"display_name" text,
	"avatar_seed" text,
	"avatar_style" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "round_participants_round_id_participant_id_pk" PRIMARY KEY("round_id","participant_id")
);
--> statement-breakpoint
CREATE TABLE "suggestions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"public_id" text NOT NULL,
	"round_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"label" text NOT NULL,
	"normalized_label" text NOT NULL,
	"status" "suggestion_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"moderated_at" timestamp with time zone,
	"moderated_by" uuid,
	"approved_option_id" uuid,
	CONSTRAINT "suggestions_public_id_unique" UNIQUE("public_id"),
	CONSTRAINT "suggestions_approved_option_uq" UNIQUE("approved_option_id"),
	CONSTRAINT "suggestions_label_ck" CHECK (length(btrim("suggestions"."label")) > 0 AND length("suggestions"."normalized_label") > 0),
	CONSTRAINT "suggestions_moderation_ck" CHECK (("suggestions"."status" = 'pending' AND "suggestions"."moderated_at" IS NULL AND "suggestions"."moderated_by" IS NULL AND "suggestions"."approved_option_id" IS NULL) OR ("suggestions"."status" = 'approved' AND "suggestions"."moderated_at" IS NOT NULL AND "suggestions"."moderated_by" IS NOT NULL AND "suggestions"."approved_option_id" IS NOT NULL) OR ("suggestions"."status" = 'declined' AND "suggestions"."moderated_at" IS NOT NULL AND "suggestions"."moderated_by" IS NOT NULL AND "suggestions"."approved_option_id" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "ballot_selections" ADD CONSTRAINT "ballot_selections_ballot_fk" FOREIGN KEY ("round_id","ballot_id") REFERENCES "public"."ballots"("round_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ballot_selections" ADD CONSTRAINT "ballot_selections_option_fk" FOREIGN KEY ("round_id","option_id") REFERENCES "public"."round_options"("round_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ballots" ADD CONSTRAINT "ballots_participant_fk" FOREIGN KEY ("round_id","participant_id") REFERENCES "public"."round_participants"("round_id","participant_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_poll_id_polls_id_fk" FOREIGN KEY ("poll_id") REFERENCES "public"."polls"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poll_rounds" ADD CONSTRAINT "poll_rounds_poll_id_polls_id_fk" FOREIGN KEY ("poll_id") REFERENCES "public"."polls"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poll_rounds" ADD CONSTRAINT "poll_rounds_source_fk" FOREIGN KEY ("poll_id","source_round_id") REFERENCES "public"."poll_rounds"("poll_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "round_option_results" ADD CONSTRAINT "round_option_results_round_id_round_outcomes_round_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."round_outcomes"("round_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "round_option_results" ADD CONSTRAINT "round_option_results_option_fk" FOREIGN KEY ("round_id","option_id") REFERENCES "public"."round_options"("round_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "round_options" ADD CONSTRAINT "round_options_round_id_poll_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."poll_rounds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "round_options" ADD CONSTRAINT "round_options_source_fk" FOREIGN KEY ("source_option_id") REFERENCES "public"."round_options"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "round_outcomes" ADD CONSTRAINT "round_outcomes_round_id_poll_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."poll_rounds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "round_participants" ADD CONSTRAINT "round_participants_round_fk" FOREIGN KEY ("poll_id","round_id") REFERENCES "public"."poll_rounds"("poll_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "round_participants" ADD CONSTRAINT "round_participants_participant_fk" FOREIGN KEY ("poll_id","participant_id") REFERENCES "public"."participants"("poll_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_participant_fk" FOREIGN KEY ("round_id","participant_id") REFERENCES "public"."round_participants"("round_id","participant_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_option_fk" FOREIGN KEY ("round_id","approved_option_id") REFERENCES "public"."round_options"("round_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ballot_selections_round_option_idx" ON "ballot_selections" USING btree ("round_id","option_id");--> statement-breakpoint
CREATE INDEX "mutation_requests_created_idx" ON "mutation_requests" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "poll_rounds_one_active_idx" ON "poll_rounds" USING btree ("poll_id") WHERE "poll_rounds"."status" = 'active';--> statement-breakpoint
CREATE INDEX "poll_rounds_active_deadline_idx" ON "poll_rounds" USING btree ("closes_at") WHERE "poll_rounds"."status" = 'active' AND "poll_rounds"."closes_at" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "polls_creator_created_idx" ON "polls" USING btree ("creator_id","created_at" DESC NULLS LAST,"id");--> statement-breakpoint
CREATE UNIQUE INDEX "suggestions_pending_label_idx" ON "suggestions" USING btree ("round_id","normalized_label") WHERE "suggestions"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "suggestions_round_status_created_idx" ON "suggestions" USING btree ("round_id","status","created_at");--> statement-breakpoint
CREATE INDEX "suggestions_round_participant_created_idx" ON "suggestions" USING btree ("round_id","participant_id","created_at");