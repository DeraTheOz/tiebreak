/** Reject nonexistent and repeated local wall times instead of silently shifting a deadline. */
export function localDeadlineToIso(value: string, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value);

  if (!Number.isFinite(date.getTime()) || date <= now) return null;

  const format = (instant: Date) =>
    `${instant.getFullYear()}-${String(instant.getMonth() + 1).padStart(2, "0")}-${String(instant.getDate()).padStart(2, "0")}T${String(instant.getHours()).padStart(2, "0")}:${String(instant.getMinutes()).padStart(2, "0")}`;
  if (format(date) !== value) return null;

  for (let minutes = 15; minutes <= 180; minutes += 15) {
    if (
      format(new Date(date.getTime() - minutes * 60_000)) === value ||
      format(new Date(date.getTime() + minutes * 60_000)) === value
    )
      return null;
  }

  return date.toISOString();
}
