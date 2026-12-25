# N15. The admin page's search and order

- **New:** the admin's lists can be searched by title or author, the courses that were taken off too, ordered by newest, title or author, and read 20 more at a time. Each row has the course's topic and cover.
- **Changed:** the admin page has one search box for both lists, an order beside it, and "Show more" under a list that has more. Pages of 20 are gone.
- **For builders:** `AdminFind` is the box and the order. For the rows, call `adminCourses(member, list, { search, order, steps })` from `server/admin.ts`, once for `"published"` and once for `"taken-off"`. `order` is one of `adminOrders`. `steps` is 1 at first, and one more for each "Show more". It gives `{ courses, found, total, steps }`: the first `steps` × 20 rows, how many the search has, how many the list has without it, and the step really shown. A row has `id`, `title`, `author`, `topic`, `cover`, `publishedAt` and `takenOffAt`. `newestCourses` and `takenOffCourses` are gone.
