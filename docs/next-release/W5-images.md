# W5. Picture upload with limits

- **New:** members can upload a JPEG, PNG, WebP or GIF of up to 10 MB and 40 megapixels. The server makes a new WebP of it, at most 1600 px wide, without the photo's place and camera data. A moving GIF keeps moving.
- **New:** each member can keep 100 MB. A picture is public only while a published course of that member shows it.
- **New:** `ops clean-up` removes pictures that no lesson has used for 7 days (migration `0003`, `images.last_used_at`), and sign-ins that ended. The nightly backup runs it.
- **Database:** nothing new. The `images` table and `lessons.images` came with the writing tables.
- **For builders:** upload from a page with `uploadImage(file)` in `packages/web/src/upload-image.ts`. It gives `{ id, width, height }`, or `{ problem }` as a sentence to show. A picture's address is `/images/<id>`.
- **For builders:** `POST /api/images` takes the file as the raw body, only from `SITE_ADDRESS`. A `proxy.ts` in front of it would cut bodies at 10 MB: exclude this address if one is added.
- **For builders:** a header set for every path in `next.config.ts` replaces the one a route sends. `/images/<id>` needs its own `Content-Security-Policy` entry there.
