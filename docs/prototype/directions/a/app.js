/* Direction A. Draws the catalog and the lesson from data/site-data.js. Plain script, nothing from the internet. */
(() => {
  const SITE = window.SITE;
  const { esc, initials, calm } = window.proto;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const modeButton = $("#mode");
  const nameMode = () => modeButton.setAttribute("aria-label", window.proto.mode === "dark" ? "Switch to light" : "Switch to dark");
  modeButton.addEventListener("click", () => {
    window.proto.toggleMode();
    nameMode();
  });
  nameMode();

  /** Changes the page so that what stays moves to its new place, where the browser can and the reader allows it. */
  const change = (draw) => (!calm() && document.startViewTransition ? document.startViewTransition(draw) : draw());
  const arrow = (d) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const left = arrow("M19 12H5m6-6-6 6 6 6");
  const right = arrow("M5 12h14m-6-6 6 6-6 6");

  if (document.body.dataset.page === "catalog") catalog();
  else lesson();

  // ------------------------------------------------------------------ Catalog
  function catalog() {
    const orders = { newest: "Newest", title: "A to Z", short: "Shortest" };
    const here = location.pathname.split("/").pop() || "catalog.html";

    /** What the address asks for. Anything it doesn't know counts as not asked. */
    function asked() {
      const query = new URLSearchParams(location.search);
      return {
        topic: SITE.topics.find((each) => each === query.get("topic")),
        level: SITE.levels.find((each) => each.toLowerCase() === query.get("level")),
        sort: query.get("sort") in orders ? query.get("sort") : "newest",
        q: (query.get("q") ?? "").trim(),
      };
    }
    function address({ topic, level, sort, q }) {
      const query = new URLSearchParams();
      if (topic) query.set("topic", topic);
      if (level) query.set("level", level.toLowerCase());
      if (sort && sort !== "newest") query.set("sort", sort);
      if (q) query.set("q", q);
      const text = query.toString();
      return text ? `${here}?${text}` : here;
    }
    /** Every word has to be in the title, the description, the topic, the level or the author's name. */
    function found(course, q) {
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const text = [course.title, course.description, course.topic, course.level, course.author].join(" ").toLowerCase();
      return words.every((word) => text.includes(word));
    }
    const amount = (q, topic, level) => SITE.courses.filter((each) => found(each, q) && (!topic || each.topic === topic) && (!level || each.level === level)).length;

    function cover(course) {
      const letter = [...course.title.trim()][0]?.toLocaleUpperCase() ?? "";
      return `<div class="cover cover-${esc(course.cover)}" aria-hidden="true"><div class="mark"><span class="leaf"><span class="letter">${esc(letter)}</span></span><span class="stem"></span></div></div>`;
    }
    function card(course) {
      const lessons = course.lessons === 1 ? "1 lesson" : course.lessons ? `${course.lessons} lessons` : "No lessons yet";
      const to = course.id === 21 ? "lesson.html?long=1" : "lesson.html";
      return `<article class="card" style="view-transition-name: course-${course.id}">${cover(course)}<div class="card-body">
        <h2><a href="${to}" dir="auto">${esc(course.title)}</a></h2>
        ${course.description ? `<p class="about" dir="auto">${esc(course.description)}</p>` : ""}
        <p class="meta"><span>${esc([course.topic, course.level].filter(Boolean).join(", "))}</span><span>${lessons}</span></p>
        <p class="by"><span class="avatar" aria-hidden="true">${esc(initials(course.author))}</span><bdi>${esc(course.author)}</bdi></p>
      </div></article>`;
    }

    function draw() {
      const now = asked();
      const choice = (label, to, current, key, count) =>
        `<a href="${esc(address(to))}" data-go data-key="${esc(key)}"${current ? ' aria-current="true"' : ""}><span>${esc(label)}</span>${count === undefined ? "" : `<span class="n">${count}</span>`}</a>`;
      const topics = [{ label: "All topics", value: undefined }, ...SITE.topics.map((each) => ({ label: each, value: each }))];
      const levels = [{ label: "All levels", value: undefined }, ...SITE.levels.map((each) => ({ label: each, value: each }))];

      $("#topics").innerHTML = topics.map(({ label, value }) => `<li>${choice(label, { ...now, topic: value }, value === now.topic, `topic:${value ?? ""}`, amount(now.q, value, now.level))}</li>`).join("");
      $("#levels").innerHTML = levels.map(({ label, value }) => `<li>${choice(label, { ...now, level: value }, value === now.level, `level:${value ?? ""}`, amount(now.q, now.topic, value))}</li>`).join("");
      $("#topic-row").innerHTML = topics.map(({ label, value }) => choice(label, { ...now, topic: value }, value === now.topic, `row:${value ?? ""}`)).join("");
      $("#order").innerHTML = Object.entries(orders).map(([value, label]) => choice(label, { ...now, sort: value }, value === now.sort, `order:${value}`)).join("");
      $("#level-select").innerHTML = levels.map(({ label, value }) => `<option value="${esc(value ?? "")}"${value === now.level ? " selected" : ""}>${esc(label)} (${amount(now.q, now.topic, value)})</option>`).join("");
      $("#order-select").innerHTML = Object.entries(orders).map(([value, label]) => `<option value="${value}"${value === now.sort ? " selected" : ""}>${label}${value === "title" ? "" : " first"}</option>`).join("");
      const box = $("#search input");
      if (document.activeElement !== box) box.value = now.q;
      // In the row to swipe, the picked topic is always in sight.
      showPicked();

      const list = SITE.courses.filter((each) => found(each, now.q) && (!now.topic || each.topic === now.topic) && (!now.level || each.level === now.level));
      const by = { newest: (a, b) => a.newest - b.newest, title: (a, b) => a.title.localeCompare(b.title), short: (a, b) => a.lessons - b.lessons || a.newest - b.newest };
      list.sort(by[now.sort]);

      const which = [now.level, now.topic].filter(Boolean).join(" ");
      const clear = !now.q && !which ? "" : `<a class="text-link" href="${esc(address({ sort: now.sort }))}" data-go data-key="clear">${!now.q ? "Clear filters" : which ? "Clear search and filters" : "Clear search"}</a>`;
      for (const each of $$("[data-count]")) each.textContent = list.length === 1 ? "1 course" : `${list.length} courses`;
      for (const each of $$("[data-clear]")) {
        each.innerHTML = list.length ? clear : "";
        each.hidden = !list.length || !clear;
      }
      $("#grid").innerHTML = list.map(card).join("");
      $("#grid").hidden = !list.length;
      const nothing = $("#nothing");
      nothing.hidden = list.length > 0;
      if (!list.length) {
        const words = now.q ? (which ? `No ${which} course matches “${now.q}”.` : `No course matches “${now.q}”.`) : `No ${which} courses yet.`;
        const to = now.q && which ? { q: now.q, sort: now.sort } : { sort: now.sort };
        nothing.innerHTML = `<p>${esc(words)}</p><a class="btn btn-outline" href="${esc(address(to))}" data-go data-key="clear">${now.q && which ? "Search all courses" : now.q ? "Clear search" : "Show all courses"}</a>`;
      }
    }

    function showPicked() {
      const row = $("#topic-row");
      const picked = $("[aria-current]", row);
      if (picked.offsetLeft + picked.offsetWidth > row.scrollLeft + row.clientWidth || picked.offsetLeft < row.scrollLeft) row.scrollLeft = picked.offsetLeft - row.clientWidth / 2 + picked.offsetWidth / 2;
    }
    // The words get wider when the font arrives, so look again then.
    document.fonts.ready.then(showPicked);

    function go(to, { replace = false, key } = {}) {
      history[replace ? "replaceState" : "pushState"](null, "", to);
      const done = change(draw);
      // A keyboard user stays on the choice they made.
      const focus = () => key && $(`[data-key="${CSS.escape(key)}"]:not([hidden])`)?.focus({ preventScroll: true });
      if (done?.updateCallbackDone) done.updateCallbackDone.then(focus);
      else focus();
    }
    document.addEventListener("click", (event) => {
      const link = event.target.closest("a[data-go]");
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
      event.preventDefault();
      go(link.getAttribute("href"), { key: event.detail === 0 ? link.dataset.key : undefined });
    });
    $("#level-select").addEventListener("change", (event) => go(address({ ...asked(), level: SITE.levels.find((each) => each === event.target.value) })));
    $("#order-select").addEventListener("change", (event) => go(address({ ...asked(), sort: event.target.value })));
    let waiting;
    $("#search input").addEventListener("input", (event) => {
      clearTimeout(waiting);
      waiting = setTimeout(() => go(address({ ...asked(), q: event.target.value.trim() }), { replace: Boolean(asked().q) }), 150);
    });
    $("#search").addEventListener("submit", (event) => {
      event.preventDefault();
      clearTimeout(waiting);
      const to = address({ ...asked(), q: $("#search input").value.trim() });
      // Enter after typing is the same search: it must not add a second step for Back.
      if (new URL(to, location.href).href !== location.href) go(to, { replace: Boolean(asked().q) });
    });
    addEventListener("popstate", () => { $("#search input").value = asked().q ?? ""; change(draw); });
    draw();
  }

  // ------------------------------------------------------------------ Lesson
  function lesson() {
    const query = new URLSearchParams(location.search);
    // ?long=1 puts the same text into the course with 100 lessons, to show what the list does with it.
    const long = query.get("long") === "1";
    const course = SITE.courses.find((each) => each.id === (long ? 21 : 39));
    const chapters = SITE.outlines[course.id];
    const all = chapters.flatMap((chapter, at) => chapter.lessons.map((each) => ({ ...each, chapter: chapter.title, chapterAt: at })));
    const number = (each) => each.href.match(/\/(\d+)[^/]*$/)[1];
    let index = long ? Number(query.get("n") ?? 42) - 1 : all.findIndex((each) => number(each) === (query.get("l") ?? "91"));
    if (!(index >= 0 && index < all.length)) index = long ? 41 : 1;
    const current = all[index];
    const text = long ? SITE.lessons["/courses/39-intro-to-git/91-your-first-commit"] : SITE.lessons[current.href];
    const to = (at) => (long ? `lesson.html?long=1&n=${at + 1}` : `lesson.html?l=${number(all[at])}`);
    const title = long ? current.title : text.title;
    document.title = `${title} · ${course.title} · Patria Learn`;
    // The browser remembers the last lesson read, so a catalog can offer to go on. Nothing is sent anywhere.
    if (!long) try { localStorage.setItem("proto-last", JSON.stringify({ course: course.id, at: index, of: all.length, title, l: number(current) })); } catch {}

    let n = 0;
    const list = `<a class="course" href="${to(0)}" dir="auto">${esc(course.title)}</a>${chapters
      .map(
        (chapter, at) =>
          `<p class="chapter"><span>${at + 1}. </span><bdi>${esc(chapter.title)}</bdi></p><ol>${chapter.lessons
            .map(() => {
              const each = all[n];
              return `<li><a href="${to(n)}"${n === index ? ' aria-current="page"' : ""}><span class="n">${++n}</span><bdi>${esc(each.title)}</bdi></a></li>`;
            })
            .join("")}</ol>`,
      )
      .join("")}`;
    for (const box of $$(".lesson-list")) box.innerHTML = list;
    $("#bar-words").textContent = `Lessons, ${index + 1} of ${all.length}`;

    $(".crumbs").innerHTML = `<a href="catalog.html">Catalog</a><span aria-hidden="true">/</span><a href="${to(0)}"><bdi>${esc(course.title)}</bdi></a>`;
    $("#title").textContent = title;
    $("#where").innerHTML = `Lesson ${index + 1} of ${all.length}, <bdi>${esc(current.chapter)}</bdi>`;
    const progress = $("#progress");
    // A line of pieces up to 20 lessons, one bar above that.
    if (all.length <= 20) progress.innerHTML = all.map((_, at) => `<i class="${at < index ? "done" : at === index ? "now" : ""}"></i>`).join("");
    else {
      progress.classList.add("many");
      progress.innerHTML = `<i class="done" style="flex: ${index}"></i><i class="now" style="flex: 1"></i><i style="flex: ${all.length - index - 1}"></i>`;
    }

    const body = $("#body");
    body.innerHTML = text.html;
    const parts = $$("h2", body);
    parts.forEach((heading, at) => (heading.id = `part-${at + 1}`));
    for (const block of $$("pre", body)) {
      block.tabIndex = 0;
      block.setAttribute("role", "group");
      block.setAttribute("aria-label", "Code");
    }

    const previous = index > 0 ? all[index - 1] : undefined;
    const next = index < all.length - 1 ? all[index + 1] : undefined;
    $("#after").innerHTML = next
      ? `<nav class="lesson-nav" aria-label="Lessons before and after">${previous ? `<a class="btn btn-outline" href="${to(index - 1)}">${left}<span>Previous: <bdi>${esc(previous.title)}</bdi></span></a>` : ""}<a class="btn btn-primary next" href="${to(index + 1)}"><span>Next: <bdi>${esc(next.title)}</bdi></span>${right}</a></nav>`
      : `<p class="ending">This was the last lesson of <bdi>${esc(course.title)}</bdi>.</p><nav class="lesson-nav" aria-label="After this course">${previous ? `<a class="btn btn-outline" href="${to(index - 1)}">${left}<span>Previous: <bdi>${esc(previous.title)}</bdi></span></a>` : ""}<a class="btn btn-primary" href="catalog.html">Browse the catalog</a><a class="btn btn-outline" href="${to(0)}">Back to the course</a></nav>`;

    const beside = [];
    if (parts.length >= 2) beside.push(`<section><h2>On this page</h2><ul>${parts.map((heading) => `<li><a href="#${heading.id}"><bdi>${esc(heading.textContent)}</bdi></a></li>`).join("")}</ul></section>`);
    if (next) beside.push(`<section><h2>Next lesson</h2><a class="next-up" href="${to(index + 1)}"><bdi>${esc(next.title)}</bdi></a></section>`);
    $("#beside").innerHTML = beside.join("");

    // A long list opens at the lesson that is being read.
    const showCurrent = (box) => {
      const link = $('[aria-current="page"]', box);
      if (link && box.scrollHeight > box.clientHeight) box.scrollTop = link.offsetTop - box.offsetTop - box.clientHeight / 2 + link.offsetHeight / 2;
    };
    for (const box of $$(".lesson-list")) showCurrent(box);
    document.fonts.ready.then(() => $$(".lesson-list").forEach(showCurrent));
    $(".lesson-bar").addEventListener("toggle", (event) => event.target.open && showCurrent($(".lesson-list", event.target)));
  }
})();
