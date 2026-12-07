"use client";

import Link from "next/link";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/ui/brand-logo";
import { CheckboxChoice } from "@/components/ui/checkbox-choice";
import { DateTimePicker } from "@/components/ui/date-time-picker";
import { Disclosure } from "@/components/ui/disclosure";
import { RadioChoiceGroup } from "@/components/ui/radio-choice-group";
import { PollPreview } from "./poll-preview";
import { usePollCreationForm } from "../hooks/use-poll-creation-form";

const inputClass =
  "mt-2 min-h-11 w-full rounded-control border border-control-border bg-surface-elevated px-4 py-2 text-foreground";

export function PollCreationForm({ creatorId }: { creatorId: string }) {
  const creation = usePollCreationForm(creatorId);
  const { form, fields, values } = creation;
  const errors = form.formState.errors;

  return (
    <main className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <BrandLogo href="/dashboard" />
        <Link
          href="/dashboard"
          className="inline-flex min-h-11 items-center gap-2 text-muted underline">
          <ArrowLeft size={18} aria-hidden="true" />
          Back to dashboard
        </Link>
      </header>
      <h1 className="mt-5 text-4xl sm:text-5xl">Let’s settle something.</h1>
      <p className="mt-3 text-muted">
        Set the question, choices, and rules. Only Publish creates a real poll.
      </p>
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,0.8fr)]">
        <form
          onSubmit={creation.submit}
          noValidate
          className="grid min-w-0 gap-7">
          <section
            className="rounded-card border border-border bg-surface p-5 sm:p-7"
            aria-labelledby="basics-heading">
            <h2 id="basics-heading" className="text-2xl">
              The question
            </h2>
            <label htmlFor="poll-question" className="mt-5 block font-bold">
              Poll question
            </label>
            <input
              id="poll-question"
              maxLength={150}
              className={inputClass}
              aria-invalid={!!errors.question}
              aria-describedby={errors.question ? "question-error" : undefined}
              placeholder="Where should we go this weekend?"
              {...form.register("question")}
            />
            {errors.question && (
              <p id="question-error" role="alert" className="mt-2 text-danger">
                {errors.question.message}
              </p>
            )}
            <label htmlFor="poll-description" className="mt-5 block font-bold">
              Description{" "}
              <span className="font-normal text-muted">(optional)</span>
            </label>
            <textarea
              id="poll-description"
              maxLength={500}
              rows={3}
              className={inputClass}
              placeholder="Add helpful context for your group"
              {...form.register("description")}
            />
            {errors.description && (
              <p role="alert" className="mt-2 text-danger">
                {errors.description.message}
              </p>
            )}
          </section>
          <section
            className="rounded-card border border-border bg-surface p-5 sm:p-7"
            aria-labelledby="options-heading">
            <h2 id="options-heading" className="text-2xl">
              The options
            </h2>
            <p className="mt-2 text-muted">Add 2–10 distinct choices.</p>
            <div className="mt-5 grid gap-4">
              {fields.fields.map((field, index) => (
                <div key={field.id} className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <label
                      htmlFor={`poll-option-${field.id}`}
                      className="font-bold">
                      Option {index + 1}
                    </label>
                    <input
                      id={`poll-option-${field.id}`}
                      maxLength={100}
                      className={inputClass}
                      aria-invalid={!!errors.options}
                      aria-describedby={
                        errors.options ? "options-error" : undefined
                      }
                      {...form.register(`options.${index}.label`)}
                    />
                  </div>
                  <Button
                    variant="quiet"
                    aria-label={`Remove option ${index + 1}`}
                    disabled={fields.fields.length <= 2 || creation.pending}
                    onClick={() => creation.removeOption(index)}>
                    <Trash2 size={18} aria-hidden="true" />
                    <span className="hidden sm:inline">Remove</span>
                  </Button>
                </div>
              ))}
            </div>
            {errors.options && (
              <p id="options-error" role="alert" className="mt-3 text-danger">
                {typeof errors.options.message === "string"
                  ? errors.options.message
                  : "Check every option and remove duplicates."}
              </p>
            )}
            <Button
              variant="secondary"
              className="mt-5"
              disabled={fields.fields.length >= 10 || creation.pending}
              onClick={creation.addOption}>
              <Plus size={18} aria-hidden="true" />
              Add option
            </Button>
          </section>
          <section
            className="rounded-card border border-border bg-surface p-5 sm:p-7"
            aria-labelledby="rules-heading">
            <h2 id="rules-heading" className="text-2xl">
              Voting rules
            </h2>
            <fieldset className="mt-5">
              <legend className="font-bold">
                How many choices can each person make?
              </legend>
              <div className="mt-3">
                <RadioChoiceGroup
                  label="Voting mode"
                  name="voting-mode"
                  value={values.config.votingMode}
                  options={[
                    { value: "single", label: "One choice" },
                    { value: "multiple", label: "Multiple choices" },
                  ]}
                  onChange={creation.setVotingMode}
                  columns
                />
              </div>
            </fieldset>
            {values.config.votingMode === "multiple" && (
              <div className="mt-4">
                <label htmlFor="max-selections" className="font-bold">
                  Maximum selections
                </label>
                <input
                  id="max-selections"
                  type="number"
                  min={2}
                  max={fields.fields.length}
                  className={`${inputClass} max-w-28`}
                  aria-invalid={!!errors.config?.maxSelections}
                  {...form.register("config.maxSelections", {
                    valueAsNumber: true,
                  })}
                />
                {errors.config?.maxSelections && (
                  <p role="alert" className="mt-2 text-danger">
                    {errors.config.maxSelections.message}
                  </p>
                )}
              </div>
            )}
            <fieldset className="mt-6">
              <legend className="font-bold">When should voting close?</legend>
              <div className="mt-3">
                <RadioChoiceGroup
                  label="Deadline mode"
                  name="deadline-mode"
                  value={creation.deadlineMode}
                  options={[
                    { value: "duration", label: "After a set time" },
                    { value: "absolute", label: "Custom date" },
                    { value: "manual", label: "Close manually" },
                  ]}
                  onChange={creation.chooseDeadline}
                  columns
                />
              </div>
            </fieldset>
            {creation.deadlineMode === "duration" && (
              <fieldset className="mt-4">
                <legend className="font-bold">Duration from publication</legend>
                <div className="mt-2">
                  <RadioChoiceGroup
                    label="Duration from publication"
                    name="duration"
                    value={
                      values.deadline.kind === "duration"
                        ? String(values.deadline.seconds)
                        : "86400"
                    }
                    options={[
                      { value: "3600", label: "1 hour" },
                      { value: "86400", label: "24 hours" },
                      { value: "604800", label: "7 days" },
                    ]}
                    onChange={(seconds) =>
                      form.setValue(
                        "deadline",
                        {
                          kind: "duration",
                          seconds: Number(seconds) as 3600 | 86400 | 604800,
                        },
                        { shouldValidate: true },
                      )
                    }
                    columns
                  />
                </div>
              </fieldset>
            )}
            {creation.deadlineMode === "absolute" && (
              <div className="mt-4">
                <DateTimePicker
                  value={creation.customLocal}
                  onChange={creation.setCustomDeadline}
                  timezone={creation.timezone}
                  error={creation.customError}
                />
                {creation.customError && (
                  <p
                    id="deadline-error"
                    role="alert"
                    className="mt-2 text-danger">
                    {creation.customError}
                  </p>
                )}
              </div>
            )}
          </section>
          <Disclosure
            className="rounded-card border border-border bg-surface p-5 sm:p-7"
            panelClassName="mt-5 grid gap-5"
            title={
              <span className="font-display text-2xl">
                More settings{" "}
                <span className="block font-sans text-sm font-normal text-muted">
                  {values.config.identityMode === "anonymous"
                    ? "Anonymous"
                    : "Name and avatar"}{" "}
                  · Results{" "}
                  {values.config.resultsVisibility === "after_vote"
                    ? "after voting"
                    : values.config.resultsVisibility === "after_close"
                      ? "after closure"
                      : "always visible"}{" "}
                  · Vote changes {values.config.allowVoteChanges ? "on" : "off"}{" "}
                  · Suggestions {values.config.allowSuggestions ? "on" : "off"}
                </span>
              </span>
            }>
            <fieldset>
              <legend className="font-bold">Participant identity</legend>
              <div className="mt-2">
                <RadioChoiceGroup
                  label="Participant identity"
                  name="identity-mode"
                  value={values.config.identityMode}
                  options={[
                    { value: "anonymous", label: "Anonymous" },
                    { value: "named", label: "Name and avatar" },
                  ]}
                  onChange={(value) =>
                    form.setValue("config.identityMode", value, {
                      shouldValidate: true,
                    })
                  }
                  columns
                />
              </div>
              <p className="mt-2 text-sm text-muted">
                Anonymous voting still uses a private participant record to
                recognize a returning voter.
              </p>
            </fieldset>
            <fieldset>
              <legend className="font-bold">When are results visible?</legend>
              <div className="mt-2">
                <RadioChoiceGroup
                  label="Results visibility"
                  name="results-visibility"
                  value={values.config.resultsVisibility}
                  options={[
                    { value: "always", label: "Before voting" },
                    { value: "after_vote", label: "After a person votes" },
                    { value: "after_close", label: "After voting closes" },
                  ]}
                  onChange={(value) =>
                    form.setValue("config.resultsVisibility", value, {
                      shouldValidate: true,
                    })
                  }
                />
              </div>
            </fieldset>
            <CheckboxChoice
              label="Allow people to change their vote"
              checked={values.config.allowVoteChanges}
              onChange={(checked) =>
                creation.setSetting("allowVoteChanges", checked)
              }
            />
            <CheckboxChoice
              label="Allow people to suggest options"
              checked={values.config.allowSuggestions}
              onChange={(checked) =>
                creation.setSetting("allowSuggestions", checked)
              }
            />
            <p className="text-sm text-muted">
              You review suggestions before they become options.
            </p>
          </Disclosure>
          <div aria-live="polite">
            <p className="mb-3 text-sm text-muted">
              Publishing starts round one with{" "}
              {values.config.votingMode === "single"
                ? "one choice"
                : `up to ${values.config.maxSelections} choices`}{" "}
              per voter.{" "}
              {creation.deadlineMode === "manual"
                ? "You will close voting manually."
                : creation.deadlineMode === "duration"
                  ? `Voting closes ${values.deadline.kind === "duration" ? values.deadline.seconds / 3600 : 24} hours after publication.`
                  : `Voting closes at the chosen date and time (${creation.timezone}).`}
            </p>
            {creation.error && (
              <p role="alert" className="mb-4 text-danger">
                {creation.error}
              </p>
            )}
            <Button
              type="submit"
              pending={creation.pending}
              className="w-full sm:w-auto">
              {creation.pending ? "Publishing…" : "Publish poll"}
            </Button>
          </div>
        </form>
        <div className="hidden min-w-0 lg:block">
          <PollPreview values={values} />
        </div>
      </div>
      <Disclosure
        className="mt-7 rounded-card border border-border bg-surface p-5 lg:hidden"
        panelClassName="mt-4"
        title={<span className="font-bold">Preview the poll</span>}>
        <PollPreview values={values} />
      </Disclosure>
    </main>
  );
}
