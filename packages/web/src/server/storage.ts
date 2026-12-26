import { AwsClient } from "aws4fetch";
import { settings } from "./settings";

/** How long the image storage gets to answer. */
const patience = 5_000;

/**
 * One signed request to the image storage. Works with any S3-compatible storage. `path` is inside the bucket.
 *
 * With `passedOn`, the answer's body is handed on to a reader piece by piece, at the reader's own speed. Then only the
 * start of the answer has to come in time: a large file on a slow phone takes longer than that.
 */
export async function storage(method: "GET" | "HEAD" | "PUT" | "DELETE", path = "", body?: BodyInit, { passedOn = false } = {}) {
  const { S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = settings();
  const client = new AwsClient({ accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY, region: S3_REGION, service: "s3", retries: 0 });
  const address = `${S3_ENDPOINT.replace(/\/+$/, "")}/${S3_BUCKET}${path && `/${path}`}`;
  if (!passedOn) return client.fetch(address, { method, body, signal: AbortSignal.timeout(patience) });
  const stop = new AbortController();
  const late = setTimeout(() => stop.abort(new DOMException("The image storage took too long to answer.", "TimeoutError")), patience);
  try {
    return await client.fetch(address, { method, body, signal: stop.signal });
  } finally {
    clearTimeout(late);
  }
}

/** Whether the bucket for images is there and we may use it. */
export async function bucketExists(): Promise<boolean> {
  const { status } = await storage("HEAD");
  if (status === 404) return false;
  if (status >= 200 && status < 300) return true;
  throw new Error(status === 403 ? "the image storage refused the access key" : `the image storage answered ${status}`);
}
