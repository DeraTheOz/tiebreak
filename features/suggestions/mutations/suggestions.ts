async function writeData<T>(url: string, body: object): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await response.json();
  if (!response.ok)
    throw Object.assign(
      new Error(payload.error?.message ?? "Suggestion action failed."),
      {
        code: payload.error?.code ?? "UNKNOWN",
        retryAfter: response.headers.get("retry-after"),
      },
    );
  return payload.data as T;
}

export function postSuggestion(slug: string, roundId: string, label: string) {
  return writeData<{
    id: string;
    label: string;
    status: "pending";
    createdAt: string;
  }>(
    `/api/v1/public/polls/${encodeURIComponent(slug)}/rounds/${encodeURIComponent(roundId)}/suggestions`,
    { label },
  );
}

export function postModeration(
  pollId: string,
  roundId: string,
  suggestionId: string,
  decision: "approve" | "decline",
  acknowledgeFairness = false,
) {
  return writeData<{
    suggestion: { id: string; status: "approved" | "declined" };
    option?: { id: string; label: string; position: number };
  }>(
    `/api/v1/polls/${encodeURIComponent(pollId)}/rounds/${encodeURIComponent(roundId)}/suggestions/${encodeURIComponent(suggestionId)}/${decision}`,
    decision === "approve" ? { acknowledgeFairness } : {},
  );
}
