/* Files in a course: three ideas for letting a writer add a file (a PDF, a Word document, text, Markdown or CSV), each seen from the writer's side and the reader's.
   files.html#<idea>-<side>, where the idea is card, open or course and the side is write or read.
   Nothing is sent anywhere: a chosen file stays in this tab and is gone when the page loads again. The time an upload
   takes is made up, at 4 MB a second. The checks are real: the ending of the name, what is in the file, the size and the room that is left. */
(() => {
  const { esc, initials } = window.proto;
  const store = window.store;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const main = $("#content");
  const pick = $("#pick");
  const plural = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;
  const icon = (shape, name = "") => `<svg class="icon ${name}" viewBox="0 0 24 24" aria-hidden="true">${shape}</svg>`;
  const arrow = icon('<path d="M5 12h14m-6-6 6 6-6 6"/>', "arrow right");

  /** Numbers to decide on: the site has no file limit yet. Pictures are 10 MB each and 100 MB for one member. */
  const limits = { fileBytes: 20_000_000, bytesPerMember: 100_000_000 };
  /** What this made-up member's pictures already take. */
  const pictureBytes = 41_200_000;
  const megabytes = (bytes) => Math.round(bytes / 100_000) / 10;
  const size = (bytes) => (bytes < 950_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${megabytes(bytes)} MB`);

  /** The kinds a writer may add. A file is known by the ending of its name, and then checked by what is in it. */
  const kinds = {
    pdf: { ends: ".pdf", tile: "PDF", name: "PDF" },
    docx: { ends: ".docx", tile: "DOC", name: "Word document" },
    txt: { ends: ".txt", tile: "TXT", name: "Text" },
    md: { ends: ".md", tile: "MD", name: "Markdown" },
    csv: { ends: ".csv", tile: "CSV", name: "CSV table" },
  };
  const kindOf = (name) => Object.keys(kinds).find((kind) => name.toLowerCase().endsWith(kinds[kind].ends));

  const words = {
    empty: "This file is empty. Choose another one.",
    "not-allowed": "This kind of file can't be added. Choose a PDF, a Word document (.docx), or a .txt, .md or .csv file. Slides and spreadsheets can be exported as a PDF: add that.",
    "not-pdf": "This file ends in .pdf, but it isn't a PDF. Export it as a PDF again and add that.",
    "not-docx": "This file ends in .docx, but it isn't a Word document. Save it again as .docx from Word or Google Docs and add that.",
    macros: "This document holds macros: small programs that could run on a reader's computer. Save it as .docx without macros and add that.",
    "not-text": "This file can't be read as text. Save it as UTF-8 text and add that.",
    "too-big": (bytes) => `This file is ${megabytes(bytes)} MB, and the most is ${megabytes(limits.fileBytes)} MB. Make it smaller, or split it in two, and add those.`,
    "no-space": `There isn't enough room for this file: you can keep ${megabytes(limits.bytesPerMember)} MB of pictures and files. Take out the ones you no longer need, then try again.`,
    offline: "The file didn't reach the site. Check your internet connection, then try again.",
    stopped: "Adding the file was stopped.",
  };

  // ---------------------------------------------------------------- A PDF made here
  /** A small, real PDF: `pages` are lists of [font, size, words]. `pad` adds that many unused bytes, for a large file. */
  function makePdf(pages, pad = 0) {
    const parts = [];
    const offsets = [];
    let length = 0;
    const put = (part) => { parts.push(part); length += typeof part === "string" ? part.length : part.byteLength; };
    const object = (...body) => { offsets.push(length); put(`${offsets.length} 0 obj\n`); body.forEach(put); put("\nendobj\n"); };
    const first = 6;
    put("%PDF-1.4\n");
    object("<< /Type /Catalog /Pages 2 0 R >>");
    object(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, at) => `${first + at * 2} 0 R`).join(" ")}] >>`);
    object("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
    object("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
    object("<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>");
    pages.forEach((lines, at) => {
      object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${first + at * 2 + 1} 0 R >>`);
      let y = 790;
      let stream = "";
      for (const [font, points, line] of lines) {
        y -= points + 9;
        if (line) stream += `BT /${font} ${points} Tf 56 ${y} Td (${line.replace(/[\\()]/g, "\\$&")}) Tj ET\n`;
      }
      object(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    });
    if (pad) object(`<< /Length ${pad} >>\nstream\n`, new Uint8Array(pad), "\nendstream");
    const table = length;
    put(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);
    return parts;
  }
  const sheet = [
    [
      ["F2", 26, "Git cheat sheet"], ["F1", 12, "The commands of Intro to Git, on two pages."], ["F1", 12, ""],
      ["F2", 15, "Start"], ["F3", 12, "git --version"], ["F1", 12, "Shows that Git is installed."], ["F3", 12, "git init"], ["F1", 12, "Starts a history in the folder you are in."], ["F1", 12, ""],
      ["F2", 15, "Save a point"], ["F3", 12, "git status"], ["F1", 12, "Shows what changed since the last point."], ["F3", 12, "git add ."], ["F1", 12, "Chooses every change for the next point."],
      ["F3", 12, "git commit -m \"What changed\""], ["F1", 12, "Saves the point, with a line that says what it holds."],
    ],
    [
      ["F2", 15, "Look back"], ["F3", 12, "git log --oneline"], ["F1", 12, "Lists the points, newest first."], ["F3", 12, "git diff"], ["F1", 12, "Shows the lines that changed and are not saved yet."], ["F1", 12, ""],
      ["F2", 15, "Work with others"], ["F3", 12, "git clone <address>"], ["F1", 12, "Copies a project and its history to your computer."], ["F3", 12, "git pull"], ["F1", 12, "Brings in what others saved."],
      ["F3", 12, "git push"], ["F1", 12, "Sends your points to the shared copy."],
    ],
  ];
  const tasks = "# Practice tasks\n\nFive small tasks to try after each chapter.\n\n1. Make a folder, start a history in it and save one point.\n2. Change a file and read what `git status` says.\n3. Save two more points and list all three.\n4. Copy a project from GitHub.\n5. Send one point to a shared copy.\n";
  const commands = "command,what it does\ngit init,Starts a history in the folder you are in\ngit status,Shows what changed since the last point\ngit add .,Chooses every change for the next point\ngit commit,Saves the point\ngit log --oneline,\"Lists the points, newest first\"\n";
  const pdf = (parts, name) => new File(parts, name, { type: "application/pdf" });

  // ---------------------------------------------------------------- What is kept, in this tab only
  const files = new Map();
  let made = 0;
  /** Keeps a file that was checked and "sent". The name readers see starts as the file's own, without its ending. */
  function keep(file, name) {
    const id = `f${++made}`;
    const shown = name ?? (file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 120) || "File");
    files.set(id, { id, kind: kindOf(file.name), name: shown, fileName: file.name, bytes: file.size, url: URL.createObjectURL(file) });
    return files.get(id);
  }
  const used = () => pictureBytes + [...files.values()].reduce((sum, each) => sum + each.bytes, 0);

  const course = store.published().find((each) => each.title === "Intro to Git") ?? store.published()[0];
  const all = course.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({ ...lesson, chapter: chapter.title })));
  const lesson = all[0];
  const next = all[1];
  const toLesson = (each) => `lesson.html?c=${course.id}&l=${encodeURIComponent(each.id)}`;

  const sheetInLesson = keep(pdf(makePdf(sheet), "git-cheat-sheet.pdf"), "Git cheat sheet");
  const tasksInLesson = keep(new File([tasks], "practice-tasks.md", { type: "text/markdown" }), "Practice tasks");
  /** The files of the course, in the order readers get them (idea 3). */
  let courseFiles = [
    keep(pdf(makePdf(sheet), "git-cheat-sheet.pdf"), "Git cheat sheet").id,
    keep(new File([tasks], "practice-tasks.md", { type: "text/markdown" }), "Practice tasks").id,
    keep(new File([commands], "commands.csv", { type: "text/csv" }), "Commands").id,
  ];
  /** The lesson's text as it is stored: a file is an empty box with its id (ideas 1 and 2). */
  const slot = `<p>Keep this sheet beside you while you practise.</p><div class="file" data-id="${sheetInLesson.id}"></div>`;
  const text = store.textOf(lesson);
  let lessonTitle = lesson.title;
  let lessonHtml = `${text.includes("<h2>Tell Git who you are</h2>") ? text.replace("<h2>Tell Git who you are</h2>", `${slot}<h2>Tell Git who you are</h2>`) : text + slot}<p>When Git knows your name, try these.</p><div class="file" data-id="${tasksInLesson.id}"></div>`;

  // ---------------------------------------------------------------- Checking and "sending" a file
  /** Why this file can't be added, in words, or null. `pretend` makes the room run out. */
  async function problemWith(file, pretend) {
    if (file.size === 0) return words.empty;
    const kind = kindOf(file.name);
    if (!kind) return words["not-allowed"];
    if (file.size > limits.fileBytes) return words["too-big"](file.size);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const starts = (letters) => [...letters].every((letter, at) => bytes[at] === letter.charCodeAt(0));
    if (kind === "pdf" && !starts("%PDF-")) return words["not-pdf"];
    if (kind === "docx") {
      // A .docx is a zip, and the names of what a zip holds stand in it as plain letters.
      const names = new TextDecoder("latin1").decode(bytes);
      if (!starts("PK\x03\x04") || !names.includes("word/document.xml")) return words["not-docx"];
      if (names.includes("vbaProject.bin")) return words.macros;
    }
    if (kind === "txt" || kind === "md" || kind === "csv") {
      try {
        if (new TextDecoder("utf-8", { fatal: true }).decode(bytes).includes("\0")) return words["not-text"];
      } catch {
        return words["not-text"];
      }
    }
    if (pretend === "no-space" || used() + file.size > limits.bytesPerMember) return words["no-space"];
    return null;
  }
  /** Counts up to the file's size, as an upload would. Gives "done", "stopped" or "offline". */
  function send(file, { signal, onProgress, pretend }) {
    return new Promise((resolve) => {
      const lasts = Math.max(700, (file.size / 4_000_000) * 1000);
      const began = performance.now();
      const timer = setInterval(() => {
        const part = Math.min(1, (performance.now() - began) / lasts);
        if (signal.aborted) { clearInterval(timer); return resolve("stopped"); }
        if (pretend === "offline" && part >= 0.6) { clearInterval(timer); return resolve("offline"); }
        onProgress(part);
        if (part === 1) { clearInterval(timer); resolve("done"); }
      }, 80);
    });
  }
  const running = new Set();
  /** Takes one file from the writer. `place` puts the row that shows the upload, `done` what follows it. */
  async function add(file, { pretend, place, done, say, tag = "div" }) {
    say("");
    const problem = await problemWith(file, pretend);
    if (problem) return say(problem);
    const row = document.createElement(tag);
    row.className = "file uploading";
    row.setAttribute("contenteditable", "false");
    row.innerHTML = `${tile(kindOf(file.name))}
      <div class="file-words"><b dir="auto">${esc(file.name)}</b><progress max="100" value="0" aria-label="Adding ${esc(file.name)}"></progress><small>0 of ${size(file.size)}</small></div>
      <div class="file-do"><button type="button" class="button small" data-stop>Stop</button></div>`;
    place(row);
    const stop = new AbortController();
    running.add(stop);
    $("[data-stop]", row).addEventListener("click", () => stop.abort());
    const how = await send(file, { signal: stop.signal, pretend, onProgress: (part) => { $("progress", row).value = part * 100; $("small", row).textContent = `${size(file.size * part)} of ${size(file.size)}`; } });
    running.delete(stop);
    if (!row.isConnected) return;
    if (how !== "done") { row.remove(); drawRoom(); return say(words[how]); }
    done(keep(file), row);
    drawRoom();
    $("#said").textContent = "The file is added.";
  }

  // ---------------------------------------------------------------- A file, as each side gets it
  const tile = (kind) => `<span class="file-kind" aria-hidden="true">${kinds[kind].tile}</span>`;
  /** For the writer: the name readers see can be changed, and the file taken out. */
  function writerRow(file, tag = "div") {
    const row = document.createElement(tag);
    row.className = "file";
    row.dataset.id = file.id;
    row.innerHTML = `${tile(file.kind)}<div class="file-words"><label for="name-${file.id}">The name readers see</label><input class="input" id="name-${file.id}" type="text" maxlength="120" dir="auto" autocomplete="off" value="${esc(file.name)}"><small><bdi>${esc(file.fileName)}</bdi>, ${size(file.bytes)}</small></div>
      <div class="file-do"><button type="button" class="button small" data-remove>Remove the file</button></div>`;
    $("input", row).addEventListener("input", (event) => { file.name = event.target.value.trim() || file.fileName; });
    return row;
  }
  /** For the reader: download it, and with `inPage` also read it in the page, when it is a PDF. */
  function readerRow(file, { inPage = false, tag = "div" } = {}) {
    const opens = inPage && file.kind === "pdf";
    const row = document.createElement(tag);
    row.className = "file";
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", `File: ${file.name}`);
    row.innerHTML = `${tile(file.kind)}<div class="file-words"><b dir="auto">${esc(file.name)}</b><small>${kinds[file.kind].name}, ${size(file.bytes)}</small></div>
      <div class="file-do">${opens ? '<button type="button" class="button" data-open aria-expanded="false">Read here</button>' : ""}<a class="button${opens ? "" : " primary"}" href="${file.url}" download="${esc(file.fileName)}">${opens ? "" : icon('<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>')}Download</a></div>`;
    if (!opens) return [row];
    const view = document.createElement("div");
    view.className = "file-view";
    view.hidden = true;
    const button = $("[data-open]", row);
    button.addEventListener("click", () => {
      const open = view.hidden;
      view.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
      button.textContent = open ? "Close" : "Read here";
      if (!open || view.firstChild) return;
      // The browser's own PDF reader stands in for the one the site would bring.
      view.innerHTML = navigator.pdfViewerEnabled === false
        ? "<p>This browser can't show a PDF inside a page. Download it to read it.</p>"
        : `<iframe src="${file.url}#navpanes=0&view=FitH" title="${esc(file.name)}"></iframe>`;
    });
    return [row, view];
  }
  function drawRoom() {
    const box = $("#room");
    if (!box) return;
    box.innerHTML = `<span>Your pictures and files take ${megabytes(used())} of ${megabytes(limits.bytesPerMember)} MB</span><progress max="${limits.bytesPerMember}" value="${used()}" aria-hidden="true"></progress>`;
  }
  const crumbs = (links) => `<nav class="crumbs" aria-label="You are here">${links.join('<span aria-hidden="true">/</span>')}</nav>`;

  // ---------------------------------------------------------------- Ideas 1 and 2, the writer: a file is a block of the lesson
  const blocks = [
    { name: "Heading", about: "Starts a part of the lesson", icon: icon('<path d="M5 5v14M19 5v14M5 12h14"/>') },
    { name: "Small heading", about: "Inside a part", icon: icon('<path d="M8 8v10M16 8v10M8 13h8"/>') },
    { name: "Code", about: "Keeps its spaces and line breaks", icon: icon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 10-2 2 2 2M14 10l2 2-2 2"/>') },
    { name: "Picture", about: "From your device, up to 10 MB", icon: icon('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="m21 16-5-5-8 8"/>') },
    { name: "YouTube video", about: "From its link", icon: icon('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9.5 5 2.5-5 2.5z"/>') },
    { name: "File", about: `A PDF, Word, text or CSV file, up to ${megabytes(limits.fileBytes)} MB`, file: true, icon: icon('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>') },
    { name: "Callout", about: "A note that stands out", icon: icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>') },
  ];
  /** What the writer wrote, as it would be stored: each file is an empty box with its id. */
  function keepLesson() {
    const root = $("#text");
    if (!root) return;
    const copy = root.cloneNode(true);
    for (const row of $$(".file", copy)) {
      if (!files.has(row.dataset.id)) { row.remove(); continue; }
      const box = document.createElement("div");
      box.className = "file";
      box.dataset.id = row.dataset.id;
      row.replaceWith(box);
    }
    lessonHtml = copy.innerHTML;
    lessonTitle = $("#title").value.trim() || lesson.title;
  }
  function drawLessonWrite(idea) {
    document.title = `Write: ${lessonTitle} · Patria Learn`;
    main.className = "page writing pf-write";
    let n = 0;
    main.innerHTML = `<h1 class="sr">Write a lesson</h1>
      <div class="ed-grid">
        <aside class="ed-side" aria-label="Beside the lesson">
          <nav class="ed-outline" aria-label="Lessons of this course">
            <div class="ed-course"><a href="course.html?c=${course.id}"><bdi>${esc(course.title)}</bdi></a></div>
            <div class="ed-list">${course.chapters.map((chapter) => `<h3 class="ed-chapter" dir="auto">${esc(chapter.title)}</h3><ol>${chapter.lessons.map((each) => {
              const at = n++;
              return `<li><a href="${at === 0 ? `#${idea}-write` : `write-lesson.html?c=${course.id}&l=${encodeURIComponent(each.id)}`}" dir="auto"${at === 0 ? ' aria-current="page"' : ""}><span class="n">${at + 1}</span><span>${esc(each.title)}</span></a></li>`;
            }).join("")}</ol>`).join("")}</div>
          </nav>
          <div class="ed-beside">
            <div class="ed-end"><p class="ed-links"><a href="#${idea}-read">See what readers see</a></p></div>
            <div class="ed-room" id="room"></div>
          </div>
        </aside>
        <div class="ed-sheet" id="sheet">
          ${crumbs(['<a href="my-courses.html">My courses</a>', `<a class="ed-name" href="course.html?c=${course.id}"><bdi>${esc(course.title)}</bdi></a>`, `<span class="ed-name" aria-current="page"><bdi>${esc(lessonTitle)}</bdi></span>`])}
          <div class="ed-tools" id="tools">
            <div class="ed-buttons" role="toolbar" aria-label="Text" aria-controls="text">
              <button type="button" data-do="bold" aria-label="Bold" title="Bold (Ctrl+B)">${icon('<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>')}</button>
              <button type="button" data-do="italic" aria-label="Italic" title="Italic (Ctrl+I)">${icon('<path d="M10 5h8M6 19h8M14 5l-4 14"/>')}</button>
              <span class="sep" aria-hidden="true"></span>
              <button type="button" id="plus" aria-haspopup="menu" aria-expanded="false" aria-label="Add a block" title="Add a block">${icon('<path d="M12 5v14M5 12h14"/>')}</button>
            </div>
            <p class="problem" id="problem" role="alert" hidden></p>
          </div>
          <textarea class="ed-title" id="title" rows="1" dir="auto" placeholder="Lesson title" aria-label="Lesson title" autocomplete="off">${esc(lessonTitle)}</textarea>
          <p class="grey ed-where">Lesson 1 of ${all.length}, <bdi>${esc(lesson.chapter)}</bdi></p>
          <div class="ed-text" id="text" contenteditable="true" role="textbox" aria-multiline="true" aria-label="The lesson's text" spellcheck="true"></div>
          <div class="ed-menu" id="menu" role="menu" aria-label="Blocks" hidden>${blocks.map((each) =>
            `<button type="button" role="menuitem" ${each.file ? "data-file" : 'aria-disabled="true" title="On this page only File works"'}>${each.icon}<b>${each.name}${each.file ? '<span class="new">New</span>' : ""}</b><small>${each.about}</small></button>`).join("")}</div>
        </div>
      </div>
      <p class="sr" role="status" id="said"></p>`;

    const root = $("#text");
    const menu = $("#menu");
    const plus = $("#plus");
    root.innerHTML = lessonHtml;
    const island = (row) => {
      row.setAttribute("contenteditable", "false");
      row.tabIndex = 0;
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", "File. Backspace removes it.");
      return row;
    };
    for (const box of $$("div.file[data-id]", root)) {
      const file = files.get(box.dataset.id);
      if (file) box.replaceWith(island(writerRow(file))); else box.remove();
    }
    const line = () => { const p = document.createElement("p"); p.append(document.createElement("br")); return p; };
    // Under a file there is always a line, so the lesson can go on.
    const tidy = () => { if (!root.lastElementChild || root.lastElementChild.matches(".file")) root.append(line()); };
    tidy();
    document.execCommand("defaultParagraphSeparator", false, "p");
    drawRoom();

    const say = (problem) => { const box = $("#problem"); box.textContent = problem; box.hidden = !problem; };
    // Where the cursor last was in the text: a new file goes under that block.
    let last = null;
    const remember = () => {
      const range = getSelection().rangeCount ? getSelection().getRangeAt(0) : null;
      if (range && root.contains(range.startContainer)) last = range.cloneRange();
    };
    document.addEventListener("selectionchange", remember, { signal: leaving.signal });
    function place(row) {
      island(row);
      let under = null;
      if (last?.startContainer.isConnected) {
        if (last.startContainer === root) under = root.childNodes[last.startOffset - 1] ?? null;
        else for (under = last.startContainer; under.parentNode !== root; under = under.parentNode);
      }
      const end = root.lastElementChild;
      // With no cursor in the text the file goes to the end, above the empty line that waits there.
      if (under?.nodeType !== 1) { if (end?.matches("p") && !end.textContent.trim()) end.before(row); else root.append(row); }
      else if (under.matches("p") && !under.textContent.trim()) under.replaceWith(row);
      else under.after(row);
      tidy();
      row.scrollIntoView({ block: "nearest" });
    }
    const take = (file, pretend) => add(file, {
      pretend, place, say,
      done(kept, row) { const ready = island(writerRow(kept)); row.replaceWith(ready); $("input", ready).focus({ preventScroll: true }); $("input", ready).select(); },
    });
    wanted = take;

    const close = () => { menu.hidden = true; plus.setAttribute("aria-expanded", "false"); };
    plus.addEventListener("click", () => {
      if (!menu.hidden) return close();
      const tools = $("#tools");
      menu.style.top = `${tools.offsetTop + tools.offsetHeight + 4}px`;
      menu.hidden = false;
      plus.setAttribute("aria-expanded", "true");
      $("[data-file]", menu).focus();
    });
    menu.addEventListener("click", (event) => { if (event.target.closest("[data-file]")) { close(); pick.click(); } });
    menu.addEventListener("keydown", (event) => { if (event.key === "Escape") { close(); plus.focus(); } });
    document.addEventListener("pointerdown", (event) => { if (!menu.hidden && !event.target.closest("#menu, #plus")) close(); }, { signal: leaving.signal });
    for (const button of $$("[data-do]", main)) {
      // The text keeps its selection while a button is pressed.
      button.addEventListener("pointerdown", (event) => event.preventDefault());
      button.addEventListener("click", () => document.execCommand(button.dataset.do));
    }

    function remove(row) {
      const after = row.nextElementSibling;
      files.delete(row.dataset.id);
      row.remove();
      tidy();
      drawRoom();
      $("#said").textContent = "The file is removed.";
      const to = after?.isConnected ? after : root.lastElementChild;
      const range = document.createRange();
      range.setStart(to, 0);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      root.focus();
    }
    root.addEventListener("click", (event) => { const button = event.target.closest("[data-remove]"); if (button) remove(button.closest(".file")); });
    root.addEventListener("keydown", (event) => {
      if (!event.target.matches?.(".file") || event.target.matches(".uploading")) return;
      if (event.key === "Backspace" || event.key === "Delete") { event.preventDefault(); remove(event.target); }
    });
    // Only words come in from the clipboard on this page.
    root.addEventListener("paste", (event) => {
      if (event.target.closest("input")) return;
      event.preventDefault();
      document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
    });
    root.addEventListener("dragover", (event) => { if ([...event.dataTransfer.types].includes("Files")) { event.preventDefault(); root.classList.add("over"); } });
    root.addEventListener("dragleave", () => root.classList.remove("over"));
    root.addEventListener("drop", (event) => {
      root.classList.remove("over");
      const file = event.dataTransfer.files[0];
      if (!file) return;
      event.preventDefault();
      take(file);
    });
  }

  // ---------------------------------------------------------------- Ideas 1 and 2, the reader
  function drawLessonRead(idea) {
    document.title = `${lessonTitle} · ${course.title} · Patria Learn`;
    main.className = "page";
    let n = 0;
    const outline = `<a class="outline-course" href="course.html?c=${course.id}" dir="auto">${esc(course.title)}</a><div class="outline-list">${course.chapters.map((chapter) =>
      `<p class="chapter-name"><bdi>${esc(chapter.title)}</bdi></p><ol>${chapter.lessons.map((each) => {
        const at = n++;
        return `<li><a href="${at === 0 ? `#${idea}-read` : toLesson(each)}" dir="auto"${at === 0 ? ' aria-current="page"' : ""}><span class="n">${at + 1}</span><span>${esc(each.title)}</span></a></li>`;
      }).join("")}</ol>`).join("")}</div>`;
    main.innerHTML = `<div class="lesson-layout">
        <nav class="outline" aria-label="Lessons of this course">${outline}</nav>
        <article class="lesson" id="lesson">
          <nav class="crumbs" aria-label="You are here"><a href="catalog.html">Catalog</a><span aria-hidden="true">/</span><a class="course-name" href="course.html?c=${course.id}"><bdi>${esc(course.title)}</bdi></a><a class="change" href="#${idea}-write">Change this lesson</a></nav>
          <h1 class="title" dir="auto">${esc(lessonTitle)}</h1>
          <p class="where">Lesson 1 of ${all.length}, <bdi>${esc(lesson.chapter)}</bdi></p>
          <div class="progress" aria-hidden="true">${all.map((_, at) => `<i class="${at === 0 ? "now" : ""}"></i>`).join("")}</div>
          <div class="lesson-body" id="body"></div>
          ${idea === "open" ? '<p class="note">“Read here” is for PDFs, and uses the browser\'s own PDF reader. Where a browser has none, the page says so. The site would bring its own reader, so it works everywhere.</p>' : ""}
          ${next ? `<nav class="lesson-nav" aria-label="Next lesson"><a class="button primary next" rel="next" href="${toLesson(next)}"><span><small>Next</small><bdi>${esc(next.title)}</bdi></span>${arrow}</a></nav>` : ""}
        </article>
        <aside class="beside" id="beside" aria-label="On this page, and the next lesson"></aside>
      </div>
      <p class="sr" role="status" id="said"></p>`;

    const box = document.createElement("template");
    box.innerHTML = lessonHtml;
    const body = box.content;
    for (const block of $$("pre", body)) {
      const code = document.createElement("div");
      code.className = "code";
      block.replaceWith(code);
      code.append(block);
    }
    for (const each of $$("div.file[data-id]", body)) {
      const file = files.get(each.dataset.id);
      if (file) each.replaceWith(...readerRow(file, { inPage: idea === "open" })); else each.remove();
    }
    // Empty lines at the end are the editor's, not the lesson's.
    while (body.lastElementChild?.matches("p") && !body.lastElementChild.textContent.trim()) body.lastElementChild.remove();
    const parts = $$("h2", body);
    parts.forEach((heading, at) => { heading.id = `part-${at + 1}`; });
    $("#body").append(body);
    const beside = [];
    if (parts.length >= 2) beside.push(`<section><h2>On this page</h2><ul>${parts.map((heading) => `<li><a href="#${heading.id}" data-part><bdi>${esc(heading.textContent)}</bdi></a></li>`).join("")}</ul></section>`);
    if (next) beside.push(`<section><h2>Next lesson</h2><a class="next-up" href="${toLesson(next)}"><bdi>${esc(next.title)}</bdi></a></section>`);
    $("#beside").innerHTML = beside.join("");
    // This page's address says which idea is shown, so a part is scrolled to and not put in the address.
    for (const link of $$("[data-part]", main)) link.addEventListener("click", (event) => { event.preventDefault(); $(link.getAttribute("href")).scrollIntoView(); });
  }

  // ---------------------------------------------------------------- Idea 3, the writer: the course has a list of files
  function drawCourseWrite() {
    document.title = `Files of ${course.title} · Patria Learn`;
    main.className = "page";
    main.innerHTML = `${crumbs(['<a href="my-courses.html">My courses</a>', `<span aria-current="page"><bdi>${esc(course.title)}</bdi></span>`])}
      <div class="course-form">
        <h1 class="title" dir="auto">${esc(course.title)}</h1>
        <p class="note">On the page where a course is written, this part would stand under its chapters and lessons.</p>
        <section aria-labelledby="files-title">
          <div class="section-head"><h2 class="h2" id="files-title">Files</h2><span class="grey" id="count"></span></div>
          <ul class="file-list" id="list"></ul>
          <div class="drop" id="drop"><button type="button" class="button" id="add">Add a file</button><span>A PDF, Word (.docx), .txt, .md or .csv file, up to ${megabytes(limits.fileBytes)} MB. You can also drop one here.</span></div>
          <p class="problem" id="problem" role="alert" hidden></p>
        </section>
        <div class="ed-room" id="room"></div>
        <p class="ways"><a href="#course-read">See what readers see</a></p>
      </div>
      <p class="sr" role="status" id="said"></p>`;
    const list = $("#list");
    const count = () => { $("#count").textContent = courseFiles.length ? plural(courseFiles.length, "file") : "Readers get no files with this course yet."; };
    for (const id of courseFiles) list.append(writerRow(files.get(id), "li"));
    count();
    drawRoom();
    const say = (problem) => { const box = $("#problem"); box.textContent = problem; box.hidden = !problem; };
    const take = (file, pretend) => add(file, {
      pretend, say, tag: "li",
      place(row) { list.append(row); row.scrollIntoView({ block: "nearest" }); },
      done(kept, row) { courseFiles.push(kept.id); const ready = writerRow(kept, "li"); row.replaceWith(ready); count(); $("input", ready).focus({ preventScroll: true }); $("input", ready).select(); },
    });
    wanted = take;
    $("#add").addEventListener("click", () => pick.click());
    list.addEventListener("click", (event) => {
      const row = event.target.closest("[data-remove]")?.closest(".file");
      if (!row) return;
      courseFiles = courseFiles.filter((id) => id !== row.dataset.id);
      files.delete(row.dataset.id);
      row.remove();
      count();
      drawRoom();
      $("#said").textContent = "The file is removed.";
      $("#add").focus();
    });
    const drop = $("#drop");
    drop.addEventListener("dragover", (event) => { if ([...event.dataTransfer.types].includes("Files")) { event.preventDefault(); drop.classList.add("over"); } });
    drop.addEventListener("dragleave", () => drop.classList.remove("over"));
    drop.addEventListener("drop", (event) => {
      drop.classList.remove("over");
      const file = event.dataTransfer.files[0];
      if (!file) return;
      event.preventDefault();
      take(file);
    });
  }

  // ---------------------------------------------------------------- Idea 3, the reader: the course page
  function drawCourseRead() {
    document.title = `${course.title} · Patria Learn`;
    main.className = "page";
    let n = 0;
    const long = course.chapters.length === 1 || course.chapters.some((chapter) => chapter.lessons.length > 8);
    const chapters = course.chapters.map((chapter) =>
      `<section class="chapter${long && chapter.lessons.length > 3 ? " long" : ""}"><header dir="auto"><h3>${esc(chapter.title)}</h3><span dir="ltr">${plural(chapter.lessons.length, "lesson")}</span></header><ol>${chapter.lessons.map((each) =>
        `<li><a href="${toLesson(each)}" dir="auto"><span class="n">${++n}</span><span>${esc(each.title)}</span></a></li>`).join("")}</ol></section>`).join("");
    const facts = [course.topic, course.level, `${plural(all.length, "lesson")}${course.chapters.length > 1 ? ` in ${plural(course.chapters.length, "chapter")}` : ""}`, courseFiles.length ? plural(courseFiles.length, "file") : ""].filter(Boolean).map(esc).join(", ");
    main.innerHTML = `${crumbs(['<a href="catalog.html">Catalog</a>'])}
      <div class="course-layout">
        <header class="course-head">
          <div class="head-cover" id="head-cover">${window.covers.html({ ...course, lessons: all.length })}</div>
          <div class="head-words">
            <h1 class="title" dir="auto">${esc(course.title)}</h1>
            ${course.description ? `<p class="about" dir="auto">${esc(course.description)}</p>` : ""}
            <p class="by"><span class="grey">By</span><a class="member" href="catalog.html?author=${encodeURIComponent(course.author)}"><span class="avatar" aria-hidden="true">${esc(initials(course.author))}</span><bdi class="name">${esc(course.author)}</bdi></a></p>
            <p class="facts">${facts}</p>
            <p class="go"><a class="button primary" href="${toLesson(all[0])}">Start reading${arrow}</a><a class="button" href="#course-write">Change this course</a></p>
          </div>
        </header>
        <section class="course-outline" aria-labelledby="lessons-title">
          <div class="outline-head"><h2 class="h2" id="lessons-title">Lessons</h2></div>
          <div class="chapters">${chapters}</div>
          ${courseFiles.length ? `<section class="course-files" aria-labelledby="files-title"><div class="outline-head"><h2 class="h2" id="files-title">Files</h2></div><ul class="file-list" id="list"></ul></section>` : ""}
        </section>
      </div>`;
    for (const id of courseFiles) $("#list").append(...readerRow(files.get(id), { tag: "li" }));
    // The default cover is the card's own, made as large as its frame.
    const frame = $("#head-cover");
    if ($(".cover:not(.photo)", frame)) {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const fit = () => frame.style.setProperty("--k", String(frame.clientWidth / (19 * rem)));
      new ResizeObserver(fit).observe(frame);
      fit();
    }
  }

  // ---------------------------------------------------------------- Which idea, and whose side
  /** Takes a file on the page that is shown. Set by the writer's pages. */
  let wanted = null;
  /** Ends what belongs to the page that is being left. */
  let leaving = new AbortController();
  const ideas = ["card", "open", "course"];
  function go() {
    let [, idea, side] = /^#(\w+)-(\w+)$/.exec(location.hash) ?? [];
    // Any other address shows the first idea, from the writer's side.
    if (!ideas.includes(idea) || !["write", "read"].includes(side)) { [idea, side] = ["card", "write"]; history.replaceState(null, "", "#card-write"); }
    keepLesson();
    for (const stop of running) stop.abort();
    leaving.abort();
    leaving = new AbortController();
    wanted = null;
    for (const button of $$("#ideas button")) button.setAttribute("aria-pressed", String(button.dataset.idea === idea));
    for (const button of $$("#sides button")) button.setAttribute("aria-pressed", String(button.dataset.side === side));
    $("#try-box").hidden = side !== "write";
    if (idea === "course") (side === "write" ? drawCourseWrite : drawCourseRead)();
    else (side === "write" ? drawLessonWrite : drawLessonRead)(idea);
    scrollTo(0, 0);
  }
  const now = () => /^#(\w+)-(\w+)$/.exec(location.hash);
  /** The bar's buttons draw at once. A link in the page, and the browser's back button, come through hashchange. */
  const show = (idea, side) => { history.pushState(null, "", `#${idea}-${side}`); go(); };
  $("#ideas").addEventListener("click", (event) => { const idea = event.target.closest("button")?.dataset.idea; if (idea) show(idea, now()[2]); });
  $("#sides").addEventListener("click", (event) => { const side = event.target.closest("button")?.dataset.side; if (side) show(now()[1], side); });
  addEventListener("hashchange", go);

  pick.addEventListener("change", () => { const file = pick.files[0]; pick.value = ""; if (file) wanted?.(file); });
  // Files made here, to see what the writer is told when one can't be added.
  $("#try").addEventListener("change", (event) => {
    const which = event.target.value;
    event.target.value = "";
    if (!which || !wanted) return;
    if (which === "not-allowed") wanted(new File(["PK\x03\x04 a slide show"], "git-slides.pptx"));
    else if (which === "not-docx") wanted(new File(["PK\x03\x04 holiday.jpg notes.txt"], "notes.docx"));
    else if (which === "macros") wanted(new File(["PK\x03\x04 [Content_Types].xml word/document.xml word/vbaProject.bin"], "report.docx"));
    else if (which === "not-text") wanted(new File([new Uint8Array([0xff, 0xfe, 0x48, 0x00, 0x69, 0x00])], "notes.txt"));
    else if (which === "too-big") wanted(pdf(makePdf(sheet, 23_400_000), "all-the-slides.pdf"));
    else if (which === "slow") wanted(pdf(makePdf(sheet, 15_000_000), "git-workshop-slides.pdf"));
    else wanted(pdf(makePdf(sheet, 8_400_000), "git-workshop-slides.pdf"), which);
  });

  go();
})();
