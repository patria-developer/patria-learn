# W6. Saving

- **New:** drafts and unpublished courses save by themselves. A published course saves when the author presses "Save changes". "Saved" shows only after the server said so.
- **New:** what didn't get saved is kept in the browser tab and offered when the page is opened again. Nothing of a saved page is put back by itself (the form for a new course is).
- **New:** signing out first saves a draft's last words, and asks before it throws unsaved changes away, also those left on another page and a half-filled new course.
- **For builders:** `useSaving` (`app/my-courses/use-saving.ts`) is how a page saves. See [decision 11](../decisions/011-saving.md).
