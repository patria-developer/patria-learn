# N9. The lesson editor and the admin page

- **Changed:** a lesson is written the way it will be read: its title as a title, the text without a box, the toolbar above both. The course's lessons stand beside it, empty ones marked "Empty", and "Add a lesson" and "Next lesson" add one from there. On a phone the list and "What you can type" fold away, and the buttons stay at the bottom of the screen.
- **Changed:** the admin page lists courses as rows with their cover. "Unpublish" is "Take off" now, and every act is answered in a line at the top. A topic is renamed in its row.
- **Fixed:** the first click on a picture that opens a lesson chooses it. On a phone, the line being written stays above the buttons at the bottom.
- **For builders:** `WritingLayout`, `WritingOutline`, `TitleInput` and `TypingHelp` make the writing page; `LessonEditor` takes `above` for what stands between its toolbar and the text. `AdminDesk`, `CourseRows`, `TopicRows`, `Answers` with `AnswerLine` and `useAnswer`, and `Moving` make the admin page. `NameForm` takes `onCancel` and `autoFocus`.
- **Changed:** while a lesson is written, its title and text carry no ring and no mark at their side. The text cursor shows where the focus is.
