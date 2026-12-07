/** NFC keeps canonically equivalent text together without changing the displayed label. */
export function normalizeOptionLabel(label: string) {
  return label.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
}

/** Preserve the creator's case while storing the same spacing used by duplicate checks. */
export function cleanOptionLabel(label: string) {
  return label.normalize("NFC").trim().replace(/\s+/gu, " ");
}

export function hasDuplicateOptions(labels: readonly string[]) {
  const keys = labels.map(normalizeOptionLabel);
  return new Set(keys).size !== keys.length;
}
