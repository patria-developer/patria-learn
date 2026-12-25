# N7. Answers to what people do, and movement between pages

- **Changed:** buttons with words have the leaf corner and are a little taller. A red button is an outline; it is filled only in the dialog that asks first. A button that is off or sending is grey instead of faded.
- **Changed:** a button that is sending says what it does, such as "Publishing", with three dots, and keeps its width.
- **Changed:** "Saved" and "Saving…" are plain grey words without an icon, and "Try again" stands right after the words it belongs to.
- **Changed:** dialogs have the leaf corner and rise as they open. Banners are tinted, red for a block.
- **Changed:** the pages for not found, an error and "only admins" have the words at the left and the logo's shapes at the right, each with a way on. A list with nothing in it has no box.
- **Changed:** following a link fades the old page into the new one, and the header and footer stand still. Not for people who turned movement off, and not with the browser's Back and Forward.
- **For builders:** give a button that sends `loading={…}` and `busyLabel="…ing"` (`NameForm` and `ConfirmDialog` take `busyLabel` too), and give `SaveState` `onRetry` instead of a button beside it. New parts: `Answer` (the line after an action) and `BackButton`.
- **For builders:** the practice sign-in page has the movement rule too, because it stands at the site's own address.
- **For builders:** to move something from one page to the next, give it the same `view-transition-name` on both, such as `course-<id>` or `outline`, only once on each page.
