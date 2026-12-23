import { bucketExists, storage } from "../server/storage";

/** Makes the bucket for images when it isn't there. Tries again for `patience` milliseconds, because a storage that just started can answer late. */
export async function ensureBucket(patience = 20_000): Promise<string> {
  const deadline = Date.now() + patience;
  for (;;) {
    try {
      if (await bucketExists()) return "The bucket for images is there.";
      const { ok, status } = await storage("PUT");
      // 409: something else made it in the meantime.
      if (!ok && status !== 409) throw new Error(`The image storage answered ${status} when asked to make the bucket.`);
      return "Made the bucket for images.";
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await new Promise((done) => setTimeout(done, patience / 20));
    }
  }
}
