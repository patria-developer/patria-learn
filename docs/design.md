# Design

The look is called **Classroom**: calm, bright and friendly, in light and dark. It comes from the Patria Developer logo.

Everything visual lives in the kit, `packages/platform-kit`. Pages only choose which parts to use.

## The rules

1. **Pages never style their own parts.** No color codes, no class names, no home-made buttons outside the kit.
2. **Something missing?** Add it to the kit first, then use it.
3. **The kit only knows how things look.** It never loads data and never depends on the site.
4. **Import each part from its own file:** `@patria/platform-kit/parts/button`. Then a page only downloads what it uses.
5. **Every part has a live preview** on the `/kit` page, in light and dark. That page is the reference. The moodboard was only the starting point.

## Which part to use

| You want to show | Use |
|---|---|
| A page with its title | `Page` with `PageHeader`. `narrow` for forms, `medium` for two columns, `wide` for a grid of cards, `full` for the catalog and a course, from edge to edge, `column` for the text of a lesson |
| Two columns that go below each other on a phone | `Split`, in a `medium` page |
| Things below or next to each other | `Stack`, `Row` |
| A list of courses | `CourseGrid` with `CourseCard`. A card is a row when a `ViewSwitch` before it in the page says so, or when the grid has `rows`: for up to three results. With `fill`, a few cards share the whole width |
| The newest courses of each topic | `Shelves` with a `Shelf` for each, its cards in a `CourseGrid` with `oneRow`, and an `Invite` on an empty one. Short shelves share a row; a shelf alone on its row takes all of it and shows up to six cards |
| The newest course on top of the catalog | `FrontTable`. It says where the reader left off, which only their browser knows |
| A course page | `CourseLayout` with a `CourseHeader` at the left (instead of a `PageHeader`) and a `CourseOutline` at the right |
| A course's main button | `StartReading`. It offers to go on where the reader's browser says they stopped, or else with the first lesson that isn't in `finished`, and keeps the line for that from the start, so nothing moves |
| A list of mentors | `MentorGrid` with `MentorCard`. The card shows the letters of the name, never the picture from Google: `/privacy` promises that only the member sees that one |
| A mentor's page | `CourseLayout` with a `MentorHeader` at the left, and their courses at the right. Its `action` is the page's main button; leave it out while the mentor is closed |
| Other courses under a course, or after its last lesson | `MoreCourses` with up to four `CourseCard`s |
| A way to narrow that list | `FilterBar` above it: a `QuickFilter` for the topics, one row to swipe on a phone, a `PickMenu` for a choice that opens, and the `ViewSwitch`. Then `ResultsHeader`, `NothingFound`, `SearchBox` and `Pagination` |
| A filter with a few choices, all in sight | `QuickFilter` |
| A lesson with its list of lessons beside it | `SidebarLayout` (in the page, not in a `layout.tsx`) with `LessonList`, a `LessonAside` as `beside`, and a `Page` of width `column` with `LessonHeader`, `LessonBody` and `LessonNav`. Give the layout a `sheetId` and the header the same `outlineId`: on a phone the list is then in a sheet behind a button under the title |
| A lesson the reader finished, in a list | `finished` on the lesson in a `LessonList` or a `CourseOutline`: a check, and the word for a screen reader |
| What a member does with the lesson they read | `LessonTools` around the buttons and their note, under the text. It isn't on paper |
| The end of a course | `CourseEnd`, instead of the last `LessonNav` |
| A box to find a lesson in a list of more than 20 | `LessonSearch`, with `NoLessonFound`. `LessonList` and `CourseOutline` bring their own |
| Bold, italic or a new line in lesson text | `Strong`, `Emphasis`, `LineBreak` |
| A tip inside a lesson | `Callout` |
| A picture or a YouTube video inside a lesson | `LessonImage` (give it `caption` for a line under the picture that everyone reads), `Video` |
| A file to download inside a lesson | `LessonFile`: a card with the kind on a sheet, the name, the size and "Download". On a narrow card the button goes under the name. `FileCard` is the card alone: the editor builds the writer's card from it |
| Writing the text of a lesson | `LessonEditor`. It's heavy, so only that page imports it. Its blocks look like the lesson page because both use `lib/lesson-classes.ts`: change a look there. Give it `namesAnotherSite` to tell the author which links readers won't get, and `above` for the lesson's title, which stands between the toolbar and the text. `autoFocus` puts the cursor in the text of a lesson that is still empty. It has no box: the text looks as it will be read |
| The page where a lesson is written | `WritingLayout` with a `WritingOutline` beside a `TitleInput` and the `LessonEditor`, and a `TypingHelp`. Its `end` holds the `SaveState` and the buttons |
| The admin page | `AdminDesk` with an `AdminFind` beside its title, a `DeskSection` for each list, `CourseRows` for courses (`wideActions` for rows with two buttons, as on `/my-learning`) and `TopicRows` for topics. Put it in `Answers`, with an `AnswerLine`: after a press, `useAnswer().say(…)` says what happened. `Moving` shows a row going to another list |
| Something true about the whole page, such as "This course is a draft" | `Alert`, a banner: tint for news, `tone="danger"` for a block |
| What happened after a press, and where to go next | `Answer`, a line of words and links. Keep it on the page while it has nothing to say |
| Nothing here, an error, not allowed, or not found | `StateMessage`. With `headingLevel={1}` it is the whole page: the words at the left, the logo's shapes at the right. Below that it is the one look of an empty list, with no box |
| A way back for a page somebody landed on by mistake | `BackButton`, which shows only when there is a page to go back to |
| The site's header and footer | `SiteHeader` and `SiteFooter`, once, in the root layout |
| The search box in the header | `HeaderSearch`: "/" puts the cursor in it |
| The button for light and dark | `ModeSwitch`, once, in the site's header |
| "Sign in" for a visitor | `SignInPanel` in the header, with a `GoogleButton` in it. It opens without JavaScript |
| The sign-in page | `SignInDoor` |
| What signing in keeps from Google | `GoogleKeeps`. The panel and the sign-in page already have it |
| Something is loading | `Skeleton` |
| "Are you sure?" | `ConfirmDialog`, with `busyLabel` for what its button says while it works. Its button is the one place with a filled red (`Button filled`) |
| A small form on top of the page | `Dialog`, with `keepOnOutsideClick` so a click beside it loses nothing |
| A way past the header for people who use a keyboard | `SkipLink`, first in the root layout. `SidebarLayout` has its own, to get past the list beside the page |
| A form field | `Field` around `Input`, `Textarea`, `Select`, `RadioGroup` or `CheckGroup`. `oneLine` on a `Textarea` for text stored as one line. `most` on a `CheckGroup` for how many can be picked |
| The chapters and lessons of a course, to add, rename, delete and drag | `OutlineEditor`. Keep a row's key the same for as long as it is on screen. `onHalfTyped` says when a title is typed but not added, so don't say "Saved" then. It draws up to 100 lessons, so give it an `onChange` and `chapters` that stay the same while something else on the page is typed. Chapters fold: `startFolded` and `onFold` let a page remember which. `startAtChapter` puts the cursor in "Chapter title" for a course without chapters, and after a chapter is added it goes to that chapter's "Lesson title". A lesson with `href` has the button that opens its text: "Write" while it is `empty`, the first one as the page's main button while no lesson has text, and "Edit" after. A chapter without lessons is deleted at once; anything with text in it asks first |
| An author's courses, one row each | `MyCourseRows`, with `CoverMark` as the small cover and `CourseState` for the word and its leaf. `actions` puts small buttons at the end of a row |
| What someone wrote when they asked to become a mentor | `ApplicationText` for themselves, and `ApplicationRows` for the admin who answers |
| Where a course is: draft, published, unpublished or taken off | `CourseState`, never the color alone |
| Whether a mentor takes new sessions | `MentorState`, never the color alone. The card and the header already have it |
| What became of a booked session: pending, confirmed, declined, cancelled, completed or not answered | `SessionState`, never the color alone |
| A page without anything yet, that asks for the first one | `Invitation` |
| How a course's card will look while it is being made | `CourseSketch`. Not for a list of courses: that is `CourseCard` |
| The page on which a course is put together | `Desk`: the outline, what is said about it, and a `FormBar beside`. Three columns from 76rem, two from 56rem with the bar at the bottom, one below |
| What is missing before something can happen | `ProblemList`. Each line leads to its field |
| The answer that something worked, next to the button | `DoneNote` |
| A member's notes, to read again | `NoteRows`, with the start of each note under its lesson |
| Something that moves from one page to the next, such as a course from its row to its own page | `MovesBetweenPages`, or `moving` on a row of `MyCourseRows`, with the same name on both |
| Picking a course's cover | `CoverPicker` for the default covers, `CoverFrame` for an own picture: drop or upload, drag, zoom. Arrow keys move it, plus and minus zoom |
| How a picture sits in a cover, on a card and in a row | `placedStyle` in `lib/cover-placing.ts`, the only place for it |
| Whether the page's changes are saved | `SaveState`, with words that are true. Give it `onRetry` when "Try again" can help |
| The buttons of a long form | `FormBar` around `SaveState` and the buttons. It stays at the bottom of the screen. With `beside`, from 76rem on it stands beside the page: the buttons, then the `SaveState`. `notes` holds answers above them. On the page where a lesson is written, the `end` of `WritingLayout` does this |

## Buttons

One primary on a screen. The others are outline, or `ghost` for the quiet one. `destructive` is an outline in red. `size="sm"` for a button inside a line or a list.

A button that sends something takes `loading` all the time, also while it is false, and `busyLabel` with its own words: "Publish" says "Publishing", and three dots walk after it. It keeps room for both, so it doesn't change width. It can't be pressed twice, and the focus stays on it.

## Movement

Movement shows what changed and where it went. It is quick, and off for people who turned movement off: then everything changes at once, and the dots stand still. The rules are in `styles/index.css`.

- **Between pages** the old page fades into the new one (0.18 s), and the header and footer stand still. A page loaded in full does it by the `@view-transition` rule. A link within the site does it by React's `ViewTransition`, which `app/page-movement.tsx` puts around the page: only another path counts, so a search, a save or a refresh moves nothing. The browser's Back and Forward don't animate. A page at the site's own address that a form or link leads to needs the `@view-transition` rule too, or the browser writes an error to its console: the practice sign-in page has it for that reason.
- **What is on both pages moves to its new place** when both give it the same `view-transition-name`: `course-<id>` on a course's cover, `my-<id>` on an author's course, `outline` on the list of lessons. A name may be on a page only once, or the whole page changes without movement.
- **A dialog** rises 8 px and fades in (0.18 s).

## The header

Up to 52rem wide, or 64rem for someone with more than two links, it is two rows: the logo, the light/dark button and the account menu or "Sign in", then the search. The links are left out there: the logo leads to the catalog, and a member's pages are in their menu. Below 40rem "Write a course" moves into that menu too. What opens under the header closes with Escape or a press outside.

## Long texts and long lists

Members write titles of up to 120 letters, and a course can have 100 lessons. So:

- **On a card, texts are cut off with "…":** the title and the description after two lines, and the topic and the author's name after one. The level and the number of lessons always show. The course's own page shows the title, the description and the author's name in full. On the front table the title and the description stop after three lines.
- **Letters are never cut.** A box that hides what doesn't fit needs room for the tail of a "g" and the accent of an "É". The site tests measure this on every page (`cutLetters`).
- **A list that can grow scrolls in a box of its own,** and opens at the current item. Put it in `ScrollToCurrent` (`lib/scroll-to-current.tsx`), and mark the current link with `aria-current="page"`.
- **A list that can get many pages has pages:** 20 courses at a time in each list on the admin page.
- **A list inside a list steps in five times at most,** so a lesson never gets wider than a phone.
- **Text takes its direction from what it says,** so an Arabic title starts at the right. The style sheet does this for titles, lists and fields. When words or a number stand before a title on the same line, put the title in `<bdi>`, inside a part of the kit.
- **Text sizes are in `rem`,** never in pixels. Then all text grows with the size a reader set in the browser. `bun run check` stops a size in pixels. A field, button or column that holds text has its size in `rem` too.
- **Try the longest case:** the course with the very long title in `packages/web/sample-data.sql` has 100 lessons.

## Fields, before the page's script works

On a slow phone a page can be read and typed in for two or three seconds before its script works. `Input`, `Textarea` and `OutlineEditor` keep what is typed by then, and `AdminFind` asks for the search and the order that were picked by then. Older changes that the tab still has go first: they come back, or are offered, as always. A `Button` of `type="submit"` waits until the script works, or the browser would send the form by itself and load the page again.

## Reading

- **Lesson text is 17 px at every width,** in lines of about 70 letters. Code may be a little wider than the text.
- **On a lesson page** the list of lessons stands beside the text from 64rem, what comes next from 78rem, and from 112.5rem the page runs from side to side. Below 64rem the list is behind a button.
- **A long list of lessons fades out at both ends,** so no row is cut in half.
- **A lesson written right to left** runs that way as a whole. `LessonBody` takes `rtl`; code doesn't count when the site decides it.
- **Reading works without the page's script.** "Copy", the box to find a lesson and "You stopped here" need it, and aren't there without it.
- **What a reader's browser keeps** about their reading is only the last lesson (`lib/last-lesson.ts`), and in the tab a note that isn't saved yet.

## Paper

A lesson can be printed. A print is always light, with dark code on white, and leaves out what only a screen needs: the list of lessons, what stands beside the text, the buttons and the footer. Give a new part of that kind `print:hidden`.

## Light and dark

The site is light. The button in the header (`ModeSwitch`) switches the whole page to dark and back, and the browser remembers the choice. What the device uses doesn't count. A small script in the head of the page (`ModeHead`) sets the mode before anything is drawn. A tag next to that script asks the browser extension Dark Reader to leave the site alone, or it would paint the light mode dark. One thing isn't solved: when a page finds out itself that something is missing, refused or broken, such as a course that doesn't exist, Next sends it empty and makes it in the browser. It is white for a moment, also for someone who chose dark. Each color in `packages/platform-kit/src/styles/tokens.css` has both values, so a part never asks which mode it's in. A form field uses `--input`, and an outline button or badge `--outline`: both are dark enough to find the edge by (3 to 1). `ModeScope` forces one mode for a piece of a page.

## Colors

A page is white in light and deep blue in dark. The values are those of the prototype's [rules](prototype/rules.html), under the kit's own names. To build a page of the prototype, translate like this:

| Prototype (`app/app.css`) | Kit token (`tokens.css`) |
|---|---|
| `--page` | `--background`, also `--card` and `--popover` |
| `--ink` | `--foreground`, also `--card-foreground`, `--popover-foreground`, `--secondary-foreground` |
| `--grey` | `--muted-foreground` |
| `--line` | `--border` |
| `--edge` | `--input` (fields) and `--outline` (outline buttons) |
| `--primary`, `--on-primary` | `--primary`, `--primary-foreground` |
| `--tint`, `--on-tint` | `--accent`, `--accent-foreground`. `--selected` is the same tint |
| `--soft` | `--muted` |
| `--ring` | `--ring` |
| `--indigo`, `--sky` | `--brand`, `--brand-sky` |
| `#fff` on a brand shape | `--brand-white` |
| `--cover-ink` | `--brand-ink` |
| `--cover-soft` | `--secondary` |
| `--danger`, `--danger-soft` | `--destructive`, `--destructive-soft` |
| `--ok` | `--success` |
| `--code`, `--on-code` | `--code`, `--code-foreground` |
| `--note`, `--note-soft` | None: the notes belong to the prototype only |

## Type

Six sizes, and `bun run check` stops any other in the kit. Only the picture for link previews, which nobody reads in a browser, has its own.

| Class | Prototype | Size | Use it for |
|---|---|---|---|
| `text-meta` | `--t-meta` | 13 px | Counts, help, the state of a course, small print |
| `text-ui` | `--t-ui` | 15 px | Buttons, fields, descriptions on cards. Also the size of anything that names none |
| `text-read` | `--t-read` | 17 px | Lesson text, a row's title, a description that leads, empty and error sentences. A field on a touch screen, so Safari doesn't zoom in |
| `text-card-title` | `--t-card` | 20 px | A course's title on a card, a dialog's title |
| `text-h2` | `--t-h2` | 24 px | A section of a page |
| `text-title` | `--t-title` | 36 px, 28 px on a phone | The one title of a page |

The sizes are in `rem`, in `styles/index.css`. `cn` in `lib/utils.ts` has to know their names, or it takes one for a color.

## Corners, shadows and focus

- Plain controls and pictures have 8 px corners (`rounded-md`, `rounded-lg`). Small marks inside a line have 4 px (`rounded-sm`).
- The leaf has three sizes: `rounded-leaf`, and `rounded-leaf-cover` and `rounded-leaf-front` for a default cover or dialog and for the front table.
- Only what floats over the page has a shadow: `shadow-pop` for a menu, a message that pops up or a dragged row, and `shadow-dialog` for a dialog. Cards have none.
- One focus ring: 2 px in `--ring`, 2 px outside. The style sheet gives it to everything, so a part adds none. Inside a box that would cut it off, a part moves it inward (`-outline-offset-2`). Around a picked cover it stands further out, past the mark of the pick. A lesson's title and text, while they are written, have neither ring nor mark: the text cursor shows where the focus is.

## Not built yet

These wait until a feature needs them: checkbox, switch, tabs, tooltip, sortable table.

## The shape

- **The leaf corner** (three round corners, one sharp) comes from the logo. It marks what acts and what is the main thing: buttons with words, a banner, the front table, a default cover, the chosen topic, the current lesson, a callout; a dialog has the larger one. Fields, icon buttons and everything else have plain round corners.
- **One primary button per screen.** The others are outline or ghost.
- **Color never carries meaning alone.** A status has a word next to it.

## Every screen has four more states

| State | What it says |
|---|---|
| Empty | What will be here, and the one thing you can do about it |
| Loading | Nothing in words. A clicked link shows a bar at the top. A part that loads later shows a grey shape of what's coming |
| Error | What didn't work and what to do next. Never a code or a stack trace. "Try again" says "Trying again" while it does |
| Refused | What you can't open, and who can |

## How we word things

- Short, plain sentences. Write for someone who has never used the site.
- Buttons say what happens: "Publish", "Save changes". Not "OK" or "Submit".
- Messages are true. Don't say "Saved" before it is.
- Use the names in [product.md](product.md). A lesson is never an article.
- No exclamation marks, no "Oops", no blame.
- Capital letter on the first word only: "Write a course".
