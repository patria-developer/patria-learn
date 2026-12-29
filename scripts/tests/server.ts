/**
 * `bun run test:server`: the whole way to a server, rehearsed on this PC on a virtual machine with Ubuntu's own
 * server image. The real setup, release, nightly and restore scripts run, over SSH, from a copy of this repo.
 * Around the server: a storage outside it, a pretend alert service and a pretend Cloudflare with test certificates.
 * All of it has throwaway names and is removed afterwards, also after a failure or Ctrl+C.
 *
 *   bun run test:server               the whole rehearsal, on Ubuntu 26.04
 *   bun run test:server --ubuntu 24.04   the same on the older one. Both can run at the same time
 *   bun run test:server --keep        leave everything running, to look around
 *   bun run test:server --plant all   plant one mistake per step: every step has to fail
 *
 * Needs Docker with /dev/kvm (on Windows: WSL with nested virtualization). The first run downloads Ubuntu's image,
 * 600 to 850 MB. Backup and restore cases that need no server are in `bun run test:backup`.
 */
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { docker, guest, inside, load, logFile, run, site, until, type Options } from "./server-rig/rig";
import * as rig from "./server-rig/rig";
import { root } from "../lib/stack";

const args = process.argv.slice(2);
const keep = args.includes("--keep");
const ubuntu = args.includes("--ubuntu") ? (args[args.indexOf("--ubuntu") + 1] ?? "") : "26.04";
if (!rig.ubuntus[ubuntu]) throw new Error(`There is no rehearsal on Ubuntu "${ubuntu}". There are: ${Object.keys(rig.ubuntus).join(", ")}`);
/** The three versions it makes. Their images are on this PC, so each Ubuntu has numbers of its own. */
const [v1, v2, v3] = [1, 2, 3].map((each) => `${70 + Object.keys(rig.ubuntus).indexOf(ubuntu)}.${each}.0`) as [string, string, string];

/** One mistake per step, made in the copy. Each has to turn its step red, or the step proves nothing. */
const plants: Record<string, [file: string, from: string, to: string]> = {
  setup: ["deploy/server/setup-server.sh", "PasswordAuthentication no\n", "PasswordAuthentication yes\n"],
  lockout: ["deploy/server/setup-server.sh", "elif by_password; then", "elif false; then"],
  ports: ["deploy/server/setup-server.sh", "  ufw --force enable >/dev/null\n", "  true\n"],
  release: ["deploy/server/release.sh", 'if [[ $current != "$wanted" ]]; then save previous "$current"; fi', "true"],
  visit: ["deploy/server/nginx.server.conf", "ssl_verify_client on;", "ssl_verify_client optional;"],
  alive: ["deploy/timers/alive.sh", "((used < 90))", "((used < 101))"],
  restart: ["deploy/server/setup-server.sh", "systemctl enable --now --quiet patria-alive.timer patria-nightly.timer", "systemctl start patria-alive.timer patria-nightly.timer"],
  restore: ["deploy/backup/restore.sh", 'have[key] != "pictures" && "deleted/"', '0 && "deleted/"'],
  logs: ["deploy/nginx.conf", "$status $body_bytes_sent $request_time", "$status $body_bytes_sent $request_time $http_x_forwarded_for"],
};
const planted = args.includes("--plant") ? (args[args.indexOf("--plant") + 1] ?? "") : "";
const mistakes = planted === "all" ? Object.keys(plants) : planted ? planted.split(",") : [];
for (const name of mistakes) if (!plants[name]) throw new Error(`There is no mistake "${name}". There are: ${Object.keys(plants).join(", ")}`);

const started = Date.now();
const clock = (since: number) => `${Math.floor((Date.now() - since) / 60_000)}:${String(Math.floor((Date.now() - since) / 1000) % 60).padStart(2, "0")}`;
const failed = new Map<string, number>();
let current = "";

function say(line: string) {
  console.log(line);
  appendFileSync(logFile, `\n${line}\n`);
}
function expect(what: string, ok: boolean, detail = "") {
  // What fails because everything is being removed says nothing about the server.
  if (stopping) return;
  say(`  ${ok ? "✓" : "✗"} ${what}${ok ? "" : `\n      ${detail.trim().slice(-1_500).replaceAll("\n", "\n      ")}`}`);
  if (!ok) failed.set(current, (failed.get(current) ?? 0) + 1);
}
async function step(name: string, title: string, work: () => Promise<void>) {
  current = name;
  const since = Date.now();
  say(`\n${title}`);
  // Outside the try: without room, the whole rehearsal ends and removes what it made.
  await rig.roomOnDisk();
  try {
    await work();
  } catch (error) {
    expect("the step runs to its end", false, error instanceof Error ? error.message : String(error));
  }
  say(`  (${clock(since)}, ${clock(started)} in all)`);
}

let folder = "";
/** A command of the repo, run from the owner's copy. */
const pc = (command: string[], options: Options = {}) => run(command, { cwd: folder, env: rig.owner(), mayFail: true, ...options });
/** From the world outside the server. */
const curl = (rest: string) => inside("world", `curl -sS --max-time 20 --cacert /files/public-ca.pem ${rest}`, { mayFail: true });
const health = async () => (await curl(`https://${site}/api/health`)).out.trim();
const version = async () => /"version":"([^"]+)"/.exec(await health())?.[1] ?? `nothing: ${await health()}`;
const pings = async (name: string) => (await docker(["logs", `${rig.project}-alerts`], { quiet: true })).out.split("\n").filter((line) => line === `PING /ping/${name}`).length;
const on = (machine: string) => (script: string, options: Options = {}) => guest(machine, `cd /opt/patria-learn 2>/dev/null\n${script}`, { mayFail: true, ...options });
const first = on("machine");
const second = on("machine2");

const visitorAddress = "203.0.113.77";
const searched = "zoekopdracht-zq7";

/** Signs in with a password and runs `command`. */
const password = (user: string, command = "true") =>
  inside("world", `sshpass -p rehearsal-password ssh -o PubkeyAuthentication=no -o PreferredAuthentications=password,keyboard-interactive -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o ConnectTimeout=10 ${user}@machine '${command}'`, { mayFail: true });

/** Everything about the server that a setup run may change. */
const serverState = `
  find /etc -type f ! -name '*.cache' ! -path '/etc/lvm/*' -print0 | sort -z | xargs -0 sha256sum
  ufw status; systemctl list-unit-files --state=enabled --no-legend; dpkg -l | awk '{print $2, $3}'
  docker info --format '{{.LoggingDriver}} {{.LiveRestoreEnabled}}'; systemctl show docker --property=ActiveEnterTimestamp; timedatectl show --property=Timezone`;

async function prepareImages(machine: string) {
  await load(machine, ["postgres:18.7-alpine", "chrislusf/seaweedfs:4.59", "nginx:1.30.9-alpine-slim", "rclone/rclone:1.76.1"]);
  // The storage outside has a certificate of the rehearsal's authority, so the server's rclone has to know it.
  const authority = Buffer.from(await rig.file("public-ca.pem")).toString("base64");
  await guest(machine, `printf 'FROM rclone/rclone:1.76.1\\nRUN echo ${authority} | base64 -d >>/etc/ssl/certs/ca-certificates.crt\\n' | docker build --quiet --pull=false --tag rclone/rclone:1.76.1 -`);
}

/** A new commit with a note, as there is one before every version. */
async function note(name: string) {
  writeFileSync(join(folder, `docs/next-release/${name}.md`), `# ${name}\n\n## New\n\n- A change for the rehearsal.\n`);
  await run(["git", "add", "docs/next-release"], { cwd: folder });
  await run(["git", "commit", "--quiet", "--message", name], { cwd: folder, mayFail: true });
}
/** Makes a version in the owner's copy. Its image stays on this PC until the rehearsal removes it. */
async function cut(wanted: string) {
  rig.built(wanted);
  const made = await pc(["bun", "run", "cut", wanted], { timeout: 900_000 });
  const tags = (await run(["git", "tag", "--list", `v${wanted}`], { cwd: folder })).out.trim();
  expect(`version ${wanted} is made: tested, built and tagged`, made.code === 0 && made.out.includes(`Version ${wanted} is made.`) && tags === `v${wanted}`, `${tags}\n${made.out}`);
}
const release = (wanted: string, options: Options = {}, ...flags: string[]) => pc(["bun", "run", "release", wanted, "--yes", ...flags], { timeout: 900_000, ...options });
/** The owner's PC when it fetches images from `at`. */
const fetchingFrom = (at: string): Options => ({ env: { ...rig.owner(), PATRIA_IMAGES: at } });
/** Nothing listens on port 1. */
const nowhere = "127.0.0.1:1/patria-developer/patria-learn";
const imageId = async (name: string) => (await docker(["image", "inspect", "--format", "{{.Id}}", name], { mayFail: true })).out.trim();
/** What a release changes on a server: the files that are there, what is online and the containers that run. */
const whatRuns = "find . -type f -print0 | sort -z | xargs -0 sha256sum; cat state/patria-learn/current; docker ps --no-trunc --format '{{.Names}} {{.ID}} {{.Image}}' | sort; docker images --no-trunc --format '{{.Repository}}:{{.Tag}} {{.ID}}' | sort";

interface Visit {
  signedIn: boolean;
  sent?: number;
  image?: string;
  file?: { id: string; kind: string; bytes: number };
  fileRefused?: number;
  by?: string;
}
async function visitor(who: string, side: number, file = 0): Promise<Visit> {
  const { out } = await inside("world", `python3 /files/visitor.py ${who} ${side} ${file}`, { timeout: 180_000 });
  return JSON.parse(out.trim().split("\n").at(-1)!);
}

const psql = "docker exec -i patria-learn-db-1 psql -X -q -At -v ON_ERROR_STOP=1 -U patria -d patria";

/** Every row (but the open sign-ins, which no backup holds), and every picture's file with its checksum. */
async function everything(machine: typeof first) {
  const rows = await machine(
    `set -e -o pipefail
     ${psql} -c "select format('select %L || row_to_json(t)::text from %I.%I as t order by 1;', tablename || ' ', schemaname, tablename) from pg_tables where schemaname in ('public', 'drizzle') and tablename not in ('sessions', 'verifications') order by schemaname, tablename" | ${psql}`,
    { quiet: true },
  );
  const pictures = await machine(
    `set -e
     version=$(cat state/patria-learn/current); setup=$(cat state/patria-learn/versions/$version)
     APP_VERSION=$version SETTINGS_FILE=$PWD/server.env docker compose --progress quiet -p patria-learn --env-file server.env -f state/patria-learn/setups/$setup/compose.yml -f backup/compose.backup.yml run --rm --no-deps -T rclone md5sum --download images: </dev/null | sort`,
    { quiet: true },
  );
  if (rows.code || pictures.code) throw new Error(`Couldn't read the data:\n${rows.out.slice(-500)}\n${pictures.out.slice(-500)}`);
  return { rows: rows.out.trim().split("\n"), pictures: pictures.out.trim().split("\n").filter((line) => /^[0-9a-f]{32} /.test(line)) };
}

/** Runs a command from the owner's PC, and cuts its SSH connection once it says `marker`. */
async function droppedAt(machine: typeof first, marker: string, script: string, command: (watch: (all: string) => void) => Promise<{ code: number; out: string }>) {
  let cut: Promise<{ out: string }> | undefined;
  const result = await command((all) => {
    if (!all.includes(marker)) return;
    // Up from the script to the sshd of its one connection. Since OpenSSH 9.8 that one is called sshd-session.
    cut ??= machine(`pid=$(pgrep -f '${script}' | head -n 1)
      while [ "\${pid:-1}" -gt 1 ] && [[ "$(cat /proc/$pid/comm)" != sshd* ]]; do pid=$(ps -o ppid= -p $pid | tr -d ' '); done
      [ "\${pid:-1}" -gt 1 ] && kill -9 $pid && echo dropped`);
  });
  return { result, did: !!(await cut)?.out.includes("dropped") };
}

async function scan(machine: string) {
  const { out } = await docker(["exec", `${rig.project}-${machine}`, "python3", "/files/scan.py"], { timeout: 240_000 });
  const found = JSON.parse(out.trim().split("\n").at(-1)!) as { open: number[]; closed: number; firstClosed: number[] };
  expect("of all 65535 ports, only 22, 80 and 443 are open", found.open.join() === "22,80,443", `open: ${found.open.join()}`);
  // A port that answers "closed" got through the firewall: there just was nothing behind it.
  expect("the firewall lets no other port through: none of them even answers", found.closed === 0, `${found.closed} ports answered "closed", such as ${found.firstClosed.join()}`);
}

async function noAddresses(machine: typeof first) {
  const { out } = await machine(
    `journalctl --no-pager -o short-iso; cat /var/log/*.log /var/log/syslog 2>/dev/null; cat release.log restore.log 2>/dev/null
     for each in $(docker ps --all --quiet); do echo "== $(docker inspect --format '{{.Name}}' $each)"; docker logs $each 2>&1; done`,
    { quiet: true, timeout: 120_000 },
  );
  const lines = out.split("\n");
  const with_ = (text: string) => lines.filter((line) => line.includes(text)).slice(0, 3).join("\n");
  const nginx = (await machine("docker logs patria-learn-nginx-1 2>&1", { quiet: true })).out.split("\n");
  // Lines of the error log carry the address of who connected, and that is Cloudflare's. These are the others.
  const visits = nginx.filter((line) => /"(GET|POST|HEAD) \//.test(line) && !/\[(error|warn|crit|alert|emerg)\]/.test(line));
  expect(`the logs were read, ${lines.length} lines, ${visits.length} of them visits`, visits.length > 5, out.slice(-800));
  expect("the address Cloudflare passes on is in none of them", !out.includes(visitorAddress), with_(visitorAddress));
  expect("what a visitor searched for is in none of them", !out.includes(searched), with_(searched));
  expect("no sign-in code is in them", !/[?&]code=[\w-]{10}/.test(out), with_("code="));
  const addressed = visits.filter((line) => /\b\d{1,3}(\.\d{1,3}){3}\b/.test(line));
  expect("no line about a visit holds an address", !addressed.length, addressed.slice(0, 3).join("\n"));
}

let timeA = "";
/** The registry that stands in for GitHub's, and the ID of the tested image of the third version, which it holds. */
let kept: Awaited<ReturnType<typeof rig.registry>>;
let tested = "";
let snapshot: Awaited<ReturnType<typeof everything>>;

async function rehearse() {
  await rig.roomOnDisk();
  await rig.build();
  await rig.world(ubuntu);
  say(`The world around the server is up (${clock(started)}).`);
  folder = await rig.copy((made) => {
    for (const name of mistakes) {
      const [file, from, to] = plants[name]!;
      const text = readFileSync(join(made, file), "utf8").replaceAll("\r\n", "\n");
      if (!text.includes(from)) throw new Error(`The mistake "${name}" can't be planted: ${file} changed.`);
      writeFileSync(join(made, file), text.replace(from, to));
      say(`Planted a mistake for "${name}" in ${file}.`);
    }
  });
  await pc(["bun", "run", "online"], { mayFail: false });
  const settings: Record<string, string> = {
    SERVER: "root@patria-machine",
    SITE_ADDRESS: `https://${site}`,
    SIGN_IN_ISSUER: "https://practice.patria.test",
    GOOGLE_CLIENT_ID: "practice",
    GOOGLE_CLIENT_SECRET: "practice",
    ADMIN_EMAILS: "sari@practice.example",
    CONTACT_EMAIL: "owner@patria.test",
    ALIVE_URL: "http://alerts.patria.test/ping/site",
    BACKUP_ALIVE_URL: "http://alerts.patria.test/ping/backup",
    BACKUP_S3_ENDPOINT: "https://outside.patria.test",
    BACKUP_S3_ACCESS_KEY_ID: "rehearsal",
    BACKUP_S3_SECRET_ACCESS_KEY: "rehearsal-outside-secret",
    // Cloudflare's storage is what the example expects. The one of the rehearsal is SeaweedFS.
    BACKUP_S3_PROVIDER: "SeaweedFS",
    BACKUP_S3_REGION: "us-east-1",
  };
  const online = join(folder, "deploy/online.env");
  let text = readFileSync(online, "utf8");
  for (const [name, value] of Object.entries(settings)) {
    const line = new RegExp(`^${name}=.*$`, "gm");
    if (!line.test(text)) throw new Error(`deploy/settings.example.env has no ${name} any more.`);
    text = text.replace(line, `${name}=${value}`);
  }
  writeFileSync(online, text);
  say(`The owner's copy is ready (${clock(started)}).`);
  await rig.boot("machine", ubuntu);
  say(`Ready to start (${clock(started)}).`);

  await step("setup", "1. Setup: cut off halfway, run again, and once more", async () => {
    const before = await Promise.all([password("root"), password("guest")]);
    expect("before the setup, a password signs in (or the refusal later proves nothing)", before.every((each) => each.code === 0), before.map((each) => each.out).join("\n"));

    const cut = pc(["bun", "run", "server", "setup"]);
    const killed = await guest(
      "machine",
      `for i in $(seq 1 600); do pgrep -f 'apt-get .*install .*docker-ce' >/dev/null && break; sleep 0.5; done
       sleep 6; pkill -KILL -f 'bash server/setup-server.sh' && echo cut; pkill -KILL apt-get; pkill -KILL dpkg; true`,
      { timeout: 400_000 },
    );
    const interrupted = await cut;
    expect("the first run is cut off while it installs Docker", killed.out.includes("cut") && interrupted.code !== 0, `${killed.out}\n${interrupted.out}`);

    const again = await pc(["bun", "run", "server", "setup"]);
    expect("run again, it gets to the end", again.code === 0 && again.out.includes("Ready.") && again.out.includes("A new sign-in to the server works."), again.out);
    const state = (await first(serverState, { quiet: true })).out;
    const twice = await pc(["bun", "run", "server", "setup"]);
    expect("a second run says it changed nothing", twice.code === 0 && twice.out.includes("Ready. 0 changes"), twice.out);
    const after = (await first(serverState, { quiet: true })).out;
    const different = after.split("\n").filter((line) => !state.includes(line));
    expect("and nothing on the server is different: files in /etc, firewall, units, packages, Docker", different.length === 0, different.slice(0, 10).join("\n"));

    const refused = await Promise.all([password("root"), password("guest")]);
    expect("password sign-ins are refused, for root and for another user", refused.every((each) => each.code !== 0 && each.out.includes("Permission denied")), refused.map((each) => `${each.code} ${each.out}`).join("\n"));
    const key = await pc(["ssh", "-F", join(rig.temp, "ssh_config"), "-o", "BatchMode=yes", "root@patria-machine", "sshd -T | grep -E '^passwordauthentication '"]);
    expect("a new sign-in with the key works, from the owner's PC", key.out.includes("passwordauthentication no"), key.out);
    // The backup's check gets its first sign from the first night, so it can't be green without a backup.
    expect("the setup sent the first sign of the site, and none for the backup", (await pings("site")) > 0 && (await pings("backup")) === 0, again.out);
  });

  await step("lockout", "2. The setup, run by someone who signed in with a password", async () => {
    await first("rm /etc/ssh/sshd_config.d/00-patria.conf && systemctl reload ssh");
    const run = await password("root", "cd /opt/patria-learn && bash server/setup-server.sh");
    expect("it leaves passwords on, and says why", run.code === 0 && run.out.includes("Password sign-ins stay ON: you are signed in with a password right now."), run.out);
    const again = await password("root");
    expect("so they can still sign in", again.code === 0, again.out);
    const byKey = await pc(["bun", "run", "server", "setup"]);
    expect("run with the key, it turns them off", byKey.code === 0 && byKey.out.includes("Changed: signing in to the server only works with a key now"), byKey.out);
    const refused = await password("root");
    expect("and a password is refused again", refused.code !== 0 && refused.out.includes("Permission denied"), refused.out);
  });

  await prepareImages("machine");

  await step("release", "3. Versions, and their releases over SSH: the first, a second, one that drops in the middle, and back", async () => {
    let result = await release(v1);
    expect("a version that isn't made yet is refused", result.code !== 0 && result.out.includes(`Version ${v1} isn't made yet`), result.out);
    // Right after a version docs/next-release/ is empty, and a version needs a note.
    await note("first");
    await cut(v1);
    expect("making a version puts nothing online", (await version()).startsWith("nothing"), await version());
    result = await release(v1);
    expect("the first release works, up to the look from outside", result.code === 0 && result.out.includes(`Released ${v1}`), result.out);
    expect(`visitors get ${v1} through Cloudflare`, (await version()) === v1, await version());

    await note("second");
    await cut(v2);
    expect(`visitors still get ${v1} after the second version is made`, (await version()) === v1, await version());
    // By the word, not the number: the newest version is the one just made.
    result = await release("latest");
    const keys = await first("docker exec patria-learn-app-1 sh -c 'echo \"[$BACKUP_S3_ACCESS_KEY_ID$BACKUP_S3_SECRET_ACCESS_KEY]\"'");
    expect("the site's container doesn't hold the keys of the storage for backups", keys.out.trim() === "[]", keys.out);
    expect("a second release works", result.code === 0 && (await version()) === v2, result.out);

    await note("third");
    await cut(v3);
    const { result: dropped, did } = await droppedAt(first, "2. Back up", `^bash server/release.sh ${v3}`, (watch) => release(v3, { watch }));
    expect("the connection drops in the middle of the third", did && dropped.code !== 0 && !dropped.out.includes(`Released ${v3}`), dropped.out);
    await until("the server to finish on its own", 180, async () => (await first("flock --nonblock state/patria-learn/lock true && echo free")).out.includes("free"));
    result = await release(v3);
    expect("run again, it finishes", result.code === 0 && result.out.includes(`Released ${v3}`) && (await version()) === v3, result.out);

    result = await pc(["bun", "run", "release", "back", "--yes"]);
    expect(`going back brings ${v2}`, result.code === 0 && (await version()) === v2, `${await version()}\n${result.out}`);

    // From here the PC doesn't have the image of the third version: GitHub keeps it, as when GitHub made the version.
    kept = await rig.registry();
    await kept.keep(v3);
    tested = await imageId(`patria-learn:${v3}`);
    const forget = () => docker(["rmi", `patria-learn:${v3}`, `${kept.at}:${v3}`], { mayFail: true });
    await forget();

    const before = (await first(whatRuns, { quiet: true })).out;
    result = await release(v3, fetchingFrom(nowhere));
    expect("when the image can't be fetched, the release stops, says why and names --build-here", result.code !== 0 && result.out.includes(`Couldn't fetch ${nowhere}:${v3}. That address can't be reached. Nothing was changed.`) && result.out.includes(`bun run release ${v3} --build-here`), result.out);
    const after = (await first(whatRuns, { quiet: true })).out;
    expect("and nothing changed on the server, nor on the PC", before === after && (await version()) === v2 && !(await imageId(`patria-learn:${v3}`)).startsWith("sha256:"), `${await version()}\n${after.split("\n").filter((line) => !before.includes(line)).join("\n")}`);

    result = await release(v3, fetchingFrom(kept.at));
    expect(`the image is fetched and ${v3} is released`, result.code === 0 && result.out.includes(`Fetching it from ${kept.at}:${v3}`) && !result.out.includes("Building it") && result.out.includes(`Released ${v3}`), result.out);
    expect(`visitors get the fetched ${v3}, the very image that was tested`, (await version()) === v3 && (await imageId(`patria-learn:${v3}`)) === tested && (await first(`docker image inspect --format '{{.Id}}' patria-learn:${v3}`)).out.includes(tested), `${await version()}\n${tested}`);

    // The other way: built here from the tag, without asking the registry.
    await pc(["bun", "run", "release", "back", "--yes"]);
    await forget();
    result = await release(v3, fetchingFrom(nowhere), "--build-here");
    expect("with --build-here it is built from the tag and released, without fetching", result.code === 0 && result.out.includes("Building it from the tag") && !result.out.includes("Fetching") && result.out.includes(`Released ${v3}`) && (await version()) === v3, result.out);
  });

  await step("ports", "4. A port scan from outside", () => scan("machine"));

  await step("visit", "5. Visits through Cloudflare, and around it", async () => {
    const home = await curl(`https://${site}/`);
    expect("the catalog arrives through Cloudflare", home.out.includes('data-page="catalog"'), home.out);
    // Everyone starts as a student, and only a mentor may upload.
    for (const who of ["rina", "dimas"]) await visitor(who, 0);
    await first(`${psql} -c "update members set role = 'mentor'"`);
    const signedIn = await visitor("rina", 1500, 20_000_000);
    expect("signing in with the practice server works", signedIn.signedIn, JSON.stringify(signedIn));
    expect(`a picture of ${((signedIn.sent ?? 0) / 1e6).toFixed(1)} MB gets through HTTPS`, !!signedIn.image && signedIn.sent! > 5e6, JSON.stringify(signedIn));
    expect("a file of 20 MB for readers to download gets through HTTPS", signedIn.file?.kind === "pdf" && signedIn.file.bytes === 20_000_000, JSON.stringify(signedIn));
    const tooLarge = await visitor("dimas", 300, 22_500_000);
    expect("one of 22.5 MB is refused by nginx, before it reaches the app", tooLarge.fileRefused === 413 && tooLarge.by === "nginx" && !!tooLarge.image, JSON.stringify(tooLarge));
    await curl(`-o /dev/null "https://${site}/?q=${searched}"`);
    const www = await curl(`-o /dev/null -w '%{http_code} %{redirect_url}' "https://www.${site}/kit"`);
    expect("www. is sent to the name without it", www.out.trim() === `301 https://${site}/kit`, www.out);

    const at = `--connect-to ::machine: -w ' [%{http_code}]'`;
    const cert = "--cert /files/pull.pem --key /files/pull.key";
    const around = async (what: string, rest: string, wanted: (out: string, code: number) => boolean) => {
      const { out, code } = await inside("world", `curl -sS --max-time 20 --cacert /files/origin-ca.pem ${rest}`, { mayFail: true });
      expect(what, wanted(out, code), `${code}: ${out.slice(0, 300)}`);
    };
    await around("straight to the server, without Cloudflare's certificate: refused", `${at} https://${site}/api/health`, (out) => out.includes("No required SSL certificate") && out.includes("[400]"));
    await around("with the certificate, as another name: nothing", `${at} -k ${cert} https://evil.example/api/health`, (out, code) => code !== 0 && out.includes("[000]"));
    await around("with the certificate, by the bare address: nothing", `-k ${cert} -w ' [%{http_code}]' https://machine/api/health`, (out, code) => code !== 0 && out.includes("[000]"));
    const shown = await inside("world", "echo | openssl s_client -connect machine:443 -servername evil.example 2>&1 | grep -c 'BEGIN CERTIFICATE'", { mayFail: true });
    expect("asked by another name, the server shows no certificate", shown.out.trim() === "0", shown.out);
    await around("with the right name in TLS and another one in the request: misdirected", `${at} ${cert} -H 'Host: evil.example' https://${site}/api/health`, (out) => out.includes("[421]"));
    await around("port 80 for another name: nothing", `-w ' [%{http_code}]' -H 'Host: evil.example' http://machine/`, (out, code) => code !== 0 && out.includes("[000]"));
    await around("port 80 for the site only sends to https://", `-o /dev/null -w '%{http_code} %{redirect_url}' -H 'Host: ${site}' http://machine/kit`, (out) => out.trim() === `301 https://${site}/kit`);
  });

  // The later steps go by what is online here, so a mistake in the releases doesn't turn them red too.
  let live = "";

  await step("alive", "6. The sign of life", async () => {
    live = await version();
    const alive = () => first("systemctl start patria-alive.service && echo sent; journalctl --no-pager -o cat -u patria-alive -n 4", { timeout: 120_000 });
    const sends = async (what: string, should: boolean, because = "") => {
      const before = await pings("site");
      const { out } = await alive();
      const sent = (await pings("site")) - before;
      expect(what, should ? sent >= 1 : sent === 0 && out.includes(because), `${sent} signs\n${out}`);
    };
    await sends("a site that works sends one", true);
    await first("docker stop patria-learn-app-1 >/dev/null");
    await sends("with the site down, none", false, "No sign of life");
    await first("docker start patria-learn-app-1 >/dev/null");
    await until("the site to be back", 90, async () => (await version()) === live);
    const full = await first(`read -r size used <<<"$(df --block-size=1 --output=size,used / | tail -n 1)"
      fallocate --length $((size * 92 / 100 - used)) /var/tmp/filling && df --output=pcent / | tail -n 1`);
    await sends(`with the disk ${full.out.trim()} full, none`, false, "% full");
    await first("rm -f /var/tmp/filling");
    await sends("with room again, one", true);
    const wrong = await first(`cp -p server.env server.env.kept && sed -i 's|^ALIVE_URL=.*|ALIVE_URL=http://alerts.patria.test/ping/nobody|' server.env
      bash timers/alive.sh --first; mv server.env.kept server.env`);
    expect("an address the service doesn't know is said out loud", wrong.out.includes("DOESN'T KNOW"), wrong.out);
  });

  await step("restart", "7. A restart of the server", async () => {
    const boot = () => first("cat /proc/sys/kernel/random/boot_id", { timeout: 15_000 });
    const before = (await boot()).out.trim();
    await first("systemctl reboot", { timeout: 30_000 });
    await until("the server to be back", 180, async () => {
      const { out, code } = await boot();
      return code === 0 && out.trim() !== before;
    });
    let back = "";
    await until("the site to be back", 150, async () => (back = await version()) === live).catch(() => {});
    expect("the site is back without anyone", back === live, back);
    const timers = (await first("systemctl is-active patria-alive.timer patria-nightly.timer")).out.trim();
    expect("both timers are back", timers === "active\nactive", timers);
    const firewall = (await first("ufw status | head -n 1")).out.trim();
    expect("the firewall is back", firewall === "Status: active", firewall);
    const passwords = (await first("sshd -T | grep -E '^passwordauthentication '")).out.trim();
    expect("password sign-ins are still off", passwords === "passwordauthentication no", passwords);
    // The timer itself, not a start by hand. Its next turn is at a full 5 minutes, so the server's clock is put
    // 20 seconds before one, instead of waiting here.
    const signs = await pings("site");
    await first("timedatectl set-ntp false && date -s @$(( ($(date +%s) / 300 + 1) * 300 - 20 )) >/dev/null");
    await until("a sign from the timer", 120, async () => (await pings("site")) > signs).catch(() => {});
    expect("the timer sends the next sign of life by itself", (await pings("site")) > signs, (await first("systemctl list-timers --no-pager 'patria-*'")).out);
    await first("timedatectl set-ntp true");
    await scan("machine");
  });

  await step("restore", "8. A night, and then everything on a second, empty server", async () => {
    // Courses with every kind of awkward title, and one that shows the two pictures and the file.
    const sql = (text: string) => guest("machine", `${psql} --single-transaction <<'SQL'\n${text}\nSQL`, { mayFail: true });
    const made = await sql(readFileSync(join(root, "packages/web/sample-data.sql"), "utf8"));
    const intro = await first("bash server/ops.sh sample </dev/null");
    const filled = await sql(`
      UPDATE courses SET author_id = (SELECT id FROM members WHERE email = 'rina@practice.example'), author_name = 'Rina' WHERE id = (SELECT min(id) FROM courses);
      UPDATE courses SET title = '"><script>alert(1)</script> 🙂 مرحبا' WHERE id = (SELECT max(id) FROM courses);
      UPDATE lessons SET images = (SELECT array_agg(id) FROM images) WHERE id = (SELECT min(id) FROM lessons);`);
    expect("the server has courses, members and pictures", [made, intro, filled].every((each) => each.code === 0), `${made.out}\n${intro.out}\n${filled.out}`);
    snapshot = await everything(first);
    expect(`${snapshot.rows.length} rows, and ${snapshot.pictures.length} pictures and files to keep`, snapshot.rows.length > 30 && snapshot.pictures.length === 3, snapshot.pictures.join("\n"));

    const nights = await pings("backup");
    let night = await first("systemctl start patria-nightly.service; echo $?; journalctl --no-pager -o cat -u patria-nightly", { timeout: 300_000 });
    const name = /dumps\/(\d{8}-\d{6})-[\d.]+\.dump, \d+ bytes, sent and compared/.exec(night.out);
    timeA = name?.[1] ?? "";
    expect("the night works, and its sign of life arrives", !!timeA && night.out.includes("The backup is complete.") && (await pings("backup")) === nights + 1, night.out);

    const forgot = await pc(["bun", "run", "server", "forget-member", "dimas@practice.example", "--yes"]);
    expect("after it, a member and their picture are deleted", forgot.code === 0 && (await everything(first)).pictures.length === 2, forgot.out);
    night = await pc(["bun", "run", "server", "nightly"], { timeout: 300_000 });
    expect("the next night moves that picture to the deleted ones", night.code === 0 && /moved to deleted\/\d{8}: 1\./.test(night.out), night.out);

    const after = await everything(first);
    await noAddresses(first);
    await rig.destroy("machine");
    say(`  The first server is gone (${clock(started)}).`);
    await rig.boot("machine2", ubuntu);
    const setup = await pc(["bun", "run", "server", "setup"]);
    expect("a new, empty server is set up from the owner's files", setup.code === 0 && setup.out.includes("Ready."), setup.out);
    await prepareImages("machine2");
    // The newest version again: the way to put a site on a new server, without a new version. This PC lost its
    // image too, so it is fetched again.
    await docker(["rmi", `patria-learn:${v3}`]);
    // The owner's copy has a folder as its "origin", so without PATRIA_IMAGES there is no place to fetch from.
    const nowhereToFetch = await release(v3);
    expect("without an origin on GitHub, the release says so and names --build-here", nowhereToFetch.code !== 0 && nowhereToFetch.out.includes('no "origin" on GitHub') && nowhereToFetch.out.includes("--build-here"), nowhereToFetch.out);
    const released = await release(v3, fetchingFrom(kept.at));
    expect("releasing the last version again fetches its image", released.out.includes(`Fetching it from ${kept.at}:${v3}`), released.out);
    expect("and puts an empty site on the new server", released.code === 0 && released.out.includes(`Released ${v3}`), released.out);
    const restored = await pc(["bun", "run", "server", "restore", timeA], { timeout: 600_000 });
    expect("restore brings back the night before the deletion", restored.code === 0 && restored.out.includes("Restored dumps/"), restored.out);
    expect("the site answers through Cloudflare again", (await version()) === v3, await version());
    expect("with the tested image, which the empty server got from the PC", (await second(`docker image inspect --format '{{.Id}}' patria-learn:${v3}`)).out.includes(tested), tested);
    const now = await everything(second);
    const lost = snapshot.rows.filter((row) => !now.rows.includes(row));
    const extra = now.rows.filter((row) => !snapshot.rows.includes(row));
    expect(`every one of the ${snapshot.rows.length} rows is back, and no other`, !lost.length && !extra.length, `missing:\n${lost.slice(0, 3).join("\n")}\nextra:\n${extra.slice(0, 3).join("\n")}`);
    expect(`every one of the ${snapshot.pictures.length} pictures and files is back, byte for byte`, now.pictures.join() === snapshot.pictures.join(), `${now.pictures.join("\n")}\nwanted:\n${snapshot.pictures.join("\n")}`);
    expect("the deleted member can sign in again", (await visitor("dimas", 0)).signedIn);

    // Over data that is there now, to the newest backup, and the owner's connection is lost on the way.
    // restore.log also holds the restore above, so what counts is one more finished one.
    const restores = async () => Number((await second("flock --nonblock state/patria-learn/lock true && grep -c 'Restored dumps/' restore.log")).out.trim() || "NaN");
    const restoredBefore = await restores();
    const { result: over, did } = await droppedAt(second, "4. What is here now", "^bash backup/restore.sh latest", (watch) =>
      pc(["bun", "run", "server", "restore", "latest", "--replace"], { timeout: 600_000, watch }),
    );
    expect("restore latest --replace loses its connection in the middle", did && over.code !== 0 && !over.out.includes("Restored dumps/"), over.out);
    await until("the server to finish the restore on its own", 300, async () => (await restores()) === restoredBefore + 1);
    expect("it finished without the connection, and the site is up", (await version()) === v3, `${await version()}\n${(await second("tail -n 30 restore.log")).out}`);
    const newest = await everything(second);
    expect(`it holds the newest backup: ${after.rows.length} rows and ${after.pictures.length} pictures and files`, newest.rows.join("\n") === after.rows.join("\n") && newest.pictures.join() === after.pictures.join(), `missing:\n${after.rows.filter((row) => !newest.rows.includes(row)).slice(0, 3).join("\n")}\nextra:\n${newest.rows.filter((row) => !after.rows.includes(row)).slice(0, 3).join("\n")}\n${newest.pictures.join()}`);
  });

  await step("logs", "9. No visitor address in any log", async () => {
    await curl(`-o /dev/null "https://${site}/?q=${searched}"`);
    await noAddresses(second);
  });
}

let stopping = false;
async function end(code: number) {
  if (stopping) return;
  stopping = true;
  if (keep) say(rig.kept());
  else await rig.remove();
  process.exit(code);
}
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"] as const) {
  process.on(signal, () => {
    say(`\nStopped by ${signal}. Removing what the rehearsal made...`);
    void end(130);
  });
}

// A release or an image can write a lot within one step, so the drive is also watched in between.
setInterval(() => {
  rig.roomOnDisk().catch((error) => {
    if (!(error instanceof rig.NoRoom) || stopping) return;
    say(`\n${error.message}\nRemoving what the rehearsal made...`);
    void end(1);
  });
}, 20_000);

say(`Rehearsal ${rig.project}, on Ubuntu ${ubuntu}. Everything it prints is in ${logFile}`);
try {
  await rehearse();
} catch (error) {
  current = "start";
  expect("the rehearsal runs", false, error instanceof Error ? error.message : String(error));
}
// Stopped halfway, by Ctrl+C or a full drive: `end` is removing everything, and nothing was proven.
if (stopping) await new Promise(() => {});
if (mistakes.length) {
  const missed = mistakes.filter((name) => !failed.has(name));
  say(missed.length ? `\nThese planted mistakes did NOT turn their step red: ${missed.join(", ")}` : `\nEvery planted mistake turned its step red: ${mistakes.join(", ")}.`);
  say(`Failed checks per step: ${[...failed].map(([name, count]) => `${name} ${count}`).join(", ") || "none"}`);
  await end(missed.length ? 1 : 0);
}
say(failed.size ? `\n${[...failed.values()].reduce((a, b) => a + b, 0)} checks failed, in: ${[...failed.keys()].join(", ")}. ${clock(started)}.` : `\nThe whole rehearsal passed on Ubuntu ${ubuntu}. ${clock(started)}.`);
await end(failed.size ? 1 : 0);
