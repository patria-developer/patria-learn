# D2. References in a lesson

- **New:** a lesson can hold a reference: a card that leads to an article, documentation, code, a video, slides or a tool on another site. It is in the `/` menu as "Reference", with an address, a title, what it is and, if the author likes, why it's worth opening. The card always names the site it leads to, and on paper the whole address.
- **New:** when an author adds a video and the address isn't a single YouTube video, the dialog offers to add it as a reference. Only YouTube plays inside a lesson.
- **For builders:** `referenceOf` in `packages/web/src/lesson-json.ts` says what may be stored and shown as a reference. A new kind goes in `packages/web/src/reference-kinds.ts` and in the kit's `parts/lesson-reference.tsx`; `lesson-editor.test.ts` fails until both have it.
