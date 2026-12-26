/**
 * A member's file, as a download, for whoever may have it. To everyone else it isn't there.
 * It is never shown in the browser: it is what somebody sent, not something the server wrote.
 */
import { fileKinds } from "../../../file-kinds";
import { asDownload, downloadName, readFile } from "../../../server/files";
import { currentMember } from "../../../server/member";

const notThere = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

async function send(request: Request, params: Promise<{ id: string }>, method: "GET" | "HEAD") {
  const { id } = await params;
  // Not knowing who asks means giving what everyone may have.
  const member = await currentMember().catch(() => undefined);
  const found = await readFile(id, member);
  if (!found) return notThere();

  const etag = `"${found.id}"`;
  const headers = new Headers({
    "Content-Type": fileKinds[found.kind].type,
    "Content-Disposition": asDownload(downloadName(new URL(request.url).searchParams.get("name"), found.kind)),
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    // A browser may keep it, but has to ask before each use, so an unpublished file is gone at once.
    "Cache-Control": "private, no-cache",
    ETag: etag,
  });
  // Only after it was checked that this person may have it.
  const has = request.headers.get("if-none-match")?.split(",").map((tag) => tag.trim().replace(/^W\//, ""));
  if (has?.includes(etag)) return new Response(null, { status: 304, headers });

  // Handed on as it comes from the storage: twenty readers of a 20 MB file would otherwise be 400 MB in memory.
  const file = await found.file(method, { passedOn: true });
  // Nothing reads the rest of such an answer, and no time limit ends it: let the connection go.
  if (!file.ok) void file.body?.cancel().catch(() => {});
  if (file.status === 404) return notThere();
  if (!file.ok) throw new Error(`the image storage answered ${file.status}`);
  // No Content-Length: Next takes that header off every answer of a route. The card says how large the file is.
  return new Response(method === "HEAD" ? null : file.body, { headers });
}

type Context = { params: Promise<{ id: string }> };
export const GET = (request: Request, { params }: Context) => send(request, params, "GET");
export const HEAD = (request: Request, { params }: Context) => send(request, params, "HEAD");
