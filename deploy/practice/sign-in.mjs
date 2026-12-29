/**
 * The practice sign-in: a small, standard OpenID Connect server with made-up people, for the copies of the site on a PC.
 * It takes the place of Google, so signing in can be tried and tested without a key. It checks no password: whoever can
 * open its page can be anyone. A server never runs it. docs/decisions/010-practice-sign-in.md
 *
 * The app and the browser may reach it at different addresses. The issuer and the addresses the app calls are the one
 * the app asked at. The page a browser opens is under PRACTICE_PUBLIC when the app asked from inside Docker.
 *
 * PORT (4130) and PRACTICE_PUBLIC are its only settings. Only Node's own modules.
 */
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { createServer } from "node:http";

const port = Number(process.env.PORT ?? 4130);
const publicAddress = (process.env.PRACTICE_PUBLIC ?? "").replace(/\/+$/, "");
/** The name the app knows it by inside Docker. */
const inside = "practice:4130";
const clientId = "practice";
const clientSecret = "practice";

/** What each of them may do on the site is in its database: `sample-data.sql` makes Rina and Dimas mentors, and the others stay students. */
const people = [
  { id: "rina", name: "Rina", verified: true },
  { id: "dimas", name: "Dimas", verified: true },
  { id: "wulan", name: "Wulan", verified: true },
  { id: "sari", name: "Admin Sari", verified: true },
  { id: "tono", name: "Tono", verified: false },
];

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const keyId = randomBytes(8).toString("hex");
const jwk = { ...publicKey.export({ format: "jwk" }), kid: keyId, alg: "RS256", use: "sig" };

/** One-time codes and the access tokens that came out of them. Gone when the server stops. */
const codes = new Map();
const tokens = new Map();

const base64 = (value) => Buffer.from(value).toString("base64url");
const jwt = (claims) => {
  const signed = `${base64(JSON.stringify({ alg: "RS256", typ: "JWT", kid: keyId }))}.${base64(JSON.stringify(claims))}`;
  return `${signed}.${sign("sha256", Buffer.from(signed), privateKey).toString("base64url")}`;
};
const escape = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The addresses as seen by whoever asks. */
function addresses(host) {
  const issuer = `http://${host}`;
  return { issuer, browser: host === inside && publicAddress ? publicAddress : issuer };
}

/**
 * The same person gets the same id each time, so their courses stay theirs. `as` is the first name of someone who signed
 * in before, to come back as them with another name.
 */
function person(name, as) {
  const known = (as || name).trim();
  const fixed = people.find((each) => each.name.toLowerCase() === known.toLowerCase());
  const id = fixed?.id ?? `p-${createHash("sha256").update(known.toLowerCase()).digest("hex").slice(0, 16)}`;
  return { id, name: name.trim() || fixed?.name || "", verified: fixed?.verified ?? true };
}

function claims({ id, name, verified }, browser) {
  return {
    sub: `practice-${id}`,
    email: `${id}@practice.example`,
    email_verified: verified,
    ...(name && { name }),
    picture: `${browser}/picture/${encodeURIComponent([...(name || "?")][0].toUpperCase())}`,
  };
}

/** The request, when the site sent it and it can be answered. */
function asked(query) {
  const wanted = Object.fromEntries(
    ["client_id", "redirect_uri", "response_type", "scope", "state", "nonce", "code_challenge", "code_challenge_method"].map((name) => [name, query.get(name) ?? ""]),
  );
  let back;
  try {
    back = new URL(wanted.redirect_uri);
  } catch {
    return undefined;
  }
  const good =
    wanted.client_id === clientId &&
    wanted.response_type === "code" &&
    wanted.scope.split(" ").includes("openid") &&
    wanted.state !== "" &&
    wanted.code_challenge !== "" &&
    wanted.code_challenge_method === "S256" &&
    back.pathname === "/api/auth/callback/google";
  return good ? wanted : undefined;
}

function page(wanted) {
  const hidden = Object.entries(wanted).map(([name, value]) => `<input type="hidden" name="${name}" value="${escape(value)}">`).join("");
  const buttons = people
    .map(({ id, name, verified }) => `<button name="person" value="${id}">${escape(name)}</button>${verified ? "" : "<small>Their email address isn't verified.</small>"}`)
    .join("");
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Practice sign-in</title>
<style>
  :root { color-scheme: light dark; font: 16px/1.5 system-ui, sans-serif }
  body { max-width: 22rem; margin: 2rem auto; padding: 0 1rem }
  h1 { font-size: 1.5rem; margin: 0 }
  form { display: grid; gap: .5rem; margin-top: 1.5rem }
  button, input { font: inherit; padding: .5rem .75rem; min-height: 2.75rem }
  label { display: grid }
  /* It stands at the site's own address, and the site fades from page to page: without this the browser calls that off with an error. */
  @view-transition { navigation: auto }
</style>
<h1>Practice sign-in</h1>
<p>This is not Google. The people here are made up, and nobody is asked for a password.</p>
<form method="post" action="authorize">${hidden}${buttons}</form>
<form method="post" action="authorize">${hidden}
  <label>Another name <input name="name" required maxlength="200" autocomplete="off"></label>
  <label>Coming back under a new name? The name you had before <input name="as" maxlength="200" autocomplete="off"></label>
  <button name="person" value="other">Sign in with this name</button>
</form>
<form method="post" action="authorize">${hidden}<button name="person" value="cancel">Cancel</button></form>
</html>`;
}

const send = (response, status, type, body) => response.writeHead(status, { "content-type": type, "cache-control": "no-store" }).end(body);
const json = (response, status, value) => send(response, status, "application/json", JSON.stringify(value));

async function form(request) {
  let text = "";
  for await (const chunk of request) {
    text += chunk;
    if (text.length > 20_000) throw new Error("too long");
  }
  return new URLSearchParams(text);
}

/** Sends the browser back to the site, with a code or with the reason there is none. */
function authorize(response, body) {
  const wanted = asked(body);
  if (!wanted) return send(response, 400, "text/plain", "This sign-in didn't come from the site.");
  const back = new URL(wanted.redirect_uri);
  back.searchParams.set("state", wanted.state);
  const chosen = body.get("person");
  if (chosen === "cancel") back.searchParams.set("error", "access_denied");
  else {
    const fixed = people.find((each) => each.id === chosen);
    const who = fixed ? person(fixed.name) : person(body.get("name") ?? "", body.get("as") ?? "");
    const code = randomBytes(24).toString("base64url");
    codes.set(code, { who, wanted, expires: Date.now() + 120_000 });
    back.searchParams.set("code", code);
  }
  response.writeHead(303, { location: back.href, "cache-control": "no-store" }).end();
}

async function token(request, response) {
  const body = await form(request);
  const [basicId, basicSecret] = Buffer.from((request.headers.authorization ?? "").replace(/^Basic /, ""), "base64").toString().split(":");
  if ((body.get("client_id") ?? basicId) !== clientId || (body.get("client_secret") ?? basicSecret) !== clientSecret) return json(response, 401, { error: "invalid_client" });
  const found = codes.get(body.get("code"));
  codes.delete(body.get("code"));
  const verifier = createHash("sha256").update(body.get("code_verifier") ?? "").digest("base64url");
  if (body.get("grant_type") !== "authorization_code" || !found || found.expires < Date.now() || found.wanted.redirect_uri !== body.get("redirect_uri") || found.wanted.code_challenge !== verifier) {
    return json(response, 400, { error: "invalid_grant" });
  }
  const { issuer, browser } = addresses(request.headers.host);
  const about = claims(found.who, browser);
  const access = randomBytes(24).toString("base64url");
  tokens.set(access, { about, expires: Date.now() + 300_000 });
  const now = Math.floor(Date.now() / 1000);
  const idToken = jwt({ iss: issuer, aud: clientId, iat: now, exp: now + 300, ...(found.wanted.nonce && { nonce: found.wanted.nonce }), ...about });
  json(response, 200, { access_token: access, token_type: "Bearer", expires_in: 300, id_token: idToken, scope: found.wanted.scope });
}

async function answer(request, response) {
  const { pathname, searchParams } = new URL(request.url, "http://practice");
  const { issuer, browser } = addresses(request.headers.host);
  const route = `${request.method} ${pathname}`;
  if (route === "GET /.well-known/openid-configuration") {
    return json(response, 200, {
      issuer,
      authorization_endpoint: `${browser}/authorize`,
      token_endpoint: `${issuer}/token`,
      userinfo_endpoint: `${issuer}/userinfo`,
      jwks_uri: `${issuer}/keys`,
      response_types_supported: ["code"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"],
      code_challenge_methods_supported: ["S256"],
      scopes_supported: ["openid", "email", "profile"],
      token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic"],
    });
  }
  if (route === "GET /keys") return json(response, 200, { keys: [jwk] });
  if (route === "GET /authorize") {
    const wanted = asked(searchParams);
    return wanted ? send(response, 200, "text/html; charset=utf-8", page(wanted)) : send(response, 400, "text/plain", "This sign-in didn't come from the site.");
  }
  if (route === "POST /authorize") return authorize(response, await form(request));
  if (route === "POST /token") return token(request, response);
  if (route === "GET /userinfo") {
    const found = tokens.get((request.headers.authorization ?? "").replace(/^Bearer /, ""));
    return found && found.expires > Date.now() ? json(response, 200, found.about) : json(response, 401, { error: "invalid_token" });
  }
  if (request.method === "GET" && pathname.startsWith("/picture/")) {
    let letter;
    try {
      letter = [...decodeURIComponent(pathname.slice("/picture/".length))][0] ?? "?";
    } catch {
      letter = "?";
    }
    return send(response, 200, "image/svg+xml", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#0b6e4f"/><text x="32" y="43" font-family="system-ui" font-size="32" text-anchor="middle" fill="#fff">${escape(letter)}</text></svg>`);
  }
  send(response, 404, "text/plain", "Not found");
}

const server = createServer((request, response) => {
  answer(request, response).catch(() => {
    if (!response.headersSent) send(response, 400, "text/plain", "That request couldn't be read.");
  });
});
server.listen(port, () => console.log(`Practice sign-in on port ${server.address().port}`));
