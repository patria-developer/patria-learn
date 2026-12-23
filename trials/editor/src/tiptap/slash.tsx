import { Extension, type Editor, type Range } from "@tiptap/core";
import { ReactRenderer } from "@tiptap/react";
import Suggestion, { type SuggestionKeyDownProps, type SuggestionProps } from "@tiptap/suggestion";
import { forwardRef, useEffect, useImperativeHandle, useState } from "react";
import { askImage, askVideo } from "../shared/ask";
import { ITEMS, type ItemId } from "../shared/items";
import "./slash.css";

type Item = (typeof ITEMS)[number];
type Handle = { onKeyDown: (event: KeyboardEvent) => boolean };

const filter = (query: string) =>
  ITEMS.filter((item) => [item.title, ...item.words].some((w) => w.toLowerCase().includes(query.toLowerCase())));

async function run(editor: Editor, range: Range, id: ItemId) {
  const chain = () => editor.chain().focus();
  if (id === "heading") return chain().deleteRange(range).setNode("heading", { level: 2 }).run();
  if (id === "code") return chain().deleteRange(range).setCodeBlock().run();
  if (id === "callout") return chain().deleteRange(range).setNode("callout").run();
  chain().deleteRange(range).run();
  const value = id === "image" ? await askImage() : await askVideo();
  // view.focus() puts the caret back; commands.focus() does nothing when the box already has focus.
  if (value === null) return editor.view.focus();
  const node = id === "image" ? { type: "image", attrs: { src: value } } : { type: "youtube", attrs: { videoId: value } };
  // The paragraph after it is where the cursor goes; without it the next key would replace the block.
  chain().insertContent([node, { type: "paragraph" }]).run();
}

const Menu = forwardRef<Handle, SuggestionProps<Item>>(function Menu({ items, command, editor }, ref) {
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [items]);

  // Focus stays in the text, so the text box tells a screen reader which option is active.
  useEffect(() => {
    const dom = editor.view.dom;
    const item = items[active];
    dom.setAttribute("aria-controls", "slash-menu");
    if (item) {
      dom.setAttribute("aria-activedescendant", `slash-${item.id}`);
      document.getElementById(`slash-${item.id}`)?.scrollIntoView({ block: "nearest" });
    } else dom.removeAttribute("aria-activedescendant");
    return () => {
      dom.removeAttribute("aria-controls");
      dom.removeAttribute("aria-activedescendant");
    };
  }, [active, items, editor]);

  useImperativeHandle(ref, () => ({
    onKeyDown(event) {
      if (!items.length) return false;
      if (event.key === "ArrowDown") setActive((active + 1) % items.length);
      else if (event.key === "ArrowUp") setActive((active + items.length - 1) % items.length);
      else if (event.key === "Enter") command(items[active]!);
      else return false;
      return true;
    },
  }));

  return (
    <div className="slash" id="slash-menu" role="listbox" aria-label="Blocks">
      {items.length === 0 && <div className="none">No block by that name.</div>}
      {items.map((item, i) => (
        <div
          key={item.id}
          id={`slash-${item.id}`}
          role="option"
          aria-selected={i === active}
          onMouseEnter={() => setActive(i)}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => command(item)}
        >
          <span className="ic" aria-hidden="true">{item.icon}</span>
          <span>
            <b>{item.title}</b>
            <small>{item.hint}</small>
          </span>
        </div>
      ))}
    </div>
  );
});

export const Slash = Extension.create({
  name: "slash",
  addProseMirrorPlugins() {
    return [
      Suggestion<Item, Item>({
        editor: this.editor,
        char: "/",
        container: "main", // inside the page landmark, not loose in <body>
        items: ({ query }) => filter(query),
        allow: ({ state, range }) => state.doc.resolve(range.from).parent.type.name !== "codeBlock",
        command: ({ editor, range, props }) => void run(editor, range, props.id),
        render: () => {
          let menu: ReactRenderer<Handle, SuggestionProps<Item>>;
          let unmount: (() => void) | undefined;
          return {
            onStart: (props) => {
              menu = new ReactRenderer(Menu, { props, editor: props.editor });
              menu.element.classList.add("slash-pop");
              unmount = props.mount(menu.element);
            },
            onUpdate: (props) => menu.updateProps(props),
            onKeyDown: ({ event }: SuggestionKeyDownProps) => menu.ref?.onKeyDown(event) ?? false,
            onExit: () => {
              unmount?.();
              menu.destroy();
            },
          };
        },
      }),
    ];
  },
});
