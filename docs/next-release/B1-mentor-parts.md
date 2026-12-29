# B1. Kit parts for mentorship, the first ones

- **New:** nothing on the site yet. The kit page at `/kit` shows the parts the mentor pages will be built from: a mentor's card, the list of cards, the top of a mentor's page, and the state of a session.
- **For builders:** `MentorGrid`, `MentorCard`, `MentorHeader`, `MentorState` and `SessionState`. [design.md](../design.md) says which one to use where. None of them loads anything or knows a time zone: the page hands over the words, such as "Jakarta (UTC+7)". A new part that shows a state takes `lib/state-mark.tsx` for the leaf beside the word, as `CourseState` now does.
