import { Node } from "@tiptap/core";
import { embedUrl, isVideoId } from "../shared/youtube";

export const Youtube = Node.create({
  name: "youtube",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({
    videoId: {
      default: null,
      parseHTML: (el) => el.getAttribute("data-youtube"),
      renderHTML: (attrs) => ({ "data-youtube": attrs.videoId }),
    },
  }),
  parseHTML: () => [{ tag: "div[data-youtube]", getAttrs: (el) => (isVideoId(el.getAttribute("data-youtube")) ? null : false) }],
  renderHTML: ({ node, HTMLAttributes }) =>
    isVideoId(node.attrs.videoId)
      ? ["div", HTMLAttributes, ["iframe", { class: "video", src: embedUrl(node.attrs.videoId), title: "YouTube video", allowfullscreen: "true", referrerpolicy: "strict-origin-when-cross-origin" }]]
      : ["div", { class: "broken" }, "This video can't be shown."],
});
