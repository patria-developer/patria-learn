import { beforeEach, expect, test, vi } from "vitest";
import { bucketExists, storage } from "../server/storage";
import { ensureBucket } from "./bucket";

vi.mock("../server/storage", () => ({ bucketExists: vi.fn(), storage: vi.fn() }));
const exists = vi.mocked(bucketExists);
const request = vi.mocked(storage);
beforeEach(() => vi.resetAllMocks());

test("a storage that answers late gets another try", async () => {
  exists.mockRejectedValueOnce(new Error("The operation was aborted due to timeout")).mockResolvedValue(false);
  request.mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValue(new Response(null, { status: 200 }));
  expect(await ensureBucket(1_000)).toBe("Made the bucket for images.");
  expect(exists).toHaveBeenCalledTimes(3);
});

test("a bucket that is there, or that something else just made, is fine", async () => {
  exists.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  request.mockResolvedValue(new Response(null, { status: 409 }));
  expect(await ensureBucket(0)).toBe("The bucket for images is there.");
  expect(await ensureBucket(0)).toBe("Made the bucket for images.");
});

test("it gives up in the end and says why", async () => {
  exists.mockRejectedValue(new Error("the image storage refused the access key"));
  await expect(ensureBucket(20)).rejects.toThrow("refused the access key");
});
