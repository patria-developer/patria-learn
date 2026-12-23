import type { ReactNode } from "react";
import { safeImage, safeLink } from "../shared/safe";
import { Video } from "../shared/Video";

/** Our own reader: the stored JSON as React elements, with nothing from the editor. */
type Mark = { type?: string; attrs?: Record<string, unknown> };
type Node = { type?: string; text?: string; attrs?: Record<string, unknown>; marks?: Mark[]; content?: Node[] };

function text(node: Node): ReactNode {
  let out: ReactNode = typeof node.text === "string" ? node.text : "";
  for (const mark of node.marks ?? []) {
    if (mark.type === "bold") out = <strong>{out}</strong>;
    else if (mark.type === "italic") out = <em>{out}</em>;
    else if (mark.type === "link") {
      const href = safeLink(mark.attrs?.href);
      if (href) out = <a href={href} rel="noopener noreferrer nofollow">{out}</a>;
    }
  }
  return out;
}

const children = (node: Node) => (Array.isArray(node.content) ? node.content.map((child, i) => <Block key={i} node={child} />) : null);

function Block({ node }: { node: Node }): ReactNode {
  if (!node || typeof node !== "object") return null;
  switch (node.type) {
    case "text": return text(node);
    case "hardBreak": return <br />;
    case "paragraph": return <p>{children(node)}</p>;
    case "heading": return node.attrs?.level === 3 ? <h3>{children(node)}</h3> : <h2>{children(node)}</h2>;
    case "bulletList": return <ul>{children(node)}</ul>;
    case "orderedList": return <ol start={typeof node.attrs?.start === "number" ? node.attrs.start : 1}>{children(node)}</ol>;
    case "listItem": return <li>{children(node)}</li>;
    case "codeBlock": return <pre tabIndex={0}><code>{children(node)}</code></pre>;
    case "callout": return <div className="callout">{children(node)}</div>;
    case "youtube": return <Video id={node.attrs?.videoId} />;
    case "image": {
      const src = safeImage(node.attrs?.src);
      return src ? <img src={src} alt={String(node.attrs?.alt ?? "")} loading="lazy" /> : <p className="broken">This image can't be shown.</p>;
    }
    case "doc": return children(node);
    // A block from a newer editor: say so, and keep whatever text it holds.
    default: return <div className="broken">This part can't be shown yet.{children(node)}</div>;
  }
}

export const renderLesson = (doc: unknown) => <Block node={doc as Node} />;
