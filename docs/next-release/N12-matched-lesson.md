# N12. The lesson a search matched, the server's part

- **New:** a search sends along the lesson it matched in each course. No card shows it yet.
- **For builders:** call `listPublished({ search, … })` as before. A course whose readable lessons have a word of the search in a title now has `lesson: { id, title, number, href }`, so a card can say "Lesson 2: Your first commit". `number` counts the lessons readers see, as the lesson's own page does. Without a search, or when no lesson title has a word of it, there is no `lesson`. Of several, it is the first with a word that the card doesn't have, and otherwise the first with any word.
- **New, on the card:** a search result says which lesson matched, such as "Lesson 2: Your first commit", with the word marked and linked to that lesson.
