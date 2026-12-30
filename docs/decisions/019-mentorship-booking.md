# 19. Booking a session

**Decision.** A mentor says when they have time, and a member asks for one of those times. The mentor confirms or declines. The database makes sure that two people can't have the same time. The video call, the calendar and the mail are the ones people already have: a link, an `.ics` file and any mail server.

**Why.** A session needs two people and one moment. What goes wrong is a time booked twice, a time read in the wrong time zone, and a request nobody answers. A calendar or video company would solve parts of it, but then the site needs its account and its terms. [Decision 1](001-standards-not-vendors.md)

Any member can book, a mentor too, but never with themselves. In a booking, "student" is the member who asked.

## The states of a booking

| State | Means | Who can bring it there | From |
|---|---|---|---|
| `pending` | Asked for, and the time is held | The student, by booking | |
| `confirmed` | It will happen. The student sees the link | The mentor, with the role and a page that isn't suspended | `pending`, before it starts |
| `declined` | The mentor can't or won't | The mentor | `pending`, before it starts |
| `cancelled` | Called off, with a reason | The mentor or the student | `pending`, before it starts. `confirmed`, before it ends |
| `completed` | It took place | The mentor | `confirmed`, after it started |

- `declined`, `cancelled` and `completed` are the end: nothing leads out of them. Asking again is a new booking.
- `pending` and `confirmed` hold their time. Declining and cancelling free it at once.
- **"Not answered"** is what both read about a request that is still `pending` when its time starts. That is an end too: nobody can confirm, decline or cancel it any more, and it stops counting for the student's limit. It is worked out from the time, so it is no sixth state in the database, and no job has to run for it.
- Every change carries the revision it started from, like a save of a course. [Decision 11](011-saving.md)
- Who may do what goes by the booking: its mentor and its student. For everyone else it doesn't exist, and the answer is 404.
- **Confirming asks for more,** because it shows the student the link to the call: the mentor still has the role, and their page isn't suspended. Otherwise a request that waits can only be declined or cancelled. The student reads that the mentor can't confirm it now, not why.

## No time is booked twice

Two things hold it, because each alone has a gap:

1. **The server** locks two rows in one transaction, always in this order, and only then books:
   - **First the student's own row in `members`,** with `for no key update`. It holds what belongs to the student: at most 3 bookings, whoever the mentors are. `createCourse` keeps its limit of courses with a lock on the same row. A lock on the mentor alone can't do this, because two bookings with different mentors never wait for each other. `for update` would be too much: a booking points at both members, so two mentors who book each other at the same moment would block each other.
   - **Then the mentor's profile,** with `for update`. It holds what belongs to the mentor: the server works out the free times again, with the pause between two sessions, and never trusts a time because the browser sent it.
2. **The database** refuses two bookings of one mentor that hold their time and overlap, with an exclusion constraint. So a mistake in the server, or a second version running during a release, can't do it either.

**A student can't hold two sessions that overlap,** also not with two mentors: nobody can be in two calls at once. The server checks that under the first lock. It looks only at what the student booked. A mentor who books someone else during their own hours sees to that themselves.

The constraint needs `btree_gist`. It comes with Postgres, and the owner of a database may switch it on without being its administrator. A unique index would need nothing, but it only sees two sessions that start together, not one that starts in the middle of another.

## Time zones

- A moment is stored as a moment (`timestamptz`). Availability is stored as the mentor means it: "Monday, 19:00 to 21:00" with their time zone, by its IANA name such as `Asia/Jakarta`.
- So when the clocks change, Monday 19:00 stays 19:00 for the mentor. A time that doesn't exist that day gives no slot. One that comes twice gives the first.
- A page shows times in the zone of the browser that opens it, and always names that zone. Without the page's script it shows the mentor's zone, and says so.

## Which times are slots

- **In each range** the first slot starts where the range starts, and every next one a session and a pause later. With 30 minutes, a pause of 15 and "Monday, 19:00 to 21:00" that is 19:00, 19:45 and 20:30, and all three can be booked. The last session has to end inside the range, the pause after it doesn't.
- **A slot is free** when it is neither too soon nor too far ahead, and no booking that holds its time is closer to it than the pause. So a booking from before the mentor changed the length or the pause counts too.
- **A range stays inside one day,** from 00:00 to 24:00 at most. Who has time from 22:00 to 01:00 gives two ranges, and no session lies across midnight.
- **How far ahead has to be longer than the shortest notice.** The page and the server refuse anything else, because then there would never be a slot.
- `server/slots.ts` works the slots out, from the weekly hours, the days that differ, and what is booked. It reads no clock and no database by itself, so every case can be tested.

## The link, the calendar and the mail

- **The link to the call** is a web address, `http` or `https`, and nothing else: an email address isn't one. The site makes no calls itself. Only the student and the mentor see it, and the student only once it is confirmed.
- **The calendar file** follows RFC 5545, so every calendar opens it. Only a confirmed booking has one, and any other answers 404: the file holds the link, which a student may not see before that. It holds the time, the names, the purpose and the link. It holds no email address, so it has no organiser or guest list: calendars know those by their address.
- **Mail** goes through any SMTP server, by settings: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`. Without them the site works the same and sends nothing, so a page never says that a mail was sent. A mail goes out after the booking is stored. When it fails, the booking stands, and the server notes that it failed, without an address or a word of the booking.

## When a mentor can be booked

A mentor's page exists from the first time they save it. Before that they aren't in `/mentors`, and the address of their page answers 404. Three things stop new bookings at once, and leave confirmed sessions as they are:

| What | The page | A request that waits |
|---|---|---|
| The mentor closes for new sessions | Stays, and says so | Can still be confirmed |
| An admin suspends the page | Gone for everyone else, with the answer of a page that never existed | Can only be declined or cancelled |
| An admin takes the role away. [Decision 18](018-roles-student-mentor-admin.md) | Gone, in the same way | Can only be declined or cancelled |

When it is lifted again, the page is back as it was.

## What is kept about people

| Kept | Who sees it | Until |
|---|---|---|
| A mentor's page: headline, about, languages, topics, time zone, whether they are open | Everyone, while the mentor has the role and the page isn't suspended | The mentor changes it, or their account is deleted |
| A mentor's usual link to the call, and their note for students | The link: students with a confirmed booking. The note: everyone who can book | The mentor changes it, or their account is deleted |
| Availability | Everyone sees the free times. Only the mentor sees the hours behind them | The mentor changes it, or their account is deleted |
| A booking: who, when, purpose, course, state, link, note and reason | Its student and its mentor. Not admins | One of the two accounts is deleted |
| The email address | Nobody. The site itself writes to it when mail is set up | The account is deleted |

- A mentor's page and card show the letters of their name, not their Google picture. `/privacy` promises that only the member sees that one, and every visitor's browser would ask Google for it.
- An address where a free time isn't shown says that the mentor can't then, not why.
- `/privacy` says all this from the version on that has it, and names the mail server as someone else who handles it.
- `ops forget-member` deletes a member's page, availability and bookings, from both sides. So a session is also gone for the other person. A mail that was sent can't be taken back, and copies stay in the backups for about 30 days.

## Limits

They move into `packages/web/src/limits.ts` with the feature that uses them. A mentor sets the ones with a range.

| Limit | Number |
|---|---|
| Headline | 120 letters |
| About a mentor | 2,000 letters |
| Note for students before they book | 500 letters |
| Purpose of a session | 1,000 letters |
| Note of a mentor, reason for cancelling or declining | 500 letters |
| Link to the call | 500 letters |
| Languages, topics of one mentor | 5 each |
| Length of a session | 30, 45 or 60 minutes. 30 to start with |
| Pause between two sessions | 0 to 60 minutes. 15 to start with |
| Shortest notice | 1 hour to 7 days. 24 hours to start with |
| How far ahead | 1 to 90 days, and longer than the shortest notice. 30 to start with |
| Weekly hours of one mentor | 28 ranges |
| Days that differ | 100 |
| Bookings of one student that hold a time and lie ahead | 3 |

**The price.** A mentor who never answers holds a time until it passes. Reminders would help. They aren't planned yet (issue 38).
