# 11. One save per page, with a revision

**Decision.** A page sends everything on it in one save: the course page its details and outline, the lesson page its title and text. The save says which `revision` it started from and carries a random id. Drafts save by themselves, 1 second after the last change and at least every 5 seconds. Saves go to fixed addresses under `/api/my-courses`. A member's note under a lesson saves the same way, under `/api/my-learning`. The rules are in `packages/web/src/saving.ts`.

**Why.**

- One save at a time, and a retry that sends the very same content with the same id, means a lost answer can't lose the newer words or look like someone else's change.
- The revision means two tabs never overwrite each other without saying so.
- Server actions get new names with every release, so a page left open could never save again. Fixed addresses can't.
- What isn't saved is also in the tab's `sessionStorage`, because a phone drops tabs, Next can't ask on Back, and a session can end. Signing out clears it, so the page gets a say first (`sign-out.ts`): it saves a draft, or asks. About what other pages left in the tab, the account menu asks.

A page asks the server for itself again (after Back, or on return to the tab) only while nothing is unsaved: after a session ended the answer is the sign-in page, which would take the text off the screen. A save of a page that was left can arrive after the next page asked, so every save that arrives says so on the window, and the open page asks again.

**The price.** A conflict is not merged. The author copies what they need and reloads.
