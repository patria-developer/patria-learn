// Tiptap's static renderer in its light form: a mapping we write, and no editor extensions.
import { renderJSONContentToReactElement } from "@tiptap/static-renderer/json/react";
import { createElement, type ReactNode } from "react";
import { showReader } from "../shared/Reader";
import { Video } from "../shared/Video";
import "./reader.css";

type Props = { node: any; children?: ReactNode };
const tag = (name: string, props?: object) => ({ children }: Props) => createElement(name, props, children);

const render = renderJSONContentToReactElement({
  nodeMapping: {
    doc: ({ children }: Props) => <>{children}</>,
    paragraph: tag("p"),
    heading: ({ node, children }: Props) => createElement(node.attrs?.level === 3 ? "h3" : "h2", null, children),
    bulletList: tag("ul"),
    orderedList: tag("ol"),
    listItem: tag("li"),
    codeBlock: tag("pre"),
    callout: tag("div", { className: "callout" }),
    youtube: ({ node }: Props) => <Video id={node.attrs?.videoId} />,
    image: ({ node }: Props) => <img src={node.attrs?.src} alt="" />,
    hardBreak: () => <br />,
    text: ({ node }: Props) => node.text,
  },
  markMapping: {
    bold: tag("strong"),
    italic: tag("em"),
    link: ({ mark, children }: any) => <a href={mark.attrs?.href}>{children}</a>,
  },
});

showReader("tiptap", (doc) => render({ content: doc as any }));
