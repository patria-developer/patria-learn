# N2. Header, footer and signing in from a panel under the header

- **New:** "Sign in" opens a panel under the header, with the Google button and what the site keeps from Google. The reader stays on the page and is back on it after signing in. It works without JavaScript.
- **New:** the header has the search box on every page, and "/" puts the cursor in it. It has links to the catalog and, for those who have them, My courses and Admin.
- **Changed:** on a phone the header is two rows, and "Write a course" is in the account menu. A visitor is no longer offered "Write a course".
- **Changed:** the sign-in page has the indigo shape and the sky leaf of the new look. The footer is one line at the left.
- **For builders:** pages have no search box of their own for the catalog: the header's one searches it and keeps the catalog's filters. `SiteHeader` takes `search`, `mode`, `write` and `actions`. A `Menu` item can be `phoneOnly`, and `GoogleButton` can be `block`.
