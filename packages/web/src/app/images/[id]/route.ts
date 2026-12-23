/** A member's picture, for whoever may see it. To everyone else it isn't there. */
import { readImage } from "../../../server/images";
import { currentMember } from "../../../server/member";

const notThere = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

async function send(request: Request, params: Promise<{ id: string }>, method: "GET" | "HEAD") {
  const { id } = await params;
  // Not knowing who asks means showing what everyone may see.
  const member = await currentMember().catch(() => undefined);
  const image = await readImage(id, member);
  if (!image) return notThere();

  const etag = `"${image.id}"`;
  const headers = new Headers({
    "Content-Type": "image/webp",
    "Content-Disposition": `inline; filename="${image.id}.webp"`,
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    // A browser may keep it, but has to ask before each use, so an unpublished picture is gone at once.
    "Cache-Control": "private, no-cache",
    ETag: etag,
  });
  // Only after it was checked that this person may see it.
  const has = request.headers.get("if-none-match")?.split(",").map((tag) => tag.trim().replace(/^W\//, ""));
  if (has?.includes(etag)) return new Response(null, { status: 304, headers });

  const file = await image.file(method);
  if (file.status === 404) return notThere();
  if (!file.ok) throw new Error(`the image storage answered ${file.status}`);
  headers.set("Content-Length", String(image.bytes));
  return new Response(method === "HEAD" ? null : await file.arrayBuffer(), { headers });
}

type Context = { params: Promise<{ id: string }> };
export const GET = (request: Request, { params }: Context) => send(request, params, "GET");
export const HEAD = (request: Request, { params }: Context) => send(request, params, "HEAD");
