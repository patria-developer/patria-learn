import { useCallback, useRef, useState, type ReactNode } from "react";
import "./theme.css";

export type Actions = Record<"bold" | "italic" | "link" | "bullets" | "numbers" | "undo" | "redo", () => void>;

const BUTTONS: [keyof Actions, string, ReactNode][] = [
  ["bold", "Bold", <b>B</b>],
  ["italic", "Italic", <i>I</i>],
  ["link", "Link", "Link"],
  ["bullets", "Bullets", "Bullets"],
  ["numbers", "Numbers", "Numbers"],
  ["undo", "Undo", "↶"],
  ["redo", "Redo", "↷"],
];

export const storageKey = (name: string) => `trial:${name}`;

export function readStored(name: string): { doc?: unknown; problem?: string } {
  const text = localStorage.getItem(storageKey(name));
  if (text === null) return {};
  try {
    return { doc: JSON.parse(text) };
  } catch {
    return { problem: "The saved lesson isn't readable. It was left as it is." };
  }
}

/** Saves a moment after the last change, so typing doesn't pay for it on every key. */
export function useSaved(name: string) {
  const [json, setJson] = useState(() => localStorage.getItem(storageKey(name)) ?? "");
  const timer = useRef<number>(undefined);
  const save = useCallback(
    (read: () => unknown) => {
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        const text = JSON.stringify(read());
        localStorage.setItem(storageKey(name), text);
        setJson(text);
      }, 250);
    },
    [name],
  );
  return { json, save };
}

function pretty(json: string) {
  try {
    return JSON.stringify(JSON.parse(json), null, 2);
  } catch {
    return json;
  }
}

export function Shell(props: { name: string; title: string; json: string; problem?: string; actions?: Actions; children: ReactNode }) {
  return (
    <main className="wrap">
      <h1>{props.title} trial</h1>
      <div className="frame">
        <div className="ed-bar" role="toolbar" aria-label="Formatting">
          {BUTTONS.map(([id, label, face]) => (
            <button key={id} type="button" aria-label={label} title={label} onMouseDown={(e) => e.preventDefault()} onClick={() => props.actions?.[id]()}>
              {face}
            </button>
          ))}
          <span className="grow" />
          <a href={`./${props.name}-reader.html`}>Reader view</a>
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem(storageKey(props.name));
              location.reload();
            }}
          >
            Start over
          </button>
        </div>
        {props.problem && (
          <p className="problem" role="alert">
            {props.problem}
          </p>
        )}
        <div className="ed-area">{props.children}</div>
      </div>
      <h2>The saved JSON</h2>
      <pre className="json" tabIndex={0} aria-label="The saved JSON">
        {props.json ? pretty(props.json) : "Nothing saved yet."}
      </pre>
    </main>
  );
}
