/** Runs the Docker setup in deploy/ from a PC. On Windows, Docker lives in WSL. */
import { spawnSync, type SpawnSyncOptions } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

export const root = join(import.meta.dirname, "../..");
const deploy = join(root, "deploy");
const inLinux = process.platform === "win32" ? ["wsl", "-e"] : [];

export interface Stack {
  /** The Docker project. Each one has its own containers, database and images. */
  project: string;
  /** The settings file in deploy/. */
  settings: string;
  /** Where nginx listens on this PC. */
  address: string;
  files: string[];
}
const base = ["compose.yml"];
/** The site while you build it. */
export const devStack: Stack = { project: "patria-learn-dev", settings: "dev.env", address: "127.0.0.1:4100", files: [...base, "compose.dev.yml"] };
/** Stands in for the server until there is one. Only deploy/release.sh changes it. */
export const serverStack: Stack = { project: "patria-learn", settings: "server.env", address: "127.0.0.1:4200", files: base };
/** Made for one test run and thrown away after it. */
export const testStack: Stack = { project: "patria-learn-test", settings: "test.env", address: "127.0.0.1:4300", files: base };

/** Runs a command in deploy/, in WSL on Windows. Stops the script when it fails. */
export function linux(command: string[], options: SpawnSyncOptions & { mayFail?: boolean } = {}) {
  const [program = "", ...args] = [...inLinux, ...command];
  const { mayFail, ...rest } = options;
  const result = spawnSync(program, args, { cwd: deploy, stdio: "inherit", maxBuffer: 1e9, ...rest });
  if (result.error) throw result.error;
  if (result.status !== 0 && !mayFail) {
    // wsl says what is wrong with itself on stdout, in UTF-16.
    const said = `${result.stdout ?? ""}${result.stderr ?? ""}`.replaceAll("\0", "").trim();
    throw new Error([said, `"${command.join(" ")}" failed (${result.signal ?? result.status})`].filter(Boolean).join("\n"));
  }
  return result;
}

const composeCommand = (stack: Stack, version: string, args: string[]) => [
  "env", `APP_VERSION=${version}`, `SETTINGS_FILE=${stack.settings}`,
  "docker", "compose", "--progress", "quiet", "--project-name", stack.project, "--env-file", stack.settings, ...stack.files.flatMap((file) => ["--file", file]),
  ...args,
];

export function compose(stack: Stack, version: string, ...args: string[]) {
  return linux(composeCommand(stack, version, args));
}

/** Runs SQL in the stack's running database and returns the rows as psql prints them. All of it happens, or nothing. */
export function sql(stack: Stack, version: string, text: string) {
  const psql = ["psql", "--username=patria", "--dbname=patria", "--single-transaction", "--quiet", "--no-align", "--tuples-only", "--set=ON_ERROR_STOP=1"];
  return String(linux(composeCommand(stack, version, ["exec", "-T", "db", ...psql]), { stdio: ["pipe", "pipe", "pipe"], input: text }).stdout).trim();
}

/** The settings of the site you build, with its database and image storage as seen from outside Docker. */
export function devSettings() {
  const settings = parseEnv(readFileSync(join(deploy, devStack.settings), "utf8"));
  return {
    ...settings,
    // The ports are in deploy/compose.dev.yml.
    DATABASE_URL: `postgres://patria:${settings.POSTGRES_PASSWORD}@127.0.0.1:4110/patria`,
    S3_ENDPOINT: "http://127.0.0.1:4120",
  };
}

/** Makes the settings file with random passwords. When it's there already, it only gets the settings that are new. */
export function ensureSettings(stack: Stack, folder = deploy) {
  const file = join(folder, stack.settings);
  const text = readFileSync(join(deploy, "settings.example.env"), "utf8")
    .replace(/^WEB_ADDRESS=.*$/m, `WEB_ADDRESS=${stack.address}`)
    .replace(/^(POSTGRES_PASSWORD|S3_SECRET_ACCESS_KEY)=$/gm, (_, name) => `${name}=${randomBytes(24).toString("hex")}`)
    .replace(/^# The settings of one server\.[\s\S]*?\n\n/, `# Made by the scripts for ${stack.project}. Not in Git.\n\n`);
  if (!existsSync(file)) {
    writeFileSync(file, text, { mode: 0o600 });
    console.log(`Made deploy/${stack.settings} with random passwords.`);
    return;
  }
  const old = readFileSync(file, "utf8");
  const known = new Set(Object.keys(parseEnv(old)));
  const added = text.split("\n").filter((line) => /^\w+=/.test(line) && !known.has(line.split("=")[0]!));
  if (!added.length) return;
  writeFileSync(file, `${old.trimEnd()}\n\n# New settings\n${added.join("\n")}\n`);
  console.log(`Added to deploy/${stack.settings}: ${added.map((line) => line.split("=")[0]).join(", ")}.`);
}

/** Starts the database and the image storage, and brings both up to date. */
export function prepare(stack: Stack, version: string) {
  ensureSettings(stack);
  compose(stack, version, "up", "--detach", "--no-build", "--wait", "db", "storage");
  const ops = (step: string) => compose(stack, version, "run", "--rm", "--no-deps", "-T", "ops", step);
  try {
    ops("settings");
  } catch {
    throw new Error(`Fix these settings in deploy/${stack.settings}.`);
  }
  for (const step of ["migrate", "confirm", "storage"]) ops(step);
}

/** Starts everything and opens the pages to see that they work. */
export function start(stack: Stack, version: string) {
  prepare(stack, version);
  compose(stack, version, "up", "--detach", "--no-build", "--wait", "--wait-timeout", "90", "app", "nginx");
  compose(stack, version, "run", "--rm", "--no-deps", "-T", "ops", "smoke", "http://nginx");
}

/** WSL stops soon after its last window or `wsl` command ends, also while containers run in it. */
export const sleepyLinux = inLinux.length > 0;

/** Builds the app image from this folder, as it is now. */
export function buildFromFolder(version: string) {
  linux(["docker", "build", "--quiet", "--file", "Dockerfile", "--build-arg", `APP_VERSION=${version}`, "--tag", `patria-learn:${version}`, ".."]);
}
