/**
 * The pretend world of `bun run test:server`: the server (a virtual machine), the storage outside it, the alert
 * service, Cloudflare, a visitor, and a copy of the repo that plays the owner's PC. All of it has throwaway names,
 * and `remove` takes it away again. Only the tools image and Ubuntu's downloaded image are kept.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { root } from "../../lib/stack";

const id = randomBytes(3).toString("hex");
export const project = `patria-learn-server-test-${id}`;
/**
 * The addresses of the world around the server: from the range kept for tests, which Docker never picks by itself.
 * The server sees them as they are. If its own Docker picked the same ones for the site, its answers would go to
 * its containers and never leave. On a PC with few Docker networks that is what happened.
 */
const addresses = `198.${18 + (parseInt(id.slice(0, 2), 16) % 2)}.${parseInt(id.slice(2, 4), 16)}.0/24`;
const tools = "patria-learn-server-test-tools";
const cache = "patria-learn-server-test-cache";
const files = `${project}-files`;
const assets = import.meta.dirname;
const inLinux = process.platform === "win32" ? ["wsl", "-e"] : [];

/** The versions of Ubuntu that `deploy/server/setup-server.sh` takes, with their code names. */
export const ubuntus: Record<string, string> = { "24.04": "noble", "26.04": "resolute" };

export const site = "learn.patria.test";
export const logFile = join(root, "test-results/server", `${id}.log`);
mkdirSync(dirname(logFile), { recursive: true });

export interface Result {
  code: number;
  out: string;
}
export interface Options {
  input?: string | Buffer;
  cwd?: string;
  env?: Record<string, string>;
  /** Milliseconds. */
  timeout?: number;
  /** Don't throw when it fails. */
  mayFail?: boolean;
  /** Keep what it says out of the log. */
  quiet?: boolean;
  /** Part of removing: everything else that wants to start by then never does. */
  cleanup?: boolean;
  /** Gets everything as it arrives. */
  watch?: (all: string) => void;
}

const running = new Set<ChildProcess>();
let removing = false;

export function run(command: string[], { input, cwd = root, env, timeout = 600_000, mayFail, quiet, watch, cleanup }: Options = {}): Promise<Result> {
  const [program = "", ...args] = command;
  // After Ctrl+C the rehearsal is still on its way through the steps. Nothing new may be made behind the removal.
  if (removing && !cleanup) return new Promise(() => {});
  return new Promise((resolve, reject) => {
    if (!quiet) appendFileSync(logFile, `\n$ ${command.join(" ").slice(0, 400)}\n`);
    const child = spawn(program, args, { cwd, env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "pipe"] });
    running.add(child);
    const parts: Buffer[] = [];
    const take = (part: Buffer) => {
      parts.push(part);
      if (!quiet) appendFileSync(logFile, part);
      watch?.(Buffer.concat(parts).toString());
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    child.stdin.on("error", () => {});
    child.stdin.end(input);
    const timer = setTimeout(() => child.kill(), timeout);
    child.on("error", reject);
    child.on("close", (status) => {
      clearTimeout(timer);
      running.delete(child);
      const result = { code: status ?? 1, out: Buffer.concat(parts).toString().replaceAll("\0", "") };
      if (result.code !== 0 && !mayFail) reject(new Error(`"${command.join(" ").slice(0, 200)}" failed (${status ?? "stopped"}):\n${result.out.slice(-3_000)}`));
      else resolve(result);
    });
  });
}

export const docker = (args: string[], options?: Options) => run([...inLinux, "docker", ...args], options);

export async function until(what: string, seconds: number, check: () => Promise<boolean>) {
  const deadline = Date.now() + seconds * 1000;
  for (;;) {
    if (await check().catch(() => false)) return;
    if (Date.now() > deadline) throw new Error(`Waited ${seconds} s for ${what}, in vain.`);
    await Bun.sleep(1_500);
  }
}

const containers: string[] = [];
const images: string[] = [];
let network = false;
export let temp = "";

/** Starts a container of this rehearsal. */
async function container(name: string, options: string[], image: string, command: string[] = []) {
  const full = `${project}-${name}`;
  containers.push(full);
  await docker(["run", "--detach", "--name", full, "--network", project, "--volume", `${files}:/files:ro`, ...options, image, ...command]);
}

const small = (memory: string) => ["--memory", memory, "--cpus", "0.5"];

/** Runs a shell script in one of the containers. */
export const inside = (name: string, script: string, options: Options = {}) => docker(["exec", "-i", `${project}-${name}`, "bash", "-s"], { ...options, input: script });

/** Runs a shell script on the pretend server, as root, over SSH from the container it runs in. */
export const sshArguments = ["ssh", "-i", "/work/key", "-o", "StrictHostKeyChecking=no", "-o", "UserKnownHostsFile=/dev/null", "-o", "LogLevel=ERROR", "-o", "ConnectTimeout=5", "root@127.0.0.1"];
export const guest = (machine: string, script: string, options: Options = {}) =>
  docker(["exec", "-i", `${project}-${machine}`, ...sshArguments, "bash", "-s"], { ...options, input: script });

/** Loads images of this PC into the server's Docker, so no run waits for Docker Hub. */
export const load = (machine: string, wanted: string[]) =>
  run([...inLinux, "bash", "-c", `set -o pipefail; docker save ${wanted.join(" ")} | docker exec -i ${project}-${machine} ${sshArguments.join(" ")} docker load`]);

/**
 * A run writes some gigabytes into WSL's disk, a file that only grows. When the drive under it fills up, every
 * container of this PC breaks. Docker can't tell: inside WSL the disk looks almost empty. So Windows is asked,
 * at the start and before each step.
 */
export async function roomOnDisk() {
  if (process.platform !== "win32") return;
  const lxss = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss";
  const find = `$main = (Get-ItemProperty ${lxss}).DefaultDistribution; $at = (Get-ItemProperty "${lxss}\\$main").BasePath; $letter = [regex]::Match($at, '[A-Za-z](?=:)').Value; "$letter $((Get-PSDrive $letter).Free)"`;
  const [drive, free] = (await run(["powershell.exe", "-NoProfile", "-Command", find], { quiet: true })).out.trim().split(" ");
  const have = Number(free) / 2 ** 30;
  if (!drive || !(have >= leastFree)) throw new NoRoom(`Drive ${drive}: has ${have.toFixed(1)} GB free, and WSL's disk is on it. Under ${leastFree} GB the rehearsal stops, or every container of this PC could break.`);
}
const leastFree = 1.5;
export class NoRoom extends Error {}

export async function build() {
  await docker(["build", "--quiet", "--tag", tools, "-"], { input: readFileSync(join(assets, "tools.Dockerfile")) });
}

/** Makes the network, the certificates and everything around the server. */
export async function world(ubuntu: string) {
  temp = mkdtempSync(join(tmpdir(), `${project}-`));
  await docker(["network", "create", "--subnet", addresses, project]);
  network = true;
  await docker(["volume", "create", files]);
  const inTools = ["run", "--rm", "-i", "--name", `${project}-prepare`, "--user", "1000:1000", "--volume", `${cache}:/cache`, "--volume", `${files}:/files`, tools];
  containers.push(`${project}-prepare`);
  await docker([...inTools, "bash", "-s", "--", ubuntu, ubuntus[ubuntu]!], { input: readFileSync(join(assets, "prepare.sh")) });
  const practice = readFileSync(join(root, "deploy/practice/sign-in.mjs"), "utf8");
  const overHttps = practice.replace("const issuer = `http://${host}`;", "const issuer = `https://${host}`;");
  if (overHttps === practice) throw new Error("deploy/practice/sign-in.mjs changed: the rehearsal can't put it behind https any more.");
  const put: Record<string, string> = { "sign-in.mjs": overHttps };
  for (const name of ["boot.sh", "scan.py", "alerts.py", "cloudflare.conf", "visitor.py"]) put[name] = readFileSync(join(assets, name), "utf8").replaceAll("\r\n", "\n");
  for (const [name, text] of Object.entries(put)) {
    containers.push(`${project}-put`);
    await docker(["run", "--rm", "-i", "--name", `${project}-put`, "--user", "1000:1000", "--volume", `${files}:/files`, tools, "bash", "-c", `cat > /files/${name}`], { input: text });
  }

  await Promise.all([
    container("alerts", [...small("96m"), "--network-alias", "alerts.patria.test"], tools, ["python3", "-u", "/files/alerts.py"]),
    container("practice", [...small("128m"), "--network-alias", "practice-inside"], "node:24.24.0-alpine", ["node", "/files/sign-in.mjs"]),
    container("world", small("192m"), tools, ["sleep", "infinity"]),
    container(
      "outside",
      [...small("384m"), "--network-alias", "outside.patria.test", "--env", "AWS_ACCESS_KEY_ID=rehearsal", "--env", "AWS_SECRET_ACCESS_KEY=rehearsal-outside-secret"],
      "chrislusf/seaweedfs:4.59",
      "server -dir=/data -volume.max=0 -master.volumeSizeLimitMB=1024 -s3 -s3.port=443 -s3.cert.file=/files/edge.pem -s3.key.file=/files/edge.key -s3.port.iceberg=0 -s3.port.lance=0".split(" "),
    ),
  ]);
  await container(
    "cloudflare",
    [...small("64m"), "--network-alias", site, "--network-alias", `www.${site}`, "--network-alias", "practice.patria.test", "--publish", "127.0.0.1::443"],
    "nginx:1.30.9-alpine-slim",
    ["sh", "-c", "cp /files/cloudflare.conf /etc/nginx/conf.d/default.conf && exec nginx -g 'daemon off;'"],
  );
  await until("the storage outside", 90, async () => {
    const { out } = await docker(["exec", "-i", `${project}-outside`, "weed", "shell"], { input: "s3.bucket.create -name patria-backup\ns3.bucket.list\n", mayFail: true, timeout: 20_000 });
    return out.includes("patria-backup");
  });
}

/** A file of the rehearsal's certificates and keys. */
export const file = async (name: string) => (await docker(["exec", `${project}-world`, "cat", `/files/${name}`], { quiet: true })).out;

const port = async (name: string, inner: number) => (await docker(["port", `${project}-${name}`, String(inner)])).out.trim().split(":").at(-1)!;

/** The environment of the scripts that run on the owner's PC. */
export const owner = () => ({ PATRIA_SSH_CONFIG: join(temp, "ssh_config"), CURL_HOME: temp, PATRIA_ONLINE_FILE: "", PATRIA_IMAGES: "" });

const slashes = (path: string) => path.replaceAll("\\", "/");

/** Boots a fresh server, and tells the owner's SSH where it is. */
export async function boot(machine: string, ubuntu: string) {
  await container(
    machine,
    ["--network-alias", "machine", "--device", "/dev/kvm", "--group-add", await kvmGroup(), "--user", "1000:1000", "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--memory", "2600m", "--cpus", "2", "--volume", `${cache}:/cache:ro`, "--publish", "127.0.0.1::22"],
    tools,
    ["bash", "/files/boot.sh", machine, ubuntu],
  );
  await inside(machine, "cp /files/id /work/key && chmod 600 /work/key");
  await until(`${machine} to start`, 180, async () => (await guest(machine, "cloud-init status --wait >/dev/null; true", { timeout: 60_000 })).code === 0);
  writeFileSync(join(temp, "key"), await file("id"), { mode: 0o600 });
  rmSync(join(temp, "known_hosts"), { force: true });
  writeFileSync(
    join(temp, "ssh_config"),
    `Host patria-machine\n  HostName 127.0.0.1\n  Port ${await port(machine, 22)}\n  User root\n  IdentityFile "${slashes(join(temp, "key"))}"\n  IdentitiesOnly yes\n  UserKnownHostsFile "${slashes(join(temp, "known_hosts"))}"\n`,
  );
}

const kvmGroup = async () => (await run([...inLinux, "stat", "--format", "%g", "/dev/kvm"])).out.trim();

/** A server that is gone for good. */
export async function destroy(machine: string) {
  await docker(["rm", "--force", "--volumes", `${project}-${machine}`]);
}

/** The owner's PC: a copy of this repo, as it is in this folder now, with its own settings and certificates. */
export async function copy(change: (folder: string) => void) {
  const folder = join(temp, "repo");
  await run(["git", "clone", "--quiet", "--no-hardlinks", "--config", "core.autocrlf=false", root, folder]);
  const names = async (args: string[]) => (await run(["git", "ls-files", ...args], { quiet: true })).out.split("\n").filter(Boolean);
  for (const name of await names(["--cached", "--others", "--exclude-standard"])) {
    if (!existsSync(join(root, name))) rmSync(join(folder, name), { force: true });
    else {
      mkdirSync(dirname(join(folder, name)), { recursive: true });
      copyFileSync(join(root, name), join(folder, name));
    }
  }
  const git = (...args: string[]) => run(["git", ...args], { cwd: folder });
  await git("config", "user.name", "Rehearsal");
  await git("config", "user.email", "rehearsal@patria.test");
  await git("config", "core.hooksPath", "no-hooks");

  writeFileSync(join(folder, "deploy/server/cloudflare-origin-pull.pem"), await file("pull-ca.pem"));
  // The site has to trust the rehearsal's public authority, for the practice sign-in.
  writeFileSync(join(folder, "deploy/test-ca.pem"), await file("public-ca.pem"));
  appendFileSync(join(folder, "deploy/Dockerfile"), "\n# Only in the rehearsal.\nCOPY deploy/test-ca.pem /etc/patria-test-ca.pem\nENV NODE_EXTRA_CA_CERTS=/etc/patria-test-ca.pem\n");
  // The checks and tests that making a version runs have their own gates, and test:site would use another project.
  const manifest = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
  for (const script of ["check", "test", "test:migrations", "test:site"]) manifest.scripts[script] = "echo skipped in the rehearsal";
  writeFileSync(join(folder, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  change(folder);
  await git("add", "--all");
  await git("commit", "--quiet", "--message", "The rehearsal's copy");

  mkdirSync(join(folder, "deploy/certificates"), { recursive: true });
  writeFileSync(join(folder, "deploy/certificates/site.pem"), await file("site.pem"));
  writeFileSync(join(folder, "deploy/certificates/site.key"), await file("site.key"));
  writeFileSync(join(temp, "public-ca.pem"), await file("public-ca.pem"));
  writeFileSync(
    join(temp, ".curlrc"),
    `cacert = "${slashes(join(temp, "public-ca.pem"))}"\nssl-no-revoke\nconnect-to = "${site}:443:127.0.0.1:${await port("cloudflare", 443)}"\n`,
  );
  return folder;
}

export const built = (version: string) => images.push(`patria-learn:${version}`);

/**
 * A registry of the rehearsal's own, in the place of GitHub's. On 127.0.0.1 Docker talks to it without HTTPS.
 * Returns what stands before `:<version>`, and `keep` puts an image of this PC there.
 */
export async function registry() {
  await container("registry", [...small("128m"), "--publish", "127.0.0.1::5000"], "registry:2");
  const at = `127.0.0.1:${await port("registry", 5000)}/patria-developer/patria-learn`;
  const keep = async (version: string) => {
    const name = `${at}:${version}`;
    images.push(name);
    await docker(["tag", `patria-learn:${version}`, name]);
    // The registry may still be starting.
    await until("the registry", 60, async () => (await docker(["push", "--quiet", name], { mayFail: true })).code === 0);
  };
  return { at, keep };
}

/** Stops what still runs, and removes what this rehearsal made. */
export async function remove() {
  if (removing) return;
  removing = true;
  for (const child of running) child.kill();
  const quietly = { mayFail: true, cleanup: true, timeout: 90_000 };
  const made = [...new Set(containers)];
  if (made.length) await docker(["rm", "--force", "--volumes", ...made], quietly);
  if (network) await docker(["network", "rm", project], quietly);
  if (network) await docker(["volume", "rm", files], quietly);
  for (const image of images) await docker(["rmi", image], quietly);
  // Windows holds on to a folder for a moment after the last program in it ended.
  for (let tries = 20; temp; tries--) {
    try {
      rmSync(temp, { recursive: true, force: true });
      break;
    } catch (error) {
      if (!tries) throw error;
      await Bun.sleep(250);
    }
  }
}

/** How to look around after `--keep`, and how to remove it all by hand. */
export const kept = () => `
Kept. The server:   docker exec -it ${project}-${containers.findLast((name) => name.includes("-machine"))?.split("-").at(-1)} ${sshArguments.join(" ")}
The owner's copy:  ${temp}
Remove it all:     docker rm --force --volumes ${[...new Set(containers)].join(" ")}
                   docker network rm ${project} && docker volume rm ${files}
                   docker rmi ${images.join(" ")}`;
