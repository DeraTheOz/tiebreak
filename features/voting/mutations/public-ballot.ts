import type { PublicPoll } from "../types/public-poll";

export type BallotSubmission = {
  optionIds: string[];
  expectedRevision: number | null;
  identity?: {
    displayName: string;
    avatarSeed: string;
    avatarStyle: "adventurer";
  };
};

export async function initializePublicGuest(slug: string) {
  const response = await fetch(
    `/api/v1/public/polls/${encodeURIComponent(slug)}/guest`,
    {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    },
  );
  const body = await response.json();
  if (!response.ok)
    throw Object.assign(
      new Error(body.error?.message ?? "Participation unavailable."),
      {
        code: body.error?.code ?? "UNKNOWN",
        retryAfter: response.headers.get("retry-after"),
      },
    );
}

export async function putPublicBallot(
  slug: string,
  roundId: string,
  input: BallotSubmission,
): Promise<PublicPoll> {
  const response = await fetch(
    `/api/v1/public/polls/${encodeURIComponent(slug)}/rounds/${encodeURIComponent(roundId)}/ballot`,
    {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  const body = await response.json();
  if (!response.ok)
    throw Object.assign(
      new Error(body.error?.message ?? "Ballot could not be saved."),
      {
        code: body.error?.code ?? "UNKNOWN",
        retryAfter: response.headers.get("retry-after"),
      },
    );
  return body.data as PublicPoll;
}
