# 17. A file is handed out as it came, and only as a download

**Decision.** A lesson can hold files for readers to download: a PDF, a Word document (`.docx`), and `.txt`, `.md` and `.csv` files. The server stores a file as it was sent, after checking that it is what its name says. It only ever hands it out as a download, never as something the browser shows.

## Why not as with pictures

The server makes every picture anew ([decision 12](012-images.md)), so what it serves is what it wrote. It can't do that with a PDF or a Word document without a program that reads them, and each such reader is more code that runs on whatever anyone sends.

So a file is kept as it came, and two things stand in for making it anew:

- **Only kinds that can be checked, and each is checked.** `packages/web/src/file-check.ts` is the one place for it. The browser asks it before anything is sent, so nobody waits for a large file that is refused anyway. The server asks it again: what it stores is only what it checked itself.
- **Never shown, only saved.** `/files/<id>` answers with `Content-Disposition: attachment`, the content type of the kind the server found, `nosniff`, and the same locked-down `Content-Security-Policy` (`sandbox`) and `Cross-Origin-Resource-Policy` as a picture. A browser saves the file. It never runs as a page of the site.

What this doesn't promise: that a file is safe to open. A reader opens it with their own PDF reader or Word, as they would a file from any other site.

## Which kinds

| Kind | Name ends in | Checked |
|---|---|---|
| PDF | `.pdf` | Starts with `%PDF-` |
| Word document | `.docx` | A zip whose list holds `[Content_Types].xml` and `word/document.xml`, and no `vbaProject.bin` (macros). The document may be numbered: `word/document2.xml` |
| Text, Markdown, CSV table | `.txt`, `.md`, `.csv` | UTF-8, and no NUL character |

- The end of the name decides what a file claims to be, in any letter case, and its bytes have to agree. Any other ending is refused, also when the bytes are fine.
- Slides and spreadsheets are exported as a PDF. No zip, no program, no web page or SVG, and none of the older Office kinds, which can all carry macros.
- Only the list at the end of the zip is read. Nothing is unpacked. A document can still link to things outside it: not checked.
- The record after that list says where the list starts, how long it is and how many parts it names. A zip in which the record and the list disagree is refused. Programs that open a zip don't all go by the same one of those, so they could be shown other parts than the check saw: with the count made one too low, the check no longer saw a part with macros that Python's `zipfile` and `unzip` still listed. Which of them Word goes by: not tried.
- A CSV is stored as it is. A spreadsheet program may read a cell that starts with `=` as a formula. Not tried here.
- Text in another encoding, such as Windows-1252, is refused with words that say how to save it. Markdown is a download like the others: the site doesn't draw it.

Tried with real files: 185 of 185 `.docx` are taken, most of them the test documents of pandoc and python-docx. One of them keeps its text in `word/document2.xml`. A document that calls that part something else again is refused: its name is written inside the zip, which isn't unpacked. Two `.docm` from Apache POI are refused under their own name, and for their macros when renamed to `.docx`. The browser's way and the server's way to tell UTF-8 gave the same answer on each.

## Where it is kept

A file is a row of `images` with its `kind`, and its bytes are in the image storage under the same id. A picture's `kind` is empty, a file's `width` and `height` are 0. A lesson's `images` lists its files next to its pictures.

One table, because everything that has to hold for an upload already goes by it: the room a member has, who may get it, the nightly clean-up, forgetting a member, and the backup with its restore. A second table would need a second copy of each. The table keeps its name: a version only adds ([decision 6](006-releases-only-add.md)).

- **Who may get one** is the rule of pictures: everyone, when a published course by the same member shows it. Otherwise only that member.
- `/images/<id>` never gives a file, and `/files/<id>` never a picture. A file can't be a course's cover.
- **After going back to the previous version**, a lesson with a file shows "This part can't be shown yet." in its place, and its editor opens the lesson read-only. That version counts a file's bytes in the member's room and keeps it while a lesson lists it. Read in the code, not tried.

## The name of a download

The download is called what its card says, without anything a file name can't hold, plus the ending of what the file really is: "Git cheat sheet.pdf". The card's name travels in the link (`?name=`), behind the `?`, which nginx doesn't log.

- At most 100 letters before the ending, cut between two letters and never inside one: a family or a flag is several signs that show as one.
- The signs that turn the direction of text are left out. With one, "fdp.exe" could read as "exe.pdf".

The name the file had on its author's device is where the card's name starts: without its ending, and selected, so the next thing typed replaces it. Such a name often says more than its author means to share, and readers see whatever the card says once it is saved. The server keeps no name of its own for a file. It is sent the device's name once, with the upload, and uses it for the ending.

## Limits

| Limit | Number |
|---|---|
| File | 20 MB |
| One member | 100 MB, pictures and files together |
| Held at once | 4 uploads, 2 of one member, and the next gets "try again": four of the largest are 80 MB in memory |
| The name readers see | 120 letters |

## Measured

On a PC, in the app's image behind nginx, as `bun run up` starts it. A small server is slower: not measured.

| What | Result |
|---|---|
| One 20 MB upload | 0.21 to 0.25 s in four runs, 0.5 s for the first after a start. The container's memory went from 189 to 205 MiB at most, looked at about once a second |
| One 20 MB download | 0.13 to 0.16 s in three runs |
| 20 readers of one 20 MB file at 100 KB a second, for 40 s | All still receiving at the end. The app went from 208 to 217 MiB at most, nginx from 12 to 109 MiB |
| Two 20 MB uploads at the same moment with room for one | Exactly one stored, in 5 of 5 rounds |
| Three uploads of one member at the same moment | The third got "try again" (503) |

- **A download is passed on piece by piece**, at the reader's speed. The image storage otherwise gets 5 seconds for a whole answer, which a large file on a slow connection doesn't fit in. With that limit put back on the whole download, a reader at 100 KB a second was cut off after 11 seconds with 1.2 of 20 MB. As written, the same reader was still receiving after 20 seconds, when the test stopped. At 1.5 MB a second both ways arrived whole: buffers on the way hid the difference.
- **No `Content-Length`.** Next takes that header off every answer of a route, also off a picture's. So a browser can't say how much of a download is left. The card says how large the file is.
- **On a rehearsed server** (`bun run test:server`), a 20 MB file got through HTTPS and both nginx, and one of 22.5 MB was refused by nginx. The night's backup and a restore on an empty second server brought the file back byte for byte.
- **Not tried:** a real phone, a document saved by Word or Google Docs itself, and what a spreadsheet program does with a formula in a CSV.
