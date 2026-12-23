import { expect, test } from "vitest";
import { useTestDatabase } from "./db/for-tests";
import { members, sessions, verifications } from "./db/schema";
import { removeEndedSignIns } from "./ended-sign-ins";

test("only the ones that are over go", async () => {
  const db = await useTestDatabase();
  await db.insert(members).values({ id: "ana", name: "Ana", email: "ana@example.com" });
  const [over, open] = [new Date(Date.now() - 1000), new Date(Date.now() + 60_000)];
  await db.insert(sessions).values([{ id: "a", token: "a", memberId: "ana", expiresAt: over }, { id: "b", token: "b", memberId: "ana", expiresAt: open }]);
  await db.insert(verifications).values([{ id: "c", identifier: "c", value: "", expiresAt: over }, { id: "d", identifier: "d", value: "", expiresAt: open }]);
  expect(await removeEndedSignIns()).toBe(1);
  expect((await db.select().from(sessions)).map((row) => row.id)).toEqual(["b"]);
  expect((await db.select().from(verifications)).map((row) => row.id)).toEqual(["d"]);
});
