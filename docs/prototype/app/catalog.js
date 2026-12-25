/* The catalog: the front table, the topic row, shelves by topic, search, and a member's courses.
   Draws the published courses the store gives. What is asked for is in the address, so Back and Forward work. */
(() => {
  const SITE = window.SITE;
  const { esc, initials, calm } = window.proto;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const store = window.store;
  const topics = store.visibleTopics();
  if (!topics.includes("Other")) topics.push("Other");
  const levels = SITE.levels;
  const orders = ["newest", "title", "short"];
  // Published courses, newest first. A course whose topic is hidden or gone stands under Other.
  const courses = store.published().map((course, newest) => {
    const topic = topics.includes(course.topic) ? course.topic : "Other";
    const all = store.lessonsOf(course);
    return { ...course, topic, newest, lessons: all.length, first: all[0]?.id, titles: all.map((lesson) => lesson.title), words: [course.title, course.description, topic, course.level, course.author].join(" ").toLowerCase() };
  });
  const newest = courses;
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

  /** What the address asks for. Anything it doesn't know counts as not asked. */
  function asked() {
    const query = new URLSearchParams(location.search);
    return {
      topic: topics.find((each) => each === query.get("topic")),
      level: levels.find((each) => each.toLowerCase() === query.get("level")),
      sort: orders.find((each) => each === query.get("sort")) ?? "newest",
      author: courses.find((each) => each.author === query.get("author"))?.author,
      q: (query.get("q") ?? "").trim(),
    };
  }
  function address(change) {
    const next = { ...asked(), ...change };
    const query = new URLSearchParams();
    if (next.topic) query.set("topic", next.topic);
    if (next.level) query.set("level", next.level.toLowerCase());
    if (next.sort && next.sort !== "newest") query.set("sort", next.sort);
    if (next.author) query.set("author", next.author);
    if (next.q) query.set("q", next.q);
    const text = query.toString();
    return text ? `catalog.html?${text}` : "catalog.html";
  }
  const wordsOf = (q) => q.toLowerCase().split(/\s+/).filter(Boolean);
  /** A search looks in the course and in the titles of its lessons. */
  const fits = (course, now, skip) =>
    (skip === "topic" || !now.topic || course.topic === now.topic) &&
    (!now.level || course.level === now.level) &&
    (!now.author || course.author === now.author) &&
    wordsOf(now.q).every((word) => course.words.includes(word) || course.titles.some((title) => title.toLowerCase().includes(word)));
  const sorted = (list, sort) =>
    [...list].sort((a, b) => (sort === "title" ? a.title.localeCompare(b.title, "en", { sensitivity: "base" }) : sort === "short" ? a.lessons - b.lessons || a.newest - b.newest : a.newest - b.newest));

  let view = "cards";
  try { if (localStorage.getItem("proto-view") === "list") view = "list"; } catch {}
  const phone = matchMedia("(max-width: 40rem)");
  const shown = () => (phone.matches ? "list" : view);
  /** How many covers fit in one row. */
  const columns = () => Math.max(2, Math.floor(($("#shelves").clientWidth + 24) / (17.5 * 16 + 24)));

  const mark = (text, words) => {
    let html = esc(text);
    for (const word of words) {
      const at = text.toLowerCase().indexOf(word);
      if (at >= 0) { html = `${esc(text.slice(0, at))}<mark>${esc(text.slice(at, at + word.length))}</mark>${esc(text.slice(at + word.length))}`; break; }
    }
    return html;
  };
  /** A member's name is a link to everything they wrote. */
  const member = (name, avatar = true) =>
    `<a class="member" data-go data-clear href="${esc(address({ author: name, topic: undefined, level: undefined, q: "" }))}">${avatar ? `<span class="avatar" aria-hidden="true">${esc(initials(name))}</span>` : ""}<bdi class="name">${esc(name)}</bdi></a>`;
  /** When a search found a course by one of its lessons, the card says which. */
  function hit(course, words) {
    const at = words.length ? course.titles.findIndex((title) => words.some((word) => title.toLowerCase().includes(word))) : -1;
    return at < 0 ? "" : `<p class="hit">Lesson ${at + 1}: <bdi>${mark(course.titles[at], words)}</bdi></p>`;
  }
  const card = (course, now, grouped, moves = true) =>
    `<article class="course"${moves ? ` style="view-transition-name: c-${course.id}"` : ""}>${window.covers.html(course)}<h3><a href="course.html?c=${course.id}" dir="auto">${esc(course.title)}</a></h3>${hit(course, wordsOf(now.q))}${course.description ? `<p class="about" dir="auto">${esc(course.description)}</p>` : ""}<p class="meta">${member(course.author)}<span class="tags">${grouped ? esc(course.level) : `${esc(course.topic)}, ${esc(course.level)}`}</span></p></article>`;
  const row = (course, moves = true, words = []) =>
    `<article class="row"${moves ? ` style="view-transition-name: c-${course.id}"` : ""}>${window.covers.thumb(course)}<div><h3><a href="course.html?c=${course.id}" dir="auto">${esc(course.title)}</a></h3>${hit(course, words)}<p class="about2" dir="auto">${esc(course.description)}</p><p class="small">${esc(course.level)}, ${plural(course.lessons, "lesson")}, ${member(course.author, false)}</p></div><p class="about" dir="auto">${esc(course.description)}</p><span class="cell">${esc(course.topic)}, ${esc(course.level)}</span><span class="cell">${plural(course.lessons, "lesson")}</span><span class="who">${member(course.author)}</span></article>`;
  const listOf = (list, now, grouped, span) => (shown() === "list" ? `<div class="rows">${list.map((course) => row(course, true, wordsOf(now.q))).join("")}</div>` : `<div class="grid" style="--cols: ${span}">${list.map((course) => card(course, now, grouped)).join("")}</div>`);

  /** The front table: the newest course, what is inside it, and where the reader left off. */
  function front() {
    // The front table takes the newest course that has something to show: a description and at least three lessons.
    const course = newest.find((each) => each.description && each.lessons >= 3) ?? newest[0];
    const all = course.chapters.flatMap((chapter) => chapter.lessons);
    let n = 0;
    const inside = course.chapters
      .map((chapter) => {
        const lessons = chapter.lessons.filter(() => n < 6).map((lesson) => `<li><span>${++n}</span><bdi>${esc(lesson.title)}</bdi></li>`);
        return lessons.length ? `<div>${course.chapters.length > 1 ? `<p class="chapter"><bdi>${esc(chapter.title)}</bdi></p>` : ""}<ol>${lessons.join("")}</ol></div>` : "";
      })
      .join("");
    let last;
    try { last = JSON.parse(localStorage.getItem("proto-last") ?? "null"); } catch {}
    const going = last && courses.find((each) => each.id === last.course);
    // The reader is in the middle of this very course: the button goes on, and says so once.
    const same = going && going.id === course.id;
    const block = going && !same
      ? `<div class="block"><b>You were reading <bdi>${esc(going.title)}</bdi></b><a href="lesson.html?c=${going.id}&l=${encodeURIComponent(last.lesson)}">Go on with lesson ${last.at + 1} of ${last.of}: <bdi>${esc(last.title)}</bdi></a><span class="steps" aria-hidden="true">${Array.from({ length: Math.min(last.of, 20) }, (_, at) => `<i class="${at <= last.at ? "done" : ""}"></i>`).join("")}</span></div>`
      : "";
    $("#also").innerHTML = `<h2 id="also-title">Also new</h2><div class="rows">${newest.filter((each) => each !== course).slice(0, 3).map((each) => row(each, false)).join("")}</div>`;
    $("#front").innerHTML = `<div class="words"><p class="label">Newest course</p><h2><a href="course.html?c=${course.id}" dir="auto">${esc(course.title)}</a></h2><p class="about" dir="auto">${esc(course.description)}</p><p class="go"><a class="start" href="lesson.html?c=${course.id}&l=${same ? encodeURIComponent(last.lesson) : course.first}">${same ? `Go on with lesson ${last.at + 1} of ${last.of}` : "Start reading"}</a><span class="by"><span class="avatar" aria-hidden="true">${esc(initials(course.author))}</span><span>By ${member(course.author, false)}. ${esc(course.topic)}, ${esc(course.level)}<span class="count">, ${plural(all.length, "lesson")}</span>.</span></span></p></div><div class="shapes"><div class="inside"><h3>${plural(all.length, "lesson")}${course.chapters.length > 1 ? ` in ${plural(course.chapters.length, "chapter")}` : ""}</h3><div class="chapters${course.chapters.length > 1 ? "" : " one"}">${inside}</div>${all.length > n ? `<p class="more">and ${all.length - n} more</p>` : ""}</div>${block}</div>`;
  }

  function draw() {
    const now = asked();
    const found = sorted(courses.filter((course) => fits(course, now)), now.sort);
    const plain = !now.topic && !now.level && !now.author && !now.q && now.sort === "newest";
    const grouped = !now.topic && !now.author && !now.q && now.sort === "newest";

    const box = $("#search input");
    if (document.activeElement !== box) box.value = now.q;
    $("#tabs").innerHTML = [undefined, ...topics]
      .map((topic) => {
        const n = courses.filter((course) => fits(course, now, "topic") && (!topic || course.topic === topic)).length;
        return `<a data-go href="${esc(address({ topic }))}" aria-current="${now.topic === topic}">${topic ? esc(topic) : "All topics"}<small>${n}</small></a>`;
      })
      .join("");
    // On a phone the row of topics scrolls: the chosen one is always in sight.
    const chosen = $('#tabs [aria-current="true"]');
    if (chosen && $("#tabs").scrollWidth > $("#tabs").clientWidth) $("#tabs").scrollLeft += chosen.getBoundingClientRect().left - $("#tabs").getBoundingClientRect().left - 16;
    $("#pick-level").innerHTML = `<option value="">All levels</option>${levels.map((level) => `<option value="${level.toLowerCase()}"${now.level === level ? " selected" : ""}>${level}</option>`).join("")}`;
    $("#pick-order").value = now.sort;
    for (const button of $$(".views button")) button.setAttribute("aria-pressed", String(button.dataset.view === view));

    $("#top").hidden = !plain;
    if (plain) front();

    const said = $("#found");
    said.hidden = grouped || !found.length;
    if (!grouped) {
      const count = `${plural(found.length, `${now.level ? `${esc(now.level)} ` : ""}course`)}${now.topic ? ` in ${esc(now.topic)}` : ""}`;
      const asking = now.q ? ` for “${esc(now.q)}”` : "";
      // A member's courses open under their name, with the topics they write in.
      const writesIn = now.topic ? "" : ` in ${esc(new Intl.ListFormat("en").format([...new Set(found.map((course) => course.topic))]))}`;
      said.innerHTML = `${now.author ? `<span class="avatar" aria-hidden="true">${esc(initials(now.author))}</span><div><h2><bdi>${esc(now.author)}</bdi></h2><p>${count}${writesIn}${asking}</p></div>` : `<h2>${count}${asking}</h2>`}${now.q || now.author || now.level ? `<a data-go data-clear href="${now.topic ? esc(address({ q: "", author: undefined, level: undefined })) : "catalog.html"}">Show ${now.topic ? `all ${esc(now.topic)} courses` : "all courses"}</a>` : ""}`;
    }
    const wide = columns();
    const cap = shown() === "list" ? Infinity : wide;
    // Short shelves share a row: each row starts with the next topic and takes the biggest later one that still fits.
    const width = (topic) => (shown() === "list" ? wide : Math.min(wide, Math.max(1, found.filter((course) => course.topic === topic).length)));
    const waiting = topics.filter((topic) => (courses.some((course) => course.topic === topic) ? found.some((course) => course.topic === topic) : !now.level));
    const packed = [];
    while (waiting.length) {
      let room = wide;
      for (let at = 0; at < waiting.length && room > 0; ) {
        const fitsHere = packed.length && room < wide ? waiting.reduce((best, topic, i) => (width(topic) <= room && (best < 0 || width(topic) > width(waiting[best])) ? i : best), -1) : 0;
        if (fitsHere < 0) break;
        room -= width(waiting[fitsHere]);
        packed.push(waiting.splice(fitsHere, 1)[0]);
        at = 0;
      }
    }
    $("#shelves").innerHTML = `<div class="pack" style="--cols: ${wide}">${grouped
      ? packed
          .map((topic) => {
            const total = courses.filter((course) => course.topic === topic).length;
            const here = found.filter((course) => course.topic === topic);
            if (!total) return now.level ? "" : `<section class="shelf" style="--span: ${shown() === "list" ? wide : 1}"><header><h2>${esc(topic)}</h2></header><p class="invite">Nobody has written a ${esc(topic)} course yet.<a class="button" href="write.html">Write the first one</a></p></section>`;
            if (!here.length) return "";
            const span = shown() === "list" ? wide : Math.min(here.length, wide);
            return `<section class="shelf" style="--span: ${span}"><header><h2>${esc(topic)}</h2><span>${plural(here.length, "course")}</span>${here.length > cap ? `<a data-go href="${esc(address({ topic }))}">All ${here.length}</a>` : ""}</header>${listOf(here.slice(0, cap), now, true, span)}</section>`;
          })
          .join("")
      : found.length ? `<section class="shelf" style="--span: ${wide}">${listOf(found, now, Boolean(now.topic), wide)}</section>` : ""}</div>`;
    const nothing = $("#nothing");
    nothing.hidden = found.length > 0;
    // A topic nobody has written in keeps its invitation; any other empty result says what was asked and how to undo it.
    const unwritten = now.topic && !now.q && !now.level && !now.author && !courses.some((course) => course.topic === now.topic);
    nothing.innerHTML = found.length ? "" : unwritten
      ? `<p>Nobody has written a ${esc(now.topic)} course yet.</p><p class="ways"><a class="button" href="write.html">Write the first one</a><a class="button" data-go href="catalog.html">Show all courses</a></p>`
      : `<p>${now.q ? `No course or lesson matches “${esc(now.q)}”${now.topic || now.level || now.author ? " here" : ""}.` : `No ${now.level ? `${esc(now.level)} ` : ""}course${now.topic ? ` in ${esc(now.topic)}` : ""}${now.author ? ` by ${esc(now.author)}` : ""} yet.`}</p><p class="ways"><a class="button" data-go data-clear href="${now.q ? esc(address({ q: "" })) : "catalog.html"}">${now.q ? "Clear search" : "Show all courses"}</a></p>`;
    // A search inside one topic that finds nothing says how many it finds everywhere.
    const everywhere = !found.length && now.q && (now.topic || now.level || now.author) ? courses.filter((course) => fits(course, { q: now.q })).length : 0;
    if (everywhere) (nothing.querySelector(".ways") ?? nothing).insertAdjacentHTML("afterbegin", `<a class="button primary" data-go href="${esc(address({ topic: undefined, level: undefined, author: undefined }))}">Search all topics: ${everywhere} ${everywhere === 1 ? "course" : "courses"}</a>`);

    document.title = `${now.q ? `Search: ${now.q}` : [now.level, now.topic].filter(Boolean).join(" ") || "Catalog"} · Patria Learn`;
  }

  /** Changes the page so that what stays moves to its new place, where the browser can and the reader allows it. */
  const change = (work) => (!calm() && document.startViewTransition ? document.startViewTransition(work) : work());
  function go(to, replace = false) {
    history[replace ? "replaceState" : "pushState"](null, "", to);
    change(draw);
  }
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-go]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
    event.preventDefault();
    if (link.hasAttribute("data-clear")) $("#search input").value = "";
    go(link.getAttribute("href"));
    if (link.closest(".member, .shelf header")) scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" });
  });
  $("#pick-level").addEventListener("change", (event) => go(address({ level: levels.find((each) => each.toLowerCase() === event.target.value) })));
  $("#pick-order").addEventListener("change", (event) => go(address({ sort: event.target.value })));
  for (const button of $$(".views button"))
    button.addEventListener("click", () => {
      view = button.dataset.view;
      try { localStorage.setItem("proto-view", view); } catch {}
      change(draw);
    });
  let waiting;
  const box = $("#search input");
  // The first letter of a search is one step for Back; the rest change that step.
  box.addEventListener("input", () => {
    clearTimeout(waiting);
    waiting = setTimeout(() => go(address({ q: box.value.trim() }), Boolean(asked().q)), 150);
  });
  $("#search").addEventListener("submit", (event) => event.preventDefault());
  addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.activeElement === box && box.value) { box.value = ""; go(address({ q: "" })); }
  });
  addEventListener("popstate", () => { box.value = asked().q; change(draw); });
  let cols = 0;
  new ResizeObserver(() => { const n = columns(); if (n !== cols) { cols = n; draw(); } }).observe($("#shelves"));
  phone.addEventListener("change", draw);
  draw();
})();
