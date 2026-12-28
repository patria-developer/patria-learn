/** The blocks the `/` menu and the toolbar's "Add a block" offer. */
import { Code, FileDown, Heading2, Heading3, Image, List, ListOrdered, MessageSquareText, SquareArrowOutUpRight, SquarePlay } from "lucide-react";

export const lessonItems = [
  { id: "heading", title: "Heading", hint: "Start a new part", words: "title h2", Icon: Heading2 },
  { id: "subheading", title: "Small heading", hint: "A part inside a part", words: "title h3 subheading", Icon: Heading3 },
  { id: "bulletList", title: "List", hint: "Points below each other", words: "bullet points ul", Icon: List },
  { id: "orderedList", title: "Numbered list", hint: "Steps in order", words: "ordered steps ol", Icon: ListOrdered },
  { id: "codeBlock", title: "Code", hint: "Code or commands", words: "snippet pre terminal", Icon: Code },
  { id: "image", title: "Image", hint: "A picture from your device", words: "picture photo", Icon: Image },
  { id: "youtube", title: "YouTube video", hint: "From a pasted link", words: "video yt", Icon: SquarePlay },
  { id: "file", title: "File", hint: "For readers to download", words: "pdf word docx txt markdown md csv download attachment upload", Icon: FileDown },
  { id: "reference", title: "Reference", hint: "A card that leads to another site", words: "card link url website article documentation repository slides tool resource external embed vimeo loom", Icon: SquareArrowOutUpRight },
  { id: "callout", title: "Callout", hint: "A note that stands out", words: "note tip box", Icon: MessageSquareText },
] as const;

export type LessonItem = (typeof lessonItems)[number];

export function itemsFor(query: string): LessonItem[] {
  const q = query.toLowerCase();
  return lessonItems.filter((item) => `${item.title} ${item.words}`.toLowerCase().split(" ").some((word) => word.startsWith(q)) || item.title.toLowerCase().startsWith(q));
}
