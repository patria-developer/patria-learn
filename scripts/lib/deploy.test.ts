/** The scripts in deploy/, run for real by bash, with a pretend Docker and a pretend service in place of the world. */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { describe, expect, test } from "vitest";
import { placeFiles, quote, serverEnv } from "./online";
import { root } from "./stack";

const inLinux = process.platform === "win32" ? ["wsl", "-e"] : [];
/** The repo as bash sees it. */
const repo = process.platform === "win32" ? root.replaceAll("\\", "/").replace(/^([A-Za-z]):/, (_, drive: string) => `/mnt/${drive.toLowerCase()}`) : root;

/** Runs bash in a folder of its own, which is removed afterwards. */
function bash(script: string) {
  const [program = "", ...args] = [...inLinux, "bash", "-s"];
  const input = `set -u\nrepo=${quote(repo)}\nwork=$(mktemp -d) && cd "$work" || exit 9\ntrap 'kill $(jobs -p) 2>/dev/null; rm -rf "$work"' EXIT\n${script}\n`;
  const { stdout, stderr, status, error } = spawnSync(program, args, { input, encoding: "utf8", timeout: 60_000 });
  if (error || status === 9) throw error ?? new Error(stderr);
  return { status, out: `${stdout}${stderr}` };
}
const slow = { timeout: 90_000 };

/** A site whose health is in the file `health`, and an alert service that writes down every call. Sets $url. */
const world = `
cat >world.py <<'PY'
import http.server
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        code, body = 200, "OK"
        if self.path == "/api/health":
            images = open("health").read().strip() == "up"
            code, body = (200 if images else 503), '{"ok":%s,"database":true,"images":%s}' % (("true", "true") if images else ("false", "false"))
        else:
            open("calls", "a").write(self.path + "\\n")
        self.send_response(code); self.end_headers(); self.wfile.write(body.encode())
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
open("port", "w").write(str(server.server_port))
server.serve_forever()
PY
echo up >health; : >calls
python3 world.py >/dev/null 2>&1 &
for _ in $(seq 100); do [ -s port ] && break; sleep 0.1; done
url=http://127.0.0.1:$(cat port)
mkdir timers && cp "$repo/deploy/timers/alive.sh" timers/
printf 'SITE_ADDRESS=%s\\nALIVE_URL=%s/site\\nBACKUP_ALIVE_URL=%s/backup\\n' "$url" "$url" "$url" >server.env
`;

describe("alive.sh", () => {
  test("the setup's first sign is the site's alone: the backup's check turns green only after a backup", slow, () => {
    const { out } = bash(`${world}\nbash timers/alive.sh --first\necho "calls: $(tr '\\n' ' ' <calls)"`);
    expect(out).toContain("calls: /site \n");
  });
  test("a site that answers 503 is quoted, not called unreachable", slow, () => {
    const { out, status } = bash(`${world}\necho down >health; bash timers/alive.sh`);
    expect(out).toContain("says something doesn't work");
    expect(out).toContain('"images":false');
    expect(status).toBe(1);
  });
});

test("setup-server.sh stops when a file can't be written, also inside an if", slow, () => {
  const { out } = bash(`
eval "$(sed -n '/^stop() /p; /^write() {/,/^}/p' "$repo/deploy/server/setup-server.sh")"
echo old >daemon.json
mkdir bin; printf '#!/bin/sh\\nexit 1\\n' >bin/cat; chmod +x bin/cat
( PATH=$work/bin:$PATH; if write daemon.json <<<new; then echo "said changed"; fi; echo "went on" )
echo "file: $(/bin/cat daemon.json)"`);
  expect(out).toContain("couldn't be written");
  expect(out).not.toMatch(/said changed|went on/);
  expect(out).toContain("file: old");
});

test("every script on the server reads server.env as this PC read online.env", slow, () => {
  const written = [
    "BLANK=https://x.example/ping   ",
    "BLANK_QUOTED='two words'  ",
    'DOUBLE="quoted"',
    "COMMENT=value # a note",
    "ONLY_COMMENT=   # nothing yet",
    "HASH='x #y'",
    "PLAIN=a@b.example, c@d.example",
    "WINDOWS=end\r",
    "POSTGRES_PASSWORD=abc",
    "DATABASE_URL=postgres://patria:${POSTGRES_PASSWORD}@db:5432/patria",
  ].join("\n");
  const sent = serverEnv(written);
  expect(sent).toContain("DATABASE_URL=postgres://patria:${POSTGRES_PASSWORD}@db:5432/patria\n");
  expect(parseEnv(sent)).toEqual(parseEnv(written));
  const names = Object.keys(parseEnv(written)).filter((name) => name !== "DATABASE_URL");
  const scripts = ["server/release.sh", "timers/alive.sh", "server/setup-server.sh", "backup/backup-lib.sh"];
  const { out } = bash(`
printf %s ${quote(sent)} >server.env
settings=server.env
for script in ${scripts.join(" ")}; do
  eval "$(sed -n '/^setting() {/,/^}/p' "$repo/deploy/$script")"
  for name in ${names.join(" ")}; do printf '%s %s=[%s]\\n' "$script" "$name" "$(setting "$name")"; done
done`);
  const env = parseEnv(written) as Record<string, string>;
  expect(out.trim().split("\n")).toEqual(scripts.flatMap((script) => names.map((name) => `${script} ${name}=[${env[name]}]`)));
});

test("the files arrive also before there are certificates", slow, () => {
  const { out, status } = bash(`
mkdir -p site/incoming/certificates && mkdir site/incoming/server && echo new >site/incoming/server/release.sh
command=${quote(placeFiles("/PLACE"))}
bash -c "\${command//\\/PLACE/$work/site/incoming}"
echo "status $?"; ls -d site/server/release.sh site/certificates; ls -d site/incoming 2>/dev/null`);
  expect(out).toContain("status 0");
  expect(out).toContain("site/certificates");
  expect(out).not.toContain("site/incoming");
  expect(status).not.toBe(9);
});

/** A server's folder with release.sh, a certificate for learn.test and a Docker that does nothing but write down what it was asked. */
const server = `
cp "$repo"/deploy/{compose.yml,nginx.conf} . && cp -r "$repo/deploy/server" .
mkdir certificates bin
printf '#!/bin/sh\\necho "$*" >>%s/docker.log\\n' "$work" >bin/docker; chmod +x bin/docker
PATH=$work/bin:$PATH
site() { openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 30 -subj /CN=test -addext "subjectAltName=DNS:$2" -keyout "$1.key" -out "$1.pem" 2>/dev/null; }
site good learn.test; site other other.test
use() { cp "$1.pem" certificates/site.pem; cp "$2.key" certificates/site.key; }
use good good
echo SITE_ADDRESS=https://learn.test >server.env
export PATRIA_PROJECT=try
`;

describe("release.sh on a server", () => {
  test("takes no lock of its own when restore.sh says it holds it", slow, () => {
    const { out } = bash(`${server}
mkdir -p state/try; exec 9>state/try/lock; flock 9
bash server/release.sh 0.1.0 2>&1 | tail -n 1
LOCK_HELD=yes bash server/release.sh 0.1.0 2>&1 | tail -n 1`);
    expect(out).toContain("Another release or a backup is running");
    expect(out).toContain("Version 0.1.0 is online.");
  });
  test("a certificate for another name, with another key or that is none stops it before the backup", slow, () => {
    const { out } = bash(`${server}
try() { echo "== $1"; bash server/release.sh 0.1.0 2>&1; use good good; }
use other other; try name
use good other; try key
echo junk >certificates/site.pem; try junk`);
    const [, name, key, junk] = out.split("== ");
    expect(name).toContain("isn't for learn.test");
    expect(key).toContain("doesn't belong to");
    expect(junk).toContain("isn't a certificate");
    expect(out).not.toContain("2. Back up");
  });
  test("old images go and the one before stays, also after going back", slow, () => {
    const { out } = bash(`${server}
r() { bash server/release.sh "$1" >>release.log 2>&1 || echo "failed: $1"; }
removed() { echo "$1: $(grep '^rmi ' docker.log | cut -d' ' -f2 | tr '\\n' ' ')"; : >docker.log; }
r 0.1.0; r 0.2.0; removed two
r 0.3.0; removed three
r back; removed back
r 0.4.0; removed four
echo "online $(cat state/try/current), before $(cat state/try/previous)"`);
    expect(out).toContain("two: \n");
    expect(out).toContain("three: patria-learn:0.1.0 \n");
    expect(out).toContain("back: \n");
    // 0.3.0 was taken back, so it isn't the version before 0.4.0. 0.2.0 is.
    expect(out).toContain("four: patria-learn:0.3.0 \n");
    expect(out).toContain("online 0.4.0, before 0.2.0");
  });
});

test("nightly.sh deletes old release dumps, also before there is a storage for backups", slow, () => {
  const { out } = bash(`
cp -r "$repo/deploy/backup" .
mkdir -p state/patria-learn/versions backups/patria-learn
printf 0.1.0 >state/patria-learn/current; printf abc >state/patria-learn/versions/0.1.0; : >server.env
: >backups/patria-learn/20200101-000000-before-0.1.0.dump; : >backups/patria-learn/$(date -u +%Y%m%d)-000000-before-0.2.0.dump
bash backup/nightly.sh >/dev/null 2>&1
ls backups/patria-learn`);
  expect(out).not.toContain("20200101");
  expect(out).toContain("before-0.2.0");
});

const file = (path: string) => readFileSync(join(root, "deploy", path), "utf8");

test("the site's containers get no keys of the storage for backups", () => {
  const app = /^x-app: &app\n((?: .*\n)+)/m.exec(file("compose.yml"))?.[1] ?? "";
  expect(app).toMatch(/environment:\n {4}BACKUP_S3_ACCESS_KEY_ID: ""\n {4}BACKUP_S3_SECRET_ACCESS_KEY: ""\n/);
});

test("asked by another name or by its bare address, port 443 shows no certificate", () => {
  const fallback = /server \{\n {2}listen 443 ssl default_server;[^}]*\}/.exec(file("server/nginx.server.conf"))?.[0] ?? "";
  expect(fallback).toContain("ssl_reject_handshake on;");
});
