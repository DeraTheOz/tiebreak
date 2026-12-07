/** Only a configured application origin may be used to construct public links. */
export function publicPollUrl(origin: string, slug: string) {
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password ||
    !/^[A-Za-z0-9_-]+$/.test(slug)
  )
    throw new Error("Invalid public poll origin or slug.");
  return new URL(`/p/${slug}`, url).toString();
}
