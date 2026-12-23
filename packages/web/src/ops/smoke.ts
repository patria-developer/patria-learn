import { version } from "../server/health";

/**
 * The pages a release opens before it's called done. `name` is the name the page gives itself,
 * and it only does so once its data is loaded. An answer of 200 isn't enough: a page that fails halfway still says 200.
 * A course and a lesson are found by following the links, because no address of theirs exists on every site.
 * W1 adds the sign-in page.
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
    const [health, ...opened] = await Promise.all([healthProblem(base), ...pages.map((page) => openPage(base, page))]);
    const nothingToOpen = await openCourse(base, opened);
    const problems = [health, ...opened.map((page) => page.problem)].filter((problem) => problem !== undefined);
    if (!problems.length) {
      const paths = opened.map((page) => page.path);
      return `Version ${version} answers, and ${paths.slice(0, -1).join(", ")} and ${paths.at(-1)} work.${nothingToOpen}`;
    }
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

/** Follows the catalog to its first course, and that course to its first lesson. Returns what there wasn't to open. */
async function openCourse(base: string, opened: Opened[]) {
  const catalog = opened.find((page) => page.path === "/")!;
  const course = /href="(\/courses\/[^"/?#]+)"/.exec(catalog.body)?.[1];
  if (!course) return " There was no course to open.";
  const coursePage = await openPage(base, { path: course, name: "course" });
  opened.push(coursePage);
  const lesson = /href="(\/courses\/[^"/?#]+\/[^"/?#]+)"/.exec(coursePage.body)?.[1];
  if (!lesson) return ` ${course} had no lesson to open.`;
  opened.push(await openPage(base, { path: lesson, name: "lesson" }));
  return "";
}

type Opened = { path: string; body: string; problem?: string };

async function openPage(base: string, { path, name }: (typeof pages)[number]): Promise<Opened> {
  const answer = await open(base + path);
  if (typeof answer === "string") return { path, body: "", problem: `${path} ${answer}` };
  const { status, body } = answer;
  if (status !== 200) return { path, body, problem: `${path} answered ${status}` };
  if (!body.includes(`data-page="${name}"`)) return { path, body, problem: `${path} opened, but didn't show the ${name} page` };
  return { path, body };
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
