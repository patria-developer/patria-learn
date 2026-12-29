-- Made-up content: for trying migrations on a database that isn't empty, for the site tests, and for `bun run sample`.
-- It fits the tables of the current version. Add to it when a table is added.
INSERT INTO "topics" ("name", "position", "hidden") VALUES ('Data', 60, true), ('Bahasa Indonesia', 70, false);

-- A course from plain text. "# " starts a chapter and "## " a lesson. In a lesson, "### " is a heading, "- " a list item,
-- "> " a callout, "$ " a line of code, and any other line a paragraph.
CREATE FUNCTION pg_temp.course(_title text, _about text, _level text, _topic text, _cover text, _author text, _published timestamptz, _outline text DEFAULT '', _status text DEFAULT 'published')
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  course int; chapter int; lesson int; n int := 0; line text; rest text; words jsonb; block jsonb;
BEGIN
  INSERT INTO courses (title, description, level, topic_id, cover, author_name, status, published_at)
  VALUES (_title, _about, _level, (SELECT id FROM topics WHERE name = _topic), _cover, _author, _status, _published)
  RETURNING id INTO course;
  FOREACH line IN ARRAY regexp_split_to_array(_outline, '\s*\n\s*') LOOP
    n := n + 1;
    IF line = '' THEN CONTINUE;
    ELSIF line LIKE '# %' THEN
      INSERT INTO chapters (course_id, title, position) VALUES (course, substr(line, 3), n) RETURNING id INTO chapter;
    ELSIF line LIKE '## %' THEN
      INSERT INTO lessons (chapter_id, title, position, body) VALUES (chapter, substr(line, 4), n, '{"type":"doc","content":[]}') RETURNING id INTO lesson;
    ELSE
      rest := regexp_replace(line, '^(###|-|>|\$) ', '');
      words := jsonb_build_array(jsonb_build_object('type', 'text', 'text', rest));
      block := CASE
        WHEN line LIKE '### %' THEN jsonb_build_object('type', 'heading', 'attrs', '{"level":2}'::jsonb, 'content', words)
        WHEN line LIKE '- %' THEN jsonb_build_object('type', 'bulletList', 'content', jsonb_build_array(jsonb_build_object('type', 'listItem', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', words)))))
        WHEN line LIKE '> %' THEN jsonb_build_object('type', 'callout', 'content', words)
        WHEN line LIKE '$ %' THEN jsonb_build_object('type', 'codeBlock', 'content', words)
        ELSE jsonb_build_object('type', 'paragraph', 'content', words)
      END;
      -- List items and lines of code that follow each other share one block.
      UPDATE lessons SET body = CASE
        WHEN block->>'type' = 'bulletList' AND body#>>'{content,-1,type}' = 'bulletList' THEN jsonb_set(body, '{content,-1,content}', (body#>'{content,-1,content}') || (block->'content'))
        WHEN block->>'type' = 'codeBlock' AND body#>>'{content,-1,type}' = 'codeBlock' THEN jsonb_set(body, '{content,-1,content,0,text}', to_jsonb((body#>>'{content,-1,content,0,text}') || E'\n' || rest))
        ELSE jsonb_set(body, '{content}', (body->'content') || block)
      END WHERE id = lesson;
    END IF;
  END LOOP;
END $$;

-- The newest, which the catalog shows first.
SELECT pg_temp.course('Responsive layouts with CSS Grid', 'Build layouts that work on a phone and a wide screen without media query soup.', 'Beginner', 'Frontend', 'sky', 'Rina', '2026-12-20 09:00+07', $c$
# The grid
## Rows and columns
A grid places things in rows and columns at the same time. Set it on the parent, and its children take the cells.
$ .cards {
$   display: grid;
$   grid-template-columns: repeat(3, 1fr);
$   gap: 1rem;
$ }
## The fr unit
One fr is one share of the space that is left. A column of 2fr gets twice as much of it as a column of 1fr.
## Gaps
The gap property puts space between cells, and none around the outside.
# Without media queries
## auto-fill and minmax
This line makes as many columns as fit, each at least 16rem wide.
$ grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
> On a screen narrower than 16rem the column sticks out. Use minmax(min(16rem, 100%), 1fr) to stop that.
## Named areas
With grid-template-areas you draw the layout with words, and give each child the name of its place.
## When to use flexbox
- Flexbox lays things out in one direction, such as a row of buttons.
- Grid lays things out in two, such as a page of cards.
$c$);
SELECT pg_temp.course('Figma auto layout', 'Make frames that resize the way you expect. Buttons, cards, whole screens.', 'Beginner', 'Design', 'soft', 'Sekar', '2026-12-13 09:00+07', $c$
# One frame
## Turn it on
Select a frame and press Shift and A. Its children now sit in a row or a column.
## Padding and spacing
Padding is the space inside the edge of the frame. Spacing is the space between the children.
## Hug, fill and fixed
- Hug: the frame is as big as what's in it.
- Fill: a child takes the room its parent has left.
- Fixed: the size stays what you typed.
# Real parts
## A button
Put a text in an auto layout frame with padding. The button now grows with its label.
## A card
Stack an image, a title and a line of text in a column. Set the texts to fill, so they wrap.
$c$);
SELECT pg_temp.course('REST APIs with Express', 'Routes, validation and errors for a small API you can put online.', 'Intermediate', 'Backend', 'close', 'Bayu', '2026-12-06 09:00+07', $c$
# Routes
## Your first route
A route answers one method on one path.
$ app.get("/hello", (req, res) => {
$   res.json({ message: "Hello" });
$ });
## Parameters
A colon in a path makes a parameter. For /books/7 the route /books/:id gets "7" in req.params.id. It is always text.
## Reading a body
Add express.json() before your routes, or req.body stays undefined.
# Safe input
## Check what comes in
Anyone can send anything. Check every field before you use it, and answer 400 when it's wrong.
## Status codes
- 200: it worked.
- 201: something was made.
- 400: the request is wrong.
- 404: there is no such thing.
- 500: the server failed.
# Errors
## One place for errors
A function with four arguments, added after all routes, handles the errors.
## Don't leak details
> Send a short message to the caller. Write the details to your own log.
$c$);
SELECT pg_temp.course('Design tokens in practice', 'Name your colors and spacing once, then use them in Figma and in code.', 'Intermediate', 'Design', 'indigo', 'Nadia', '2026-11-29 09:00+07', $c$
# Names
## What a token is
A token is a name for a value, such as a color or a space. Change the value once and every place follows.
## Name the job
Call it "text-muted", not "gray-500". The name stays true when the color changes.
# Use
## In CSS
$ :root { --space-m: 1rem; }
$ .card { padding: var(--space-m); }
## In Figma
Variables are Figma's tokens. A variable can have one value for light and another for dark.
$c$);
SELECT pg_temp.course('React state, simply', 'When to use state, when to lift it, and when you don''t need it at all.', 'Intermediate', 'Frontend', 'sky', 'Yoga', '2026-11-22 09:00+07', $c$
# State
## What state is
State is what a component remembers between renders. Setting it renders the component again.
$ const [count, setCount] = useState(0);
## Updating from the old value
Pass a function when the new value depends on the old one.
$ setCount((count) => count + 1);
# Less state
## Work it out
If you can calculate a value from props or other state, calculate it while rendering. Don't store it.
## Lift it up
When two components need the same state, move it to their closest shared parent.
## Keys reset state
Give a component a new key and React makes a new one, with fresh state.
$c$);
SELECT pg_temp.course('Writing emails in English', 'Short, clear and polite emails that get an answer.', 'Beginner', 'English', 'soft', 'Maya', '2026-11-15 09:00+07', $c$
# The parts
## The subject line
Say what the email is about in a few words, such as "Meeting moved to Friday".
## Greeting and closing
"Hi Sam," is friendly and fine for most work. "Dear Mr. Lee," is formal. Close with "Best regards," and your name.
# The message
## Start with the point
Put the question or the news in the first two lines.
## Ask politely
- Could you send me the file by Monday?
- Would Tuesday work for you?
$c$);
SELECT pg_temp.course('Speaking up in a standup', 'Say what you did, what comes next and what blocks you, in under a minute.', 'Beginner', 'English', 'indigo', 'Maya', '2026-11-08 09:00+07', $c$
# Three sentences
## Yesterday
Use the past tense: "I fixed the sign-in bug."
## Today
Use "I'm going to" for your plan: "I'm going to write the tests."
# Asking for help
## Say what blocks you
"I'm stuck on the upload. Could someone look at it with me after this?"
$c$);
SELECT pg_temp.course('Run a good meeting', 'An agenda, a time box and notes people can act on.', 'Beginner', 'Other', 'close', 'Dewi', '2026-11-01 09:00+07', $c$
# Before
## Do you need one?
If nobody has to decide or discuss anything, write a message instead.
## Write the agenda
List the questions to answer, and send the list a day early.
# After
## Notes with owners
Write each action with one name and one date.
$c$);
SELECT pg_temp.course('Menulis dokumentasi yang dibaca', 'Cara menulis petunjuk yang singkat dan jelas.', 'Beginner', 'Bahasa Indonesia', 'sky', 'Putri', '2026-10-25 09:00+07', $c$
# Sebelum menulis
## Siapa pembacanya
Tentukan dulu siapa yang akan membaca, dan apa yang ingin mereka lakukan.
## Satu dokumen, satu tujuan
Kalau ada dua tujuan, buat dua dokumen.
# Saat menulis
## Mulai dengan langkah
Tulis langkah-langkahnya berurutan. Satu kalimat untuk satu langkah.
$c$);
SELECT pg_temp.course('SQL: asking a database', 'Select, filter, sort and join, with small examples.', 'Beginner', 'Backend', 'indigo', 'Bayu', '2026-10-18 09:00+07', $c$
# Reading rows
## SELECT and WHERE
$ SELECT name FROM members WHERE city = 'Bandung';
## ORDER BY and LIMIT
Without ORDER BY the database may return rows in any order.
# Two tables
## JOIN
A join puts rows of two tables side by side where a condition is true.
$c$);
SELECT pg_temp.course('Keyboard friendly pages', 'Make every button and link work without a mouse.', 'Intermediate', 'Frontend', 'soft', 'Rina', '2026-10-11 09:00+07', $c$
# Basics
## Use real buttons
A button element works with Tab, Enter and Space. A clickable div does none of that by itself.
## Keep the focus visible
Never remove the outline without putting something just as clear in its place.
# Check it
## Try it yourself
Put the mouse away and use your page with Tab, Shift and Tab, Enter and Escape.
$c$);
SELECT pg_temp.course('Color contrast that works', 'Pick text colors people can read.', 'Beginner', 'Design', 'close', 'Sekar', '2026-10-04 09:00+07', $c$
# Contrast
## The numbers
WCAG asks for a contrast of at least 4.5 to 1 for normal text, and 3 to 1 for large text.
## Not color alone
Add a word or an icon, so people who see colors differently get the message too.
# Practice
## Check both modes
A pair that works in light can fail in dark. Check both.
$c$);
SELECT pg_temp.course('Presenting your work', 'Show what you made so people understand why it matters.', 'Beginner', 'Other', 'indigo', 'Dewi', '2026-09-27 09:00+07', $c$
# Prepare
## One message
Decide the one thing people should remember, and say it first.
## Show it working
A short demo says more than many slides.
# Present
## Leave time for questions
Plan to finish early.
$c$);
SELECT pg_temp.course('English tenses at work', 'Past, present and future in the sentences you use every day.', 'Intermediate', 'English', 'sky', 'Maya', '2026-09-20 09:00+07', $c$
# Past
## Simple past
For something finished at a known time: "We released it on Monday."
## Present perfect
For something whose result matters now: "We have released it."
# Future
## Will and going to
"I'll check" is decided now. "I'm going to check" was planned before.
$c$);
SELECT pg_temp.course('Docker for a small site', 'Images, containers and Compose, only what you need.', 'Intermediate', 'Backend', 'close', 'Bayu', '2026-09-13 09:00+07', $c$
# Containers
## Image and container
An image is a packed-up program. A container is a running copy of it.
## Keep data in a volume
What a container writes is gone when the container is removed, unless it went to a volume.
# Compose
## One file for all
Docker Compose starts several containers from one file with docker compose up.
$c$);
SELECT pg_temp.course('Semantic HTML', 'Use the element that says what the thing is.', 'Beginner', 'Frontend', 'indigo', 'Rina', '2026-09-06 09:00+07', $c$
# Structure
## Landmarks
header, nav, main and footer let a screen reader jump around a page.
## Headings in order
Use one h1, then h2 for its parts and h3 inside those.
# Forms
## Label every field
A label tied to its field is read out with it, and a click on it moves to the field.
$c$);
SELECT pg_temp.course('Public speaking without panic', 'Breathe, slow down and start strong.', 'Beginner', 'Other', 'soft', 'Dewi', '2026-08-30 09:00+07', $c$
# Before
## Practise out loud
Saying it shows the hard parts that reading it hides.
## Know your first sentence
A first sentence you know by heart gets you started.
# During
## Pause
A short silence feels longer to you than to the people listening.
$c$);
SELECT pg_temp.course('Dasar pemrograman untuk pemula', 'Variabel, kondisi dan perulangan, tanpa istilah yang rumit.', 'Beginner', 'Bahasa Indonesia', 'close', 'Putri', '2026-08-23 09:00+07', $c$
# Dasar
## Variabel
Variabel adalah nama untuk menyimpan sebuah nilai.
## Kondisi
Dengan if, program memilih apa yang dijalankan.
# Perulangan
## Mengulang
Perulangan menjalankan perintah yang sama beberapa kali.
$c$);

-- Further back: the odd ones.
SELECT pg_temp.course('A very long title that keeps going to see what a card, a page header and a breadcrumb do with it, including a word like Pneumonoultramicroscopicsilicovolcanoconiosisantidisestablishmentarianism', 'The title is the test.', 'Advanced', 'Other', 'indigo', 'A member with a rather long name, Raden Mas Haryo Kusumaningrat', '2026-08-16 09:00+07', $c$
# A chapter with a long name: Pneumonoultramicroscopicsilicovolcanoconiosisantidisestablishmentarianism
## Pneumonoultramicroscopicsilicovolcanoconiosisantidisestablishmentarianism
Pneumonoultramicroscopicsilicovolcanoconiosisantidisestablishmentarianismpneumonoultramicroscopicsilicovolcanoconiosis
$ const oneVeryLongLine = "that has to scroll inside its own box instead of making the whole page wider than the screen it is on";
# A chapter that makes this the longest course a member can write
$c$ || (SELECT string_agg(format(E'## Step %s of many\nThis is step %s.', n, n), E'\n' ORDER BY n) FROM generate_series(2, 100) n));
SELECT pg_temp.course('A course with no description', '', 'Beginner', 'Other', 'sky', 'Dewi', '2026-08-09 09:00+07', $c$
# Only chapter
## Only lesson
This course has a title and one lesson.
$c$);
SELECT pg_temp.course('はじめてのプログラミング', '日本語で書かれたコースです。', 'Beginner', 'Other', 'soft', '佐藤', '2026-08-02 09:00+07', $c$
# 基本
## 変数
変数は値に付ける名前です。
$c$);
SELECT pg_temp.course('100% <b>&"quotes"', 'A title that must be shown as it is written.', 'Intermediate', 'Other', 'close', 'O''Brien <i>', '2026-07-26 09:00+07', $c$
# <b>Chapter</b> & "friends"
## 50% <script>alert(1)</script>
<img src=x onerror=alert(1)> is text here, not a picture.
$c$);
SELECT pg_temp.course('A cover the kit does not know', 'It shows the first cover.', 'Beginner', 'Other', 'sunset', 'Sekar', '2026-07-19 09:00+07', $c$
# Only chapter
## Only lesson
Covers are stored as plain text.
$c$);
SELECT pg_temp.course('A course without lessons yet', 'Published before its first lesson.', 'Beginner', 'Other', 'indigo', 'Maya', '2026-07-12 09:00+07');
SELECT pg_temp.course('A course with an empty chapter', 'The chapter in the middle has no lessons.', 'Advanced', 'Other', 'sky', 'Bayu', '2026-07-05 09:00+07', $c$
# First
## Before the gap
The next chapter is empty.
# Nothing here yet
# Last
## After the gap
This is lesson 2 of 2.
$c$);
SELECT pg_temp.course('Reading a spreadsheet', 'Its topic is hidden from the filter, but the course stays.', 'Beginner', 'Data', 'soft', 'Dewi', '2026-06-28 09:00+07', $c$
# Cells
## Rows, columns, cells
A cell is named by its column and its row, such as B3.
$c$);
SELECT pg_temp.course('Lessons that test the reader', 'Blocks and links a lesson page has to cope with.', 'Advanced', 'Other', 'close', 'Dewi', '2026-06-21 09:00+07', $c$
# Odd lessons
## Every kind of block
## A block from the future
## A link that runs code
## Nothing at all
$c$);
SELECT pg_temp.course('Published at the same moment, one', 'Two courses with one date keep one order.', 'Beginner', 'Other', 'indigo', 'Dewi', '2026-06-14 09:00+07', $c$
# Only chapter
## Only lesson
One of a pair.
$c$);
SELECT pg_temp.course('Published at the same moment, two', 'Two courses with one date keep one order.', 'Beginner', 'Other', 'sky', 'Dewi', '2026-06-14 09:00+07', $c$
# Only chapter
## Only lesson
The other of the pair.
$c$);

-- Never public. A search for "git" would show them if a query leaked them.
SELECT pg_temp.course('Draft about Git', 'Nobody but its author may see this.', 'Beginner', 'Backend', 'indigo', 'Rina', NULL, $c$
# Draft chapter
## Draft lesson
Not ready.
$c$, 'draft');
SELECT pg_temp.course('Taken down course about Git', 'It was published once.', 'Beginner', 'Backend', 'sky', 'Bayu', '2026-12-01 09:00+07', $c$
# Old chapter
## Old lesson
Taken off the catalog.
$c$, 'unpublished');

UPDATE lessons SET body = $j${"type":"doc","content":[
  {"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"A heading"}]},
  {"type":"paragraph","content":[{"type":"text","text":"Bold","marks":[{"type":"bold"}]},{"type":"text","text":", "},{"type":"text","text":"italic","marks":[{"type":"italic"}]},{"type":"text","text":", "},{"type":"text","text":"code","marks":[{"type":"code"}]},{"type":"hardBreak"},{"type":"text","text":"a web link","marks":[{"type":"link","attrs":{"href":"https://git-scm.com/"}}]},{"type":"text","text":" and "},{"type":"text","text":"an email link","marks":[{"type":"link","attrs":{"href":"mailto:hello@example.com"}}]}]},
  {"type":"heading","attrs":{"level":3},"content":[{"type":"text","text":"A smaller heading"}]},
  {"type":"orderedList","attrs":{"start":3},"content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"Third"}]}]},{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"Fourth"}]}]}]},
  {"type":"callout","content":[{"type":"text","text":"A callout."}]},
  {"type":"codeBlock","content":[{"type":"text","text":"git status"}]}
]}$j$ WHERE title = 'Every kind of block';
UPDATE lessons SET body = $j${"type":"doc","content":[
  {"type":"paragraph","content":[{"type":"text","text":"Before the unknown block."}]},
  {"type":"quiz","content":[{"type":"paragraph","content":[{"type":"text","text":"Which command saves a snapshot?"}]}]},
  {"type":"paragraph","content":[{"type":"text","text":"After the unknown block."}]}
]}$j$ WHERE title = 'A block from the future';
UPDATE lessons SET body = $j${"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Do not "},{"type":"text","text":"press here","marks":[{"type":"link","attrs":{"href":"javascript:alert(1)"}}]},{"type":"text","text":"."}]}]}$j$ WHERE title = 'A link that runs code';
UPDATE lessons SET body = 'null' WHERE title = 'Nothing at all';

-- Members, who can sign in with the practice server (deploy/practice/sign-in.mjs): Rina and Dimas are mentors, Wulan is a
-- student, and Sari looks after the site. An account's `account_id` is
-- "practice-" and the person's id there. Someone who signed in already keeps their member. The other authors below
-- have a member too, so their name leads to their courses, but no account: nobody can sign in as them.
CREATE FUNCTION pg_temp.member(_person text, _name text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE found text;
BEGIN
  SELECT member_id INTO found FROM accounts WHERE provider_id = 'google' AND account_id = 'practice-' || _person;
  IF found IS NULL THEN
    found := 'sample-' || _person;
    INSERT INTO members (id, name, email, email_verified) VALUES (found, _name, _person || '@example.com', true);
    INSERT INTO accounts (id, account_id, provider_id, member_id) VALUES ('sample-account-' || _person, 'practice-' || _person, 'google', found);
  END IF;
  RETURN found;
END $$;
SELECT pg_temp.member('sari', 'Admin Sari');
SELECT pg_temp.member('wulan', 'Wulan');

-- Rina's courses in every state, and two of Dimas's that an admin took off. None of them adds to the catalog.
SELECT pg_temp.course('Animation with CSS', 'Move things with transitions and keyframes, without a library.', 'Beginner', 'Frontend', 'soft', 'Rina', NULL, $c$
# Transitions
## Your first transition
A transition makes a change take time instead of happening at once.
## Easing
$c$, 'draft');
SELECT pg_temp.course('Naming CSS classes', 'Names that still make sense a year later.', 'Beginner', 'Frontend', 'indigo', 'Rina', '2026-11-05 09:00+07', $c$
# Names
## Say what it is
Name a class after what the thing is, not how it looks today.
$c$, 'unpublished');
SELECT pg_temp.course('Learn all of CSS in one hour', 'Everything about CSS, in sixty minutes.', 'Beginner', 'Frontend', 'close', 'Rina', '2026-12-10 09:00+07', $c$
# One hour
## Start the clock
Nobody learns all of CSS in an hour. Here is what fits in one.
$c$, 'unpublished');
SELECT pg_temp.course('Win every argument online', 'How to always have the last word.', 'Beginner', 'Other', 'sky', 'Dimas', '2026-12-09 09:00+07', $c$
# Rules
## The last word
$c$, 'unpublished');
SELECT pg_temp.course('Get rich with spreadsheets', 'One sheet, endless money.', 'Beginner', 'Other', 'soft', 'Dimas', '2026-12-11 09:00+07', $c$
# The sheet
## One cell
Type a number. It stays a number.
$c$, 'unpublished');

-- A lesson with nothing in it, as the site stores one.
UPDATE lessons SET body = '{"type":"doc","content":[{"type":"paragraph"}]}', empty = true
WHERE title IN ('Easing', 'The last word') AND chapter_id IN
  (SELECT chapters.id FROM chapters JOIN courses ON courses.id = chapters.course_id WHERE courses.title IN ('Animation with CSS', 'Win every argument online'));

UPDATE courses SET created_at = published_at, updated_at = published_at WHERE published_at IS NOT NULL;
UPDATE courses SET author_id = pg_temp.member('rina', 'Rina') WHERE author_name = 'Rina';
UPDATE courses SET author_id = pg_temp.member('dimas', 'Dimas') WHERE author_name = 'Dimas';

CREATE TEMPORARY TABLE sample_authors (person text, name text) ON COMMIT DROP;
INSERT INTO sample_authors VALUES
  ('sekar', 'Sekar'), ('bayu', 'Bayu'), ('nadia', 'Nadia'), ('yoga', 'Yoga'), ('maya', 'Maya'), ('dewi', 'Dewi'), ('putri', 'Putri'),
  ('haryo', 'A member with a rather long name, Raden Mas Haryo Kusumaningrat'), ('sato', '佐藤'), ('obrien', 'O''Brien <i>');
INSERT INTO members (id, name, email, email_verified) SELECT 'sample-' || person, name, person || '@example.com', true FROM sample_authors ON CONFLICT DO NOTHING;
UPDATE courses SET author_id = members.id FROM sample_authors JOIN members ON members.email = sample_authors.person || '@example.com'
  WHERE courses.author_name = sample_authors.name AND courses.author_id IS NULL;
-- Only a mentor can have written a course.
UPDATE members SET role = 'mentor' WHERE id IN (SELECT author_id FROM courses);

-- Wulan asks to become a mentor, so an admin has something to answer.
INSERT INTO mentor_applications (member_id, headline, bio, expertise, portfolio_url, created_at)
  SELECT id, 'Frontend developer, 4 years', E'I build web shops, and I explain CSS to my colleagues every week.\n\nI want to write it down once, for everyone.', 'CSS, HTML, accessible forms', 'https://example.org/wulan', now() - interval '3 days'
  FROM members WHERE name = 'Wulan' AND id LIKE 'sample-%';

-- Three of the mentors have a page: two take new sessions, one doesn't. Dimas has none yet.
INSERT INTO mentor_profiles (member_id, headline, bio, languages, time_zone, session_minutes, meeting_url, booking_note, open_for_sessions, revision)
  SELECT courses.author_id, page.headline, page.bio, page.languages, page.zone, page.minutes, page.link, page.note, page.open, 1
  FROM (VALUES
    ('Rina', 'Frontend developer, 8 years of CSS', E'I make web shops that also work on an old phone.\n\nBring the page that looks wrong. We find out why together.', ARRAY['Indonesian', 'English'], 'Asia/Jakarta', 30, 'https://meet.example.org/rina', 'Send a link to your page or your code when you ask.', true),
    ('Sekar', 'Product designer who writes her own prototypes', 'I help you get from a sketch to something people can press.', ARRAY['Indonesian'], 'Asia/Makassar', 45, '', '', true),
    ('Bayu', 'Backend developer at a hospital', 'Databases, and the code around them.', ARRAY['Indonesian', 'Javanese'], 'Asia/Jakarta', 60, '', '', false)
  ) AS page (name, headline, bio, languages, zone, minutes, link, note, open)
  JOIN (SELECT DISTINCT author_name, author_id FROM courses) AS courses ON courses.author_name = page.name;
INSERT INTO mentor_topics (mentor_id, topic_id)
  SELECT member_id, topics.id FROM mentor_profiles JOIN members ON members.id = member_id
  JOIN (VALUES ('Rina', 'Frontend'), ('Rina', 'Design'), ('Sekar', 'Design'), ('Bayu', 'Backend')) AS picked (name, topic) ON picked.name = members.name
  JOIN topics ON topics.name = picked.topic;

-- Wulan saved three courses. One of them was unpublished since, so her list shows two.
INSERT INTO saved_courses (member_id, course_id, created_at)
  SELECT members.id, courses.id, now() - saved.ago
  FROM (VALUES ('Responsive layouts with CSS Grid', interval '2 days'), ('Figma auto layout', interval '9 days'), ('Naming CSS classes', interval '20 days')) AS saved (title, ago)
  JOIN courses ON courses.title = saved.title JOIN members ON members.name = 'Wulan' AND members.id LIKE 'sample-%';

-- She finished the first two lessons of one of them.
INSERT INTO finished_lessons (member_id, lesson_id, finished_at)
  SELECT members.id, first.id, now() - interval '1 day'
  FROM members, (SELECT lessons.id FROM lessons JOIN chapters ON chapters.id = lessons.chapter_id JOIN courses ON courses.id = chapters.course_id
    WHERE courses.title = 'Figma auto layout' ORDER BY chapters.position, lessons.position LIMIT 2) AS first
  WHERE members.name = 'Wulan' AND members.id LIKE 'sample-%';

-- And wrote herself a note under the second one.
INSERT INTO lesson_notes (member_id, lesson_id, text, revision, updated_at)
  SELECT member_id, lesson_id, E'Padding is inside the frame, spacing is between the children.\n\nTry this on the profile card.', 1, finished_at
  FROM finished_lessons JOIN lessons ON lessons.id = lesson_id AND lessons.title = 'Padding and spacing' WHERE member_id LIKE 'sample-%';

-- The third one she bookmarked, to come back to.
INSERT INTO lesson_notes (member_id, lesson_id, bookmarked_at)
  SELECT members.id, lessons.id, now() - interval '3 hours'
  FROM members JOIN lessons ON lessons.title = 'Hug, fill and fixed' WHERE members.name = 'Wulan' AND members.id LIKE 'sample-%';

-- When its author last changed it, which orders "My courses".
UPDATE courses SET created_at = now() - interval '5 days', updated_at = now() - interval '2 hours' WHERE title = 'Animation with CSS';
UPDATE courses SET created_at = now() - interval '9 days', updated_at = now() - interval '3 days' WHERE title = 'Draft about Git';
-- Taken off by an admin. The first and the second were changed by their authors since, the third wasn't.
UPDATE courses SET taken_off_at = '2026-12-18 10:00+07', updated_at = '2026-12-19 10:00+07' WHERE title = 'Learn all of CSS in one hour';
UPDATE courses SET taken_off_at = '2026-12-15 10:00+07', updated_at = '2026-12-16 10:00+07' WHERE title = 'Win every argument online';
UPDATE courses SET taken_off_at = '2026-12-14 10:00+07', updated_at = '2026-12-13 10:00+07' WHERE title = 'Get rich with spreadsheets';
