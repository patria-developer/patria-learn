"use client";

/**
 * Writing a lesson: the text as readers will see it, a `/` menu of blocks and a toolbar.
 * It's heavy, so only the page where a lesson is written imports it.
 */
import { Menu } from "@base-ui/react/menu";
import { Extension, getSchema, type Editor, type Range } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { closeHistory } from "@tiptap/pm/history";
import { DOMParser as SchemaParser } from "@tiptap/pm/model";
import { NodeSelection, TextSelection, type Selection, type Transaction } from "@tiptap/pm/state";
import { EditorContent, NodeViewWrapper, ReactNodeViewRenderer, useEditor, useEditorState, type ReactNodeViewProps } from "@tiptap/react";
import Suggestion, { exitSuggestion, SuggestionPluginKey } from "@tiptap/suggestion";
import { Bold, Code, Italic, Link, Plus, Redo2, Undo2, X, type LucideIcon } from "lucide-react";
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject, type MouseEvent } from "react";
import { buttonClasses } from "#lib/button-classes";
import { itemClasses, popupClasses } from "#lib/control-classes";
import { itemsFor, lessonItems, type LessonItem } from "#lib/lesson-items";
import { lessonBodyClasses } from "#lib/lesson-classes";
import { looksLikeMarkdown, markdownToHtml } from "#lib/lesson-markdown";
import { tidyPaste } from "#lib/lesson-paste";
import { lessonExtensions, type SchemaOptions } from "#lib/lesson-schema";
import { pasteComes, pasteOffer, pasteOffers } from "#lib/paste-offer";
import { usePortalContainer } from "#lib/mode";
import { cn } from "#lib/utils";
import { Alert } from "#parts/alert";
import { Button } from "#parts/button";
import { Dialog } from "#parts/dialog";
import { Field } from "#parts/field";
import { Input } from "#parts/input";
import { FileCard, LessonFile, fileAbout, fileKinds, fileSize, type FileKind } from "#parts/lesson-file";
import { LessonImage } from "#parts/lesson-image";
import { LessonReference, referenceKinds, siteOf, type Reference, type ReferenceKind } from "#parts/lesson-reference";
import { Video } from "#parts/video";
import { ImageForm, LinkForm, ReferenceForm, VideoForm, type UploadedImage } from "../lib/lesson-dialogs";

export type { UploadedImage };
export type UploadedFile = { id: string; kind: FileKind; bytes: number };

export type LessonEditorProps = {
  /** The lesson as it was when the page opened. Later changes of this prop are ignored. */
  body: unknown;
  onChange: (body: unknown) => void;
  /** Name of the text field for screen readers. */
  label: string;
  placeholder?: string;
  /** Uploads a picture, or says in words why it couldn't. */
  onUpload: (file: File) => Promise<UploadedImage | { problem: string }>;
  imageSrc: (id: string) => string;
  /**
   * Uploads a file for readers to download, or says in words why it couldn't. `onProgress` is told how many bytes
   * have left, and `signal` stops it.
   */
  onUploadFile: (file: File, how: { signal: AbortSignal; onProgress: (sent: number) => void }) => Promise<UploadedFile | { problem: string }>;
  /** The endings of the files a lesson takes, as a file picker wants them: ".pdf,.docx". */
  fileTypes: string;
  /** The most letters the name of a file can have. */
  maxFileName: number;
  /** The largest file a lesson takes, in bytes. */
  maxFileBytes: number;
  /** The address a link may lead to, or undefined. */
  safeLink: (address: string) => string | undefined;
  /**
   * Whether the words of a link name another site than the one it leads to. Readers then see the words
   * without the link, and the author is told so. Without it, nothing is said.
   */
  namesAnotherSite?: (words: string, href: string) => boolean;
  /** The most letters a picture's caption can have. */
  maxCaption: number;
  /** The video in a YouTube address, or undefined. */
  videoIdFrom: (address: string) => string | undefined;
  /**
   * A card that leads to another site as it may be saved, or undefined when it can't be: its address isn't safe, or its
   * words name another site.
   */
  referenceOf: (card: unknown) => Reference | undefined;
  /** The most letters of a card's title and description. */
  maxReference: { title: number; description: number };
  /** What stands between the toolbar and the text, such as the lesson's title. */
  above?: ReactNode;
  /** The cursor is in the text when the editor opens, for a lesson with nothing in it yet. Looked at once. */
  autoFocus?: boolean;
  /** The lesson has something this editor doesn't know. It shows read-only, and onChange is never called. */
  onCantEdit?: () => void;
};

/** The blocks and marks the editor can hold. A test compares them with what a lesson is saved as. */
export const lessonSchema = (options: SchemaOptions) => getSchema(lessonExtensions(options));

type Json = { type?: string; content?: Json[]; [key: string]: unknown };

/** What is compared to tell whether the lesson changed. Empty lines at the end are nothing a reader would see. */
function fingerprint(doc: Json) {
  const content = [...(doc.content ?? [])];
  while (content.length > 1 && content.at(-1)!.type === "paragraph" && !content.at(-1)!.content) content.pop();
  return JSON.stringify({ ...doc, content });
}

const emptyDoc: Json = { type: "doc", content: [{ type: "paragraph" }] };

const textOf = (node: unknown, depth = 0): string => {
  const { text, content } = (node ?? {}) as Json;
  if (typeof text === "string") return text;
  return Array.isArray(content) && depth < 50 ? content.map((child) => textOf(child, depth + 1)).join(" ") : "";
};

/** The lesson as the editor can hold it, and whether that is all of it. */
function open(body: unknown, options: SchemaOptions): { content: Json; whole: boolean } {
  const doc = body as Json | null | undefined;
  if (doc === null || doc === undefined || (doc.type === "doc" && (doc.content === undefined || (Array.isArray(doc.content) && !doc.content.length)))) {
    return { content: emptyDoc, whole: true };
  }
  const schema = lessonSchema(options);
  const read = (json: unknown) => {
    const node = schema.nodeFromJSON(json);
    node.check();
    return node;
  };
  try {
    const node = read(doc);
    if (node.type === schema.topNodeType) return { content: node.toJSON() as Json, whole: true };
  } catch {
    // Shown below as far as it can be.
  }
  // Read-only: what we know as it is, the rest as its words.
  const blocks = (Array.isArray(doc.content) ? doc.content : []).map((block) => {
    try {
      return read({ type: "doc", content: [block] }).firstChild!.toJSON() as Json;
    } catch {
      const text = textOf(block).trim() || "This part can't be shown yet.";
      return { type: "paragraph", content: [{ type: "text", text }] };
    }
  });
  return { content: blocks.length ? { type: "doc", content: blocks } : emptyDoc, whole: false };
}

/** What the drawn picture, video, file and card need from the editor around them. */
const Around = createContext<{ imageSrc: (id: string) => string; describe: (pos: number) => void; maxFileName: number }>({ imageSrc: (id) => id, describe: () => {}, maxFileName: 120 });

const chosenClasses = "outline-2 outline-offset-4 outline-ring outline-solid";

function Atom({ editor, selected, getPos, deleteNode, children, more }: ReactNodeViewProps & { children: ReactNode; more?: ReactNode }) {
  const chosen = selected && editor.isEditable && editor.state.selection instanceof NodeSelection && editor.state.selection.from === getPos();
  // A lesson can open with its first block already taken as selected; the first click on a picture there would miss it.
  const choose = (event: MouseEvent) => {
    if (editor.isEditable && !(event.target as Element).closest("button")) editor.chain().setNodeSelection(getPos()!).focus(undefined, { scrollIntoView: false }).run();
  };
  return (
    <NodeViewWrapper onClick={choose} data-drag-handle="" className={cn("flex flex-col gap-2 rounded-lg", chosen && chosenClasses)}>
      {children}
      {chosen && (
        <div contentEditable={false} className="flex flex-wrap gap-2">
          {more}
          <Button
            size="sm"
            onClick={() => {
              deleteNode();
              editor.view.focus();
            }}
          >
            Remove
          </Button>
        </div>
      )}
    </NodeViewWrapper>
  );
}

function ImageView(props: ReactNodeViewProps) {
  const { imageSrc, describe } = useContext(Around);
  const { id, alt, caption, width, height } = props.node.attrs;
  return (
    <Atom {...props} more={<Button size="sm" onClick={() => describe(props.getPos()!)}>Description and caption</Button>}>
      <LessonImage src={imageSrc(String(id))} alt={String(alt ?? "")} caption={String(caption ?? "")} width={width ?? undefined} height={height ?? undefined} />
    </Atom>
  );
}

function VideoView(props: ReactNodeViewProps) {
  return (
    <Atom {...props}>
      {/* Not to be played or tabbed into here: a click chooses the block. */}
      <div inert>
        <Video videoId={String(props.node.attrs.videoId)} />
      </div>
    </Atom>
  );
}

function ReferenceView(props: ReactNodeViewProps) {
  const { describe } = useContext(Around);
  const { url, title, description, kind } = props.node.attrs;
  // A lesson can hold a kind that a later version added.
  const known: ReferenceKind = Object.hasOwn(referenceKinds, String(kind)) ? (kind as ReferenceKind) : "article";
  return (
    <Atom {...props} more={<Button size="sm" onClick={() => describe(props.getPos()!)}>Change the reference</Button>}>
      {/* Not to be followed from here: a click chooses the block. */}
      <div inert>
        <LessonReference url={String(url ?? "")} title={String(title ?? "")} description={String(description ?? "")} kind={known} />
      </div>
    </Atom>
  );
}

/** A file's card while writing: the name readers will see can be typed right on it. */
function FileView({ editor, node, selected, getPos, deleteNode, updateAttributes }: ReactNodeViewProps) {
  const { maxFileName } = useContext(Around);
  const { id, name, kind, bytes } = node.attrs;
  // A lesson can hold a kind that a later version added.
  const known: FileKind = Object.hasOwn(fileKinds, String(kind)) ? (kind as FileKind) : "txt";
  const size = Number(bytes) || 0;
  // Its own copy of the name: the cursor would jump to the end if it waited for the text to come back from the editor.
  const [typed, setTyped] = useState(String(name ?? ""));
  useEffect(() => setTyped(String(name ?? "")), [name]);

  if (!editor.isEditable) {
    return (
      <NodeViewWrapper>
        <div inert>
          <LessonFile href="" name={String(name ?? "")} kind={known} bytes={size} />
        </div>
      </NodeViewWrapper>
    );
  }
  const chosen = selected && editor.state.selection instanceof NodeSelection && editor.state.selection.from === getPos();
  const choose = (event: MouseEvent) => {
    if (!(event.target as Element).closest("button, input, label")) editor.chain().setNodeSelection(getPos()!).focus(undefined, { scrollIntoView: false }).run();
  };
  // Enter writes on under the card, Escape goes back to the card as a whole.
  const leave = (event: ReactKeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    const { view } = editor;
    const at = getPos()!;
    const { tr } = view.state;
    if (event.key === "Escape") tr.setSelection(NodeSelection.create(tr.doc, at));
    else {
      const after = at + node.nodeSize;
      const next = tr.doc.nodeAt(after);
      // Under it is another card, a picture, a video or nothing: with one of those chosen, the next letter would replace it.
      if (!next || next.isAtom) tr.insert(after, view.state.schema.nodes.paragraph!.create());
      tr.setSelection(TextSelection.near(tr.doc.resolve(after)));
    }
    // At once, and not as the editor's own `focus` does it, a moment later: the next letter typed belongs to the text.
    view.dispatch(tr);
    view.focus();
  };
  return (
    <NodeViewWrapper onClick={choose} data-drag-handle="" data-file={String(id)} className={cn("rounded-leaf", chosen && chosenClasses)}>
      <FileCard
        kind={known}
        action={
          <Button
            size="sm"
            onClick={() => {
              deleteNode();
              editor.view.focus();
            }}
          >
            Remove the file
          </Button>
        }
      >
        <div onKeyDown={leave}>
          <Field label="The name readers see" help={fileAbout(known, size)} error={typed.trim() ? undefined : "Give the file a name. Readers see it next to “Download”."}>
            <Input
              autoComplete="off"
              value={typed}
              maxLength={maxFileName}
              onValueChange={(next) => {
                setTyped(next);
                updateAttributes({ name: next });
              }}
            />
          </Field>
        </div>
      </FileCard>
    </NodeViewWrapper>
  );
}

type Slash = { items: LessonItem[]; rect: () => DOMRect | null; command: (item: LessonItem) => void; loading: boolean };

/** What the editor's extensions call. Filled in on every render, so they never call an old one. */
type Hooks = {
  slash: (now: Slash | null) => void;
  slashKey: (event: KeyboardEvent) => boolean;
  run: (id: LessonItem["id"], range: Range) => void;
  link: () => void;
  toolbar: () => void;
  describeSelected: () => boolean;
};

const keys = (hooks: { current: Hooks }) =>
  Extension.create({
    name: "lessonKeys",
    // Before the list's and the paragraph's own Enter.
    priority: 1000,
    addKeyboardShortcuts: () => ({
      "Mod-k": () => (hooks.current.link(), true),
      "Alt-F10": () => (hooks.current.toolbar(), true),
      Enter: () => hooks.current.describeSelected(),
    }),
    addProseMirrorPlugins() {
      return [
        pasteOffers(),
        Suggestion<LessonItem, LessonItem>({
          editor: this.editor,
          char: "/",
          items: ({ query }) => itemsFor(query),
          allow: ({ editor, state, range }) => editor.isEditable && state.doc.resolve(range.from).parent.type.name !== "codeBlock" && !editor.isActive("code"),
          command: ({ range, props }) => hooks.current.run(props.id, range),
          render: () => {
            const show = ({ items, clientRect, command, loading }: { items: LessonItem[]; clientRect?: (() => DOMRect | null) | null; command: (item: LessonItem) => void; loading: boolean }) =>
              hooks.current.slash({ items, rect: () => clientRect?.() ?? null, command, loading });
            return {
              onStart: show,
              onUpdate: show,
              onKeyDown: ({ event }) => hooks.current.slashKey(event),
              onExit: () => hooks.current.slash(null),
            };
          },
        }),
      ];
    },
  });

/** Something about the text, under the buttons. `alert` when it says that what was asked didn't happen. */
function Message({ onClose, alert, children }: { onClose: () => void; alert?: boolean; children: ReactNode }) {
  return (
    <div role={alert ? "alert" : "status"} className="flex items-center gap-2 border-b bg-muted py-1 pr-1 pl-4 text-ui">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">{children}</div>
      <button type="button" aria-label="Close the message" onClick={onClose} className={buttonClasses({ variant: "ghost", size: "sm", square: true }) + " pointer-coarse:min-w-11"}>
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

const gap = 8;

/** The `/` menu. The focus stays in the text, which tells a screen reader which block is picked. */
function SlashMenu({ editor, slash, active, onActive, id }: { editor: Editor; slash: Slash; active: number; onActive: (index: number) => void; id: string }) {
  const box = useRef<HTMLDivElement>(null);
  const item = slash.items[active];

  // Under the line, or above it when there is more room there. Never off the screen or behind a phone's keyboard.
  useLayoutEffect(() => {
    const place = (event?: Event) => {
      const element = box.current;
      // Scrolling the menu itself moves nothing.
      if (event?.target === element) return;
      const rect = slash.rect();
      if (!element || !rect) return;
      const view = window.visualViewport;
      const top = view?.offsetTop ?? 0;
      const left = view?.offsetLeft ?? 0;
      const height = view?.height ?? window.innerHeight;
      const width = view?.width ?? window.innerWidth;
      const below = top + height - rect.bottom - gap * 2;
      const above = rect.top - top - gap * 2;
      const scrolled = element.scrollTop;
      element.style.maxHeight = "";
      const wanted = Math.min(element.scrollHeight + 2, 440);
      const up = below < wanted && above > below;
      const room = Math.max(120, Math.min(wanted, up ? above : below));
      element.style.maxHeight = `${room}px`;
      element.style.top = `${up ? rect.top - gap - Math.min(room, element.offsetHeight) : rect.bottom + gap}px`;
      element.style.left = `${Math.max(left + gap, Math.min(rect.left, left + width - element.offsetWidth - gap))}px`;
      element.scrollTop = scrolled;
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [slash]);

  useEffect(() => {
    const dom = editor.view.dom;
    if (!item) return;
    dom.setAttribute("aria-controls", id);
    dom.setAttribute("aria-activedescendant", `${id}-${item.id}`);
    // Only the list scrolls, never the page.
    const option = document.getElementById(`${id}-${item.id}`);
    const list = box.current;
    if (option && list) {
      if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop - 4;
      else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight + 4;
    }
    return () => {
      dom.removeAttribute("aria-controls");
      dom.removeAttribute("aria-activedescendant");
    };
  }, [editor, id, item]);

  // A click or tap anywhere else puts the menu away.
  useEffect(() => {
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!box.current?.contains(target) && !editor.view.dom.contains(target)) exitSuggestion(editor.view);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [editor]);

  // It can scroll, so a keyboard has to be able to reach it. It stays inside the editor, so it belongs to the same part of the page as the text for a screen reader.
  return (
    <div ref={box} data-slash-menu="" tabIndex={0} className={cn(popupClasses, "fixed z-50 w-[17.5rem] max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain")}>
      {slash.items.length ? (
        <div role="listbox" id={id} aria-label="Add a block">
          {slash.items.map((each, index) => (
            <div
              key={each.id}
              id={`${id}-${each.id}`}
              role="option"
              aria-selected={index === active}
              onMouseMove={() => onActive(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => slash.command(each)}
              className={cn(itemClasses, "min-h-11", index === active && "bg-accent text-accent-foreground outline-hidden")}
            >
              <ItemWords item={each} />
            </div>
          ))}
        </div>
      ) : (
        <p role="status" className="px-2 py-2 text-ui text-muted-foreground">
          No block by that name.
        </p>
      )}
    </div>
  );
}

function ItemWords({ item: { title, hint, Icon } }: { item: LessonItem }) {
  return (
    <>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span className="min-w-0">
        <span className="block leading-tight font-semibold">{title}</span>
        <span className="block text-meta leading-snug">{hint}</span>
      </span>
    </>
  );
}

const toolClasses = cn(buttonClasses({ variant: "ghost", size: "md", square: true }), "pointer-coarse:min-w-11 aria-pressed:bg-accent aria-pressed:text-accent-foreground forced-colors:aria-pressed:outline-2 forced-colors:aria-pressed:-outline-offset-4 aria-disabled:pointer-events-auto aria-disabled:cursor-default");

type Tool = { name: string; Icon: LucideIcon; run: () => void; pressed?: boolean; off?: boolean };

function Toolbar({ editor, frame, onLink, onItem, label }: { editor: Editor; frame: RefObject<HTMLDivElement | null>; onLink: () => void; onItem: (id: LessonItem["id"]) => void; label: string }) {
  const container = usePortalContainer();
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      code: editor.isActive("code"),
      link: editor.isActive("link"),
      undo: editor.can().undo(),
      redo: editor.can().redo(),
      inCode: editor.isActive("codeBlock"),
    }),
  });
  // One stop for the Tab key; the arrows move between the buttons.
  const [current, setCurrent] = useState(0);
  const picked = useRef(false);
  const chain = () => {
    editor.view.focus();
    return editor.chain();
  };

  const before: Tool[] = [
    { name: "Bold", Icon: Bold, pressed: state.bold, off: state.inCode, run: () => chain().toggleBold().run() },
    { name: "Italic", Icon: Italic, pressed: state.italic, off: state.inCode, run: () => chain().toggleItalic().run() },
    { name: "Code in a line", Icon: Code, pressed: state.code, off: state.inCode, run: () => chain().toggleCode().run() },
    { name: "Link", Icon: Link, pressed: state.link, off: state.inCode, run: onLink },
  ];
  const after: Tool[] = [
    { name: "Undo", Icon: Undo2, off: !state.undo, run: () => chain().undo().run() },
    { name: "Redo", Icon: Redo2, off: !state.redo, run: () => chain().redo().run() },
  ];

  const button = ({ name, Icon, run, pressed, off }: Tool, index: number) => (
    <button
      key={name}
      type="button"
      aria-label={name}
      title={name}
      aria-pressed={pressed}
      aria-disabled={off || undefined}
      tabIndex={current === index ? 0 : -1}
      onFocus={() => setCurrent(index)}
      // The cursor stays in the text, and a phone keeps its keyboard.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => !off && run()}
      className={toolClasses}
    >
      <Icon aria-hidden="true" className="size-[18px]" />
    </button>
  );

  // "Add a block" comes last, after Undo and Redo.
  const block = before.length + after.length;
  const divider = <span aria-hidden="true" className="mx-1.5 h-5 w-px self-center bg-border" />;

  function arrows(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") return editor.view.focus();
    const buttons = [...event.currentTarget.querySelectorAll("button")];
    const at = buttons.indexOf(event.target as HTMLButtonElement);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: -1 }[event.key];
    if (at < 0 || to === undefined) return;
    event.preventDefault();
    buttons.at(to % buttons.length)?.focus();
  }

  return (
    <div role="toolbar" aria-label={`${label}: formatting`} onKeyDown={arrows} className="-ml-2 flex flex-wrap gap-0.5 border-b py-1">
      {before.map(button)}
      {divider}
      {after.map((tool, index) => button(tool, before.length + index))}
      {divider}
      <Menu.Root
        onOpenChange={(open) => {
          if (open) picked.current = false;
        }}
      >
        <Menu.Trigger aria-label="Add a block" title="Add a block" tabIndex={current === block ? 0 : -1} onFocus={() => setCurrent(block)} className={toolClasses}>
          <Plus aria-hidden="true" className="size-[18px]" />
        </Menu.Trigger>
        <Menu.Portal container={container ?? frame}>
          <Menu.Positioner sideOffset={4} align="center" collisionPadding={8} className="z-50">
            {/* After a block was picked the focus belongs to the text, or to the dialog that opens. */}
            <Menu.Popup finalFocus={() => !picked.current} className={cn(popupClasses, "max-h-(--available-height) w-[17.5rem] max-w-[calc(100vw-16px)] overflow-y-auto")}>
              {lessonItems.map((item) => (
                <Menu.Item
                  key={item.id}
                  onClick={() => {
                    picked.current = true;
                    onItem(item.id);
                  }}
                  className={cn(itemClasses, "min-h-11")}
                >
                  <ItemWords item={item} />
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </div>
  );
}

/**
 * Puts a picture, a video, a file or a card where the cursor is, with a paragraph after it to write on in. A file that took a
 * while to arrive goes where it was `asked` for, and the cursor of someone who wrote on meanwhile is left alone.
 */
function insertBlock(editor: Editor, name: "image" | "youtube" | "file" | "reference", attrs: Record<string, unknown>, asked: Selection = editor.state.selection, writeOn = true) {
  const { state } = editor;
  const { schema } = state;
  const { $from } = asked;
  const node = schema.nodes[name]!.create(attrs);
  // A list item has to begin with a paragraph, so that one stays.
  const firstInItem = $from.depth > 1 && $from.node(-1).type.name === "listItem" && $from.index(-1) === 0;
  // With everything selected, or between two blocks, the cursor is in no line at all.
  const empty = !(asked instanceof NodeSelection) && $from.depth > 0 && $from.parent.type.name === "paragraph" && !$from.parent.content.size && !firstInItem;
  const from = empty ? $from.before() : asked instanceof NodeSelection || !$from.depth ? asked.to : $from.after();
  const tr = state.tr.replaceWith(from, empty ? $from.after() : from, node);
  const after = from + node.nodeSize;
  if (tr.doc.nodeAt(after)?.type.name !== "paragraph") tr.insert(after, schema.nodes.paragraph!.create());
  if (writeOn) tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView();
  editor.view.dispatch(tr);
}

/** Turns the line at the cursor into the picked kind of block. */
function turnInto(editor: Editor, id: LessonItem["id"]) {
  editor.view.focus();
  const chain = editor.chain();
  if (id === "heading" || id === "subheading") chain.clearNodes().setNode("heading", { level: id === "heading" ? 2 : 3 }).run();
  else if (id === "codeBlock" || id === "callout") chain.clearNodes().setNode(id).run();
  else if (id === "bulletList" && !editor.isActive(id)) chain.toggleBulletList().run();
  else if (id === "orderedList" && !editor.isActive(id)) chain.toggleOrderedList().run();
}

/** "Add a block" from the toolbar leaves what is written alone and starts an empty line under it. */
function emptyLine(editor: Editor) {
  const { selection, schema, tr } = editor.state;
  const { $from } = selection;
  if (!(selection instanceof NodeSelection) && $from.depth === 1 && $from.parent.type.name === "paragraph" && !$from.parent.content.size) return;
  const at = $from.depth ? $from.after(1) : selection.to;
  tr.insert(at, schema.nodes.paragraph!.create());
  editor.view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 1)));
}

/** The words of the first link that names another site. Like the lesson page, texts next to each other with one address are judged together. */
function misleadingWords(doc: Editor["state"]["doc"], safeLink: LessonEditorProps["safeLink"], namesAnotherSite: NonNullable<LessonEditorProps["namesAnotherSite"]>) {
  let found: string | undefined;
  doc.descendants((block) => {
    if (found !== undefined) return false;
    if (!block.inlineContent) return true;
    let href: string | undefined;
    let words = "";
    const judge = () => {
      if (href && namesAnotherSite(words, href)) found ??= words;
    };
    block.forEach((child) => {
      const next = child.isText ? safeLink(String(child.marks.find((mark) => mark.type.name === "link")?.attrs.href ?? "")) : undefined;
      if (next !== href) {
        judge();
        href = next;
        words = "";
      }
      words += child.text ?? "";
    });
    judge();
    return false;
  });
  return found;
}

const onlyFirst = "Only the first picture was taken. Add the others one at a time.";
const onlyFirstFile = "Only the first file was taken. Add the others one at a time.";
const pictures = (files?: FileList) => [...(files ?? [])].filter((file) => file.type.startsWith("image/"));

type Asking =
  | { kind: "link"; href?: string; range: Range; words?: string }
  | { kind: "video" }
  | { kind: "reference"; at?: number; start?: Partial<Reference> }
  | { kind: "image"; file?: File; more?: boolean; at?: number; alt?: string; caption?: string };

const isYouTube = (url: string) => /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(siteOf(url));

const titles = (asking?: Asking) =>
  !asking ? ""
  : asking.kind === "video" ? "Add a YouTube video"
  : asking.kind === "reference" ? (asking.at === undefined ? "Add a reference" : "Change the reference")
  : asking.kind === "link" ? (asking.href ? "Change the link" : "Add a link") : asking.at === undefined ? "Add a picture" : "Change the description and caption";

// No box and no mark: the text stands as it will be read, and the text cursor shows where the focus is.
const textClasses = cn(
  lessonBodyClasses,
  "relative min-h-[40dvh] cursor-text py-4 outline-hidden focus-visible:outline-hidden [&_pre]:whitespace-pre-wrap",
  "[&_.is-editor-empty]:before:pointer-events-none [&_.is-editor-empty]:before:float-left [&_.is-editor-empty]:before:h-0 [&_.is-editor-empty]:before:text-muted-foreground [&_.is-editor-empty]:before:content-[attr(data-placeholder)]",
  "[&_.ProseMirror-gapcursor]:after:border-foreground!",
);

const frameClasses = "relative flex w-full min-w-0 flex-col";

function Writing({ content, editable, onChange, label, placeholder = "Write, or type / for blocks", onUpload, imageSrc, onUploadFile, fileTypes, maxFileName, maxFileBytes, safeLink, namesAnotherSite, videoIdFrom, maxCaption, referenceOf, maxReference, above, autoFocus }: LessonEditorProps & { content: Json; editable: boolean }) {
  const menuId = `${useId()}-blocks`;
  const hooks = useRef<Hooks>(null as unknown as Hooks);
  const [slash, setSlash] = useState<Slash | null>(null);
  const [active, setActive] = useState(0);
  const slashNow = useRef<{ slash: Slash | null; active: number }>({ slash: null, active: 0 });
  const [asking, setAsking] = useState<Asking>();
  const [isOpen, setOpen] = useState(false);
  const opened = useRef({ n: 0, open: false });
  const [leftOut, setLeftOut] = useState<string>();
  const frame = useRef<HTMLDivElement>(null);
  const last = useRef<string>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  /** The file that is on its way to the site. */
  const [sending, setSending] = useState<{ name: string; sent: number; total: number }>();
  const stopSending = useRef<AbortController>(null);
  const [fileProblem, setFileProblem] = useState<string>();
  /** Called by the editor's own handlers, which are made once: always the newest. */
  const sendFile = useRef<(file: File) => void>(() => {});

  const ask = (next: Asking) => {
    opened.current = { n: opened.current.n + 1, open: true };
    setAsking(next);
    setOpen(true);
  };
  const close = () => {
    opened.current.open = false;
    setOpen(false);
  };

  const tidied = (html: string) => {
    const tidy = tidyPaste(html);
    setLeftOut(tidy.leftOutPicture ? "A picture in what you pasted was left out. To add it, use Image." : undefined);
    return tidy.html;
  };

  const [extensions] = useState(() => [
    ...lessonExtensions({
      imageSrc,
      safeLink,
      videoIdFrom,
      referenceOf,
      imageView: ReactNodeViewRenderer(ImageView),
      youtubeView: ReactNodeViewRenderer(VideoView),
      fileView: ReactNodeViewRenderer(FileView),
      referenceView: ReactNodeViewRenderer(ReferenceView),
      maxFileBytes,
    }),
    keys(hooks),
    Placeholder.configure({ placeholder }),
  ]);

  // Around the cursor, for the toolbar above it and the bar with "Save" below it. Both grow with the browser's letters.
  const [room] = useState(() => {
    const letter = typeof document === "undefined" ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize);
    return {
      top: 5 * letter,
      // A bar that stays at the bottom of the screen can be taller than that: its buttons wrap on a narrow one.
      get bottom() {
        const bar = document.querySelector("[data-form-bar]");
        return bar && getComputedStyle(bar).position === "sticky" ? Math.max(5 * letter, bar.getBoundingClientRect().height + letter) : 5 * letter;
      },
      left: 0,
      right: 0,
    };
  });

  const editor = useEditor({
    extensions,
    content,
    editable,
    // The page is drawn on the server first, where there is no editor.
    immediatelyRender: false,
    enableContentCheck: true,
    editorProps: {
      attributes: { class: textClasses, "aria-label": label, "aria-multiline": "true", ...(editable ? {} : { "aria-readonly": "true" }) },
      scrollThreshold: room,
      scrollMargin: room,
      // Also what was copied from a lesson: tidying leaves that as it is, and other apps mark their copies the same way.
      transformPastedHTML: tidied,
      handlePaste: (view, event) => {
        const [file, ...others] = pictures(event.clipboardData?.files);
        const html = event.clipboardData?.getData("text/html") ?? "";
        const text = event.clipboardData?.getData("text/plain") ?? "";
        const inCode = view.state.selection.$from.parent.type.spec.code;
        // HTML that already says what is a title or a list is taken at its word. A code editor's only has colors.
        const offer = !inCode && !/<(h[1-6]|li|a|b|strong|i|em|code|table|img)\b/i.test(html) && looksLikeMarkdown(text);
        view.dispatch(pasteComes(view.state, offer ? text : undefined));
        // A file copied in a folder comes with no words at all.
        const [other, ...more] = [...(event.clipboardData?.files ?? [])];
        if (!file && other && !html && !text && !inCode) {
          setLeftOut(more.length ? onlyFirstFile : undefined);
          sendFile.current(other);
          return true;
        }
        // Word sends a picture of the text along with the text. Then the text is what was meant.
        if (!file || new DOMParser().parseFromString(html, "text/html").body.textContent?.trim() || inCode) return false;
        setLeftOut(undefined);
        ask({ kind: "image", file, more: others.length > 0 });
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = [...(event.dataTransfer?.files ?? [])];
        if (moved || !files.length) return false;
        event.preventDefault();
        const [file, ...others] = pictures(event.dataTransfer?.files);
        if (!view.editable) return true;
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (at) view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(at.pos))));
        if (file) ask({ kind: "image", file, more: others.length > 0 });
        else {
          // Whether a lesson takes this kind of file is for the upload to say.
          setLeftOut(files.length > 1 ? onlyFirstFile : undefined);
          sendFile.current(files[0]!);
        }
        return true;
      },
    },
    onCreate: ({ editor }) => {
      last.current ??= fingerprint(editor.getJSON() as Json);
      // What watches the text, such as the link warning, only looks after a transaction. An empty one changes nothing.
      editor.view.dispatch(editor.state.tr);
      // Never taken from something the author is in already, and the page stays where it is. Asked when the browser
      // draws again, as React needs it, and looked at only then: on a slow PC the author is in the title by that time.
      if (autoFocus && editable)
        requestAnimationFrame(() => {
          if (!editor.isDestroyed && document.activeElement === document.body) editor.view.focus();
        });
    },
    onUpdate: ({ editor }) => {
      if (!editable) return;
      last.current ??= fingerprint(content);
      const body = editor.getJSON() as Json;
      const next = fingerprint(body);
      if (next === last.current) return;
      last.current = next;
      onChange(body);
    },
  });

  const misleading = useEditorState({
    editor,
    selector: ({ editor }) => (editor && editable && namesAnotherSite ? misleadingWords(editor.state.doc, safeLink, namesAnotherSite) : undefined),
  });

  const offer = useEditorState({ editor, selector: ({ editor }) => (editor && editable ? pasteOffer(editor.state) : undefined) });
  const offered = Boolean(offer);
  // The message moves the text down, and what was just pasted with it.
  useLayoutEffect(() => {
    if (offered) editor!.view.dispatch(editor!.state.tr.scrollIntoView());
  }, [editor, offered]);
  const takeOffer = () => {
    const { view, state } = editor!;
    if (!offer) return;
    const box = document.createElement("div");
    box.innerHTML = tidied(markdownToHtml(offer.text));
    const slice = SchemaParser.fromSchema(state.schema).parseSlice(box, { context: state.doc.resolve(offer.from) });
    // One step back brings the text again.
    view.dispatch(closeHistory(pasteComes(state).replaceRange(offer.from, offer.to, slice)).scrollIntoView());
    view.focus();
  };

  const openLink = () => {
    if (!editor?.isEditable || editor.isActive("codeBlock")) return;
    if (editor.state.selection.empty && editor.isActive("link")) editor.commands.extendMarkRange("link");
    const { from, to } = editor.state.selection;
    const words = from === to ? undefined : editor.state.doc.textBetween(from, to, "\n", "\n");
    ask({ kind: "link", href: editor.getAttributes("link").href as string | undefined, range: { from, to }, words });
  };

  const run = (id: LessonItem["id"]) => {
    if (id === "image") ask({ kind: "image" });
    else if (id === "youtube") ask({ kind: "video" });
    else if (id === "reference") ask({ kind: "reference" });
    else if (id === "file") filePicker.current?.click();
    else turnInto(editor!, id);
  };

  sendFile.current = async (file) => {
    if (!editor || !editable) return;
    if (stopSending.current) return setFileProblem("Another file is still on its way. Wait until it is there, or stop it.");
    const stop = new AbortController();
    stopSending.current = stop;
    // The card goes where it was asked for, also when the text around that place changes while the file is on its way.
    const before = editor.state;
    let asked = before.selection;
    const follow = ({ transaction }: { transaction: Transaction }) => {
      asked = asked.map(transaction.doc, transaction.mapping);
    };
    editor.on("transaction", follow);
    setFileProblem(undefined);
    setSending({ name: file.name, sent: 0, total: file.size });
    let answer: UploadedFile | { problem: string };
    try {
      answer = await onUploadFile(file, { signal: stop.signal, onProgress: (sent) => setSending((now) => now && { ...now, sent: Math.min(sent, now.total) }) });
    } catch {
      answer = { problem: "The file couldn't be added. Check your connection and try again." };
    }
    editor.off("transaction", follow);
    if (stopSending.current === stop) stopSending.current = null;
    // The page was left, or the lesson opened anew, while it was on its way.
    if (editor.isDestroyed) return;
    setSending(undefined);
    // Someone who went on writing, here or in another field such as the title, keeps the keyboard and their place.
    const at = document.activeElement;
    const inAnotherField = at !== editor.view.dom && Boolean(at?.matches("input, textarea, select, [contenteditable=true]"));
    const waited = editor.state.doc === before.doc && editor.state.selection.eq(before.selection) && !inAnotherField;
    if ("problem" in answer) {
      setFileProblem(answer.problem);
      if (waited) editor.view.focus();
      return;
    }
    // The card shows the name without its ending: the kind stands next to it anyway.
    insertBlock(editor, "file", { ...answer, name: file.name.replace(/\.[^.]*$/, "").slice(0, maxFileName) }, asked, waited);
    if (!waited) return;
    // The next thing to do is to say what readers should call it. Not before the browser draws again: the card isn't ready for it yet.
    const { id } = answer;
    requestAnimationFrame(() => {
      const name = [...(frame.current?.querySelectorAll<HTMLInputElement>(`[data-file="${id}"] input`) ?? [])].at(-1);
      name?.focus();
      name?.select();
    });
  };
  // A file that is still on its way when the editor goes, goes nowhere.
  useEffect(() => () => stopSending.current?.abort(), []);

  /** Asks for the words of the picture or the card that is there. */
  const describe = (at: number) => {
    const node = editor!.state.doc.nodeAt(at);
    if (node?.type.name === "reference") return ask({ kind: "reference", at, start: node.attrs as Partial<Reference> });
    const attrs = node?.attrs;
    ask({ kind: "image", at, alt: String(attrs?.alt ?? ""), caption: String(attrs?.caption ?? "") });
  };

  const pickActive = (index: number) => {
    slashNow.current.active = index;
    setActive(index);
  };

  useLayoutEffect(() => {
    hooks.current = {
      slash: (next) => {
        const before = slashNow.current.slash;
        // A new search starts at the top.
        if (next?.items.map((item) => item.id).join() !== before?.items.map((item) => item.id).join()) pickActive(0);
        slashNow.current.slash = next;
        setSlash(next);
      },
      slashKey: (event) => {
        const { slash, active } = slashNow.current;
        if (event.key === "Escape") return true;
        if (!slash?.items.length) return false;
        const count = slash.items.length;
        if (event.key === "ArrowDown") pickActive((active + 1) % count);
        else if (event.key === "ArrowUp") pickActive((active + count - 1) % count);
        else if (event.key === "Enter" || event.key === "Tab") slash.command(slash.items[active]!);
        else return false;
        return true;
      },
      run: (id, range) => {
        editor!.view.focus();
        editor!.chain().deleteRange(range).run();
        run(id);
      },
      link: openLink,
      toolbar: () => frame.current?.querySelector<HTMLButtonElement>('[role="toolbar"] button[tabindex="0"]')?.focus(),
      describeSelected: () => {
        const selection = editor?.state.selection;
        if (!(selection instanceof NodeSelection) || !["image", "reference"].includes(selection.node.type.name)) return false;
        describe(selection.from);
        return true;
      },
    };
  });

  const done = () => {
    close();
    editor!.view.focus();
  };

  /** Where a typed address leads, also without its https://, or undefined. */
  const readLink = (typed: string) => {
    const address = typed.trim();
    return safeLink(address) ?? (/^[^\s/:?#@]+\.[a-z]{2,}([/?#]\S*)?$/i.test(address) ? safeLink(`https://${address}`) : undefined);
  };
  /** The same for a page on a site, so not an email address. */
  const readAddress = (typed: string) => {
    const address = readLink(typed);
    return address && /^https?:/.test(address) ? address : undefined;
  };

  return (
    <div
      ref={frame}
      className={frameClasses}
      // Leaving the field puts the menu away.
      onBlur={(event) => {
        const to = event.relatedTarget as HTMLElement | null;
        if (editor && to && !to.closest("[data-slash-menu]") && SuggestionPluginKey.getState(editor.state)?.active) exitSuggestion(editor.view);
      }}
    >
      {/* The messages stay in sight too: what they are about can be far down in a long lesson. */}
      <div className="sticky top-0 z-10 bg-background">
        {editable &&
          (editor ? (
            <Toolbar
              editor={editor}
              frame={frame}
              label={label}
              onLink={openLink}
              onItem={(id) => {
                editor.view.focus();
                emptyLine(editor);
                run(id);
              }}
            />
          ) : (
            <div className="h-[2.8125rem] border-b pointer-coarse:h-[3.3125rem]" />
          ))}
        {offer && (
          <Message onClose={() => editor!.view.dispatch(pasteComes(editor!.state))}>
            <span>This looks like Markdown.</span>
            <Button size="sm" variant="outline" onClick={takeOffer}>
              Turn it into blocks
            </Button>
          </Message>
        )}
        {leftOut && <Message onClose={() => setLeftOut(undefined)}>{leftOut}</Message>}
        {sending && (
          <div className="flex items-center gap-3 border-b bg-muted py-1 pr-1 pl-4 text-ui">
            {/* Said once. The numbers beside it change many times a second, and aren't read out. */}
            <p role="status" className="min-w-0 flex-1 wrap-anywhere">
              Adding {sending.name}
            </p>
            <span className="shrink-0 text-meta text-muted-foreground tabular-nums">
              {fileSize(sending.sent)} of {fileSize(sending.total)}
            </span>
            <progress
              aria-label={`Adding ${sending.name}`}
              value={sending.sent}
              max={sending.total || 1}
              className="hidden h-1.5 w-24 shrink-0 appearance-none overflow-hidden rounded-full bg-border sm:block [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-primary"
            />
            <Button size="sm" onClick={() => stopSending.current?.abort()}>
              Stop
            </Button>
          </div>
        )}
        {fileProblem && (
          <Message alert onClose={() => setFileProblem(undefined)}>
            {fileProblem}
          </Message>
        )}
      </div>
      {editable && (
        <input
          ref={filePicker}
          type="file"
          accept={fileTypes}
          aria-label="File to add"
          tabIndex={-1}
          className="hidden"
          onChange={(event) => {
            const picked = event.target.files?.[0];
            // So the same file can be picked again after it was refused or removed.
            event.target.value = "";
            if (picked) sendFile.current(picked);
          }}
        />
      )}
      {above && <div className="pt-4">{above}</div>}
      <Around value={{ imageSrc, describe, maxFileName }}>{editor ? <EditorContent editor={editor} /> : <div aria-busy="true" className="min-h-60" />}</Around>
      <p role="status" className="rounded-lg bg-muted px-4 py-2 text-ui [overflow-wrap:anywhere] empty:hidden">
        {misleading === undefined ? "" : `Readers will see “${misleading}” without the link, because it names another site.`}
      </p>
      {editor && slash && !slash.loading && <SlashMenu editor={editor} slash={slash} active={active} onActive={pickActive} id={menuId} />}
      {editor && editable && (
        <Dialog
          title={titles(asking)}
          open={isOpen}
          onOpenChange={(next) => !next && close()}
          // What was filled in isn't thrown away by a click beside the dialog.
          keepOnOutsideClick
          finalFocus={() => {
            editor.view.focus();
            return false;
          }}
        >
          {asking?.kind === "link" && (
            <LinkForm
              key={opened.current.n}
              href={asking.href}
              words={asking.words}
              namesAnotherSite={namesAnotherSite}
              read={readLink}
              onCancel={close}
              onRemove={() => {
                editor.chain().setTextSelection(asking.range).unsetLink().run();
                done();
              }}
              onDone={(href, typed) => {
                const { from, to } = asking.range;
                if (from === to) editor.chain().insertContentAt(from, { type: "text", text: typed, marks: [{ type: "link", attrs: { href } }] }).run();
                else editor.chain().setTextSelection(asking.range).setLink({ href }).setTextSelection(to).run();
                done();
              }}
            />
          )}
          {asking?.kind === "video" && (
            <VideoForm
              key={opened.current.n}
              read={videoIdFrom}
              readAddress={readAddress}
              onCancel={close}
              // A playlist or a channel on YouTube is no video, so there the author says what it is.
              onElsewhere={(url) => ask({ kind: "reference", start: { url, kind: isYouTube(url) ? undefined : "video" } })}
              onDone={(videoId) => {
                insertBlock(editor, "youtube", { videoId });
                done();
              }}
            />
          )}
          {asking?.kind === "reference" && (
            <ReferenceForm
              key={opened.current.n}
              start={asking.start}
              editing={asking.at !== undefined}
              max={maxReference}
              readAddress={readAddress}
              referenceOf={referenceOf}
              onCancel={close}
              onDone={(card) => {
                if (asking.at === undefined) insertBlock(editor, "reference", card);
                else editor.view.dispatch(editor.state.tr.setNodeMarkup(asking.at, undefined, card));
                done();
              }}
            />
          )}
          {asking?.kind === "image" && (
            <ImageForm
              key={opened.current.n}
              file={asking.file}
              note={asking.more ? onlyFirst : undefined}
              editing={asking.at === undefined ? undefined : { alt: asking.alt ?? "", caption: asking.caption ?? "" }}
              maxCaption={maxCaption}
              onUpload={onUpload}
              stillOpen={((n) => () => opened.current.open && opened.current.n === n)(opened.current.n)}
              onCancel={close}
              onDone={(alt, caption, image) => {
                if (image) insertBlock(editor, "image", { id: image.id, alt, caption, width: image.width, height: image.height });
                else editor.view.dispatch(editor.state.tr.setNodeAttribute(asking.at!, "alt", alt).setNodeAttribute(asking.at!, "caption", caption));
                done();
              }}
            />
          )}
        </Dialog>
      )}
    </div>
  );
}

export function LessonEditor(props: LessonEditorProps) {
  const [start] = useState(() => open(props.body, { imageSrc: props.imageSrc, safeLink: props.safeLink, videoIdFrom: props.videoIdFrom, referenceOf: props.referenceOf, maxFileBytes: props.maxFileBytes }));
  const told = useRef(false);
  const { onCantEdit } = props;
  useEffect(() => {
    if (start.whole || told.current) return;
    told.current = true;
    onCantEdit?.();
  }, [start, onCantEdit]);

  if (start.whole) return <Writing {...props} content={start.content} editable />;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Alert title="This lesson can't be edited here">It has something this editor doesn't know. Nothing in it was changed.</Alert>
      <Writing {...props} content={start.content} editable={false} />
    </div>
  );
}
