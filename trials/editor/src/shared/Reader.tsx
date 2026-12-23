import { Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { readStored } from "./Shell";
import "./theme.css";

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <p className="problem">This lesson can't be shown.</p> : this.props.children;
  }
}

/** The page around a reader view. The renderer is the only part that differs. */
export function showReader(name: string, render: (doc: unknown) => ReactNode) {
  const { doc, problem } = readStored(name);
  const Lesson = () => <>{render(doc)}</>;
  createRoot(document.getElementById("root")!).render(
    <main className="wrap">
      <p>
        <a href={`./${name}.html`}>Back to the editor</a>
      </p>
      <article className="frame ed-area ed">
        {problem ?? (doc ? <Guard><Lesson /></Guard> : <p>Nothing to read yet. Write something in the editor first.</p>)}
      </article>
    </main>,
  );
}
