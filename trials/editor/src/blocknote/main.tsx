import { BlockNoteEditor } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import "@blocknote/mantine/style.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { askLink } from "../shared/ask";
import { readStored, Shell, useSaved, type Actions } from "../shared/Shell";
import { schema, type LessonEditor } from "./schema";
import { SlashMenu } from "./slash";
import { theme } from "./theme";
import "./theme.css";

// ?raw switches the guard off, to see what the library does on its own.
const raw = new URLSearchParams(location.search).has("raw");
const stored = readStored("blocknote");

function create(initialContent: unknown) {
  return BlockNoteEditor.create({
    // By default, pasted plain text is read as Markdown, so a line like <div>Hello</div> loses its tags.
    pasteHandler: raw
      ? undefined
      : ({ defaultPasteHandler }) => defaultPasteHandler({ prioritizeMarkdownOverHTML: false, plainTextAsMarkdown: false }),
    schema,
    initialContent: initialContent as any,
    placeholders: { default: "Write, or type / for blocks", emptyDocument: "Write, or type / for blocks" },
    domAttributes: { editor: { class: "ed", "aria-label": "Lesson text", "aria-multiline": "true" } },
  }) as LessonEditor;
}

let problem = stored.problem;
let editor: LessonEditor;
try {
  const doc = stored.doc as unknown[] | undefined;
  editor = create(Array.isArray(doc) && doc.length === 0 ? undefined : doc);
} catch (error) {
  if (raw) throw error;
  problem = "This lesson has something this editor doesn't know. It can't be edited here, and the saved copy is untouched.";
  editor = create(undefined);
  editor.isEditable = false;
}

function App() {
  const { json, save } = useSaved("blocknote");
  const toggle = (type: "bulletListItem" | "numberedListItem") => {
    const block = editor.getTextCursorPosition().block;
    editor.updateBlock(block, { type: block.type === type ? "paragraph" : type });
    editor.focus();
  };
  const actions: Actions = {
    bold: () => editor.toggleStyles({ bold: true }),
    italic: () => editor.toggleStyles({ italic: true }),
    link: async () => {
      const href = await askLink();
      editor.focus();
      if (href) editor.createLink(href, editor.getSelectedText() || href);
    },
    bullets: () => toggle("bulletListItem"),
    numbers: () => toggle("numberedListItem"),
    undo: () => editor.undo(),
    redo: () => editor.redo(),
  };

  return (
    <Shell name="blocknote" title="BlockNote" json={json} problem={problem} actions={actions}>
      {/* Only the / menu stays on, so both trials offer the same things. */}
      <BlockNoteView
        editor={editor}
        theme={theme}
        slashMenu={false}
        formattingToolbar={false}
        linkToolbar={false}
        sideMenu={false}
        filePanel={false}
        tableHandles={false}
        emojiPicker={false}
        onChange={() => {
          if (!problem) save(() => editor.document);
        }}
      >
        <SlashMenu editor={editor} />
      </BlockNoteView>
    </Shell>
  );
}

// ?strict runs React's double-mount check (development server only).
const strict = new URLSearchParams(location.search).has("strict");
createRoot(document.getElementById("root")!).render(strict ? <StrictMode><App /></StrictMode> : <App />);
