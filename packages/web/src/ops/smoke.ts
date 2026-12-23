import { version } from "../server/health";

/**
 * The pages a release opens before it's called done. `name` is the name the page gives itself,
 * and it only does so once its data is loaded. An answer of 200 isn't enough: a page that fails halfway still says 200.
 * R3 adds a lesson and W1 adds the sign-in page.
 */
const pages: { path: string; name: string }[] = [
  { path: "/", name: "catalog" },
  { path: "/kit", name: "kit" },
];

/** Opens each page until it works, or gives up after `patience` milliseconds. */
export async function smoke(address: string, patience = 30_000): Promise<string> {
  const base = address.replace(/\/+$/, "");
  const deadline = Date.now() + patience;
  for (;;) {
    const problems = (await Promise.all([healthProblem(base), ...pages.map((page) => pageProblem(base, page))])).filter((p) => p !== undefined);
    if (!problems.length) return `Version ${version} answers, and ${pages.map((page) => page.path).join(" and ")} work.`;
    if (Date.now() > deadline) throw new Error(problems.join("\n"));
    await new Promise((done) => setTimeout(done, 1_000));
  }
}

async function healthProblem(base: string) {
  const answer = await open(`${base}/api/health`);
  if (typeof answer === "string") return `/api/health ${answer}`;
  let state: { version?: string; database?: boolean; images?: boolean };
  try {
    state = JSON.parse(answer.body);
  } catch {
    return `/api/health answered ${answer.status} without a health report`;
  }
  if (state.version !== version) return `/api/health answers as version ${state.version}, not ${version}`;
  if (!state.database) return "/api/health says the database doesn't work";
  if (!state.images) return "/api/health says the image storage doesn't work";
}

async function pageProblem(base: string, { path, name }: (typeof pages)[number]) {
  const answer = await open(base + path);
  if (typeof answer === "string") return `${path} ${answer}`;
  if (answer.status !== 200) return `${path} answered ${answer.status}`;
  if (!answer.body.includes(`data-page="${name}"`)) return `${path} opened, but didn't show the ${name} page`;
}

/** The answer, or in words why there is none. */
async function open(address: string) {
  try {
    const response = await fetch(address, { signal: AbortSignal.timeout(10_000), redirect: "manual" });
    return { status: response.status, body: await response.text() };
  } catch (error) {
    return `didn't answer (${error instanceof Error ? error.message : error})`;
  }
}
