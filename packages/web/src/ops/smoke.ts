import { request } from "node:http";
import { version } from "../server/health";

/**
 * The pages a release opens before it's called done. `name` is the name the page gives itself,
 * and it only does so once its data is loaded. An answer of 200 isn't enough: a page that fails halfway still says 200.
 * A course and a lesson are found by following the links, because no address of theirs exists on every site.
 * On the sign-in page the button is pressed too, without following where it leads.
 */
const pages: { path: string; name: string }[] = [
  { path: "/", name: "catalog" },
  { path: "/kit", name: "kit" },
  { path: "/sign-in", name: "sign-in" },
  { path: "/privacy", name: "privacy" },
];
/** Pages for members only, one of each kind. Nobody is signed in here, so each has to send us to sign in. */
const membersOnly = ["/my-courses/1/cover"];

/** Opens each page until it works, or gives up after `patience` milliseconds. */
export async function smoke(address: string, patience = 30_000): Promise<string> {
  const base = address.replace(/\/+$/, "");
  const deadline = Date.now() + patience;
  for (;;) {
    const [health, ...opened] = await Promise.all([healthProblem(base), ...pages.map((page) => openPage(base, page))]);
    const signIn = await pressSignIn(base, opened.find((page) => page.path === "/sign-in")!);
    const nothingToOpen = await openCourse(base, opened);
    const closed = await Promise.all(membersOnly.map((path) => turnsAway(base, path)));
    const problems = [health, ...opened.map((page) => page.problem), signIn.problem, ...closed].filter((problem) => problem !== undefined);
    if (!problems.length) {
      const paths = opened.map((page) => page.path);
      return `Version ${version} answers, and ${paths.slice(0, -1).join(", ")} and ${paths.at(-1)} work.${nothingToOpen}${signIn.note}`;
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

/**
 * Sends the form of the sign-in button, as a browser at SITE_ADDRESS would, and looks at where it leads: the authorize
 * address the sign-in server names. Without a key from Google there is no button, and that's no problem.
 */
async function pressSignIn(base: string, page: Opened): Promise<{ problem?: string; note: string }> {
  const { SITE_ADDRESS = "", SIGN_IN_ISSUER = "", GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
  if (page.problem) return { note: "" };
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) return { note: " Signing in isn't set up, so there was no button to press." };
  const problem = (what: string) => ({ problem: `${page.path} ${what}`, note: "" });

  const form = page.body.match(/<form\b.*?<\/form>/gs)?.find((each) => each.includes("Continue with Google"));
  if (!form) return problem("has no button to sign in with");
  const fields = new FormData();
  for (const [input] of form.matchAll(/<input\b[^>]*>/g)) {
    const attribute = (name: string) => unescaped(new RegExp(` ${name}="([^"]*)"`).exec(input)?.[1] ?? "");
    fields.append(attribute("name"), attribute("value"));
  }

  const discovery = await open(`${SIGN_IN_ISSUER.replace(/\/+$/, "")}/.well-known/openid-configuration`);
  if (typeof discovery === "string") return problem(`can't be tried: the sign-in server ${discovery}`);
  let authorize: unknown;
  try {
    authorize = JSON.parse(discovery.body).authorization_endpoint;
  } catch {}
  if (typeof authorize !== "string") return problem(`can't be tried: the sign-in server answered ${discovery.status} without its addresses`);

  const leadsTo = await post(base + page.path, fields, SITE_ADDRESS);
  if (!leadsTo.startsWith(`${authorize}?`)) return problem(`has a button that doesn't lead to the sign-in server, but to ${leadsTo.split("?")[0]}`);
  return { note: " The sign-in button leads to the sign-in server." };
}

const unescaped = (text: string) =>
  text.replace(/&(amp|lt|gt|quot|#x27|#39);/g, (_, name) => ({ amp: "&", lt: "<", gt: ">", quot: '"' })[name as string] ?? "'");

/**
 * Where the answer to a POST sends the browser, or in words why it doesn't. The site only takes it from its own
 * address, and `fetch` can't say which host it asks for, so this uses Node's own `request`.
 */
async function post(address: string, fields: FormData, site: string) {
  const encoded = new Response(fields);
  const body = Buffer.from(await encoded.arrayBuffer());
  return new Promise<string>((done) => {
    const headers = { host: URL.canParse(site) ? new URL(site).host : "", origin: site, "content-type": encoded.headers.get("content-type")!, "content-length": body.length };
    request(address, { method: "POST", headers, signal: AbortSignal.timeout(10_000) }, (answer) => {
      answer.resume();
      done(answer.headers.location ?? `nowhere (it answered ${answer.statusCode})`);
    })
      .on("error", (error) => done(`nowhere (${error.message})`))
      .end(body);
  });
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

async function turnsAway(base: string, path: string) {
  const answer = await open(base + path);
  if (typeof answer === "string") return `${path} ${answer}`;
  const sign = `/sign-in?next=${encodeURIComponent(path)}`;
  if (answer.status !== 307 || !answer.location?.endsWith(sign)) return `${path} answered ${answer.status} instead of sending a visitor to ${sign}`;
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
    return { status: response.status, location: response.headers.get("location"), body: await response.text() };
  } catch (error) {
    return `didn't answer (${error instanceof Error ? error.message : error})`;
  }
}
