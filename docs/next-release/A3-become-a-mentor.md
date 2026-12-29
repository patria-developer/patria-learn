# A3. Asking to become a mentor

- **New:** a student can ask to become a mentor, at `/become-a-mentor`. They say who they are and what they can teach, and the page then says that it waits. After a no they read the admin's note there, and can change what they wrote and send it again.
- **New:** "Become a mentor" is in a student's menu, and on the page that says only mentors can write.
- **New:** `/privacy` says what is kept of an application, who reads it and for how long. `ops forget-member` deletes a member's applications too.
- **Database:** adds the table `mentor_applications`. Nothing is changed or removed.
- **For builders:** `mayApply` and `applicantOnly` in `server/permissions.ts`, `server/applications.ts` for a member's own application, and `webAddress` for a link that someone types.
