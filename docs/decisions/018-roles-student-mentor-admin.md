# 18. Students, mentors and admins

**Decision.** Every member is a student or a mentor. A member starts as a student. Only a mentor writes courses and opens for sessions, and an admin decides who is a mentor. Being an admin stays a setting of the server, next to the role and not instead of it. Reading still needs no account.

This changes [decision 4](004-publish-without-approval.md): the approval is now of the person, once. A mentor's courses still go public without one.

**Why.** The site becomes a place where people learn from a mentor. Then a name on a course, or on a page that offers sessions, has to say that somebody looked at who this is. Looking at each course instead would be more work, and would hold up people who already showed what they can do.

## How a role is kept

- `members.role` is `student` or `mentor`: text, never empty, `student` unless said otherwise, with a check in the database. There is no third value for admins.
- **An admin** is still whoever `ADMIN_EMAILS` names, with a verified address. So nobody can become one from the site, and a mistake in the database makes no admin.
- **An admin isn't a mentor by that alone.** Someone who only looks after the site needs no courses. An admin can make any member a mentor, themselves too.
- The role is read from the database with every request, not kept in the cookie. So a change counts from the next page on.
- `server/permissions.ts` stays the only place that decides: `mentorOnly` next to `adminOnly`. A page or an address never compares a role by itself.

## How someone becomes a mentor

1. A student sends an application: a headline, something about themselves, what they know, and a link to their work if they have one.
2. It is `pending` until an admin approves or declines it, with a note if they want. A member has one pending application at most.
3. **Approved:** the application and the role change in one transaction. **Declined:** the student reads the note and can apply again.

An admin can also give the role without an application, and take it away. Giving it approves the application that still waits, if there is one, so none stands in the list for someone who is a mentor already. Someone who lost the role can apply again.

**Taking the role away** closes the writing pages and stops new bookings at once. It takes nothing off by itself:

- Published courses stay published. An admin can take them off as before.
- **Their own courses** they can still unpublish and delete, because their name is on them. `/my-courses` then shows them that list, with those two buttons and nothing to write with. A member who isn't a mentor and has no course is refused there.
- **Their page as a mentor** answers 404 while the role is gone, like one that never existed.
- **Confirmed sessions stay.** Both people can still cancel them, and the mentor can complete them, because that goes by the booking and not by the role.
- **A request that still waits** can't be confirmed while the role is gone. The mentor can only decline it, and the student cancel it. [Decision 19](019-mentorship-booking.md) says what the student reads.
- Nothing is deleted. With the role back, everything is where it was.

## Members from before

- The migration makes everyone who has a course, a draft too, a mentor. Nobody loses a page they were writing on.
- It makes no mentor's page for them. That one exists from the first time they save it, so nobody stands in `/mentors` without having written something there.
- Everyone else becomes a student, and can still read everything.
- **Roles and applications go online in the same version.** Between the two, no new member could write and there would be no way to ask.

## Going back to the previous version

[Decision 6](006-releases-only-add.md) holds: the column is added, and has a default.

- The previous version doesn't know the column. It signs people in as before, and they become students.
- It lets every member write, as it always did. A student who starts a course while it runs is still a student when the new version returns, and an admin makes them a mentor. The migration doesn't run twice.

## What is kept about people

| Kept | Who sees it | Until |
|---|---|---|
| The role | Everyone can tell a mentor by their page. A student's role is shown to nobody else than admins | The account is deleted |
| An application: headline, about, expertise, link, answer and note | The member who sent it, and admins | The account is deleted |
| Which admin answered it | Admins | That admin's account is deleted. The application stays |

`/privacy` says this from the version on that has it, and `ops forget-member` deletes a member's applications. `/privacy` says today that only writing needs an account: booking a session joins it.

## Limits

They move into `packages/web/src/limits.ts` with the feature that uses them.

| Limit | Number |
|---|---|
| Headline | 120 letters |
| About the applicant | 2,000 letters |
| Expertise | 500 letters |
| Link to their work | 500 letters |
| Note of an admin | 500 letters |
| Pending applications of one member | 1 |

**The price.** Someone who wants to write waits for a person. When applications stay open for days, that is the first thing to look at again.
