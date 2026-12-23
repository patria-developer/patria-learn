# 7. The lesson editor is Tiptap

Chosen after a trial with the same lesson in Tiptap 3.35 and BlockNote 0.59.

**Decision.** Lessons are written in Tiptap and saved as its JSON. We build the `/` menu ourselves, and we show lessons with a small renderer of our own.

**Why.**

| | Tiptap | BlockNote |
|---|---|---|
| Editor page, scripts and styles, compressed | 218 kB | 437 kB |
| Reader page | the same | the same |
| Our own code for the `/` menu | 112 lines | 35 lines |
| Text pasted from Google Docs or Notion | clean | keeps the other app's colors |
| Saved size of three simple blocks | 194 bytes | 486 bytes |
| `/` menu for screen readers | has a name | has no name |

Both passed the rest: five kinds of block by keyboard and by touch, undo, saving and loading, and hostile content.

**The price.** BlockNote brings a drag handle, a toolbar on selected text, and link and image popups. With Tiptap we build what we want of those. The trial only covers the five-item menu. If W4 grows well past that, look at BlockNote again.

## Rules for W4

1. **Turn on `enableContentCheck`, and stop saving when it fails.** Without it, a block the editor doesn't know opens as an empty lesson, and the next save overwrites the real one.
2. **Show lessons with our own renderer.** It checks every address, and shows the rest of a lesson when one block is unknown. Tiptap's own renderer lets a `javascript:` image address through.
3. **Save only the YouTube video id,** never a whole address or embed code.
4. **Ask for a description of each image.** The trial had none, and it was the only accessibility error.
5. **Turn on the `code` mark.** The trial had it off, but lessons already use inline code. Without it, the content check refuses Intro to Git.
6. **`packages/web/src/lesson-blocks.tsx` is the one renderer.** Add the image and video blocks there, with their kit parts.

**Not tried:** real phones, Safari, Firefox, a real screen reader, and pasting from the real apps. W4 tries them.

The trial is in `trials/editor`, and opens at `/trials/editor/` on the docs server. Build it first, with `bun install` and `bun run build` in `trials/editor`. Delete it when W4 is done.
