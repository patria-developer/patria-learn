import type { ReactNode } from "react";
import { safeImage, safeLink } from "../shared/safe";
import { Video } from "../shared/Video";

/** Our own reader: the stored blocks as React elements, with nothing from the editor. */
type Inline = { type?: string; text?: string; styles?: Record<string, unknown>; href?: unknown; content?: Inline[] };
type Block = { type?: string; props?: Record<string, unknown>; content?: Inline[] | string; children?: Block[] };

function inline(content: unknown): ReactNode {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return null;
  return content.map((part: Inline, i) => {
    if (part?.type === "link") {
      const href = safeLink(part.href);
      return href ? <a key={i} href={href} rel="noopener noreferrer nofollow">{inline(part.content)}</a> : <span key={i}>{inline(part.content)}</span>;
    }
    let out: ReactNode = typeof part?.text === "string" ? part.text : "";
    if (part?.styles?.bold) out = <strong>{out}</strong>;
    if (part?.styles?.italic) out = <em>{out}</em>;
    return <span key={i}>{out}</span>;
  });
}

function one(block: Block): ReactNode {
  switch (block.type) {
    case "paragraph": return <p>{inline(block.content)}</p>;
    case "heading": return block.props?.level === 3 ? <h3>{inline(block.content)}</h3> : <h2>{inline(block.content)}</h2>;
    case "codeBlock": return <pre tabIndex={0}><code>{inline(block.content)}</code></pre>;
    case "callout": return <div className="callout">{inline(block.content)}</div>;
    case "youtube": return <Video id={block.props?.videoId} />;
    case "image": {
      const src = safeImage(block.props?.url);
      return src ? <img src={src} alt={String(block.props?.caption ?? "")} loading="lazy" /> : <p className="broken">This image can't be shown.</p>;
    }
    // A block from a newer editor: say so, and keep whatever text it holds.
    default: return <div className="broken">This part can't be shown yet. {inline(block.content)}</div>;
  }
}

/** BlockNote stores list items side by side, so neighbours are gathered into one list. */
function blocks(list: unknown): ReactNode {
  if (!Array.isArray(list)) return null;
  const out: ReactNode[] = [];
  for (let i = 0; i < list.length; ) {
    const block = list[i] as Block;
    const type = block?.type;
    if (type === "bulletListItem" || type === "numberedListItem") {
      const items: ReactNode[] = [];
      const key = i;
      for (; (list[i] as Block)?.type === type; i++) {
        const item = list[i] as Block;
        items.push(<li key={i}>{inline(item.content)}{blocks(item.children)}</li>);
      }
      out.push(type === "bulletListItem" ? <ul key={key}>{items}</ul> : <ol key={key}>{items}</ol>);
    } else {
      if (block && typeof block === "object")
        out.push(<div key={i}>{one(block)}{Array.isArray(block.children) && block.children.length > 0 && <div className="nested">{blocks(block.children)}</div>}</div>);
      i++;
    }
  }
  return out;
}

export const renderLesson = (doc: unknown) => blocks(doc);
