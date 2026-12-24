# L9. Long texts and long lists

- **Changed:** on a phone the topics are one row to swipe, and the row fades out while there is more. It opens at the chosen topic.
- **Changed:** the list of lessons stays next to the page while you read, scrolls by itself and opens at the current lesson. On a phone the open list takes at most 70 % of the screen's height.
- **Changed:** a course card cuts off a title after two lines, and a long topic or author's name after one. The level and the number of lessons always show.
- **Good to know:** without JavaScript nothing fades, and both open at their start. On a slow computer the first page shows the list at its start for a moment, and then moves to the lesson.
- **For builders:** `ScrollToCurrent` in the kit makes a box that opens at the link with `aria-current="page"`. The course with the very long title in `packages/web/sample-data.sql` now has 100 lessons. `docs/design.md` says what is cut off where.
