import { filterSuggestionItems, SuggestionMenu } from "@blocknote/core/extensions";
import { SuggestionMenuController, type DefaultReactSuggestionItem } from "@blocknote/react";
import { askImage, askVideo } from "../shared/ask";
import { ITEMS, type ItemId } from "../shared/items";
import type { LessonEditor } from "./schema";

/** Put the block where the "/" was: replace an empty block, else add one below. */
function place(editor: LessonEditor, block: any) {
  const current = editor.getTextCursorPosition().block;
  const empty = Array.isArray(current.content) && current.content.length === 0;
  const placed: any = empty ? editor.updateBlock(current, block) : (editor.insertBlocks([block], current, "after")[0] as any);
  if (block.type === "image" || block.type === "youtube") {
    editor.setTextCursorPosition(placed);
    let next: any = editor.getTextCursorPosition().nextBlock;
    next ??= editor.insertBlocks([{ type: "paragraph" }], placed, "after")[0]!;
    editor.setTextCursorPosition(next);
  } else editor.setTextCursorPosition(placed, "end");
}

async function run(editor: LessonEditor, id: ItemId) {
  if (id === "heading") return place(editor, { type: "heading", props: { level: 2 } });
  if (id === "code") return place(editor, { type: "codeBlock" });
  if (id === "callout") return place(editor, { type: "callout" });
  const value = id === "image" ? await askImage() : await askVideo();
  editor.focus();
  if (value === null) return;
  place(editor, id === "image" ? { type: "image", props: { url: value } } : { type: "youtube", props: { videoId: value } });
}

export function SlashMenu({ editor }: { editor: LessonEditor }) {
  const items: DefaultReactSuggestionItem[] = ITEMS.map((item) => ({
    title: item.title,
    subtext: item.hint,
    aliases: [...item.words],
    icon: <span>{item.icon}</span>,
    onItemClick: () => void run(editor, item.id),
  }));
  return <SuggestionMenuController triggerCharacter="/" getItems={async (query) => filterSuggestionItems(items, query)} />;
}
