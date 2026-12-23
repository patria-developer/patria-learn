# W4. Lesson editor

- **New:** lessons are written as they will look, with a `/` menu (heading, small heading, list, numbered list, code, image, YouTube video, callout) and a toolbar with the same list for phones. Pictures can be chosen, dropped or pasted, and need a description or "Only decoration". Text pasted from Google Docs, Word or Notion keeps only the blocks a lesson has.
- **New:** lessons show pictures and YouTube videos. A video is loaded from `youtube-nocookie.com`.
- **New:** a link whose words name another site than it leads to, such as the words https://github.com leading somewhere else, is shown as plain words.
- **New:** the author is told when readers won't get a link. Readers see spaces, empty lines and line breaks as the author does. A click beside a link, video or picture dialog keeps it, and Enter in a short description makes a space.
- **New:** a lesson that was deleted meanwhile offers the way to My courses, not a reload.
- **For builders:** `LessonEditor` from `@patria/platform-kit/parts/lesson-editor`. `onChange` is called only when the lesson differs, never on opening. A lesson with something the editor doesn't know opens read-only with its own sentence, calls `onCantEdit` once and never calls `onChange`.
- **For builders:** a new block goes in `packages/web/src/lesson-json.ts`, the kit's `lib/lesson-schema.ts` and `lesson-blocks.tsx`. `lesson-editor.test.ts` fails until it has all three.
- **For builders:** `imagePath(id)` is in `packages/web/src/address.ts`.
