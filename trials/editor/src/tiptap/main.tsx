import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { useState } from "react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { askLink } from "../shared/ask";
import { readStored, Shell, useSaved, type Actions } from "../shared/Shell";
import { extensions } from "./extensions";
import { Slash } from "./slash";
import "./theme.css";

// ?raw switches the guard off, to see what the library does on its own.
const raw = new URLSearchParams(location.search).has("raw");
const stored = readStored("tiptap");
let broken = Boolean(stored.problem);

function App() {
  const [problem, setProblem] = useState(stored.problem);
  const { json, save } = useSaved("tiptap");
  const editor = useEditor({
    extensions: [...extensions, Slash, Placeholder.configure({ placeholder: "Write, or type / for blocks" })],
    content: (stored.doc as object | undefined) ?? "",
    enableContentCheck: !raw,
    onContentError: ({ editor }) => {
      // Saving now would replace the lesson with what was left of it.
      broken = true;
      editor.setEditable(false, false);
      setProblem("This lesson has something this editor doesn't know. It can't be edited here, and the saved copy is untouched.");
    },
    editorProps: { attributes: { class: "ed", role: "textbox", "aria-multiline": "true", "aria-label": "Lesson text" } },
    onUpdate: ({ editor }) => {
      if (!broken) save(() => editor.getJSON());
    },
  });

  const chain = () => editor.chain().focus();
  const actions: Actions = {
    bold: () => chain().toggleBold().run(),
    italic: () => chain().toggleItalic().run(),
    link: async () => {
      const href = await askLink();
      if (!href) return editor.view.focus();
      if (editor.state.selection.empty) chain().insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
      else chain().setLink({ href }).run();
    },
    bullets: () => chain().toggleBulletList().run(),
    numbers: () => chain().toggleOrderedList().run(),
    undo: () => chain().undo().run(),
    redo: () => chain().redo().run(),
  };

  return (
    <Shell name="tiptap" title="Tiptap" json={json} problem={problem} actions={actions}>
      <EditorContent editor={editor} />
    </Shell>
  );
}

// ?strict runs React's double-mount check (development server only).
const strict = new URLSearchParams(location.search).has("strict");
createRoot(document.getElementById("root")!).render(strict ? <StrictMode><App /></StrictMode> : <App />);
