# 12. The server makes every picture anew

A member's file is never served as it came. `packages/web/src/server/images.ts` reads it with sharp and writes a WebP.

## Why

- A file can be something else than its name says, such as a web page or an SVG with a script. What is served is what the server wrote.
- A photo carries the place it was taken and the camera. The new file carries neither.
- One kind of file and one largest width keep pages light.
- Only files that start like a JPEG, PNG, GIF or WebP reach sharp. It can read more kinds, and each reader is more code that runs on what anyone sends.

## Limits

| Limit | Number |
|---|---|
| File | 10 MB |
| Pixels, all frames of an animation together | 40 megapixels |
| Frames | 1000 |
| Width after | 1600 px (and at most 16,383 px tall, a WebP's longest side) |
| One member | 100 MB, together with the files readers download ([decision 17](017-files.md)) |
| Worked on at once | 1 picture, 1 thread, no cache. At most 8 uploads are held, 2 of one member, and the next gets "try again" |
| Time for one | 60 s |

A moving GIF or WebP keeps moving. Animations are written with less effort (2 instead of 4): about half the time, and files up to a tenth larger.

## Measured

In the app's image with a 2 GB limit, on a 12-core processor. Peak is the whole container's memory, which is 64 MB when idle. A small server's processor is probably slower: not measured. Times vary between runs: the slowest GIF took 12.5 s under other load.

| Upload | Time | Peak memory |
|---|---|---|
| 40 MP JPEG, 8.9 MB | 1.3 s | 128 MB |
| 40 MP progressive JPEG | 1.8 s | 244 MB |
| 40 MP interlaced 16-bit PNG, the worst for memory | 4.9 s | 497 MB |
| Moving GIF, 1000 frames of 200 x 200 | 6.5 s | 107 MB |
| Moving GIF, 400 frames of 400 x 250 | 5.4 s | 100 MB |
| Moving WebP, 400 frames of 400 x 250 | 7.5 s | 243 MB |
| 12 of the worst PNG at the same moment | 8 stored one by one, the last after 49 s. 4 refused. This was before the limit of 2 for one member | 570 MB |

40 more uploads after that burst left the container running, at 87 MB.

## Who may see one

Everyone, when a published course by the same member shows it, in a lesson or as its cover. Otherwise only that member. The answer says `private, no-cache` with an ETag, so a browser asks each time and an unpublished picture is gone at once.

With 10,000 lessons in Postgres 18, this question took under 0.4 ms through the index on `lessons.images`. The `offset 0` in it is what makes Postgres use that index.

## The 100 MB

The member's row is locked while the space is counted and the picture's row is added. On a real Postgres, 10 uploads at the same moment with room for 3 stored exactly 3, in 5 of 5 rounds. Without the lock, 2 of 5 rounds stored 4. The quick tests can't show this, because their database has one connection.

When a picture doesn't fit, the member's unused pictures older than 24 hours go first. Younger ones may be in a text that isn't saved yet. Every night, pictures that no lesson or cover has used for 7 days go. Those days count from the upload, or from when the picture was taken out of a lesson or off a cover, so one that was cut yesterday can still be pasted today.
