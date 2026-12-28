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

7. **Only YouTube plays in a lesson.** Each other site that plays here is one more company that learns who reads what, and one more promise on the privacy page. A video on another site, slides or a tool goes in as a reference: a card that leads there, and that loads nothing from it.
8. **A reference always names the site it leads to.** The card takes it from the address itself, and that is what a reader can trust: the words are the author's. `referenceOf` in `lesson-json.ts` decides what may be one, for the editor, the server and the lesson page. It takes only an `http` or `https` address without a name in front of the site, and no words that hold the written-out address of another site, one that starts with `http` or `www.`. A bare name such as "github.com" passes, alone or in a sentence, because "ASP.NET" and "Socket.IO" look the same and are honest titles. The author types the title: the server fetches nothing from the address, so nobody can use it to reach something behind it.

**Not tried:** real phones, Safari, Firefox, a real screen reader, and pasting from the real apps. W4 tries them.

The trial was in `trials/editor` until W4 was done. It is in Git, in the commit "test(editor): try Tiptap against BlockNote (F6)".
