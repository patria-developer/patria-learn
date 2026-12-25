/**
 * Saves what someone is writing, without losing or overwriting anything. Knows nothing about pages, so it can be tested
 * with a pretend clock. The server's side of this is in `server/writing.ts`.
 *
 * - One save at a time. What changes meanwhile goes with the next one.
 * - When no answer comes back, the server may have saved it all the same. So the very same save is sent again until there
 *   is an answer, and only then the newer text.
 */
import type { Reason } from "./server/api";

/** What stands between the writer and "Saved". */
export type SaveProblem = Reason | "blocked";
export type SaveState =
  | { kind: "saved" }
  /** Changed, and either waiting for the timer or for the button. */
  | { kind: "unsaved" }
  | { kind: "saving" }
  /** The connection or the server failed. It tries again by itself. */
  | { kind: "retrying" }
  /** `final`: nothing on this page can be saved any more. Otherwise a change or another try can help. */
  | { kind: "problem"; why: SaveProblem; final: boolean };
export type Sending = { revision: number; save: string; by: "itself" | "hand" };
export type Sent<Result> = ({ ok: true; revision: number } & Result) | { ok: false; why: SaveProblem | "offline" };

/** After this long without a change, and at the latest this long after the first one. */
const quiet = 1_000;
const latest = 5_000;
const retries = [2_000, 5_000, 10_000, 30_000];
/** Not `randomUUID`: a browser only has that on https and on this PC, and the site can also be opened over a home network. */
export const newSave = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");

const final: ReadonlySet<SaveProblem> = new Set(["gone", "changed"]);

type Options<Value, Result> = {
  revision: number;
  /** Whether it saves by itself. A published course doesn't. */
  itself: boolean;
  /** Sends one save. Never throws: no connection is `offline`. */
  send: (value: Value, sending: Sending) => Promise<Sent<Result>>;
  onState: (state: SaveState) => void;
  /** The server saved `value`. The page may have changed since. */
  onSaved?: (value: Value, result: Result) => void;
};

export class Saver<Value, Result = object> {
  /** The one the server had when it last answered. */
  revision: number;
  private itself: boolean;
  /** Changed since it was last sent. */
  private waiting: { value: Value } | undefined;
  /** Sent, and no answer yet that says whether it was saved. */
  private open: { value: Value; sending: Sending } | undefined;
  private busy = false;
  private stopped = false;
  /** Given up with `stop`: whatever answer is still on its way, the page hears no more of it. */
  dropped = false;
  private byHand = false;
  private tries = 0;
  private firstChange: number | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: Options<Value, Result>) {
    this.revision = options.revision;
    this.itself = options.itself;
  }

  /** Whether leaving the page now would lose something. */
  get unsaved() {
    return this.waiting !== undefined || this.open !== undefined;
  }

  change(value: Value) {
    this.waiting = { value };
    if (this.stopped) return;
    this.firstChange ??= Date.now();
    if (this.busy) return;
    // While an old save is still open, that one goes first, at its own time.
    if (this.open) return;
    this.tell({ kind: "unsaved" });
    if (this.itself) this.at(Math.max(0, Math.min(quiet, this.firstChange + latest - Date.now())));
  }

  /** The button. Also for "try again". */
  async saveNow() {
    if (this.stopped) return;
    this.byHand = true;
    await this.go();
  }

  /** The page is going away or out of sight: don't wait for the timer. Does nothing when only the button may save. */
  async leave() {
    if (this.stopped || !this.itself) return;
    await this.go();
  }

  /** The course was published or taken off since the page opened. */
  setItself(itself: boolean) {
    this.itself = itself;
    if (this.waiting && !this.busy && !this.stopped) this.change(this.waiting.value);
  }

  /** The page got a newer version from the server. Only taken over when nothing would be lost. */
  startFrom(revision: number) {
    if (this.unsaved || this.busy || this.stopped || revision <= this.revision) return false;
    this.revision = revision;
    return true;
  }

  /** For good: nothing more is sent. A save that is on its way may still arrive. */
  stop() {
    this.stopped = this.dropped = true;
    clearTimeout(this.timer);
  }

  private at(wait: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.go(), wait);
  }

  private tell(state: SaveState) {
    if (!this.dropped) this.options.onState(state);
  }

  private async go(): Promise<void> {
    clearTimeout(this.timer);
    if (this.busy || this.stopped) return;
    if (!this.open) {
      // Pressed with nothing to save. That isn't a yes to what is typed later.
      if (!this.waiting) return void (this.byHand = false);
      this.open = { value: this.waiting.value, sending: { revision: this.revision, save: newSave(), by: this.byHand ? "hand" : "itself" } };
      this.waiting = undefined;
      this.firstChange = undefined;
      this.byHand = false;
    }
    const { value, sending } = this.open;
    this.busy = true;
    this.tell({ kind: "saving" });
    const answer = await this.options.send(value, sending);
    this.busy = false;

    if (answer.ok) {
      this.open = undefined;
      this.tries = 0;
      this.revision = answer.revision;
      this.options.onSaved?.(value, answer);
      if (!this.waiting) {
        this.byHand = false;
        return this.tell({ kind: "saved" });
      }
      // The button was pressed while this one was on its way.
      if (this.byHand) return this.go();
      return this.change(this.waiting.value);
    }

    if (answer.why === "offline" || answer.why === "failed") {
      this.tell({ kind: "retrying" });
      this.at(retries[Math.min(this.tries++, retries.length - 1)]!);
      return;
    }
    this.tries = 0;
    // The server said no, so it saved nothing. What was sent is what's waiting, unless there's something newer.
    this.open = undefined;
    const newer = this.waiting;
    this.waiting ??= { value };
    this.byHand = false;
    if (answer.why === "published") {
      this.itself = false;
      return this.tell({ kind: "unsaved" });
    }
    this.stopped = final.has(answer.why);
    this.tell({ kind: "problem", why: answer.why, final: this.stopped });
    // What was typed meanwhile may have put it right.
    if (newer) this.change(newer.value);
  }
}
