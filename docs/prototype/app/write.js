/* Writing a course. Without a course in the address this page starts one: a title, and the course opens, empty.
   With one (write.html?c=12) it is the course for its author: chapters and lessons, what the course is about, and
   what can be done with it now. Every change saves by itself a moment later. */
(() => {
  const { esc, initials, calm } = window.proto;
  const { store, shell, covers } = window;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const plural = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;
  const limits = store.limits;

  const me = shell.needMember();
  if (!me) return;
  // A page that comes back from the browser's memory would work on an old copy: load it again.
  addEventListener("pageshow", (event) => { if (event.persisted) location.reload(); });

  const asked = shell.param("c");
  if (asked === null) { start(); return; }
  const id = Number(asked);
  const course = store.working(id);
  if (!course || course.author !== me.name) { refused(store.get(id)); return; }
  edit();

  /** A new course: its title, then the course's own page, where the author lays out chapters and lessons first. */
  function start() {
    $("#start").hidden = false;
    const field = $("#new-title");
    const answer = $("#new-answer");
    const card = () => {
      const title = field.value.trim();
      $("#new-card").innerHTML = `<article class="course">${covers.html({ id: 0, cover: "indigo", lessons: 0 })}<h3 dir="auto"${title ? "" : ' class="none"'}>${esc(title || "Your course")}</h3><p class="meta"><span class="avatar" aria-hidden="true">${esc(initials(me.name))}</span><bdi class="name">${esc(me.name)}</bdi><span class="tags">Beginner</span></p></article>`;
    };
    card();
    if (store.mine().length >= limits.coursesPerMember) {
      $("#new-form").hidden = true;
      $("#new-full").hidden = false;
      $("#new-full").innerHTML = `<span>${esc(shell.why(new Error("limit")))} Delete one to write another.</span><a class="button" href="my-courses.html">My courses</a>`;
      return;
    }
    field.addEventListener("input", () => {
      const left = limits.title - field.value.length;
      $("#new-left").textContent = left <= 20 ? `${plural(left, "letter")} left` : "";
      $("#new-problem").hidden = true;
      field.removeAttribute("aria-invalid");
      answer.textContent = "";
      card();
    });
    $("#new-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const title = field.value.trim();
      if (!title) { $("#new-problem").hidden = false; field.setAttribute("aria-invalid", "true"); field.focus(); return; }
      answer.textContent = "";
      try {
        // Nothing is made for the author: no chapter or lesson with a name they did not choose.
        const made = await shell.busy($("#new-go"), "Starting…", () => store.send(() => store.create(title).id));
        // Back from the course leads to where the member came from, not to this form again.
        location.replace(`write.html?c=${made}`);
      } catch (error) { answer.className = "answer bad"; answer.textContent = shell.why(error); }
    });
    field.focus();
  }

  /** Anyone but the author: says so, and shows the ways out. */
  function refused(found) {
    const box = $("#refused");
    box.hidden = false;
    document.title = "Not your course · Patria Learn";
    box.innerHTML = found?.state === "published"
      ? `<h1 class="title">Only its author can change this course</h1><p><bdi>${esc(found.title)}</bdi> was written by <bdi>${esc(found.author)}</bdi>.</p><p class="ways"><a class="button primary" href="my-courses.html">Go to my courses</a><a class="button" href="course.html?c=${found.id}">Read the course</a></p>`
      : `<h1 class="title">There is no course of yours here</h1><p>It may have been deleted, or it belongs to another member.</p><p class="ways"><a class="button primary" href="my-courses.html">Go to my courses</a><a class="button" href="catalog.html">Go to the catalog</a></p>`;
  }

  /** The course, for its author. */
  function edit() {
    $("#course").hidden = false;
    $("#head").style.viewTransitionName = `m-${id}`;
    $("#f-cover-link").href = `cover.html?c=${id}`;
    const list = $("#chapters");
    const outline = $(".outline");
    const answer = $("#answer");
    const status = shell.saving($("#saving"));
    const words = { draft: "Draft", published: "Published", unpublished: "Unpublished", "taken-off": "Taken off" };
    const said = { draft: "Only you can see it.", published: "Anyone can read it.", unpublished: "Readers can't open it.", "taken-off": "Readers can't open it." };
    const quoted = (text) => esc(`“${text}”`);
    const titleOf = () => course.title.trim() || "Untitled course";
    /** A lesson can be without a title for a while: the lesson editor lets the text come first. */
    const nameOf = (item, kind = "lesson") => (item.title ?? "").trim() || `Untitled ${kind}`;
    const lessonsAll = () => store.lessonsOf(course);
    const stateNow = () => store.get(id).state;
    const findLesson = (lesson) => {
      for (const [ci, chapter] of course.chapters.entries()) {
        const at = chapter.lessons.findIndex((each) => String(each.id) === String(lesson));
        if (at >= 0) return { ci, at, chapter, lesson: chapter.lessons[at] };
      }
    };
    const findChapter = (chapter) => { const ci = course.chapters.findIndex((each) => String(each.id) === String(chapter)); return ci < 0 ? undefined : { ci, chapter: course.chapters[ci] }; };

    /* ----- Saving: by itself, a moment after each change ----- */
    let dirty = false;
    let timer;
    let run = null;
    let gone = false;
    let showProblems = false;
    function changed(soon = false) {
      dirty = true;
      answer.textContent = "";
      status.now();
      clearTimeout(timer);
      timer = setTimeout(save, soon ? 0 : 600);
      drawDo();
    }
    /** Sends what is not saved yet. Gives true when everything is saved. */
    function save() {
      clearTimeout(timer);
      if (run) return run;
      if (!dirty) return Promise.resolve(true);
      run = (async () => {
        try {
          while (dirty) {
            dirty = false;
            status.now();
            try { await store.send(() => gone || store.keep(id, course)); }
            catch { dirty = true; status.fail(() => save()); return false; }
          }
          status.done();
          return true;
        } finally { run = null; drawDo(); }
      })();
      return run;
    }
    // Leaving for a lesson or the cover in the middle of a save: nothing typed is lost.
    addEventListener("pagehide", () => { if ((dirty || run) && !gone) { try { store.keep(id, course); dirty = false; } catch {} } });

    /* ----- The head ----- */
    function drawHead() {
      const state = stateNow();
      $("#crumb").textContent = titleOf();
      $("#title").textContent = titleOf();
      $("#title").classList.toggle("none", !course.title.trim());
      $("#is").innerHTML = `<span class="state ${state}">${words[state]}</span><span>${said[state]}</span><a id="see" href="course.html?c=${id}">${state === "published" ? "See what readers see" : "See it as a reader would"}</a>`;
      $("#taken").hidden = $("#taken-note").hidden = state !== "taken-off";
      document.title = `${titleOf()} · Patria Learn`;
    }

    /* ----- Chapters and lessons ----- */
    const svg = (path, more = "") => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"${more}>${path}</svg>`;
    const icon = {
      grip: svg('<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>', ' style="stroke-width: 2.75"'),
      up: svg('<path d="m6 15 6-6 6 6"/>'),
      down: svg('<path d="m6 9 6 6 6-6"/>'),
      edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>'),
      bin: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    };
    let renaming = null;
    const isRenaming = (kind, thing) => renaming?.kind === kind && renaming.id === String(thing);
    const smooth = () => !calm() && Boolean(document.startViewTransition) && lessonsAll().length <= 40;
    const tools = (title, up, down) => `<span class="rows-acts">
      <button type="button" class="tool" data-do="rename" title="Rename" aria-label="Rename ${quoted(title)}">${icon.edit}</button>
      <button type="button" class="tool" data-do="up" title="Move up" aria-label="Move ${quoted(title)} up"${up ? "" : " disabled"}>${icon.up}</button>
      <button type="button" class="tool" data-do="down" title="Move down" aria-label="Move ${quoted(title)} down"${down ? "" : " disabled"}>${icon.down}</button>
      <button type="button" class="tool danger" data-do="delete" title="Delete" aria-label="Delete ${quoted(title)}">${icon.bin}</button></span>`;
    const grip = (kind, title) => `<button type="button" class="tool grip" data-kind="${kind}" title="Drag to move" aria-label="Move ${quoted(title)}: drag it, or press the up and down arrow keys">${icon.grip}</button>`;
    const renameField = (kind, title) => `<input class="input rename" value="${esc(title)}" maxlength="${limits.title}" dir="auto" autocomplete="off" aria-label="Title of the ${kind}">`;
    function lessonRow(lesson, ci, at) {
      const chapter = course.chapters[ci];
      const empty = !store.hasText(lesson);
      const up = at > 0 || ci > 0;
      const down = at < chapter.lessons.length - 1 || ci < course.chapters.length - 1;
      const named = Boolean((lesson.title ?? "").trim());
      const href = `write-lesson.html?c=${id}&l=${encodeURIComponent(lesson.id)}`;
      // An empty lesson says how to fill it. While nothing is written yet, the first one is the page's main button.
      const all = lessonsAll();
      const main = !all.some((each) => store.hasText(each)) && String(all[0]?.id) === String(lesson.id);
      const write = empty ? `<a class="button small write${main ? " primary" : ""}" href="${href}" aria-label="Write ${quoted(nameOf(lesson))}">Write</a>` : "";
      return `<li class="lesson" data-lesson="${esc(lesson.id)}"${empty ? " data-empty" : ""}${smooth() ? ` style="view-transition-name: l-${String(lesson.id).replace(/[^\w-]/g, "")}"` : ""}>${grip("lesson", nameOf(lesson))}${
        isRenaming("lesson", lesson.id)
          ? renameField("lesson", lesson.title ?? "")
          : `<div class="main"><a href="${href}" dir="auto"${named ? "" : ' class="untitled"'}>${esc(nameOf(lesson))}</a>${empty ? '<span class="meta">Empty, readers don\'t see it</span>' : ""}</div>${write}`
      }${tools(nameOf(lesson), up, down)}</li>`;
    }
    const chapterHead = (chapter, ci) =>
      `<div class="chapter-head">${grip("chapter", nameOf(chapter, "chapter"))}${
        isRenaming("chapter", chapter.id) ? renameField("chapter", chapter.title ?? "") : `<h3 class="h3"><span class="n">${ci + 1}.</span><bdi>${esc(nameOf(chapter, "chapter"))}</bdi></h3>`
      }${tools(nameOf(chapter, "chapter"), ci > 0, ci < course.chapters.length - 1)}</div>`;
    const full = { lessons: `This course has ${limits.lessons} lessons, the most a course can have.`, chapters: `This course has ${limits.chapters} chapters, the most a course can have.` };
    function drawOutline() {
      const typed = new Map($$("form.add .input", outline).map((input) => [input.closest("form").dataset.chapter ?? "", input.value]));
      const total = lessonsAll().length;
      const noRoom = total >= limits.lessons;
      $("#counts").textContent = `${plural(course.chapters.length, "chapter")}, ${plural(total, "lesson")}`;
      list.innerHTML = course.chapters
        .map((chapter, ci) => `<li class="chapter" data-chapter="${esc(chapter.id)}"${smooth() ? ` style="view-transition-name: ch-${String(chapter.id).replace(/[^\w-]/g, "")}"` : ""}>${chapterHead(chapter, ci)}
          <ol class="lessons">${chapter.lessons.map((lesson, at) => lessonRow(lesson, ci, at)).join("")}</ol>
          ${chapter.lessons.length ? "" : '<p class="meta none">No lessons yet, so readers don\'t see this chapter</p>'}
          ${noRoom
            ? `<p class="meta full">${full.lessons}</p>`
            : `<form class="add" data-add="lesson" data-chapter="${esc(chapter.id)}" novalidate><input class="input" placeholder="Lesson title" maxlength="${limits.title}" dir="auto" autocomplete="off" aria-label="Title of a new lesson in ${quoted(nameOf(chapter, "chapter"))}"><button class="button" type="submit">Add lesson</button><p class="problem" role="alert" hidden>Type a title first.</p></form>`}</li>`)
        .join("");
      $("#after").innerHTML = `${course.chapters.length ? "" : '<p class="grey">This course has no chapters yet. A chapter holds lessons.</p>'}${
        course.chapters.length >= limits.chapters
          ? `<p class="full">${full.chapters}</p>`
          : `<form class="add" id="add-chapter" data-add="chapter" novalidate><input class="input" placeholder="Chapter title" maxlength="${limits.title}" dir="auto" autocomplete="off" aria-label="Title of a new chapter"><button class="button" type="submit">Add chapter</button><p class="problem" role="alert" hidden>Type a title first.</p></form>`}`;
      for (const input of $$("form.add .input", outline)) input.value = typed.get(input.closest("form").dataset.chapter ?? "") ?? "";
    }
    /** Draws the list again so that what stays moves to its new place, and puts the cursor on the first of `focus` that can take it. */
    function redraw(...focus) {
      const work = () => {
        drawOutline();
        drawCover();
        for (const selector of focus) { const el = $(selector, outline); if (el && !el.disabled) { el.focus(); break; } }
      };
      if (smooth()) document.startViewTransition(work); else work();
    }
    const say = (text) => { $("#moved").textContent = text; };
    const lessonAt = (lesson, part) => `[data-lesson="${lesson}"] ${part}`;
    const chapterAt = (chapter, part) => `[data-chapter="${chapter}"] > ${part}`;

    function placeLesson(lesson, chapter, index) {
      const from = findLesson(lesson);
      const to = findChapter(chapter)?.chapter;
      if (!from || !to || (from.chapter === to && from.at === index)) return false;
      from.chapter.lessons.splice(from.at, 1);
      to.lessons.splice(index, 0, from.lesson);
      return true;
    }
    function placeChapter(chapter, index) {
      const from = findChapter(chapter);
      if (!from || from.ci === index) return false;
      course.chapters.splice(from.ci, 1);
      course.chapters.splice(index, 0, from.chapter);
      return true;
    }
    /** One step up or down. A lesson at the edge of its chapter goes into the chapter beside it. */
    function step(kind, thing, by, part) {
      let done = false;
      if (kind === "chapter") {
        const from = findChapter(thing);
        const to = from.ci + by;
        done = to >= 0 && to < course.chapters.length && placeChapter(thing, to);
      } else {
        const from = findLesson(thing);
        const to = from.at + by;
        if (to >= 0 && to < from.chapter.lessons.length) done = placeLesson(thing, from.chapter.id, to);
        else {
          const beside = course.chapters[from.ci + by];
          done = Boolean(beside) && placeLesson(thing, beside.id, by < 0 ? beside.lessons.length : 0);
        }
      }
      if (!done) return;
      moved(kind, thing, part);
    }
    function moved(kind, thing, part = ".grip") {
      const at = kind === "chapter" ? chapterAt : lessonAt;
      const head = kind === "chapter" ? ".chapter-head " : "";
      redraw(at(thing, head + part), at(thing, `${head}[data-do="up"]`), at(thing, `${head}[data-do="down"]`), at(thing, `${head}.grip`));
      if (kind === "chapter") { const now = findChapter(thing); say(`${nameOf(now.chapter, "chapter")} is now chapter ${now.ci + 1} of ${course.chapters.length}.`); }
      else { const now = findLesson(thing); say(`${nameOf(now.lesson)} is now lesson ${now.at + 1} of ${now.chapter.lessons.length} in ${nameOf(now.chapter, "chapter")}.`); }
      changed(true);
    }

    async function remove(kind, thing) {
      if (kind === "chapter") {
        const { ci, chapter } = findChapter(thing);
        const n = chapter.lessons.length;
        if (n && !(await shell.confirm({ title: `Delete the chapter “${nameOf(chapter, "chapter")}”?`, text: `Its ${n === 1 ? "lesson is" : `${n} lessons are`} deleted too.`, yes: "Delete chapter", danger: true }))) return;
        course.chapters.splice(ci, 1);
        const next = course.chapters[ci] ?? course.chapters[ci - 1];
        redraw(next ? chapterAt(next.id, '.chapter-head [data-do="delete"]') : "#add-chapter .input");
        say(`Deleted the chapter ${nameOf(chapter, "chapter")}.`);
      } else {
        const { at, chapter, lesson } = findLesson(thing);
        if (store.hasText(lesson) && !(await shell.confirm({ title: `Delete the lesson “${nameOf(lesson)}”?`, text: "Its text is deleted too.", yes: "Delete lesson", danger: true }))) return;
        chapter.lessons.splice(at, 1);
        const next = chapter.lessons[at] ?? chapter.lessons[at - 1];
        redraw(next ? lessonAt(next.id, '[data-do="delete"]') : chapterAt(chapter.id, "form .input"), chapterAt(chapter.id, '.chapter-head [data-do="delete"]'));
        say(`Deleted the lesson ${nameOf(lesson)}.`);
      }
      changed(true);
    }

    /* Renaming happens in the row: the title becomes a field. Enter or leaving the field keeps it, Escape does not. */
    function rename(kind, thing) {
      renaming = { kind, id: String(thing) };
      drawOutline();
      const field = $(".rename", list);
      field.focus();
      field.select();
    }
    function endRename(keep, refocus) {
      if (!renaming) return;
      const { kind, id: thing } = renaming;
      const field = $(".rename", list);
      renaming = null;
      if (!field) return;
      const value = field.value.trim().slice(0, limits.title);
      const found = kind === "chapter" ? findChapter(thing) : findLesson(thing);
      const item = kind === "chapter" ? found.chapter : found.lesson;
      const fresh = keep && value && value !== item.title;
      if (fresh) item.title = value;
      // Only this row is drawn again, so a press somewhere else in the list still lands.
      if (kind === "chapter") {
        field.closest(".chapter-head").outerHTML = chapterHead(item, found.ci);
        $(chapterAt(thing, "form .input"), list)?.setAttribute("aria-label", `Title of a new lesson in “${nameOf(item, "chapter")}”`);
      } else field.closest(".lesson").outerHTML = lessonRow(item, found.ci, found.at);
      if (refocus) $((kind === "chapter" ? chapterAt(thing, ".chapter-head ") : lessonAt(thing, "")) + '[data-do="rename"]', list)?.focus();
      if (fresh) { say(`Renamed to ${value}.`); changed(true); }
    }

    list.addEventListener("click", (event) => {
      const button = event.target.closest("[data-do]");
      if (!button || button.disabled) return;
      const lesson = button.closest("[data-lesson]");
      const kind = lesson ? "lesson" : "chapter";
      const thing = lesson ? lesson.dataset.lesson : button.closest("[data-chapter]").dataset.chapter;
      const what = button.dataset.do;
      if (what === "rename") rename(kind, thing);
      else if (what === "delete") remove(kind, thing);
      else step(kind, thing, what === "up" ? -1 : 1, `[data-do="${what}"]`);
    });
    list.addEventListener("keydown", (event) => {
      if (event.target.classList.contains("rename")) {
        if (event.key === "Enter") { event.preventDefault(); endRename(true, true); }
        else if (event.key === "Escape") { event.preventDefault(); endRename(false, true); }
        return;
      }
      const handle = event.target.closest(".grip");
      if (!handle || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
      event.preventDefault();
      const kind = handle.dataset.kind;
      step(kind, handle.closest(`[data-${kind}]`).dataset[kind], event.key === "ArrowUp" ? -1 : 1, ".grip");
    });
    list.addEventListener("focusout", (event) => { if (event.target.classList?.contains("rename")) endRename(true, false); });

    outline.addEventListener("submit", (event) => {
      const form = event.target.closest("form.add");
      if (!form) return;
      event.preventDefault();
      const field = $(".input", form);
      const title = field.value.trim().slice(0, limits.title);
      $(".problem", form).hidden = Boolean(title);
      if (!title) { field.setAttribute("aria-invalid", "true"); field.focus(); return; }
      field.value = "";
      if (form.dataset.add === "chapter") {
        if (course.chapters.length >= limits.chapters) return;
        const chapter = { id: `${id}-${store.newId()}`, title, lessons: [] };
        course.chapters.push(chapter);
        // The cursor goes to where the chapter's first lesson gets its title.
        redraw(chapterAt(chapter.id, "form .input"), "#add-chapter .input");
        say(`Added the chapter ${title}.`);
      } else {
        const found = findChapter(form.dataset.chapter);
        if (!found || lessonsAll().length >= limits.lessons) return;
        found.chapter.lessons.push({ id: store.newId(), title, html: "" });
        redraw(chapterAt(found.chapter.id, "form .input"));
        say(`Added the lesson ${title}. It is empty: press its title to write it.`);
      }
      changed(true);
    });
    outline.addEventListener("input", (event) => {
      const form = event.target.closest("form.add");
      if (form) { event.target.removeAttribute("aria-invalid"); $(".problem", form).hidden = true; }
    });

    /* Dragging: hold the grip, a line shows where it will land, let go. A lesson can land in another chapter. */
    let drag = null;
    const line = document.createElement("div");
    line.className = "drop-line";
    line.hidden = true;
    document.body.append(line);
    const below = (el, y) => { const box = el.getBoundingClientRect(); return y > box.top + box.height / 2; };
    function landing(y) {
      if (drag.kind === "chapter") {
        const rows = $$(".chapter", list).filter((el) => el !== drag.item);
        const index = rows.filter((el) => below(el, y)).length;
        const box = list.getBoundingClientRect();
        const next = rows[index]?.getBoundingClientRect();
        const last = rows.at(-1)?.getBoundingClientRect();
        return { index, y: next ? next.top - 14 : last ? last.bottom + 14 : box.top, left: box.left, width: box.width };
      }
      let zone;
      let nearest = Infinity;
      for (const el of $$(".chapter", list)) {
        const box = el.getBoundingClientRect();
        const far = y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0;
        if (far < nearest) { nearest = far; zone = el; }
      }
      const rows = $$(".lesson", zone).filter((el) => el !== drag.item);
      const index = rows.filter((el) => below(el, y)).length;
      const box = $(".lessons", zone).getBoundingClientRect();
      const next = rows[index]?.getBoundingClientRect();
      const last = rows.at(-1)?.getBoundingClientRect();
      return { chapter: zone.dataset.chapter, index, y: next ? next.top : last ? last.bottom : box.top, left: box.left, width: box.width };
    }
    function drop(apply) {
      if (!drag) return;
      const { kind, thing, to, moving, item } = drag;
      item.classList.remove("lifted");
      document.documentElement.classList.remove("dragging");
      line.hidden = true;
      drag = null;
      if (!apply || !moving || !to) return;
      if (kind === "chapter" ? placeChapter(thing, to.index) : placeLesson(thing, to.chapter, to.index)) moved(kind, thing);
    }
    list.addEventListener("pointerdown", (event) => {
      const handle = event.target.closest(".grip");
      if (!handle || event.button || renaming) return;
      const kind = handle.dataset.kind;
      const item = handle.closest(`[data-${kind}]`);
      drag = { kind, thing: item.dataset[kind], item, from: event.clientY, moving: false, to: null };
      handle.setPointerCapture(event.pointerId);
    });
    list.addEventListener("pointermove", (event) => {
      if (!drag) return;
      if (!drag.moving) {
        if (Math.abs(event.clientY - drag.from) < 5) return;
        drag.moving = true;
        drag.item.classList.add("lifted");
        document.documentElement.classList.add("dragging");
      }
      // Near the top or the bottom of the window the page scrolls along.
      if (event.clientY < 64) scrollBy(0, -14); else if (event.clientY > innerHeight - 96) scrollBy(0, 14);
      drag.to = landing(event.clientY);
      Object.assign(line.style, { top: `${drag.to.y}px`, left: `${drag.to.left}px`, width: `${drag.to.width}px` });
      line.hidden = false;
    });
    list.addEventListener("pointerup", () => drop(true));
    list.addEventListener("pointercancel", () => drop(false));
    addEventListener("keydown", (event) => { if (event.key === "Escape" && drag) drop(false); });

    /* ----- About the course ----- */
    const fTitle = $("#f-title");
    const fDescription = $("#f-description");
    const fTopic = $("#f-topic");
    function drawCover() {
      const readers = lessonsAll().filter(store.hasText).length;
      $("#f-cover").innerHTML = `<article class="course">${covers.html({ ...course, lessons: readers })}<h3 dir="auto">${esc(titleOf())}</h3>${course.description.trim() ? `<p class="about" dir="auto">${esc(course.description)}</p>` : ""}<p class="meta"><span class="avatar" aria-hidden="true">${esc(initials(course.author))}</span><bdi class="name">${esc(course.author)}</bdi><span class="tags">${esc([course.topic, course.level].filter(Boolean).join(", "))}</span></p></article>`;
      $("#f-cover .cover").style.viewTransitionName = `cover-${id}`;
    }
    const drawLeft = () => { $("#f-left").textContent = `${plural(limits.description - fDescription.value.length, "letter")} left`; };
    function fill() {
      fTitle.value = course.title;
      fDescription.value = course.description;
      for (const radio of $$('#f-level input')) radio.checked = radio.value === course.level;
      // A topic an admin has hidden stays on the course that has it, and can't be picked anew.
      const topics = store.visibleTopics();
      if (course.topic && !topics.includes(course.topic)) topics.push(course.topic);
      fTopic.innerHTML = `<option value="">Choose a topic</option>${topics.map((topic) => `<option${topic === course.topic ? " selected" : ""}>${esc(topic)}</option>`).join("")}`;
      drawLeft();
      drawCover();
    }
    fTitle.addEventListener("input", () => { course.title = fTitle.value; drawHead(); drawCover(); changed(); });
    fDescription.addEventListener("input", () => { course.description = fDescription.value; drawLeft(); drawCover(); changed(); });
    $("#f-level").addEventListener("change", (event) => { course.level = event.target.value; drawCover(); changed(true); });
    fTopic.addEventListener("change", () => { course.topic = fTopic.value; drawCover(); changed(true); });

    /* ----- What can be done now ----- */
    const primary = $("#primary");
    const unpublish = $("#unpublish");
    const kindOf = (problem) => (/^Give/.test(problem) ? "title" : /^Add/.test(problem) ? "description" : /^Choose/.test(problem) ? "topic" : "lesson");
    const fixAt = {
      title: () => fTitle,
      description: () => fDescription,
      topic: () => fTopic,
      lesson: () => $(".lesson[data-empty] .main a", list) ?? $('form[data-add="lesson"] .input', list) ?? $("#add-chapter .input"),
    };
    function drawProblems(focus = false) {
      const box = $("#problems");
      const found = showProblems ? store.problems(course) : [];
      if (!found.length) showProblems = false;
      box.hidden = !found.length;
      box.innerHTML = found.length ? `<h2>${stateNow() === "published" ? "Before these changes can go live" : "Before you can publish"}</h2><ul>${found.map((text) => `<li><a href="#f-${kindOf(text)}" data-fix="${kindOf(text)}">${esc(text)}</a></li>`).join("")}</ul>` : "";
      if (focus) box.focus();
    }
    $("#problems").addEventListener("click", (event) => {
      const link = event.target.closest("[data-fix]");
      if (!link) return;
      event.preventDefault();
      const field = fixAt[link.dataset.fix]();
      field.focus({ preventScroll: true });
      field.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
    });
    function drawDo() {
      const state = stateNow();
      const waiting = state === "published" && (dirty || Boolean(run) || store.hasChanges(id));
      if (!primary.classList.contains("busy")) {
        primary.hidden = state === "taken-off";
        primary.textContent = state === "published" ? "Save changes" : "Publish";
        primary.disabled = state === "published" && !waiting;
        // One main button on the page: while no lesson is written it is the first lesson's "Write", after that this one.
        primary.classList.toggle("primary", state === "published" || lessonsAll().some((each) => store.hasText(each)));
      }
      unpublish.hidden = state !== "published";
      $(".acts", $("#do")).hidden = state === "taken-off";
      // A course that was taken off has nothing to press here: the place shows only while a save has something to say.
      $("#do").classList.toggle("quiet", state === "taken-off");
      $("#live").hidden = state !== "published";
      $("#live").textContent = waiting ? "Your changes are not live yet. Readers get them when you press Save changes." : "";
      if (showProblems) drawProblems();
    }
    primary.addEventListener("click", async () => {
      const publishing = stateNow() !== "published";
      answer.textContent = "";
      showProblems = store.problems(course).length > 0;
      drawProblems(showProblems);
      if (showProblems) return;
      try {
        await shell.busy(primary, publishing ? "Publishing…" : "Saving changes…", async () => {
          if (!(await save())) throw new Error("offline");
          await store.send(() => (publishing ? store.publish(id) : store.goLive(id)));
        });
        answer.className = "answer";
        answer.innerHTML = `<span>${publishing ? "Published. It is on the catalog now." : "Saved. Readers see your changes now."}</span><a href="course.html?c=${id}">See what readers see</a><a href="my-courses.html">Back to my courses</a>`;
      } catch (error) {
        answer.className = "answer bad";
        answer.textContent = shell.why(error);
      }
      drawHead();
      drawDo();
    });
    unpublish.addEventListener("click", async () => {
      const waiting = dirty || Boolean(run) || store.hasChanges(id);
      if (!(await shell.confirm({ title: "Unpublish this course?", text: `Readers can't open it until you publish it again.${waiting ? " The changes you made stay in it." : ""}`, yes: "Unpublish" }))) return;
      answer.textContent = "";
      try {
        await shell.busy(unpublish, "Unpublishing…", async () => {
          clearTimeout(timer);
          if (run) await run;
          // Off the catalog, with everything the author changed since it was last live.
          await store.send(() => { store.unpublish(id); store.keep(id, course); dirty = false; });
        });
        status.done();
        answer.className = "answer";
        answer.innerHTML = '<span>Unpublished. Readers can\'t open it any more.</span><a href="my-courses.html">Back to my courses</a>';
      } catch (error) {
        answer.className = "answer bad";
        answer.textContent = shell.why(error);
      }
      drawHead();
      drawDo();
    });
    $("#delete").addEventListener("click", async () => {
      const title = titleOf();
      if (!(await shell.confirm({ title: `Delete “${title}”?`, text: `${stateNow() === "published" ? "Readers can't open it any more. " : ""}Its chapters and lessons are deleted too. This can't be undone.`, yes: "Delete course", danger: true }))) return;
      answer.textContent = "";
      try {
        await shell.busy($("#delete"), "Deleting…", () => {
          clearTimeout(timer);
          return store.send(() => { gone = true; dirty = false; store.remove(id); covers.forget(id); });
        });
        try { sessionStorage.setItem("proto-said", `Deleted “${title}”.`); } catch {}
        location.href = "my-courses.html";
      } catch (error) {
        answer.className = "answer bad";
        answer.textContent = shell.why(error);
        drawDo();
      }
    });

    drawHead();
    drawOutline();
    fill();
    drawDo();
    // A course without chapters starts with its outline: the cursor waits where the first chapter gets its name.
    if (!course.chapters.length) $("#add-chapter .input")?.focus({ preventScroll: true });
  }
})();
