import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { beforeAll, describe, expect, test } from "vitest";
import { checkOnline, diagnose, makeOnline, quote, reachProblem, releasedAgain, serverFiles, siteHost, stopsServer, type Certificates } from "./online";
import { root } from "./stack";

const example = readFileSync(join(root, "deploy/settings.example.env"), "utf8");
const inLinux = process.platform === "win32" ? ["wsl", "-e"] : [];
function inShell(script: string) {
  const [program = "", ...args] = [...inLinux, "sh"];
  const { status, stdout, stderr } = spawnSync(program, args, { input: script, encoding: "utf8" });
  if (status !== 0) throw new Error(stderr);
  return stdout;
}

/** A certificate and its key for a name, made for this test run only. */
function certificate(name: string): Required<Certificates> {
  const text = inShell(`dir=$(mktemp -d) && openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 100 -subj /CN=test -addext subjectAltName=DNS:${name} -keyout "$dir/key" -out "$dir/pem" 2>/dev/null && cat "$dir/pem" "$dir/key" && rm -rf "$dir"`);
  const [pem, key] = text.split(/(?=-----BEGIN PRIVATE KEY)/) as [string, string];
  return { certificate: pem, key };
}
let good: Required<Certificates>;
let other: Required<Certificates>;
beforeAll(() => {
  good = certificate("learn.example.org");
  other = certificate("other.example.org");
}, 30_000);

const set = (text: string, values: Record<string, string>) =>
  Object.entries(values).reduce((all, [name, value]) => all.replace(new RegExp(`^${name}=.*$`, "m"), () => `${name}=${value}`), text);
const full = () =>
  set(makeOnline(example, undefined), {
    SERVER: "root@203.0.113.7",
    SITE_ADDRESS: "https://learn.example.org",
    GOOGLE_CLIENT_ID: "id-SECRET-1",
    GOOGLE_CLIENT_SECRET: "SECRET-2",
    ADMIN_EMAILS: "admin@example.org",
    CONTACT_EMAIL: "hello@example.org",
    ALIVE_URL: "https://ping.example.com/SECRET-3",
    BACKUP_ALIVE_URL: "https://ping.example.com/SECRET-4",
    BACKUP_S3_ENDPOINT: "https://account.r2.example.com",
    BACKUP_S3_ACCESS_KEY_ID: "SECRET-5",
    BACKUP_S3_SECRET_ACCESS_KEY: "SECRET-6",
  });

describe("online.env", () => {
  test("a new one has its own random passwords and no address yet", () => {
    const env = parseEnv(makeOnline(example, undefined));
    const made = [env.POSTGRES_PASSWORD, env.S3_SECRET_ACCESS_KEY, env.AUTH_SECRET];
    for (const value of made) expect(value).toMatch(/^[0-9a-f]{48}$/);
    expect(new Set(made).size).toBe(3);
    expect(env.SITE_ADDRESS).toBe("");
    expect(env.WEB_ADDRESS).toBe("127.0.0.1:4200");
  });
  test("making it again changes nothing", () => {
    const text = full();
    expect(makeOnline(example, text)).toBe(text);
  });
  test("a new setting is added with its comment, and an empty password is filled; the rest stays", () => {
    const old = "POSTGRES_PASSWORD=mine\r\nAUTH_SECRET=\r\n";
    const text = makeOnline(example, old);
    const env = parseEnv(text);
    expect(env.POSTGRES_PASSWORD).toBe("mine");
    expect(env.AUTH_SECRET).toMatch(/^[0-9a-f]{48}$/);
    expect(env.SITE_ADDRESS).toBe("");
    expect(text).toContain("# The server, as SSH reaches it: root@ and its address.\nSERVER=");
    expect(makeOnline(example, text)).toBe(text);
  });
});

describe("what can be checked without sending anything", () => {
  test("a new file says what is empty and where to get it, and can't go online", () => {
    const { empty, blocking } = checkOnline(makeOnline(example, undefined), example, {});
    for (const name of ["SERVER", "SITE_ADDRESS", "GOOGLE_CLIENT_ID", "ALIVE_URL", "BACKUP_S3_ENDPOINT", "site.pem", "site.key"]) expect(empty.join("\n")).toContain(name);
    expect(blocking.join("\n")).toContain("SERVER");
    expect(blocking.join("\n")).not.toContain("GOOGLE");
  });
  test("a filled one with its certificate is ready", () => {
    expect(checkOnline(full(), example, good)).toEqual({ empty: [], wrong: [], warnings: [], blocking: [] });
  });
  test("without the values that may follow, it can go online", () => {
    const text = set(full(), { GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", ALIVE_URL: "" });
    expect(checkOnline(text, example, good).blocking).toEqual([]);
  });
  test.each([
    ["SITE_ADDRESS", "http://learn.example.org"],
    ["SITE_ADDRESS", "https://learn.example.org/"],
    ["SITE_ADDRESS", "https://learn.example.org:8443"],
    ["SITE_ADDRESS", "https://203.0.113.7"],
    ["SITE_ADDRESS", "https://localhost"],
    ["SERVER", "admin@203.0.113.7"],
    ["SERVER", "root@host; rm -rf /"],
    ["SERVER", "-oProxyCommand=x"],
    ["TIME_ZONE", "Jakarta"],
    ["TIME_ZONE", "../../etc/passwd"],
    ["POSTGRES_PASSWORD", "a@b/c"],
    ["AUTH_SECRET", "short"],
    ["WEB_ADDRESS", "0.0.0.0:80"],
    ["GOOGLE_CLIENT_SECRET", ""],
    ["BACKUP_ALIVE_URL", "https://ping.example.com/SECRET-3"],
    ["BACKUP_S3_ENDPOINT", "https://account.r2.example.com/patria-backup"],
    ["ADMIN_EMAILS", "admin"],
    ["CONTACT_EMAIL", "costs $5"],
  ])("%s=%s is wrong, and blocks", (name, value) => {
    const { wrong, blocking } = checkOnline(set(full(), { [name]: value }), example, good);
    expect(wrong.join("\n")).toContain(name);
    expect(blocking.length).toBeGreaterThan(0);
  });
  test("a Host name is a SERVER only with an SSH config of its own", () => {
    const text = set(full(), { SERVER: "rehearsal" });
    expect(checkOnline(text, example, good, { ownSshConfig: false }).blocking.join()).toContain("SERVER");
    expect(checkOnline(text, example, good, { ownSshConfig: true }).blocking).toEqual([]);
    expect(checkOnline(set(full(), { SERVER: "-oProxyCommand=x" }), example, good, { ownSshConfig: true }).blocking.join()).toContain("SERVER");
  });
  test.each<[string, () => Certificates, string]>([
    ["for another name", () => other, "isn't for learn.example.org"],
    ["with another certificate's key", () => ({ certificate: good.certificate, key: other.key }), "doesn't belong to"],
    ["cut off", () => ({ certificate: good.certificate.slice(0, 200), key: good.key.slice(0, 80) }), "isn't a certificate"],
  ])("a certificate %s is refused", (_, files, why) => {
    expect(checkOnline(full(), example, files()).blocking.join("\n")).toContain(why);
  });
  test("a certificate that ran out is refused, and one that soon does is named", () => {
    const after = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    expect(checkOnline(full(), example, good, { now: after(101) }).blocking.join()).toContain("has run out");
    expect(checkOnline(full(), example, good, { now: after(80) }).warnings.join()).toContain("within 30 days");
  });
  test("never says a value that could be a secret", () => {
    const text = set(full(), { POSTGRES_PASSWORD: "hush$7", AUTH_SECRET: "hush-8", ALIVE_URL: "hush-9", SERVER: "hush-10" });
    expect(JSON.stringify(checkOnline(text, example, { certificate: "hush-11", key: "hush-12" }))).not.toContain("hush");
  });
});

test("a released version goes to the server again, also after going back to an older one", () => {
  const tags = ["v0.3.0", "v0.2.0"];
  expect(releasedAgain("0.2.0", tags, true)).toBe(true);
  expect(releasedAgain("0.3.0", tags, true)).toBe(true);
  expect(releasedAgain("0.4.0", tags, true)).toBe(false);
  expect(releasedAgain("0.2.0", tags, false)).toBe(false);
});

test("the setup stops on anything wrong, the other commands only when the server can't be reached as written", () => {
  const wrong = ["TIME_ZONE isn't a time zone.", "deploy/certificates/site.pem isn't for learn.example.org."];
  expect(stopsServer("setup", wrong)).toEqual(wrong);
  expect(stopsServer("status", wrong)).toEqual([wrong[0]]);
});

describe("the first look at a server", () => {
  const ready = "x86_64 ubuntu 24.04\ndocker\nsetup\n";
  test("a ready one is fine", () => expect(reachProblem(true, ready, "root@host", true)).toBeUndefined());
  test("one that only lets another user in says what to order", () => {
    const said = 'Please login as the user "ubuntu" rather than the user "root".\n';
    for (const ok of [true, false]) expect(reachProblem(ok, said, "root@host", false)).toContain("root may not sign in");
    expect(reachProblem(false, "", "root@host", false)).toContain('a user such as "ubuntu"');
  });
  test.each([
    ["aarch64 ubuntu 24.04", "aarch64"],
    ["x86_64 debian 12", "debian 12"],
    ["x86_64 ubuntu 24.04", "server setup"],
  ])("%s is refused", (out, why) => expect(reachProblem(true, out, "root@host", true)).toContain(why));
});

test("opening to search needs an address to write to", () => {
  const open = set(full(), { OPEN_TO_SEARCH: "yes" });
  expect(checkOnline(open, example, good).blocking).toEqual([]);
  expect(checkOnline(set(open, { CONTACT_EMAIL: "" }), example, good).blocking.join()).toContain("CONTACT_EMAIL");
  expect(checkOnline(set(full(), { CONTACT_EMAIL: "nobody" }), example, good).blocking.join()).toContain("CONTACT_EMAIL");
});

test("a # stuck to a value is refused: this PC would cut it off there", () => {
  expect(checkOnline(set(full(), { BACKUP_S3_SECRET_ACCESS_KEY: "ab#cd" }), example, good).blocking.join()).toContain("BACKUP_S3_SECRET_ACCESS_KEY has a #");
  expect(checkOnline(set(full(), { BACKUP_S3_SECRET_ACCESS_KEY: "'ab#cd'" }), example, good).blocking).toEqual([]);
});

describe("what goes to the server", () => {
  test("the server's files, and never a settings file, a backup, the state or what is only for a PC", () => {
    const onThisPc = readdirSync(join(root, "deploy"), { recursive: true }).map((file) => String(file).replaceAll("\\", "/"));
    const sent = serverFiles([...onThisPc, "server.env", "online.env", "dev.env", "backups/x/1.dump", "state/x/current", "certificates/site.key"]);
    for (const file of ["server/release.sh", "compose.yml", "server/compose.server.yml", "nginx.conf", "server/nginx.server.conf", "server/cloudflare-origin-pull.pem", "server/setup-server.sh", "backup/nightly.sh", "backup/compose.backup.yml", "timers/alive.sh", "settings.example.env", "timers/patria-alive.timer"]) expect(sent).toContain(file);
    expect(sent.filter((file) => /\.env$|^backups|^state|^certificates|practice|Dockerfile|README/.test(file))).toEqual(["settings.example.env"]);
  });
  test("a quoted word reaches a shell as it was, and runs nothing", () => {
    const words = ["plain", "two words", "it's", `"double"`, "$(echo no)", "`no`", "; rm -rf /", "a\nb", "*", "", "-n", "\\", "é 中"];
    const out = inShell(`for word in ${words.map(quote).join(" ")}; do printf '[%s]' "$word"; done`);
    expect(out).toBe(words.map((word) => `[${word}]`).join(""));
  }, 30_000);
  test("the name in an address", () => {
    expect(siteHost("https://learn.example.org")).toBe("learn.example.org");
    expect(siteHost("https://user@learn.example.org")).toBeUndefined();
  });
});

describe("a look at the public site", () => {
  const health = (version: string) => ({ status: 200, body: JSON.stringify({ ok: true, version }) });
  test("the new version is all right", () => expect(diagnose(health("0.2.0"), "0.2.0")).toBeUndefined());
  test.each([
    [health("0.1.0"), "as version 0.1.0"],
    [{ status: 200, body: "<html>" }, "Something else"],
    [{ error: "ENOTFOUND: getaddrinfo" }, "A record"],
    [{ error: "UNABLE_TO_VERIFY_LEAF_SIGNATURE: unable to verify the first certificate" }, "Proxied"],
    [{ error: "TimeoutError: timed out" }, "Nothing answered"],
    [{ status: 400, body: "No required SSL certificate was sent" }, "Authenticated Origin Pulls"],
    [{ status: 301, body: "", location: "https://learn.example.org/api/health" }, "Full (strict)"],
    [{ status: 403, body: "" }, "Bot Fight Mode"],
    [{ status: 520, body: "" }, "SITE_ADDRESS"],
    [{ status: 521, body: "" }, "can't reach"],
    [{ status: 526, body: "" }, "certificate"],
    [{ status: 503, body: "" }, "database"],
  ])("%o names the likely reason", (answer, reason) => expect(diagnose(answer, "0.2.0")).toContain(reason));
});
