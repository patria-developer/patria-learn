# Wide screens and fingers

- **Changed:** My courses, a course's own page and the admin page start where the header starts, so a wide screen has no empty sides. The pages with one form, a new course and the cover, stay in the middle at a medium width.
- **Changed:** a search or filter with up to three results shows them as rows, and a few cards share the whole width.
- **Fixed:** on a course page with long chapters, a short chapter uses the width of its row, so a long chapter title is no longer squeezed into a narrow column.
- **Fixed:** on a touch screen the logo, the author under a card, a search match, and links that stand alone ("Change the cover", "See what readers see", "Back to the course") have the height a finger needs.
- **For builders:** `TextLink` takes `alone` for a link outside a sentence. `CourseGrid` takes `fill` and `rows`. `Page`'s `wide` is as wide as the header.
