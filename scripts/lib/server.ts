/** Talks to the server over SSH, with the settings of deploy/online.env. docs/going-online.md */
import { spawn, spawnSync, type StdioOptions } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { diagnose, placeFiles, quote, reachProblem, serverEnv, serverFiles, siteHost, type Answer, type Certificates } from "./online";
import { root } from "./stack";

/** Where the site's files lie on the server. The units in deploy/timers/ name it too. */
export const folder = "/opt/patria-learn";

export const onlineFile = join(root, "deploy/online.env");
export const exampleSettings = () => readFileSync(join(root, "deploy/settings.example.env"), "utf8");

export function certificates(): Certificates {
  const read = (name: string) => {
    const path = join(root, "deploy/certificates", name);
    return existsSync(path) ? readFileSync(path, "utf8") : undefined;
  };
  return { certificate: read("site.pem"), key: read("site.key") };
}

export interface Online {
  text: string;
  server: string;
  site: string;
  files: Certificates;
}

/** What deploy/online.env says, or nothing when there is none: then a release stays on this PC. */
export function online(): Online | undefined {
  if (!existsSync(onlineFile)) return;
  const text = readFileSync(onlineFile, "utf8");
  const env = parseEnv(text);
  return { text, server: env.SERVER ?? "", site: env.SITE_ADDRESS ?? "", files: certificates() };
}

export function stop(message: string): never {
  console.error(`\nStopped. ${message}`);
  process.exit(1);
}

function sshArguments(server: string, command: string) {
  // A rehearsal brings its own key and known hosts.
  const config = process.env.PATRIA_SSH_CONFIG;
  return [
    ...(config ? ["-F", config] : []),
    ...["BatchMode=yes", "ConnectTimeout=15", "ServerAliveInterval=15", "ServerAliveCountMax=4", "StrictHostKeyChecking=accept-new"].flatMap((option) => ["-o", option]),
    "--",
    server,
    command,
  ];
}

interface Options {
  input?: Buffer | string;
  /** Returns what the server says instead of showing it. */
  capture?: boolean;
  mayFail?: boolean;
}

/** Runs shell text on the server. Words that come from outside go through `quote` first. */
export function ssh(server: string, command: string, { input, capture, mayFail }: Options = {}) {
  const stdio: StdioOptions = [input === undefined ? "inherit" : "pipe", capture ? "pipe" : "inherit", "inherit"];
  const { status, stdout, error } = spawnSync("ssh", sshArguments(server, command), { input, stdio, maxBuffer: 1e9 });
  if (error) stop(`SSH couldn't be started: ${error.message}`);
  if (status !== 0 && !mayFail) {
    stop(status === 255 ? "The connection to the server failed or dropped. Run the same command again: it finishes what is missing." : "That failed on the server. The reason is above.");
  }
  return { ok: status === 0, out: String(stdout ?? "") };
}

/** Stops before anything changes when the server can't be reached or can't run the site. */
export function reach(server: string, { setUp }: { setUp: boolean }) {
  const look = ". /etc/os-release; echo \"$(uname -m) $ID $VERSION_ID\"; if docker compose version >/dev/null 2>&1; then echo docker; fi; if [ -f /etc/systemd/system/patria-alive.timer ]; then echo setup; fi";
  const { ok, out } = ssh(server, look, { capture: true, mayFail: true });
  const problem = reachProblem(ok, out, server, setUp);
  if (problem) stop(`${problem} Nothing was changed.`);
}

function git(args: string[]) {
  const { status, stdout, stderr } = spawnSync("git", args, { cwd: root, maxBuffer: 1e9 });
  if (status !== 0) stop(`git ${args.join(" ")} failed: ${stderr}`);
  return stdout;
}

/**
 * Takes the setup files of a commit, online.env as server.env and the certificates to the server. Everything
 * arrives in a folder of its own first and is then renamed into place, because bash reads a script while it runs.
 */
export function sendFiles({ server, text, files }: Online, commit: string) {
  const committed = String(git(["ls-tree", "-r", "--name-only", `${commit}:deploy`])).split("\n");
  const names = serverFiles(committed);
  const incoming = `${folder}/incoming`;
  console.log(`Copying ${names.length} setup files, the settings${files.certificate ? " and the certificate" : ""} to the server...`);
  ssh(server, `umask 077 && rm -rf ${incoming} && mkdir -p ${incoming}/certificates && tar -x -C ${incoming}`, { input: git(["archive", "--format=tar", `${commit}:deploy`, "--", ...names]) });
  const put = (name: string, content: string) => ssh(server, `umask 077 && cat > ${quote(`${incoming}/${name}`)}`, { input: `${content.replaceAll("\r\n", "\n").trimEnd()}\n` });
  put("server.env", serverEnv(text));
  if (files.certificate) put("certificates/site.pem", files.certificate);
  if (files.key) put("certificates/site.key", files.key);
  ssh(server, placeFiles(incoming));
}

const inLinux = process.platform === "win32" ? ["wsl", "-e"] : [];

/** Copies the tested image from this PC to the server, compressed. Nothing to do when the server has this very one. */
export async function sendImage(server: string, version: string) {
  const tag = `patria-learn:${version}`;
  const [program = "", ...args] = [...inLinux, "docker", "image", "inspect", "--format", "{{.Id}}", tag];
  const here = spawnSync(program, args, { encoding: "utf8" });
  if (here.status !== 0) stop(`There is no image ${tag} on this PC.`);
  const there = ssh(server, `docker image inspect --format '{{.Id}}' ${quote(tag)} 2>/dev/null`, { capture: true, mayFail: true });
  if (there.ok && there.out.trim() === here.stdout.trim()) {
    console.log("The server has this image already.");
    return;
  }
  console.log("Copying the image to the server. From home this can take a few minutes.");
  const [shell = "", ...shellArgs] = [...inLinux, "bash", "-c", `set -o pipefail; docker save ${quote(tag)} | gzip`];
  const save = spawn(shell, shellArgs, { stdio: ["ignore", "pipe", "inherit"] });
  const load = spawn("ssh", sshArguments(server, "docker load --quiet"), { stdio: ["pipe", "inherit", "inherit"] });
  let sent = 0;
  let told = 0;
  save.stdout.on("data", (part: Buffer) => {
    sent += part.length;
    if (sent - told > 10_000_000) console.log(`  ${Math.round((told = sent) / 1_000_000)} MB sent`);
  });
  // A dropped connection closes the pipe: the exit codes say so below.
  load.stdin.on("error", () => save.kill());
  save.stdout.pipe(load.stdin);
  const done = (child: typeof save | typeof load) => new Promise<number>((resolve) => child.on("error", () => resolve(1)).on("close", (code) => resolve(code ?? 1)));
  const [saved, loaded] = await Promise.all([done(save), done(load)]);
  if (saved !== 0 || loaded !== 0) stop("The image didn't arrive. Nothing was switched. Run the same command again.");
}

/**
 * Runs release.sh on the server. Its output also goes to release.log there, and it finishes even when the
 * connection drops: `tee -p` keeps reading when nobody listens any more.
 */
export function releaseThere(server: string, wanted: string) {
  const work = `set -o pipefail; bash server/release.sh ${quote(wanted)} 2>&1 | tee -p -a release.log`;
  const { ok } = ssh(server, `cd ${folder} && bash -c ${quote(work)}`, { mayFail: true });
  if (!ok) stop("The release on the server didn't finish well. What it said is above. When the connection dropped, wait a minute and run the same command again.");
}

/** With curl, so a rehearsal can give it a name and a certificate through CURL_HOME/.curlrc. */
function look(address: string): Answer {
  const { status, stdout, stderr, error } = spawnSync("curl", ["--silent", "--show-error", "--max-time", "15", "--write-out", "\n%{http_code} %{redirect_url}", address], { encoding: "utf8" });
  if (error) stop(`curl couldn't be started: ${error.message}`);
  if (status !== 0) return { error: stderr.trim() || `curl failed (${status})` };
  const at = stdout.lastIndexOf("\n");
  const [code, location] = stdout.slice(at + 1).split(" ");
  return { status: Number(code), body: stdout.slice(0, at), location: location || undefined };
}

/** Opens the site as a visitor would, for up to `patience` milliseconds. Says what is likely wrong when it fails. */
export async function checkPublic(site: string, version?: string, patience = 90_000) {
  const address = `${siteHost(site) ? site : stop("SITE_ADDRESS isn't an https address.")}/api/health`;
  console.log(`\nOpening ${address} from this PC...`);
  const deadline = Date.now() + patience;
  for (;;) {
    const problem = diagnose(look(address), version);
    if (!problem) return;
    if (Date.now() > deadline) return problem;
    await new Promise((done) => setTimeout(done, 3_000));
  }
}
