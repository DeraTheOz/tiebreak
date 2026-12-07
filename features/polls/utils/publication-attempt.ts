/** Reuse a key only when retrying the exact same validated request. */
export function publicationAttempt(
  previous: { payload: string; key: string } | null,
  payload: string,
  makeKey: () => string,
) {
  return previous?.payload === payload ? previous : { payload, key: makeKey() };
}
