/** An image storage inside the test: a real HTTP server that answers PUT, GET, HEAD and DELETE from memory. */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export async function startTestStorage() {
  const files = new Map<string, Buffer>();
  const asked: string[] = [];
  /** Set to make the requests of one method fail, or to look around while one is answered. */
  const when: { fail?: string; on?: (method: string) => unknown } = {};
  const server = createServer(async (request, response) => {
    const id = request.url!.split("/").pop()!;
    const method = request.method!;
    const parts: Buffer[] = [];
    for await (const part of request) parts.push(part);
    asked.push(`${method} ${id}`);
    await when.on?.(method);
    if (when.fail === method) return void response.writeHead(500).end();
    if (method === "PUT") files.set(id, Buffer.concat(parts));
    else if (method === "DELETE") files.delete(id);
    else if (!files.has(id)) return void response.writeHead(404).end();
    else return void response.writeHead(200, { "content-length": files.get(id)!.length }).end(method === "GET" ? files.get(id) : undefined);
    response.writeHead(method === "DELETE" ? 204 : 200).end();
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const settings = {
    SITE_ADDRESS: "http://site.test",
    S3_ENDPOINT: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    S3_REGION: "us-east-1",
    S3_BUCKET: "images",
    S3_ACCESS_KEY_ID: "test",
    S3_SECRET_ACCESS_KEY: "test",
  };
  return {
    files,
    asked,
    when,
    settings,
    reset() {
      files.clear();
      asked.length = 0;
      delete when.fail;
      delete when.on;
    },
    stop: () => new Promise((done) => server.close(done)),
  };
}
