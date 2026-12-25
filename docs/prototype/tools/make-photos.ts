/**
 * Draws the stand-in pictures a writer could have uploaded as a course cover, so the prototype loads nothing from the
 * internet: each is a small page pictured at 1600 px wide (one is upright, to try a tall picture).
 * `bun docs/prototype/tools/make-photos.ts` writes data/photos/*.jpg and data/photos.js
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { close, here, launch } from "./lib";

const page = (body: string, style: string) => `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}html,body{height:100%}body{font:28px/1.5 "Segoe UI",system-ui,sans-serif;overflow:hidden;${style}}.mono{font-family:Consolas,"Cascadia Mono",monospace}</style>${body}`;
const lines = (rows: string[]) => rows.map((row) => `<div>${row}</div>`).join("");

/** course id → [file, width, height, where the cover looks (x%, y%, zoom), the page] */
const scenes: Record<number, [string, number, number, [number, number, number], string]> = {
  39: ["git", 1600, 1000, [20, 34, 1.5], page(
    `<div class="mono" style="padding:70px 90px;color:#d7dcf0;font-size:34px;line-height:1.75">${lines([
      '<span style="color:#7fe3a2">rina@laptop</span> <span style="color:#8fb6ff">~/blog</span> $ git log --oneline --graph',
      '<span style="color:#ffd479">*</span> <span style="color:#ffb86b">a41c9e2</span> <span style="color:#7fe3a2">(HEAD -> main)</span> Merge branch \'fix-typo\'',
      '<span style="color:#ffd479">|\\</span>',
      '<span style="color:#ffd479">| *</span> <span style="color:#ffb86b">7be0d15</span> Fix a typo in the first post',
      '<span style="color:#ffd479">* |</span> <span style="color:#ffb86b">19f3a70</span> Add an about page',
      '<span style="color:#ffd479">|/</span>',
      '<span style="color:#ffd479">*</span> <span style="color:#ffb86b">c02d4b8</span> Write the first post',
      '<span style="color:#ffd479">*</span> <span style="color:#ffb86b">5e1a9f3</span> Start the blog',
      '<span style="color:#7fe3a2">rina@laptop</span> <span style="color:#8fb6ff">~/blog</span> $ git status',
      "On branch main",
      "nothing to commit, working tree clean",
      '<span style="color:#7fe3a2">rina@laptop</span> <span style="color:#8fb6ff">~/blog</span> $ <span style="background:#d7dcf0">&nbsp;</span>',
    ])}</div>`, "background:#11162a")],
  3: ["grid", 1600, 1000, [50, 40, 1], page(
    `<div style="display:grid;grid-template-columns:320px 1fr 1fr;grid-template-rows:150px 1fr 1fr 130px;gap:22px;height:100%;padding:60px;color:#10142a;font-weight:700">
      <div style="grid-column:1/-1;background:#24b9fd;border-radius:18px;padding:24px 32px">header</div>
      <div style="grid-row:2/4;background:#4254a6;color:#fff;border-radius:18px;padding:24px 32px">sidebar</div>
      <div style="grid-column:2/4;background:#ffd479;border-radius:18px;padding:24px 32px">main &nbsp;<span class="mono" style="font-weight:400">grid-column: 2 / 4</span></div>
      <div style="background:#ff9f8a;border-radius:18px;padding:24px 32px">card</div><div style="background:#9be0bd;border-radius:18px;padding:24px 32px">card</div>
      <div style="grid-column:1/-1;background:#e1e5ee;border-radius:18px;padding:24px 32px">footer</div></div>`, "background:#fff")],
  4: ["frames", 1600, 1000, [60, 50, 1.3], page(
    `<div style="position:absolute;left:120px;top:110px;color:#6b7391;font-size:22px">Card / default</div>
     <div style="position:absolute;left:120px;top:150px;width:560px;border:3px solid #7b61ff;border-radius:20px;background:#fff;padding:36px;display:grid;gap:24px">
       <div style="height:180px;border-radius:12px;background:#dfe6ff"></div><div style="height:26px;width:70%;border-radius:8px;background:#161b33"></div><div style="height:18px;border-radius:8px;background:#c5cbe0"></div><div style="height:18px;width:85%;border-radius:8px;background:#c5cbe0"></div>
       <div style="display:flex;gap:16px"><div style="padding:14px 28px;border-radius:12px;background:#4254a6;color:#fff;font-size:22px;font-weight:700">Start</div><div style="padding:14px 28px;border-radius:12px;border:2px solid #4254a6;color:#4254a6;font-size:22px;font-weight:700">Later</div></div></div>
     <div style="position:absolute;left:780px;top:150px;width:700px;border:3px dashed #ff5fa8;border-radius:20px;padding:36px;display:flex;gap:36px;align-items:center;background:#fff"><div style="width:150px;height:150px;border-radius:50%;background:#ffd479"></div><div style="flex:1;display:grid;gap:18px"><div style="height:26px;border-radius:8px;background:#161b33"></div><div style="height:18px;width:60%;border-radius:8px;background:#c5cbe0"></div></div></div>
     <div style="position:absolute;left:780px;top:420px;color:#ff5fa8;font-size:22px" class="mono">gap 36 &nbsp; padding 36 &nbsp; hug × fill</div>
     <div style="position:absolute;left:780px;top:500px;width:700px;height:330px;border-radius:20px;background:#fff;border:2px solid #d5d9e8;display:grid;grid-template-columns:repeat(3,1fr);gap:20px;padding:28px"><div style="background:#dfe6ff;border-radius:12px"></div><div style="background:#ffe2ee;border-radius:12px"></div><div style="background:#e3f7ec;border-radius:12px"></div></div>`, "background:#eef0f6")],
  5: ["api", 1600, 1000, [30, 20, 1.4], page(
    `<div class="mono" style="padding:70px 90px;font-size:32px;line-height:1.7;color:#1c2140">${lines([
      '<b style="color:#0b7a4b">GET</b> /api/courses?topic=backend &nbsp;<span style="color:#7a809c">200 OK, 38 ms</span>', "",
      "{", '&nbsp;&nbsp;<span style="color:#a3348f">"courses"</span>: [', "&nbsp;&nbsp;&nbsp;&nbsp;{",
      '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<span style="color:#a3348f">"id"</span>: <span style="color:#b25a00">5</span>,',
      '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<span style="color:#a3348f">"title"</span>: <span style="color:#1d5fbf">"REST APIs with Express"</span>,',
      '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<span style="color:#a3348f">"lessons"</span>: <span style="color:#b25a00">7</span>',
      "&nbsp;&nbsp;&nbsp;&nbsp;}", "&nbsp;&nbsp;],", '&nbsp;&nbsp;<span style="color:#a3348f">"next"</span>: <span style="color:#b25a00">null</span>', "}",
    ])}</div>`, "background:#f7f8fc")],
  12: ["table", 1600, 1000, [50, 30, 1], page(
    `<div class="mono" style="padding:60px 80px;font-size:30px;color:#dfe4f7"><div style="color:#8fb6ff;margin-bottom:28px">SELECT name, city, joined FROM members WHERE city = 'Bandung' ORDER BY joined;</div>
     <table style="border-collapse:collapse;width:100%;font-size:30px">${[["name", "city", "joined"], ["Rina", "Bandung", "2024-02-11"], ["Bayu", "Bandung", "2024-05-30"], ["Sekar", "Bandung", "2024-09-02"], ["Yoga", "Bandung", "2025-01-19"], ["Putri", "Bandung", "2025-03-07"], ["Nadia", "Bandung", "2025-06-21"], ["Maya", "Bandung", "2025-08-14"]].map((row, i) => `<tr>${row.map((cell) => `<td style="border:2px solid #39406a;padding:16px 24px;${i ? "" : "color:#ffd479;font-weight:700"}">${cell}</td>`).join("")}</tr>`).join("")}</table><div style="margin-top:24px;color:#7fe3a2">7 rows</div></div>`, "background:#151a30")],
  17: ["boxes", 1600, 1000, [70, 60, 1.6], page(
    `<div style="position:absolute;inset:0;background:linear-gradient(#bfe6ff 62%,#2e6f9e 62%)"></div>
     <div style="position:absolute;left:760px;top:250px;display:grid;grid-template-columns:repeat(4,170px);gap:10px">${["#e2574c", "#f2a33a", "#4254a6", "#3aa17e", "#f2a33a", "#4254a6", "#e2574c", "#3aa17e", "#4254a6", "#3aa17e", "#f2a33a", "#e2574c"].map((color) => `<div style="height:96px;background:${color};border-radius:6px;background-image:repeating-linear-gradient(90deg,transparent 0 18px,rgba(0,0,0,.14) 18px 22px)"></div>`).join("")}</div>
     <div style="position:absolute;left:640px;top:568px;width:960px;height:120px;background:#1f2a44;border-radius:0 0 60px 60px"></div>
     <div style="position:absolute;left:120px;top:140px;font-size:44px;font-weight:800;color:#10314a">web &nbsp; db &nbsp; cache</div>`, "")],
  8: ["email", 1600, 1000, [40, 25, 1.2], page(
    `<div style="margin:70px 110px;background:#fff;border-radius:20px;border:2px solid #dfe3ee;height:860px;padding:44px 56px;color:#1c2140;font-size:30px;line-height:1.6">
      <div style="color:#7a809c">To: &nbsp;<span style="color:#1c2140">maya@example.com</span></div><div style="color:#7a809c;border-bottom:2px solid #eceff6;padding-bottom:20px;margin-bottom:28px">Subject: &nbsp;<b style="color:#1c2140">Question about Friday's release</b></div>
      <p>Hi Maya,</p><p style="margin-top:20px">Could you confirm that the release is still planned for Friday? <span style="background:#fff1b8">I need to tell the support team by Wednesday.</span></p><p style="margin-top:20px">If the date moves, a short reply is enough.</p><p style="margin-top:20px">Thank you,<br>Dewi</p></div>`, "background:#eef1f8")],
  9: ["notes", 1600, 1000, [50, 45, 1], page(
    `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:40px;padding:70px 80px;height:100%;font-weight:700;color:#1c2140">${[["Yesterday", "#ffe58a", ["Fixed the login bug", "Reviewed Bayu's change"]], ["Today", "#b9e6ff", ["Write the import script", "Pair with Sekar at 2"]], ["Blocked", "#ffc2b8", ["Waiting for the API key"]]].map(([head, color, notes]) => `<div><div style="font-size:36px;margin-bottom:28px">${head}</div>${(notes as string[]).map((note, i) => `<div style="background:${color};padding:36px;height:210px;margin-bottom:28px;font-weight:400;font-size:30px;box-shadow:0 10px 0 rgba(0,0,0,.08);transform:rotate(${i % 2 ? 1.5 : -1.5}deg)">${note}</div>`).join("")}</div>`).join("")}</div>`, "background:#f4efe6")],
  13: ["keys", 1000, 1600, [50, 62, 1.2], page(
    `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:26px;padding:80px 70px;font-weight:700;font-size:40px;color:#1c2140">${["Esc", "F1", "F2", "F3", "Q", "W", "E", "R", "A", "S", "D", "F", "Z", "X", "C", "V", "Shift", "", "", "↑", "Ctrl", "Alt", "←", "↓"].map((key) => `<div style="height:170px;border-radius:22px;background:${key === "Tab" || key === "↑" || key === "←" || key === "↓" ? "#24b9fd" : key ? "#fff" : "transparent"};${key ? "box-shadow:0 12px 0 #c3c9dc;" : ""}display:grid;place-items:center">${key}</div>`).join("")}<div style="grid-column:1/-1;height:170px;border-radius:22px;background:#4254a6;color:#fff;box-shadow:0 12px 0 #2c3a7a;display:grid;place-items:center">Tab &nbsp;→ &nbsp;next field</div></div>`, "background:#e4e8f2")],
};

const folder = join(here, "data", "photos");
mkdirSync(folder, { recursive: true });
const out: Record<number, object> = {};
for (const [id, [name, width, height, [x, y, z], html]] of Object.entries(scenes)) {
  const context = await (await launch()).newContext({ viewport: { width, height } });
  const tab = await context.newPage();
  await tab.setContent(html);
  await tab.screenshot({ path: join(folder, `${name}.jpg`), type: "jpeg", quality: 80 });
  await context.close();
  out[Number(id)] = { src: `data/photos/${name}.jpg`, w: width, h: height, x, y, z };
  console.log(`${name}.jpg ${width}x${height} for course ${id}`);
}
writeFileSync(join(here, "data", "photos.js"), `/* Stand-in cover pictures, made by tools/make-photos.ts. x and y say which part shows (0 to 100), z how far it is zoomed in. */\nwindow.PHOTOS = ${JSON.stringify(out, null, 1)};\n`);
await close();
