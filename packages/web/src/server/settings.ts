import { z } from "zod";

/**
 * Every setting the server needs. This is the one home: the site reads settings from here,
 * and the release command asks this list whether the server has them all.
 * Add a new one to deploy/settings.example.env in the same change.
 */
const web = { protocol: /^https?$/, error: "must be an address that starts with http:// or https://" };

const schema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: "must be an address that starts with postgres://" }),
  S3_ENDPOINT: z.url({ protocol: /^https?$/, error: "must be an address that starts with http:// or https://" }),
  S3_REGION: z.string().min(1, "is empty"),
  S3_BUCKET: z.string().regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/, "must be 3 to 63 lowercase letters, numbers, dots or dashes"),
  S3_ACCESS_KEY_ID: z.string().min(1, "is empty"),
  S3_SECRET_ACCESS_KEY: z.string().min(1, "is empty"),
  /** Where visitors open the site. Sign-in comes back to it, and only its pages may change something. */
  SITE_ADDRESS: z.url(web).refine((value) => !URL.canParse(value) || new URL(value).origin === value, "must be only the start of an address, such as https://learn.example.org, without a slash at the end"),
  /** Signs the sign-in cookies. */
  AUTH_SECRET: z.string().min(32, "must be 32 characters or more"),
  /** The sign-in server: https://accounts.google.com, or the practice one on a PC. */
  SIGN_IN_ISSUER: z.url(web),
  /** Both empty until the owner has a key. Then signing in is off, and reading works. */
  GOOGLE_CLIENT_ID: z.string(),
  GOOGLE_CLIENT_SECRET: z.string(),
  /** The email addresses of the admins, with commas between. */
  ADMIN_EMAILS: z.string(),
  /** "no" keeps search engines out: every page says noindex, and there is no sitemap. */
  OPEN_TO_SEARCH: z.enum(["yes", "no"], { error: "must be yes or no" }).default("no"),
  /** Shown on /privacy as who to ask. May be empty. */
  CONTACT_EMAIL: z.union([z.literal(""), z.email({ error: "must be an email address, or empty" })]).default(""),
});

export type Settings = z.infer<typeof schema>;

/** What is missing or wrong, by name. Never contains a value, because values are secrets. */
export function settingsProblems(env: Record<string, string | undefined> = process.env): string[] {
  const { error } = schema.safeParse(env);
  return (error?.issues ?? []).map(({ path }) => {
    const name = String(path[0]);
    return env[name] === undefined ? `${name} is missing` : `${name} ${messageFor(name, env[name])}`;
  });
}

function messageFor(name: string, value: string) {
  const field = schema.shape[name as keyof Settings].safeParse(value);
  return field.error?.issues[0]?.message ?? "is wrong";
}

let cached: Settings | undefined;

/** Read on first use, never while the site is being built. */
export function settings(): Settings {
  if (cached) return cached;
  const problems = settingsProblems();
  if (problems.length) throw new Error(`Settings: ${problems.join(", ")}`);
  return (cached = schema.parse(process.env));
}
