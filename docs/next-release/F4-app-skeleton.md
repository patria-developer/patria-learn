# F4. App skeleton

- **New:** the site runs. It has an empty catalog, the live kit page at `/kit`, and designed loading, error and "not found" screens.
- **Database:** adds the `topics` table with Frontend, Backend, Mobile, Design, English and Other.
- **For builders:** read topics with `listTopics()` from `packages/web/src/server/topics.ts`. It leaves out hidden ones.
- **For builders:** give a page's `Page` part its `name` only once its data is loaded. A release looks for that name.
