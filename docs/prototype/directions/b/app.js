/* Direction B, "The members' list". One script for both pages: the catalog (a list you can filter and order,
   with its state in the address) and the lesson (a list of lessons beside the text, notes in the margin). */
(() => {
  const { esc, initials, calm } = window.proto;
  const SITE = window.SITE;
  const $ = (id) => document.getElementById(id);
  const plural = (n, word) => (n === 0 ? `No ${word}s yet` : `${n} ${word}${n === 1 ? "" : "s"}`);
  /** A face for a member: their letters on one of three quiet fills, always the same for the same name. */
  const avatar = (name) => {
    const fill = ([...String(name)].reduce((sum, letter) => sum + letter.codePointAt(0), 0) % 3) + 1;
    return `<span class="avatar av${fill}" aria-hidden="true">${esc(initials(String(name).replace(/[^\p{L}\p{N}\s]/gu, "")))}</span>`;
  };
  /** Changes the page with a short move from the old places to the new ones, unless the reader asked for calm. */
  const move = (change) => (document.startViewTransition && !calm() ? document.startViewTransition(change) : change());

  // ---------- The top, on every page ----------
  const top = document.querySelector(".top");
  const mode = $("mode");
  const nameMode = () => mode.setAttribute("aria-label", window.proto.mode === "dark" ? "Switch to light" : "Switch to dark");
  mode.addEventListener("click", () => { window.proto.toggleMode(); nameMode(); });
  nameMode();
  const onScroll = () => top.toggleAttribute("data-scrolled", scrollY > 4);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // ---------- Catalog ----------
  if (document.body.dataset.page === "catalog") {
    const orders = [["newest", "Newest"], ["title", "A to Z"], ["short", "Shortest"]];
    const levelKey = (level) => level.toLowerCase();
    const read = () => {
      const p = new URLSearchParams(location.search);
      const topic = SITE.topics.find((each) => each === p.get("topic")) ?? "";
      const level = SITE.levels.find((each) => levelKey(each) === p.get("level")) ?? "";
      const sort = orders.some(([key]) => key === p.get("sort")) ? p.get("sort") : "newest";
      return { topic, level, sort, q: (p.get("q") ?? "").trim() };
    };
    /** The address for the list as it is now, with some of it changed. */
    const address = (change) => {
      const next = { ...read(), ...change };
      const p = new URLSearchParams();
      if (next.topic) p.set("topic", next.topic);
      if (next.level) p.set("level", levelKey(next.level));
      if (next.sort !== "newest") p.set("sort", next.sort);
      if (next.q) p.set("q", next.q);
      const query = p.toString();
      return query ? `?${query}` : "catalog.html";
    };
    const matches = (course, { topic, level, q }) =>
      (!topic || course.topic === topic) && (!level || course.level === level) &&
      (!q || q.toLowerCase().split(/\s+/).filter(Boolean).every((word) => `${course.title} ${course.description} ${course.topic} ${course.level} ${course.author}`.toLowerCase().includes(word)));
    const sorted = (courses, sort) => [...courses].sort((a, b) =>
      sort === "title" ? a.title.localeCompare(b.title, "en", { sensitivity: "base" }) : sort === "short" ? a.lessons - b.lessons || a.newest - b.newest : a.newest - b.newest);

    const choice = (key, label, count, href, current) =>
      `<li><a class="choice" data-key="${esc(key)}" href="${esc(href)}"${current ? ' aria-current="true"' : ""}><span class="mark"></span><span>${esc(label)}</span><span class="n">${count}</span></a></li>`;
    const row = (course) => {
      const to = course.id === 21 ? "lesson.html?long=1" : "lesson.html";
      const count = plural(course.lessons, "lesson");
      return `<li class="row" style="view-transition-name: course-${course.id}">${avatar(course.author)}
        <div class="what"><h2><a href="${to}">${esc(course.title)}</a></h2>${course.description ? `<p class="desc">${esc(course.description)}</p>` : ""}
        <p class="meta">${[course.topic, course.level, count].map(esc).join(", ")}, <bdi>${esc(course.author)}</bdi></p></div>
        <span class="cell c-topic">${esc(course.topic)}</span><span class="cell c-level">${esc(course.level)}</span><span class="cell count-cell c-count">${course.lessons ? count : "No lessons"}</span><span class="cell author c-author"><bdi>${esc(course.author)}</bdi></span></li>`;
    };
    const options = (select, list, picked) => { select.innerHTML = list.map(([value, label]) => `<option value="${esc(value)}"${value === picked ? " selected" : ""}>${esc(label)}</option>`).join(""); };

    const render = () => {
      const now = read();
      const focused = document.activeElement?.dataset?.key;
      const count = (change) => SITE.courses.filter((course) => matches(course, { ...now, ...change })).length;
      $("topics").innerHTML = choice("topic:", "All", count({ topic: "" }), address({ topic: "" }), !now.topic) +
        SITE.topics.map((topic) => choice(`topic:${topic}`, topic, count({ topic }), address({ topic }), now.topic === topic)).join("");
      $("levels").innerHTML = choice("level:", "All", count({ level: "" }), address({ level: "" }), !now.level) +
        SITE.levels.map((level) => choice(`level:${level}`, level, count({ level }), address({ level }), now.level === level)).join("");
      $("order").innerHTML = `<span class="order-label" id="order-label">Order</span>` + orders.map(([key, label]) =>
        `<a data-key="sort:${key}" data-label="${label}" href="${esc(address({ sort: key }))}"${now.sort === key ? ' aria-current="true"' : ""}>${label}</a>`).join("");
      options($("pick-topic"), [["", "All topics"], ...SITE.topics.map((topic) => [topic, topic])], now.topic);
      options($("pick-level"), [["", "All levels"], ...SITE.levels.map((level) => [level, level])], now.level);
      options($("pick-order"), orders, now.sort);
      if (document.activeElement !== $("q") || $("q").value.trim() !== now.q) $("q").value = now.q;

      const found = sorted(SITE.courses.filter((course) => matches(course, now)), now.sort);
      const filtered = now.topic || now.level || now.q;
      $("count").innerHTML = (found.length ? `<span>${found.length === 1 ? "1 course" : `${found.length} courses`}</span>` : "") + (filtered && found.length ? `<a data-key="clear" href="catalog.html${now.sort === "newest" ? "" : `?sort=${now.sort}`}">Clear filters</a>` : "");
      $("list").innerHTML = found.map(row).join("");
      $("heads").hidden = !found.length;
      $("none").hidden = found.length > 0;
      $("none").innerHTML = found.length ? "" : now.q
        ? `<p>No course matches “${esc(now.q)}”.</p><a class="btn" data-key="clear" href="${esc(address({ q: "" }))}">Clear search</a>`
        : `<p>No ${esc([now.level, now.topic].filter(Boolean).join(" "))} course yet.</p><a class="btn" data-key="clear" href="catalog.html">Clear filters</a>`;
      if (focused) document.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();
    };
    const go = (href, replace = false) => {
      history[replace ? "replaceState" : "pushState"](null, "", href);
      move(render);
    };

    // Filters and orders are real links: a click changes the list in place, and Back brings the last list back.
    document.addEventListener("click", (event) => {
      const link = event.target.closest("a[data-key]");
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
      event.preventDefault();
      if (link.dataset.key === "clear") $("q").value = "";
      go(link.getAttribute("href"));
    });
    $("pick-topic").addEventListener("change", (event) => go(address({ topic: event.target.value })));
    $("pick-level").addEventListener("change", (event) => go(address({ level: event.target.value })));
    $("pick-order").addEventListener("change", (event) => go(address({ sort: event.target.value })));
    let typing = 0;
    $("q").addEventListener("input", (event) => { clearTimeout(typing); typing = setTimeout(() => go(address({ q: event.target.value.trim() }), Boolean(read().q)), 120); }); // the first letter of a search is a new step for Back, the rest change that step
    $("search").addEventListener("submit", (event) => event.preventDefault());
    addEventListener("popstate", () => move(render));
    render();
    return;
  }

  // ---------- Lesson ----------
  const params = new URLSearchParams(location.search);
  const long = params.get("long") === "1";
  const course = SITE.courses.find((each) => each.id === (long ? 21 : 39));
  const chapters = SITE.outlines[course.id];
  const lessons = chapters.flatMap((chapter) => chapter.lessons);
  // The long course has no text of its own here: it shows the text of "Your first commit" under its own titles.
  const stand = "/courses/39-intro-to-git/91-your-first-commit";
  const at = long
    ? Math.min(lessons.length, Math.max(1, Number(params.get("n")) || 64)) - 1
    : Math.max(0, lessons.findIndex((lesson) => lesson.href.includes(`/${params.get("l") || 91}-`)));
  const lesson = lessons[at];
  const link = (index) => (long ? `?long=1&n=${index + 1}` : `?l=${lessons[index].href.match(/\/(\d+)-[^/]*$/)[1]}`);
  const where = `${at + 1} of ${lessons.length}`;

  document.title = `${lesson.title} · ${course.title} · Patria Learn`;
  $("back").textContent = course.title;
  $("where").textContent = `Lesson ${where}`;
  $("open-list").textContent = `Lessons, ${where}`;
  $("title").textContent = lesson.title;
  $("top-title").textContent = lesson.title;
  $("by").innerHTML = `${avatar(course.author)}<bdi>${esc(course.author)}</bdi>`;
  const prose = $("prose");
  prose.innerHTML = SITE.lessons[long ? stand : lesson.href].html;

  let number = 0;
  const list = `<a class="course-name" href="catalog.html">${esc(course.title)}</a>` + chapters.map((chapter) =>
    `<h2 class="chapter">${esc(chapter.title)}</h2><ol>${chapter.lessons.map(() => {
      const index = number++;
      return `<li><a class="choice l" href="${link(index)}"${index === at ? ' aria-current="page"' : ""}><span class="mark"></span><span class="n">${index + 1}</span><span class="t">${esc(lessons[index].title)}</span></a></li>`;
    }).join("")}</ol>`).join("");
  const rail = $("rail");
  rail.innerHTML = list;
  $("sheet-body").innerHTML = list;
  /** Brings the current lesson to the middle of a list that scrolls in itself. */
  const showCurrent = (box) => {
    const current = box.querySelector("[aria-current]");
    if (current) box.scrollTop += current.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2 + current.offsetHeight / 2;
    return current;
  };
  showCurrent(rail);

  const end = $("end");
  end.innerHTML = (at > 0 ? `<a class="prev" href="${link(at - 1)}">Previous: ${esc(lessons[at - 1].title)}</a>` : "") + (at < lessons.length - 1
    ? `<a class="next" href="${link(at + 1)}"><span class="next-where">Lesson ${at + 2} of ${lessons.length}</span><span class="next-title">${esc(lessons[at + 1].title)}</span>
       <svg class="next-arrow" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>`
    : `<div class="done"><p>This was the last lesson of ${esc(course.title)}.</p><div class="done-actions"><a class="btn main" href="catalog.html">Back to the course</a><a href="catalog.html">Browse the catalog</a></div></div>`);

  // The list of lessons on a phone.
  const sheet = $("sheet");
  $("open-list").addEventListener("click", () => { sheet.showModal(); showCurrent($("sheet-body"))?.focus(); });
  $("close-list").addEventListener("click", () => sheet.close());
  sheet.addEventListener("click", (event) => event.target === sheet && sheet.close());

  // The reading line, and the lesson's name in the top once its title has scrolled away.
  const line = $("readline");
  const progress = () => {
    const box = prose.getBoundingClientRect();
    const done = Math.min(1, Math.max(0, (innerHeight * 0.6 - box.top) / box.height));
    line.style.transform = `scaleX(${scrollY < 4 ? 0 : done.toFixed(4)})`;
  };
  addEventListener("scroll", progress, { passive: true });
  progress();
  new IntersectionObserver(([entry]) => top.toggleAttribute("data-reading", !entry.isIntersecting && entry.boundingClientRect.top < 80), { rootMargin: "-56px 0px 0px 0px" }).observe($("title"));

  /* Notes in the margin. A note starts level with the block it follows and may run beside the blocks after it,
     so the text never waits for a note. A code block with no note beside it may reach into the margin. */
  const wide = matchMedia("(min-width: 1400px)");
  const isNote = (el) => el.matches("aside.callout");
  const place = () => {
    const blocks = [...prose.children];
    for (const block of blocks) { block.style.gridRow = ""; block.classList.remove("reach"); }
    if (!wide.matches) return;
    const gap = parseFloat(getComputedStyle(prose).rowGap) || 0;
    prose.style.alignItems = "start"; // so a block is measured at its own height, not the height of a note beside it
    const tall = blocks.map((block) => block.getBoundingClientRect().height);
    prose.style.alignItems = "";
    const rowOf = new Map();
    const rowTall = [0];
    blocks.forEach((block, i) => { if (!isNote(block)) { rowOf.set(i, rowTall.length); rowTall.push(tall[i]); } });
    const last = rowTall.length - 1;
    const noted = new Set();
    let free = 1;
    blocks.forEach((block, i) => {
      if (!isNote(block)) return;
      let before = i - 1;
      while (before >= 0 && isNote(blocks[before])) before--;
      const start = Math.max(before >= 0 ? rowOf.get(before) : 1, free);
      let stop = start;
      let room = rowTall[start] ?? 0;
      while (room < tall[i] && stop < last) { stop++; room += gap + rowTall[stop]; }
      block.style.gridRow = `${start} / ${stop + 1}`;
      for (let r = start; r <= stop; r++) noted.add(r);
      free = stop + 1;
    });
    blocks.forEach((block, i) => {
      if (isNote(block)) return;
      block.style.gridRow = String(rowOf.get(i));
      if (block.tagName === "PRE" && !noted.has(rowOf.get(i))) block.classList.add("reach");
    });
  };
  let waiting = 0;
  addEventListener("resize", () => { cancelAnimationFrame(waiting); waiting = requestAnimationFrame(() => { place(); progress(); }); });
  document.fonts?.ready.then(() => { place(); progress(); });
  place();
})();
