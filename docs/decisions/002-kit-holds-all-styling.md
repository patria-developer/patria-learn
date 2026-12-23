# 2. The kit holds all styling

**Decision.** `packages/web` contains no styling at all: no class names, no inline styles, no style sheets, no color codes, and no plain HTML elements that need a look. It only puts kit parts together. Even spacing and page layout come from kit parts.

**Why.** Many people and agents will add pages. If a page can style itself, the site drifts one small exception at a time. "No styling in the site" is a rule a script can check. "Not too much styling" isn't.

**The cost.** A new layout needs a kit part first. That's a few more minutes, and the next page gets it for free.
