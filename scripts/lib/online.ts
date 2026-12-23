/**
 * The rules of a server release that need no server: what deploy/online.env holds and whether it can work,
 * which files go over, how words reach the server's shell, and what a failed look at the public site means.
 */
import { createPrivateKey, randomBytes, X509Certificate } from "node:crypto";
import { parseEnv } from "node:util";

/** Passwords the computer makes up. Filled in when empty, and never changed after that. */
const passwords = ["POSTGRES_PASSWORD", "S3_SECRET_ACCESS_KEY", "AUTH_SECRET"];
/** What differs from deploy/settings.example.env on a server that has nothing filled in yet. */
const serverValues: Record<string, string> = { WEB_ADDRESS: "127.0.0.1:4200", SITE_ADDRESS: "" };

const header = `# The settings of the server. Made by \`bun run online\`. It holds passwords: never commit it, never send it around.
# Keep a copy of it, and of deploy/certificates/, in your password manager. A release takes it to the server.

`;

/**
 * The text of online.env: a new one, or the old one with its empty passwords filled and the settings added that
 * are new in `example`. What is filled in already is never touched.
 */
export function makeOnline(example: string, old: string | undefined, random = () => randomBytes(24).toString("hex")) {
  const fill = (text: string) => text.replace(new RegExp(`^(${passwords.join("|")})=[ \\t]*(\\r?)$`, "gm"), (_, name, end) => `${name}=${random()}${end}`);
  const lines = example.replaceAll("\r\n", "\n").split("\n");
  if (old === undefined) {
    let text = lines.join("\n").replace(/^# The settings of one server\.[\s\S]*?\n\n/, header);
    for (const [name, value] of Object.entries(serverValues)) text = text.replace(new RegExp(`^${name}=.*$`, "m"), `${name}=${value}`);
    return fill(text);
  }
  const known = new Set(Object.keys(parseEnv(old)));
  const added = lines.flatMap((line, at) => {
    const name = /^(\w+)=/.exec(line)?.[1];
    if (!name || known.has(name)) return [];
    const value = name in serverValues ? `${name}=${serverValues[name]}` : line;
    return [...comment(lines, at), value];
  });
  const text = added.length ? `${old.trimEnd()}\n\n# New settings\n${added.join("\n")}\n` : old;
  return fill(text);
}

/** The comment right above a setting. */
function comment(lines: string[], at: number) {
  let from = at;
  while (lines[from - 1]?.startsWith("#")) from--;
  return lines.slice(from, at);
}

/** The settings a release can't go online without. The others may wait. */
const needed = ["SERVER", "SITE_ADDRESS", "POSTGRES_PASSWORD", "DATABASE_URL", "S3_ENDPOINT", "S3_REGION", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "AUTH_SECRET", "SIGN_IN_ISSUER", "WEB_ADDRESS"];

/** Where to get what is empty, for someone who isn't a server admin. The numbers are the steps of docs/going-online.md. */
const whereToGet: Record<string, string> = {
  SERVER: "root@ and the address of your server, from the hosting company (step 3).",
  SITE_ADDRESS: "https:// and the name you added at Cloudflare, such as https://learn.example.org (step 4).",
  BACKUP_S3_ENDPOINT: "the address of the storage for backups, from Cloudflare R2 (step 5). Until then there is no backup.",
  BACKUP_S3_ACCESS_KEY_ID: "the key of that storage (step 5).",
  BACKUP_S3_SECRET_ACCESS_KEY: "the secret of that key, shown once (step 5).",
  ALIVE_URL: "the address of the check \"Site\" at healthchecks.io (step 6). Until then nobody is told when the site is down.",
  BACKUP_ALIVE_URL: "the address of the check \"Backup\" at healthchecks.io (step 6). Until then nobody is told when backups stop.",
  GOOGLE_CLIENT_ID: "from Google (step 9). Until then nobody can sign in, and reading works.",
  GOOGLE_CLIENT_SECRET: "from Google, shown once (step 9).",
  ADMIN_EMAILS: "your own Google email address, so you are the admin (step 9).",
  CONTACT_EMAIL: "an address people can write to. /privacy shows it.",
};

export interface Certificates {
  /** The text of deploy/certificates/site.pem and site.key, when they are there. */
  certificate?: string;
  key?: string;
}

export interface Report {
  /** Empty settings and files, each with where to get it. */
  empty: string[];
  wrong: string[];
  warnings: string[];
  /** Why a release can't go online yet. Empty when it can. */
  blocking: string[];
}

/** The name in SITE_ADDRESS, or nothing when it isn't a public https address. */
export function siteHost(address = "") {
  if (!URL.canParse(address)) return;
  const url = new URL(address);
  const host = url.hostname;
  if (url.protocol !== "https:" || url.origin !== address || url.port || !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]*$/.test(host)) return;
  return host;
}

/**
 * Everything that can be checked without sending anything. Never says a value, because values are secrets.
 * With an SSH config of its own (a rehearsal), SERVER may also be a Host name from that file.
 */
export function checkOnline(text: string, example: string, files: Certificates, { now = new Date(), ownSshConfig = !!process.env.PATRIA_SSH_CONFIG } = {}): Report {
  const env = parseEnv(text) as Record<string, string>;
  const lines = example.replaceAll("\r\n", "\n").split("\n");
  const report: Report = { empty: [], wrong: [], warnings: [], blocking: [] };
  const block = (list: "empty" | "wrong", line: string, blocks: boolean) => {
    report[list].push(line);
    if (blocks) report.blocking.push(line);
  };
  const wrong = (name: string, why: string) => block("wrong", `${name} ${why}`, true);

  for (const [at, line] of lines.entries()) {
    const name = /^(\w+)=/.exec(line)?.[1];
    if (!name || env[name]) continue;
    const hint = whereToGet[name] ?? (comment(lines, at).map((each) => each.replace(/^#\s*/, "")).join(" ") || "see deploy/settings.example.env.");
    block("empty", `${name}: ${hint}`, needed.includes(name));
  }

  // Without a space in front, this PC takes a # as the start of a comment and Docker doesn't.
  for (const [, name] of text.matchAll(/^(\w+)=(?![ \t]*['"#])[^\r\n]*[^ \t\r\n]#/gm)) wrong(name!, "has a # stuck to its value. Put the whole value between 'single quotes'.");
  for (const [name, value] of Object.entries(env)) {
    if (/[\r\n]/.test(value) || (value.includes("'") && needsQuotes(value))) wrong(name, "can't be written for the server: it holds a line break, or a ' together with a #.");
    // Docker fills in ${…} in this file, so a $ in a value would be taken for the start of one.
    if (name !== "DATABASE_URL" && value.includes("$")) wrong(name, "has a $ in it, which Docker would read as something else.");
  }
  const set = (name: string, fits: (value: string) => boolean, why: string) => {
    if (env[name] && !fits(env[name])) wrong(name, why);
  };
  const address = (protocols: string[]) => (value: string) => URL.canParse(value) && protocols.includes(new URL(value).protocol);
  set("SERVER", (v) => /^root@[A-Za-z0-9[][A-Za-z0-9.:\]-]*$/.test(v) || (ownSshConfig && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(v)), "must be root@ and the server's address, such as root@203.0.113.7.");
  set("SITE_ADDRESS", (v) => siteHost(v) !== undefined, "must be https:// and your domain in small letters, without a port or a slash at the end.");
  set("TIME_ZONE", isTimeZone, "isn't a time zone. Write one such as Asia/Jakarta.");
  set("POSTGRES_PASSWORD", (v) => /^[A-Za-z0-9._~-]+$/.test(v), "may only hold letters, numbers and . _ ~ -, because it is part of an address.");
  set("AUTH_SECRET", (v) => v.length >= 32, "must be 32 characters or more.");
  set("WEB_ADDRESS", (v) => /^127\.0\.0\.1:\d+$/.test(v), "must start with 127.0.0.1:, so only the server itself reaches it.");
  set("SIGN_IN_ISSUER", address(["https:"]), "must be an address that starts with https://.");
  set("ALIVE_URL", address(["https:", "http:"]), "must be an address that starts with https://.");
  set("BACKUP_ALIVE_URL", address(["https:", "http:"]), "must be an address that starts with https://.");
  set("BACKUP_ALIVE_URL", (v) => v !== env.ALIVE_URL, "is the same as ALIVE_URL. Make a second check, or a missing backup is never noticed.");
  set("BACKUP_S3_ENDPOINT", (v) => address(["https:"])(v) && new URL(v).pathname === "/", "must be only https:// and the storage's name, without a bucket behind it.");
  set("ADMIN_EMAILS", (v) => v.split(",").every((each) => /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(each.trim())), "must be email addresses with commas between.");
  set("OPEN_TO_SEARCH", (v) => v === "yes" || v === "no", "must be yes or no.");
  set("CONTACT_EMAIL", (v) => /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(v), "must be one email address.");
  if (env.OPEN_TO_SEARCH === "yes" && !env.CONTACT_EMAIL) wrong("CONTACT_EMAIL", "is empty. Fill it in before the site is open to everyone: /privacy shows it as who to ask.");
  if (!!env.GOOGLE_CLIENT_ID !== !!env.GOOGLE_CLIENT_SECRET) wrong("GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET", "belong together: fill in both, or neither.");

  checkCertificates(files, siteHost(env.SITE_ADDRESS), now, block, report);
  return report;
}

function checkCertificates({ certificate, key }: Certificates, host: string | undefined, now: Date, block: (list: "empty" | "wrong", line: string, blocks: boolean) => void, report: Report) {
  const from = "from Cloudflare: SSL/TLS, Origin Server, Create Certificate (step 4).";
  if (!certificate) block("empty", `deploy/certificates/site.pem: the first box ${from}`, true);
  if (!key) block("empty", `deploy/certificates/site.key: the second box ${from} It is shown once.`, true);
  let parsed: X509Certificate | undefined;
  if (certificate) {
    try {
      parsed = new X509Certificate(certificate);
    } catch {
      block("wrong", "deploy/certificates/site.pem isn't a certificate. Copy the whole box, with its first and last line.", true);
    }
  }
  if (parsed) {
    const ends = new Date(parsed.validTo);
    if (ends <= now) block("wrong", "deploy/certificates/site.pem has run out. Make a new one at Cloudflare.", true);
    else if (ends.getTime() - now.getTime() < 30 * 24 * 60 * 60 * 1000) report.warnings.push("deploy/certificates/site.pem runs out within 30 days.");
    if (host && !parsed.checkHost(host)) block("wrong", `deploy/certificates/site.pem isn't for ${host}.`, true);
  }
  if (key) {
    try {
      const secret = createPrivateKey(key);
      if (parsed && !parsed.checkPrivateKey(secret)) block("wrong", "deploy/certificates/site.key doesn't belong to site.pem. Both have to come from the same certificate.", true);
    } catch {
      block("wrong", "deploy/certificates/site.key isn't a key. Copy the whole box, with its first and last line.", true);
    }
  }
}

function isTimeZone(zone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return /^[A-Z][A-Za-z_+-]*(\/[A-Za-z0-9_+-]+)*$/.test(zone);
  } catch {
    return false;
  }
}

/**
 * What goes to the server, out of the files of deploy/ that are in the commit. Never a settings file, a backup
 * or what the server remembers: those would overwrite the server's own.
 */
export function serverFiles(committed: string[]) {
  const onlyForPc = /^(Dockerfile$|compose\.dev\.yml$|compose\.practice\.yml$|practice(\/|$)|state(\/|$)|backups(\/|$)|certificates(\/|$))/;
  return committed.filter((file) => file && !onlyForPc.test(file) && (!file.endsWith(".env") || file === "settings.example.env"));
}

const needsQuotes = (value: string) => value !== value.trim() || /^["'#]|[ \t]#/.test(value);

/**
 * online.env as the server gets it. This PC, Docker and the scripts on the server don't read blanks, quotes and
 * comments the same way, so each value is written out plainly. DATABASE_URL stays as written: Docker fills in its ${…}.
 */
export function serverEnv(text: string) {
  const asWritten = text.match(/^DATABASE_URL=.*$/gm)?.at(-1)?.trimEnd();
  const lines = Object.entries(parseEnv(text) as Record<string, string>).map(([name, value]) => {
    if (name === "DATABASE_URL" && asWritten) return asWritten;
    return needsQuotes(value) ? `${name}='${value}'` : `${name}=${value}`;
  });
  return `${lines.join("\n")}\n`;
}

/**
 * Renames what arrived in `incoming` into the folder above it, file by file: bash reads a script while it runs.
 * certificates/ is made also when none were sent, as before the owner has them.
 */
export const placeFiles = (incoming: string) =>
  `cd ${quote(incoming)} && find . -type f -print0 | while IFS= read -r -d '' file; do mkdir -p "../$(dirname "$file")" && mv -f "$file" "../$file" || exit 1; done && cd .. && rm -rf ${quote(incoming)} && mkdir -p certificates && chmod 700 . certificates`;

/** What keeps `bun run server <command>` from starting. The setup sends settings and certificates, so nothing in them may be wrong. */
export const stopsServer = (command: string, wrong: string[]) => (command === "setup" ? wrong : wrong.filter((line) => /^(SERVER|TIME_ZONE) /.test(line)));

/** A version that has its tag already goes to a server as it was tagged, without new notes. */
export const releasedAgain = (wanted: string, tags: string[], online: boolean) => online && tags.includes(`v${wanted}`);

/** Why the server can't be used, from what the first look at it said. Nothing when all is well. */
export function reachProblem(ok: boolean, out: string, server: string, setUp: boolean) {
  const rootWithKey = "The server has to let root sign in with your SSH key. Some companies only let a user such as \"ubuntu\" in: order one that lets root in (docs/going-online.md, step 3).";
  if (/log ?in as the (user )?\S+ .*rather than/i.test(out)) return `${server} lets you in only to say that root may not sign in. ${rootWithKey}`;
  if (!ok) return `Couldn't sign in to ${server} with your SSH key. Try: ssh ${server}. ${rootWithKey}`;
  const [first = "", ...rest] = out.trim().split("\n");
  const [processor, system, release] = first.split(" ");
  if (processor !== "x86_64") return `The server has an ${processor} processor. The site is made for Intel and AMD (x86_64).`;
  if (system !== "ubuntu" || release !== "24.04") return `The server runs ${system} ${release}. This is made for Ubuntu 24.04.`;
  if (setUp && !(rest.includes("docker") && rest.includes("setup"))) return "The server isn't set up yet. Run first: bun run server setup.";
}

/** One word for a shell: nothing in it means anything there. */
export const quote = (word: string) => `'${word.replaceAll("'", "'\\''")}'`;

export type Answer = { status: number; body: string; location?: string } | { error: string };

/** What a look at SITE_ADDRESS/api/health says about a release. Nothing when all is well. */
export function diagnose(answer: Answer, version?: string): string | undefined {
  if ("error" in answer) {
    const { error } = answer;
    if (/ENOTFOUND|EAI_AGAIN|getaddrinfo|resolve/i.test(error)) return "The name isn't known yet. Check the A record at Cloudflare. A new one can take a few minutes.";
    if (/certificate|SSL|TLS|schannel|SEC_E_/i.test(error)) return "This PC doesn't trust the certificate it got. Is the record at Cloudflare \"Proxied\"? If it isn't, visits go straight to the server, which refuses them.";
    return `Nothing answered (${error}). Check that the A record at Cloudflare holds the server's address.`;
  }
  const { status, body, location = "" } = answer;
  if (status === 200) {
    let found: unknown;
    try {
      found = JSON.parse(body).version;
    } catch {
      return "Something else answers at this address: it isn't the site's health report. Check the A record at Cloudflare.";
    }
    if (version && found !== version) return `The public address answers as version ${String(found)}, not ${version}. Does the A record at Cloudflare point to this server?`;
    return;
  }
  if (status === 400 && /SSL certificate/i.test(body)) return "Cloudflare doesn't show its certificate. At Cloudflare: SSL/TLS, Origin Server, Authenticated Origin Pulls, Global: on.";
  if ([301, 302, 307, 308].includes(status) && location.startsWith("https://")) return "Cloudflare reaches the server without HTTPS. At Cloudflare: SSL/TLS, Overview: \"Full (strict)\".";
  if (status === 403) return "Cloudflare stopped this check. At Cloudflare: turn \"Bot Fight Mode\" off.";
  if (status === 520) return "The server closed the visit without an answer. Is the name at Cloudflare the same as in SITE_ADDRESS?";
  if ([521, 522, 523].includes(status)) return "Cloudflare can't reach the server. Check the address in the A record, and that the hosting company's own firewall lets ports 80 and 443 in.";
  if ([525, 526].includes(status)) return "Cloudflare doesn't accept the server's certificate. Is it the one from SSL/TLS, Origin Server, for this name, with the mode \"Full (strict)\"?";
  if (status === 503) return "The site answers, but says its database or image storage doesn't work. Look with: bun run server logs app";
  return `The public address answered ${status}.`;
}
