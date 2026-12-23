# L2. Link previews and search engines

- **New:** a link to the catalog, a course, a lesson, sign-in, privacy or the kit shows a title, a description and a picture in chat apps. The picture is one of four, one for each cover.
- **New:** `robots.txt` and `sitemap.xml`. Search engines are asked to stay out until the owner sets `OPEN_TO_SEARCH=yes`. Then the sitemap lists published courses and lessons (at most 50,000 addresses).
- **New setting:** `OPEN_TO_SEARCH`, `no` or `yes`. A settings file without it means `no`.
- **For builders:** a new public page gets its tags from `pageTags()` in `packages/web/src/server/link-tags.ts`. Never build an address from the request.
- **For builders:** when a cover or the logo changes, run `bun scripts/preview-pictures.ts` against a running site and commit the four files in `packages/web/src/previews/`.
