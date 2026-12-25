# N4. The front table

- **New:** on top of the whole catalog stands the newest course, with the lessons inside it and "Start reading". On a wide screen the next three stand beside it.
- **New:** when the reader's browser remembers a lesson of that course, the button says "Go on with lesson 3 of 5". When it remembers another course, a block says which one and leads back to it. This stays in the browser.
- **For builders:** the memory is `readLastLesson` and `writeLastLesson` in `lib/last-lesson.ts` of the kit; the lesson page writes it. The parts are `FrontTable`, and `ReadButton` and `ReadingBlock` in `last-read.tsx`.
