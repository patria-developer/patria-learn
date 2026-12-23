import { listTopics } from "./topics";
import { bucketExists } from "./storage";
import { whatWentWrong } from "./what-went-wrong";

/** Which version is running. Set when the image is built. */
export const version = process.env.APP_VERSION ?? "dev";

/** Whether the site can reach what it needs. The reason for a failure goes to the server log, not to visitors. */
export async function health() {
  const works = async (name: string, check: () => Promise<unknown>) => {
    try {
      if ((await check()) !== false) return true;
      console.error(`Health: ${name} isn't set up`);
    } catch (error) {
      console.error(`Health: ${name} failed:`, whatWentWrong(error));
    }
    return false;
  };
  const [database, images] = await Promise.all([works("database", listTopics), works("image storage", bucketExists)]);
  return { ok: database && images, version, database, images };
}
