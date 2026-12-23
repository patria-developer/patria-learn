import { whatWentWrong } from "./server/what-went-wrong";

/**
 * Next runs this once, when the server starts. A page that fails is written to the log by Next itself, whole: with a
 * session's secret, or what someone searched for, when it was the database that failed. So nothing gets there unread.
 */
export function register() {
  if (process.env.NODE_ENV !== "production") return;
  const write = console.error;
  console.error = (...said: unknown[]) => write(...said.map((each) => (each instanceof Error ? whatWentWrong(each) : each)));
}
