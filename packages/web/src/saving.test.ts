import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Saver, type SaveState, type Sending, type Sent } from "./saving";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** Keeps the rules of `server/writing.ts`, and can lose what goes to it and what comes back. */
class PretendServer {
  value = "start";
  revision = 0;
  lastSave = "";
  status: "draft" | "published" | "gone" = "draft";
  signedIn = true;
  /** What happens to the next requests: lost on the way there, or on the way back. */
  next: ("lost" | "answer-lost" | undefined)[] = [];
  delay = 50;
  log: string[] = [];
  asked = 0;
  send = async (value: string, { revision, save, by }: Sending): Promise<Sent<object>> => {
    this.asked++;
    const trouble = this.next.shift();
    await new Promise((done) => setTimeout(done, this.delay));
    if (trouble === "lost") return { ok: false, why: "offline" };
    const answer = this.decide(value, revision, save, by);
    await new Promise((done) => setTimeout(done, this.delay));
    return trouble === "answer-lost" ? { ok: false, why: "offline" } : answer;
  };
  private decide(value: string, revision: number, save: string, by: string): Sent<object> {
    if (!this.signedIn) return { ok: false, why: "signed-out" };
    if (this.status === "gone") return { ok: false, why: "gone" };
    if (this.lastSave === save) return { ok: true, revision: revision + 1 };
    if (this.status === "published" && by !== "hand") return { ok: false, why: "published" };
    if (this.revision !== revision) return { ok: false, why: "changed" };
    if (value === "") return { ok: false, why: "invalid" };
    this.log.push(value);
    Object.assign(this, { value, lastSave: save });
    return { ok: true, revision: ++this.revision };
  }
  /** Another tab saves. */
  elsewhere(value: string) {
    Object.assign(this, { value, lastSave: "another tab" });
    this.revision++;
  }
}

function open(server: PretendServer, itself = true) {
  const states: SaveState[] = [{ kind: "saved" }];
  const saver = new Saver<string>({ revision: server.revision, itself, send: server.send, onState: (state) => void states.push(state) });
  return { saver, states, now: () => states.at(-1)! };
}
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

test("a draft is saved a second after the last change, and says so only then", async () => {
  const server = new PretendServer();
  const { saver, states, now } = open(server);
  saver.change("a");
  await wait(900);
  saver.change("ab");
  await wait(990);
  expect(server.log).toEqual([]);
  expect(now()).toEqual({ kind: "unsaved" });
  await wait(20);
  expect(now()).toEqual({ kind: "saving" });
  await wait(100);
  expect(server.log).toEqual(["ab"]);
  expect(now()).toEqual({ kind: "saved" });
  expect(states.map(({ kind }) => kind)).toEqual(["saved", "unsaved", "unsaved", "saving", "saved"]);
});

test("a site opened over plain http, where a browser has no `randomUUID`, saves too", async () => {
  const { getRandomValues } = crypto;
  vi.stubGlobal("crypto", { getRandomValues: getRandomValues.bind(crypto) });
  const server = new PretendServer();
  const { saver } = open(server);
  for (const text of ["a", "b"]) {
    saver.change(text);
    await wait(1_200);
  }
  vi.unstubAllGlobals();
  expect(server.log).toEqual(["a", "b"]);
  expect(server.lastSave).toMatch(/^[0-9a-f]{32}$/);
});

test("someone who never stops typing is saved every 5 seconds", async () => {
  const server = new PretendServer();
  const { saver } = open(server);
  for (let letter = 1; letter <= 120; letter++) {
    saver.change("x".repeat(letter));
    await wait(100);
  }
  expect(server.log.length).toBeGreaterThanOrEqual(2);
  await wait(2_000);
  expect(server.value).toBe("x".repeat(120));
});

test("a published course waits for the button, also when the page goes away", async () => {
  const server = new PretendServer();
  server.status = "published";
  const { saver, now } = open(server, false);
  saver.change("new");
  await saver.leave();
  await wait(60_000);
  expect(server.log).toEqual([]);
  expect(now()).toEqual({ kind: "unsaved" });
  expect(saver.unsaved).toBe(true);
  void saver.saveNow();
  await wait(200);
  expect(server.log).toEqual(["new"]);
  expect(now()).toEqual({ kind: "saved" });
});

test("published in another tab: the text waits for the button from then on", async () => {
  const server = new PretendServer();
  const { saver, now } = open(server);
  server.status = "published";
  saver.change("new");
  await wait(1_200);
  expect(now()).toEqual({ kind: "unsaved" });
  saver.change("newer");
  await wait(60_000);
  expect(server.log).toEqual([]);
  expect(server.asked, "it asks once and then leaves it to the button").toBe(1);
  void saver.saveNow();
  await wait(200);
  expect(server.log).toEqual(["newer"]);
});

test("a lost answer isn't taken for a change by someone else", async () => {
  const server = new PretendServer();
  const { saver, states, now } = open(server);
  server.next = ["answer-lost"];
  saver.change("one");
  await wait(1_200);
  expect(server.value).toBe("one");
  expect(now()).toEqual({ kind: "retrying" });
  saver.change("two");
  await wait(10_000);
  expect(server.log).toEqual(["one", "two"]);
  expect(now()).toEqual({ kind: "saved" });
  expect(states.some(({ kind }) => kind === "problem")).toBe(false);
});

test("without a connection it tries after 2, 5, 10 and then every 30 seconds", async () => {
  const server = new PretendServer();
  server.next = Array(7).fill("lost");
  server.delay = 0;
  const sent: number[] = [];
  const real = server.send;
  server.send = (...all) => (sent.push(Date.now()), real(...all));
  const start = Date.now();
  open(server).saver.change("a");
  await wait(200_000);
  expect(sent.map((time) => Math.round((time - start) / 1000))).toEqual([1, 3, 8, 18, 48, 78, 108, 138]);
  expect(server.value).toBe("a");
});

test("changed somewhere else: nothing is overwritten, and it stops", async () => {
  const server = new PretendServer();
  const { saver, now } = open(server);
  server.elsewhere("theirs");
  saver.change("mine");
  await wait(1_200);
  expect(now()).toEqual({ kind: "problem", why: "changed", final: true });
  saver.change("mine again");
  await saver.saveNow();
  await wait(60_000);
  expect(server.value).toBe("theirs");
  expect(saver.unsaved).toBe(true);
});

test("signed out: the text stays, and goes out once they are back", async () => {
  const server = new PretendServer();
  const { saver, now } = open(server);
  server.signedIn = false;
  saver.change("text");
  await wait(1_200);
  expect(now()).toEqual({ kind: "problem", why: "signed-out", final: false });
  server.signedIn = true;
  void saver.leave();
  await wait(200);
  expect(server.value).toBe("text");
  expect(now()).toEqual({ kind: "saved" });
});

test("something the server refuses can be put right", async () => {
  const server = new PretendServer();
  const { saver, now } = open(server);
  saver.change("");
  await wait(1_200);
  expect(now()).toEqual({ kind: "problem", why: "invalid", final: false });
  saver.change("a title");
  await wait(1_200);
  expect(now()).toEqual({ kind: "saved" });
});

test("typed on while the server refused: the newer text is the one that counts", async () => {
  const server = new PretendServer();
  const { saver, now } = open(server);
  saver.change("");
  await wait(1_050);
  saver.change("typed meanwhile");
  await wait(5_000);
  expect(server.value).toBe("typed meanwhile");
  expect(now()).toEqual({ kind: "saved" });
});

test("the button counts, also when it's pressed while a save is on its way", async () => {
  const server = new PretendServer();
  server.status = "published";
  const { saver, now } = open(server, false);
  saver.change("one");
  void saver.saveNow();
  await wait(50);
  saver.change("two");
  void saver.saveNow();
  await wait(500);
  expect(server.log).toEqual(["one", "two"]);
  expect(now()).toEqual({ kind: "saved" });
});

test("a button pressed with nothing to save isn't a yes to what is typed later", async () => {
  for (const pressed of ["before", "during a save"]) {
    const server = new PretendServer();
    const { saver, now } = open(server);
    if (pressed === "during a save") {
      saver.change("one");
      await wait(1_050);
    }
    void saver.saveNow();
    await wait(500);
    server.status = "published";
    const before = [...server.log];
    saver.change("half a sentence");
    await wait(60_000);
    expect(server.log, pressed).toEqual(before);
    expect(now(), pressed).toEqual({ kind: "unsaved" });
  }
});

test("after a bad patch the next trouble starts again at 2 seconds", async () => {
  const server = new PretendServer();
  server.delay = 0;
  server.next = ["lost", "lost", "lost", undefined, "lost"];
  const { saver } = open(server);
  saver.change("one");
  await wait(20_000);
  expect(server.log).toEqual(["one"]);
  saver.change("two");
  await wait(1_000 + 2_100);
  expect(server.log).toEqual(["one", "two"]);
});

test("a newer version from the server is only taken over when nothing would be lost", async () => {
  const server = new PretendServer();
  const { saver, now } = open(server);
  server.elsewhere("theirs");
  saver.change("mine");
  expect(saver.startFrom(1)).toBe(false);
  await wait(1_200);
  expect(now()).toMatchObject({ why: "changed" });

  const other = open(server);
  server.elsewhere("theirs too");
  expect(other.saver.startFrom(1)).toBe(false);
  expect(other.saver.startFrom(2)).toBe(true);
  other.saver.change("on top");
  await wait(1_200);
  expect(server.value).toBe("on top");
});

describe("whatever happens on the way", () => {
  /** The same numbers for the same seed, so a failure can be run again. */
  const dice = (seed: number) => () => ((seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647);

  test("the last text ends up on the server, once, and Saved is never said too early", async () => {
    for (let seed = 1; seed <= 1_500; seed++) {
      const roll = dice(seed);
      const server = new PretendServer();
      server.delay = roll() * 2_000;
      server.next = Array.from({ length: 12 }, () => (["lost", "answer-lost", undefined, undefined] as const)[Math.floor(roll() * 4)]);
      const itself = roll() < 0.7;
      if (!itself) server.status = "published";
      let typed = "start";
      const saver = new Saver<string>({
        revision: 0,
        itself,
        send: server.send,
        onState: ({ kind }) => kind === "saved" && expect(server.value, `seed ${seed}`).toBe(typed),
      });
      for (let step = 0; step < 15; step++) {
        const chance = roll();
        if (chance < 0.7) saver.change((typed = `${seed}.${step}`));
        else if (chance < 0.85) void saver.leave();
        else void saver.saveNow();
        await wait(roll() * 4_000);
      }
      void saver.saveNow();
      await wait(600_000);
      void saver.saveNow();
      await wait(600_000);
      expect(server.value, `seed ${seed}`).toBe(typed);
      expect(saver.unsaved, `seed ${seed}`).toBe(false);
      expect(new Set(server.log).size, `seed ${seed}: saved twice`).toBe(server.log.length);
    }
  }, 60_000);

  test("a change from another tab is never overwritten", async () => {
    for (let seed = 1; seed <= 1_500; seed++) {
      const roll = dice(seed);
      const server = new PretendServer();
      server.delay = roll() * 2_000;
      server.next = Array.from({ length: 6 }, () => (["lost", "answer-lost", undefined] as const)[Math.floor(roll() * 3)]);
      const { saver, now } = open(server);
      const when = Math.floor(roll() * 10);
      for (let step = 0; step < 10; step++) {
        if (step === when) server.elsewhere("theirs");
        saver.change(`${seed}.${step}`);
        await wait(roll() * 4_000);
      }
      await wait(600_000);
      expect(server.value, `seed ${seed}`).toBe("theirs");
      expect(now(), `seed ${seed}`).toEqual({ kind: "problem", why: "changed", final: true });
      expect(saver.unsaved).toBe(true);
    }
  }, 60_000);
});

test("a saver that is stopped sends nothing more and says nothing more", async () => {
  // Waiting for its next try, and with a request on its way.
  for (const stopAfter of [1_500, 1_020]) {
    const server = new PretendServer();
    server.next = ["lost"];
    const { saver, states } = open(server);
    saver.change("thrown away");
    await wait(stopAfter);
    saver.stop();
    const told = states.length;
    await wait(60_000);
    await saver.saveNow();
    await saver.leave();
    expect(server.asked).toBe(1);
    expect(server.log).toEqual([]);
    expect(states).toHaveLength(told);
  }
});
