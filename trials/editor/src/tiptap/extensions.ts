import Image from "@tiptap/extension-image";
import StarterKit from "@tiptap/starter-kit";
import { Callout } from "./callout";
import { Youtube } from "./youtube";

/** Everything that can be in a lesson. The editor and the schema-based renderer both read this. */
export const extensions = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    blockquote: false,
    horizontalRule: false,
    strike: false,
    underline: false,
    code: false,
    link: { openOnClick: false, defaultProtocol: "https" },
  }),
  Image,
  Callout,
  Youtube,
];
