# 8. Pages arrive complete

**Decision.** A page is sent once its data is there. There is no `loading.tsx`, and no grey shape on the first visit. When a click takes longer than a moment, the clicked link shows a thin bar at the top of the window. The kit does this for every link.

**Why.** With a loading screen, Next.js sends "200, all fine" before the page has run. Then:

- Someone without JavaScript, or with a connection that drops the scripts, sees only the grey shape. Reading should work for everyone.
- A course that doesn't exist, or a page that failed, also answers "200". Search engines and alarms believe that.

**The price.** On a first visit the browser shows an empty tab until the data is there. The database gets 5 seconds to answer. After that, the visitor sees the error page. Without JavaScript that error page is blank, because Next.js draws it in the browser. The same goes for the "This page doesn't exist" screen of a course, a lesson or a topic. Its answer is still 404.

**Later.** One slow part of a page may load after the rest: put `Suspense` with a `Skeleton` around that part, after the page has checked that what it shows exists. Never around the part people came to read.
