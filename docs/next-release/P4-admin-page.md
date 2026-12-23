# P4. Admin page

- **New:** `/admin`, for admins: the newest published courses with "Unpublish" (20 a page), the courses an admin took off with "Allow again", and the topics to add, rename, hide and show. Others get status 403.
- **New:** `forbidden()` from `next/navigation` shows `app/forbidden.tsx` with status 403 (`experimental.authInterrupts`). No `loading.tsx` or `<Suspense>` may be above a page that calls it, or the status is 200.
- **New:** "Allow again" publishes nothing. It lets the author publish the course again, because its text may have changed since and no admin has read that.
- **For builders:** `NameForm` in the kit is one field with its button.
- **For builders:** a page with more than one `Toaster` gives each its own `label`.
