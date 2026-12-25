/* A lesson: its text, the course's outline beside it, and the way on to the next lesson.
   lesson.html?c=<course id>&l=<lesson id>. The browser remembers the last lesson read (proto-last), so the catalog and
   the course page can offer to go on. Nothing is sent anywhere. */
(() => {
  const { esc, initials } = window.proto;
  const store = window.store;
  const shell = window.shell;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const main = $("#content");
  const plural = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;
  const icon = (d, name = "") => `<svg class="icon ${name}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const left = icon("M19 12H5m6-6-6 6 6 6", "arrow left");
  const right = icon("M5 12h14m-6-6 6 6-6 6", "arrow right");
  const phone = matchMedia("(max-width: 40rem)");

  const me = store.me();
  const course = store.forReading(shell.param("c"));
  const others = store.published().filter((each) => each.id !== course?.id).map((each) => ({ ...each, lessons: store.lessonsOf(each).length }));

  /** Other courses, as the catalog shows them: covers, and rows on a phone. */
  const member = (name, avatar = true) =>
    `<a class="member" href="catalog.html?author=${encodeURIComponent(name)}">${avatar ? `<span class="avatar" aria-hidden="true">${esc(initials(name))}</span>` : ""}<bdi class="name">${esc(name)}</bdi></a>`;
  const card = (each) =>
    `<article class="course" style="view-transition-name: c-${each.id}">${window.covers.html(each)}<h3><a href="course.html?c=${each.id}" dir="auto">${esc(each.title)}</a></h3><p class="meta">${member(each.author)}<span class="tags">${esc(each.level)}</span></p></article>`;
  const row = (each) =>
    `<article class="row" style="view-transition-name: c-${each.id}">${window.covers.thumb(each)}<div><h3><a href="course.html?c=${each.id}" dir="auto">${esc(each.title)}</a></h3><p class="small">${esc(each.level)}, ${plural(each.lessons, "lesson")}, ${member(each.author, false)}</p></div></article>`;
  const more = (title, list, note = "") =>
    list.length ? `<section class="more" aria-labelledby="more-title"><header><h2 class="h2" id="more-title">${title}</h2></header><div id="more-list" data-ids="${list.map((each) => each.id).join(" ")}"></div>${note}</section>` : "";
  function drawMore() {
    const box = $("#more-list");
    if (!box) return;
    const list = box.dataset.ids.split(" ").map((each) => others.find((other) => other.id === Number(each)));
    const cols = Math.max(1, Math.min(list.length, Math.floor((box.clientWidth + 24) / (12.5 * 16 + 24))));
    if (box.dataset.drawn === `${phone.matches}${cols}`) return;
    box.dataset.drawn = `${phone.matches}${cols}`;
    box.innerHTML = phone.matches ? `<div class="rows">${list.map(row).join("")}</div>` : `<div class="cards" style="--cols: ${cols}">${list.slice(0, cols).map(card).join("")}</div>`;
  }
  const watchMore = () => {
    const box = $("#more-list");
    if (!box) return;
    drawMore();
    new ResizeObserver(drawMore).observe(box.parentElement);
    phone.addEventListener("change", drawMore);
  };

  // No such course, or one that this reader may not see.
  if (!course) {
    document.title = "This course is not here · Patria Learn";
    main.innerHTML = `<nav class="crumbs" aria-label="You are here"><a href="catalog.html">Catalog</a></nav>
      <div class="empty" id="lesson" tabindex="-1"><h1 class="title">This course is not here</h1><p>It may have been unpublished, or the address is not right.</p>
      <p class="ways"><a class="button primary" href="catalog.html">Browse the catalog</a>${me ? "" : `<a class="button" href="sign-in.html?next=${encodeURIComponent(`lesson.html${location.search}`)}">Sign in to see your own draft</a>`}</p></div>
      ${more("Newest courses", others.slice(0, 6))}`;
    watchMore();
    return;
  }

  const all = course.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({ ...lesson, chapter: chapter.title })));
  const to = (lesson) => `lesson.html?c=${course.id}&l=${encodeURIComponent(lesson.id)}`;
  const home = `course.html?c=${course.id}`;
  const crumbs = (extra = "") => `<nav class="crumbs" aria-label="You are here"><a href="catalog.html">Catalog</a><span aria-hidden="true">/</span><a class="course-name" href="${home}"><bdi>${esc(course.title)}</bdi></a>${extra}</nav>`;

  if (!all.length) {
    document.title = `${course.title} · Patria Learn`;
    main.innerHTML = `<article class="lesson" id="lesson" tabindex="-1">${crumbs()}<div class="empty"><h1 class="title">This course has no lessons yet</h1>
      <p class="ways"><a class="button primary" href="${home}">Go to the course page</a><a class="button" href="catalog.html">Browse the catalog</a></p></div></article>
      ${more("Newest courses", others.slice(0, 6))}`;
    watchMore();
    return;
  }
  // Without a lesson in the address, the course starts at its first one.
  const asked = shell.param("l");
  if (asked === null) { location.replace(to(all[0])); return; }
  const index = all.findIndex((lesson) => String(lesson.id) === asked);
  const many = all.length > 20;

  /** The course's outline: its name, a box to find a lesson when there are many, and every lesson by chapter. */
  function outline() {
    let n = 0;
    const find = many
      ? `<label class="find">${icon("M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0m2 9-3.5-3.5")}<input class="input" type="search" placeholder="Find a lesson" aria-label="Find a lesson by its title or number" autocomplete="off"></label>`
      : "";
    const chapters = course.chapters
      .map((chapter) => `<p class="chapter-name"><bdi>${esc(chapter.title)}</bdi></p><ol>${chapter.lessons.map((lesson) => {
        const at = n++;
        return `<li data-words="${esc(`${at + 1} ${lesson.title}`.toLowerCase())}"><a href="${to(lesson)}" dir="auto"${at === index ? ' aria-current="page"' : ""}><span class="n">${at + 1}</span><span>${esc(lesson.title)}</span></a></li>`;
      }).join("")}</ol>`)
      .join("");
    return `<a class="outline-course" href="${home}" dir="auto">${esc(course.title)}</a>${find}<div class="outline-list">${chapters}<p class="none-found" hidden></p></div>`;
  }
  /** Puts the lesson being read in sight. A list that already shows it stays where it is. */
  function show(list, centre = false) {
    const link = $('[aria-current="page"]', list);
    if (!link || list.scrollHeight <= list.clientHeight) return;
    const top = link.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    const seen = top >= list.scrollTop + 8 && top + link.offsetHeight <= list.scrollTop + list.clientHeight - 8;
    if (centre || !seen) list.scrollTop = top - list.clientHeight / 2 + link.offsetHeight / 2;
  }
  function wire(box) {
    const field = $(".find input", box);
    if (!field) return;
    const look = () => {
      const words = field.value.toLowerCase().trim().replace(/\s+/g, " ");
      let shown = 0;
      for (const list of $$("ol", box)) {
        let here = 0;
        for (const item of $$("li", list)) {
          const fits = item.dataset.words.includes(words);
          item.hidden = !fits;
          if (fits) here++;
        }
        list.hidden = list.previousElementSibling.hidden = here === 0;
        shown += here;
      }
      const none = $(".none-found", box);
      none.hidden = shown > 0;
      none.innerHTML = shown ? "" : `<span>No lesson has “<bdi>${esc(field.value.trim())}</bdi>” in its title.</span><button type="button" class="button small">Show all lessons</button>`;
      $("button", none)?.addEventListener("click", () => { field.value = ""; look(); field.focus(); });
      if (!words.length) show($(".outline-list", box), true);
    };
    field.addEventListener("input", look);
    field.addEventListener("keydown", (event) => { if (event.key === "Escape" && field.value) { event.preventDefault(); field.value = ""; look(); } });
  }

  const mine = Boolean(me) && me.name === course.author;
  // No such lesson in this course: the course's outline is still there to choose from.
  // Its author may have come from the editor to a lesson that has no text yet, which readers don't get.
  if (index < 0) {
    const empty = mine && store.lessonsOf(store.working(course.id)).some((lesson) => String(lesson.id) === asked);
    document.title = `${empty ? "This lesson is empty" : "This lesson is not here"} · ${course.title} · Patria Learn`;
    main.innerHTML = `<div class="lesson-layout"><nav class="outline" id="outline" aria-label="Lessons of this course">${outline()}</nav>
      <article class="lesson" id="lesson" tabindex="-1">${crumbs()}<div class="empty">${empty
        ? `<h1 class="title">This lesson is empty</h1><p>Readers get a lesson once it has text.</p>
           <p class="ways"><a class="button primary" href="write-lesson.html?c=${course.id}&l=${encodeURIComponent(asked)}">Write this lesson</a><a class="button" href="${home}">Go to the course page</a><a class="button" href="catalog.html">Browse the catalog</a></p>`
        : `<h1 class="title">This lesson is not here</h1><p>It may have been taken out of <bdi>${esc(course.title)}</bdi>, or the address is not right.</p>
           <p class="ways"><a class="button primary" href="${home}">Go to the course page</a><a class="button" href="${to(all[0])}">Start with lesson 1</a><a class="button" href="catalog.html">Browse the catalog</a></p>`}</div></article></div>`;
    wire($("#outline"));
    return;
  }

  const current = all[index];
  const previous = all[index - 1];
  const next = all[index + 1];
  const where = `Lesson ${index + 1} of ${all.length}`;
  document.title = `${current.title} · ${course.title} · Patria Learn`;

  // A course that is not published is given to its author only, so "you" is always true here.
  const states = {
    draft: "Only you can see this: it is a draft.",
    unpublished: "Unpublished. Readers can't see this course.",
    "taken-off": "Taken off by an admin. Readers can't see this course.",
  };
  const banner = states[course.state] ? `<p class="banner${course.state === "taken-off" ? " bad" : ""}" id="state">${states[course.state]}</p>` : "";
  // A line of pieces up to 20 lessons, one bar above that.
  const progress = all.length === 1
    ? ""
    : all.length <= 20
    ? `<div class="progress" aria-hidden="true">${all.map((_, at) => `<i class="${at < index ? "done" : at === index ? "now" : ""}"></i>`).join("")}</div>`
    : `<div class="progress many" aria-hidden="true">${index ? `<i class="done" style="flex: ${index}"></i>` : ""}<i class="now" style="flex: 1"></i>${all.length - index - 1 ? `<i style="flex: ${all.length - index - 1}"></i>` : ""}</div>`;

  const back = previous ? `<a class="button${next ? "" : " quiet"}" id="previous" rel="prev" href="${to(previous)}">${left}<span>Previous<span class="sr">: <bdi>${esc(previous.title)}</bdi></span></span></a>` : "";
  // After the last lesson: more to read, the same topic first.
  const sameTopic = others.filter((each) => each.topic === course.topic);
  const note = '<p class="note">The last lesson does not load other courses yet: a server change (one more query, nothing new to store).</p>';
  const after = next
    ? `<nav class="lesson-nav" aria-label="Previous and next lesson">${back}<a class="button primary next" id="next" rel="next" href="${to(next)}"><span><small>Next</small><bdi>${esc(next.title)}</bdi></span>${right}</a></nav>`
    : `<section class="ending" id="ending" aria-labelledby="finished-title"><div class="finished"><h2 class="h2" id="finished-title">You finished <bdi>${esc(course.title)}</bdi></h2>
        <p class="ways"><a class="button primary" id="to-catalog" href="catalog.html">Browse the catalog</a><a class="button" id="to-course" href="${home}">The course page</a>${back}</p></div>
        ${sameTopic.length ? more(course.topic === "Other" ? "More courses" : `More ${esc(course.topic)} courses`, sameTopic.slice(0, 3), note) : more("Newest courses", others.slice(0, 3), note)}</section>`;

  main.innerHTML = `<div class="lesson-layout">
      <nav class="outline" id="outline" aria-label="Lessons of this course">${outline()}</nav>
      <article class="lesson" id="lesson" tabindex="-1">
        ${crumbs(mine ? `<a class="change" id="change" href="write-lesson.html?c=${course.id}&l=${encodeURIComponent(current.id)}">Change this lesson</a>` : "")}
        ${banner}
        <h1 class="title" id="title" dir="auto">${esc(current.title)}</h1>
        <p class="where" id="where">${where}, <bdi>${esc(current.chapter)}</bdi></p>
        <button type="button" class="open-outline" id="open-outline" aria-haspopup="dialog">${icon("M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01")}<span class="words">${where}<span>, <bdi>${esc(current.chapter)}</bdi></span></span>${icon("m6 9 6 6 6-6")}</button>
        ${progress}
        <div class="lesson-body" id="body"></div>
        ${after}
      </article>
      <aside class="beside" id="beside" aria-label="On this page, and the next lesson"></aside>
    </div>
    <dialog class="sheet" id="sheet" aria-labelledby="sheet-title"><div class="sheet-head"><h2 id="sheet-title">Lessons</h2><button type="button" class="button small" id="close-sheet">Close</button></div><nav class="outline" aria-label="Lessons of this course">${outline()}</nav></dialog>
    <p class="sr" role="status" id="said"></p>`;

  // ---------------------------------------------------------------- The text
  /** The lesson's text, without anything that runs or that would be fetched from another site. */
  function clean(html) {
    const box = document.createElement("template");
    box.innerHTML = html;
    const text = box.content;
    for (const each of $$("script, style, link, meta, object, embed, form, input, button, textarea, select", text)) each.remove();
    for (const frame of $$("iframe, video, audio", text)) {
      const video = document.createElement("div");
      video.className = "video";
      video.textContent = frame.getAttribute("title") ?? "";
      frame.replaceWith(video);
    }
    for (const each of $$("*", text)) {
      for (const { name, value } of [...each.attributes]) if (/^on|^style$|^srcset$/i.test(name) || (/^(href|src)$/i.test(name) && /^\s*(javascript|vbscript):/i.test(value))) each.removeAttribute(name);
    }
    for (const picture of $$("img", text)) {
      let own = false;
      try { own = /^(data|blob):/.test(picture.getAttribute("src") ?? "") || new URL(picture.getAttribute("src") ?? "", location.href).origin === location.origin; } catch {}
      picture.setAttribute("decoding", "async");
      if (own) continue;
      const gone = document.createElement("span");
      gone.className = "no-picture";
      gone.textContent = picture.alt ? `Picture: ${picture.alt}` : "A picture from another site is not shown here.";
      picture.replaceWith(gone);
    }
    // Lists, callouts and captions take their direction from their own words, like every paragraph does.
    for (const each of $$("ul, ol, aside, figcaption, blockquote", text)) if (!each.hasAttribute("dir")) each.dir = "auto";
    for (const video of $$(".video", text)) {
      const title = video.textContent.trim() || video.getAttribute("title") || video.dataset.title || "Video";
      video.removeAttribute("title");
      video.setAttribute("role", "group");
      video.setAttribute("aria-label", "Video");
      // The editor gives a video its address: the box leads there. Nothing is loaded from it.
      const href = /^https:\/\//.test(video.dataset.href ?? "") ? video.dataset.href : "";
      video.innerHTML = href ? `<a href="${esc(href)}" rel="noopener" dir="auto">${esc(title)}</a>` : `<span dir="auto">${esc(title)}</span>`;
    }
    for (const link of $$("a[href]", text)) if (/^https?:/i.test(link.getAttribute("href"))) link.rel = "noopener";
    for (const block of $$("pre", text)) {
      const code = document.createElement("div");
      code.className = "code";
      block.replaceWith(code);
      code.innerHTML = '<button type="button" class="copy">Copy</button>';
      code.prepend(block);
    }
    return text;
  }
  const body = $("#body");
  body.append(clean(store.textOf(current)));
  // A lesson written right to left runs that way as a whole. Code does not count: it is always Latin.
  const prose = body.cloneNode(true);
  for (const code of prose.querySelectorAll("pre, code")) code.remove();
  const strong = (range) => (prose.textContent.match(range) ?? []).length;
  if (strong(/[\u0590-\u08FF\uFB1D-\uFEFC]/g) > strong(/[A-Za-z\u00C0-\u024F\u3040-\u30FF\u4E00-\u9FFF]/g) * 0.5) body.dir = "rtl";
  const parts = $$("h2", body);
  parts.forEach((heading, at) => { heading.id = `part-${at + 1}`; });
  // A code block that is wider than its box can be scrolled with the keyboard.
  const reach = () => {
    for (const block of $$("pre", body)) {
      if (block.scrollWidth > block.clientWidth) { block.tabIndex = 0; block.setAttribute("role", "group"); block.setAttribute("aria-label", "Code, scrolls sideways"); }
      else { block.removeAttribute("tabindex"); block.removeAttribute("role"); block.removeAttribute("aria-label"); }
    }
  };
  reach();
  document.fonts.ready.then(reach);
  addEventListener("resize", reach);

  /** Copies the code, with the old way where the browser doesn't let a page use the clipboard (a plain http address). */
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position: fixed; top: 0; left: 0; opacity: 0;";
    document.body.append(area);
    area.select();
    let done = false;
    try { done = document.execCommand("copy"); } catch {}
    area.remove();
    return done;
  }
  body.addEventListener("click", async (event) => {
    const button = event.target.closest(".copy");
    if (!button) return;
    const block = $("pre", button.parentElement);
    const done = await copy(($("code", block) ?? block).textContent);
    if (!done) {
      // The code is selected instead, so the keyboard can copy it.
      const range = document.createRange();
      range.selectNodeContents(block);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }
    button.textContent = done ? "Copied" : "Press Ctrl+C";
    button.classList.toggle("done", done);
    $("#said").textContent = done ? "Copied" : "The code is selected. Press Ctrl+C to copy it.";
    clearTimeout(button.back);
    button.back = setTimeout(() => { button.textContent = "Copy"; button.classList.remove("done"); $("#said").textContent = ""; }, 1800);
  });

  // ---------------------------------------------------------------- Beside the text
  const beside = [];
  if (parts.length >= 2) beside.push(`<section><h2 id="parts-title">On this page</h2><ul id="parts">${parts.map((heading) => `<li><a href="#${heading.id}"><bdi>${esc(heading.textContent)}</bdi></a></li>`).join("")}</ul></section>`);
  if (next) beside.push(`<section><h2>Next lesson</h2><a class="next-up" href="${to(next)}"><bdi>${esc(next.title)}</bdi></a></section>`);
  $("#beside").innerHTML = beside.join("");
  $("#beside").hidden = !beside.length;
  if (parts.length >= 2) {
    // The part being read is marked.
    const links = $$("#parts a");
    let asked = false;
    const mark = () => {
      asked = false;
      let now = -1;
      parts.forEach((heading, at) => { if (heading.getBoundingClientRect().top < 160) now = at; });
      links.forEach((link, at) => (at === now ? link.setAttribute("aria-current", "location") : link.removeAttribute("aria-current")));
    };
    addEventListener("scroll", () => { if (!asked) { asked = true; requestAnimationFrame(mark); } }, { passive: true });
    mark();
  }

  // ---------------------------------------------------------------- The outline
  const side = $("#outline");
  const sideList = $(".outline-list", side);
  const sheet = $("#sheet");
  wire(side);
  wire(sheet);
  // From lesson to lesson the outline stays where it was, as long as the lesson being read is in sight.
  try {
    const kept = JSON.parse(sessionStorage.getItem("proto-outline") ?? "null");
    if (kept?.course === course.id) sideList.scrollTop = kept.top;
  } catch {}
  show(sideList);
  document.fonts.ready.then(() => show(sideList));
  // The outline is never longer than what is left of the window under it, so its last lesson can always be reached.
  let fitting = false;
  const fit = () => { fitting = false; side.style.maxHeight = `${innerHeight - Math.max(side.getBoundingClientRect().top, 24) - 24}px`; };
  fit();
  show(sideList);
  addEventListener("scroll", () => { if (!fitting) { fitting = true; requestAnimationFrame(fit); } }, { passive: true });
  addEventListener("resize", fit);
  addEventListener("pagehide", () => { try { sessionStorage.setItem("proto-outline", JSON.stringify({ course: course.id, top: sideList.scrollTop })); } catch {} });
  $("#open-outline").addEventListener("click", () => {
    sheet.showModal();
    show($(".outline-list", sheet), true);
  });
  $("#close-sheet").addEventListener("click", () => sheet.close());
  sheet.addEventListener("click", (event) => { if (event.target === sheet) sheet.close(); });

  // ---------------------------------------------------------------- Arriving and leaving
  /** Remembers this lesson, and says which way the page turns: forward when the reader comes from an earlier lesson. */
  function arrive() {
    let turn = "";
    try {
      const from = new URL(window.navigation?.activation?.from?.url ?? document.referrer);
      if (from.origin === location.origin && from.pathname === location.pathname && from.searchParams.get("c") === String(course.id)) {
        const was = all.findIndex((lesson) => String(lesson.id) === from.searchParams.get("l"));
        if (was >= 0 && was !== index) turn = was < index ? "next" : "previous";
      }
    } catch {}
    if (turn) document.documentElement.dataset.turn = turn;
    else delete document.documentElement.dataset.turn;
    try { localStorage.setItem("proto-last", JSON.stringify({ course: course.id, lesson: current.id, at: index, of: all.length, title: current.title })); } catch {}
  }
  arrive();
  addEventListener("pageshow", (event) => { if (event.persisted) arrive(); });

  // Left and right arrows turn the page, unless the cursor is in a field or in a code block that scrolls.
  addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const at = document.activeElement;
    if (at && (/^(INPUT|TEXTAREA|SELECT|PRE)$/.test(at.tagName) || at.isContentEditable)) return;
    if (sheet.open || $("dialog[open]")) return;
    const lesson = event.key === "ArrowLeft" ? previous : next;
    if (lesson) location.href = to(lesson);
  });

  watchMore();
})();
