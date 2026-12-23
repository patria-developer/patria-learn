// Tiptap's static renderer in its full form: built from the same extensions as the editor.
import { renderToReactElement } from "@tiptap/static-renderer/pm/react";
import { showReader } from "../shared/Reader";
import { extensions } from "./extensions";
import "./reader.css";

showReader("tiptap", (doc) => renderToReactElement({ extensions, content: doc as any }));
