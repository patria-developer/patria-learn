/**
 * An error as it may be written to the log. The database puts what was asked, or the row it refused, in its errors: a
 * session's secret, an email address or someone's text.
 */
export function whatWentWrong(error: unknown): string {
  let inner = error;
  while (inner instanceof Error && inner.cause instanceof Error) inner = inner.cause;
  if (!(inner instanceof Error)) return firstPart(String(inner));
  const { code } = inner as { code?: unknown };
  // An error with a code comes from the database or the network, and says enough. Any other is ours, and where it happened matters.
  return typeof code === "string" ? `${firstPart(inner.message)} (${code})` : firstPart(inner.stack ?? inner.message);
}

/** Drizzle writes the query, then the values on a line of their own. */
const firstPart = (text: string) => text.replace(/\nparams:[\s\S]*?(?=\n {4}at |$)/, "");
