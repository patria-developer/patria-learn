/* The course page: what the course is, one button to start or go on reading, and its outline.
   course.html?c=<course id>. A course that is not published shows only to its author, with a line that says so. */
(() => {
  const { esc, initials } = window.proto;
  const store = window.store;
  const shell = window.shell;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const main = $("#content");
  const plural = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;
  const arrow = '<svg class="icon arrow right" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
  const phone = matchMedia("(max-width: 40rem)");

  const id = shell.param("c");
  const me = store.me();
  const course = store.forReading(id);
  const others = store.published().filter((each) => each.id !== course?.id).map((each) => ({ ...each, lessons: store.lessonsOf(each).length }));

  /** A member's name: a link to everything they wrote. */
  const member = (name, avatar = true) =>
    `<a class="member" href="catalog.html?author=${encodeURIComponent(name)}">${avatar ? `<span class="avatar" aria-hidden="true">${esc(initials(name))}</span>` : ""}<bdi class="name">${esc(name)}</bdi></a>`;
  /** Other courses, as the catalog shows them: covers, and rows on a phone. As many as fit in one row. */
  const card = (each) =>
    `<article class="course" style="view-transition-name: c-${each.id}">${window.covers.html(each)}<h3><a href="course.html?c=${each.id}" dir="auto">${esc(each.title)}</a></h3>${each.description ? `<p class="about" dir="auto">${esc(each.description)}</p>` : ""}<p class="meta">${member(each.author)}<span class="tags">${esc(each.level)}</span></p></article>`;
  const row = (each) =>
    `<article class="row" style="view-transition-name: c-${each.id}">${window.covers.thumb(each)}<div><h3><a href="course.html?c=${each.id}" dir="auto">${esc(each.title)}</a></h3><p class="small">${esc(each.level)}, ${plural(each.lessons, "lesson")}, ${member(each.author, false)}</p></div></article>`;
  function more(title, list, all = "", note = "") {
    if (!list.length) return "";
    return `<section class="more" aria-labelledby="more-title"><header><h2 class="h2" id="more-title">${title}</h2>${all}</header><div id="more-list" data-ids="${list.map((each) => each.id).join(" ")}"></div>${note}</section>`;
  }
  function drawMore() {
    const box = $("#more-list");
    if (!box) return;
    const list = box.dataset.ids.split(" ").map((each) => others.find((other) => other.id === Number(each)));
    const cols = Math.max(1, Math.min(list.length, Math.floor((box.clientWidth + 24) / (15 * 16 + 24))));
    const html = phone.matches ? `<div class="rows">${list.slice(0, 3).map(row).join("")}</div>` : `<div class="cards" style="--cols: ${cols}">${list.slice(0, cols).map(card).join("")}</div>`;
    if (box.dataset.drawn !== `${phone.matches}${cols}`) { box.innerHTML = html; box.dataset.drawn = `${phone.matches}${cols}`; }
  }

  if (!course) {
    document.title = "This course is not here · Patria Learn";
    main.innerHTML = `<nav class="crumbs" aria-label="You are here"><a href="catalog.html">Catalog</a></nav>
      <div class="empty"><h1 class="title">This course is not here</h1><p>It may have been unpublished, or the address is not right.</p>
      <p class="ways"><a class="button primary" href="catalog.html">Browse the catalog</a>${me ? "" : `<a class="button" href="sign-in.html?next=${encodeURIComponent(`course.html${location.search}`)}">Sign in to see your own draft</a>`}</p></div>
      ${more("Newest courses", others.slice(0, 6))}`;
    drawMore();
    new ResizeObserver(drawMore).observe(main);
    return;
  }

  const all = store.lessonsOf(course);
  const mine = Boolean(me) && me.name === course.author;
  const to = (lesson) => `lesson.html?c=${course.id}&l=${encodeURIComponent(lesson.id)}`;
  document.title = `${course.title} · Patria Learn`;

  // Where this reader stopped, when it was in this course and that lesson is still there.
  let last;
  try { last = JSON.parse(localStorage.getItem("proto-last") ?? "null"); } catch {}
  const stopped = last && last.course === course.id ? all.findIndex((lesson) => String(lesson.id) === String(last.lesson)) : -1;

  // A course that is not published is given to its author only, so "you" is always true here.
  const states = {
    draft: "Only you can see this: it is a draft.",
    unpublished: "Unpublished. Readers can't see this course.",
    "taken-off": "Taken off by an admin. Readers can't see this course.",
  };
  const banner = states[course.state] ? `<p class="banner${course.state === "taken-off" ? " bad" : ""}" id="state">${states[course.state]}</p>` : "";

  const topics = store.visibleTopics();
  const facts = [
    course.topic && (topics.includes(course.topic) ? `<a href="catalog.html?topic=${encodeURIComponent(course.topic)}">${esc(course.topic)}</a>` : esc(course.topic)),
    `<a href="catalog.html?level=${encodeURIComponent(course.level.toLowerCase())}">${esc(course.level)}</a>`,
    all.length ? `${plural(all.length, "lesson")}${course.chapters.length > 1 ? ` in ${plural(course.chapters.length, "chapter")}` : ""}` : "no lessons yet",
  ].filter(Boolean).join(", ");
  const change = mine ? `<a class="button" id="change" href="write.html?c=${course.id}">Change this course</a>` : "";
  const start = !all.length
    ? ""
    : stopped >= 0
      ? `<a class="button primary" id="start" href="${to(all[stopped])}">Go on with lesson ${stopped + 1}${arrow}</a>`
      : `<a class="button primary" id="start" href="${to(all[0])}">Start reading${arrow}</a>`;
  const leftOff = stopped >= 0 && all.length ? `<p class="left-off">You stopped at <bdi>${esc(all[stopped].title)}</bdi></p>` : "";

  let n = 0;
  const many = all.length > 20;
  // One long chapter, or a single chapter, and every chapter takes the whole row with its lessons in columns.
  const long = course.chapters.length === 1 || course.chapters.some((chapter) => chapter.lessons.length > 8);
  const moreIn = (topic) => (topic === "Other" ? "More courses" : `More ${esc(topic)} courses`);
  const chapters = course.chapters
    .map((chapter) => {
      const lessons = chapter.lessons
        .map((lesson) => {
          const at = n++;
          return `<li data-words="${esc(`${at + 1} ${lesson.title}`.toLowerCase())}"><a href="${to(lesson)}" dir="auto"${at === stopped ? ' class="last"' : ""}><span class="n">${at + 1}</span><span>${esc(lesson.title)}</span>${at === stopped ? '<small dir="ltr">You stopped here</small>' : ""}</a></li>`;
        })
        .join("");
      // Many lessons stand in columns. A short chapter keeps the whole width, so a long title is not squeezed.
      const columns = long && chapter.lessons.length > 3;
      return `<section class="chapter${columns ? " long" : ""}"><header dir="auto"><h3>${esc(chapter.title)}</h3><span dir="ltr">${plural(chapter.lessons.length, "lesson")}</span></header><ol>${lessons}</ol></section>`;
    })
    .join("");
  const find = many
    ? `<label class="find"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input class="input" type="search" id="find" placeholder="Find a lesson" aria-label="Find a lesson by its title or number" autocomplete="off"></label>`
    : "";
  const outline = all.length
    ? `<div class="outline-head"><h2 class="h2" id="lessons-title">Lessons</h2><span class="grey" id="lessons-count" role="status"></span>${find}</div>
       <div class="chapters" id="chapters">${chapters}</div><p class="none-found" id="none-found" hidden></p>`
    : `<div class="empty" id="no-lessons"><h2 class="h2" id="lessons-title">This course has no lessons yet</h2><p class="ways"><a class="button primary" href="catalog.html">Browse the catalog</a>${mine ? "" : `<a class="button" href="catalog.html?author=${encodeURIComponent(course.author)}"><span>More by <bdi>${esc(course.author)}</bdi></span></a>`}</p></div>`;

  // More to read: the same topic first, else the same author.
  const sameTopic = others.filter((each) => each.topic === course.topic);
  const sameAuthor = others.filter((each) => each.author === course.author);
  const note = '<p class="note">The course page does not load other courses yet: a server change (one more query, nothing new to store).</p>';
  const further = sameTopic.length
    ? more(moreIn(course.topic), sameTopic.slice(0, 4), topics.includes(course.topic) ? `<a href="catalog.html?topic=${encodeURIComponent(course.topic)}">All ${sameTopic.length + (course.state === "published" ? 1 : 0)} in ${esc(course.topic)}</a>` : "", note)
    : more(`More by <bdi>${esc(course.author)}</bdi>`, sameAuthor.slice(0, 4), "", note);

  main.innerHTML = `<nav class="crumbs" aria-label="You are here"><a href="catalog.html">Catalog</a></nav>
    ${banner}
    <div class="course-layout">
      <header class="course-head" style="view-transition-name: c-${course.id}">
        <div class="head-cover" id="head-cover">${window.covers.html({ ...course, lessons: all.length })}</div>
        <div class="head-words">
          <h1 class="title${[...course.title].length > 70 ? " long" : ""}" id="title" dir="auto">${esc(course.title)}</h1>
          ${course.description ? `<p class="about" id="about" dir="auto">${esc(course.description)}</p>` : ""}
          <p class="by"><span class="grey">By</span>${member(course.author)}</p>
          <p class="facts" id="facts">${facts}</p>
          ${start || change ? `<p class="go">${start}${change}${leftOff}</p>` : ""}
        </div>
      </header>
      <section class="course-outline" aria-labelledby="lessons-title">${outline}${further}</section>
    </div>`;

  // The default cover is the card's own, made as large as its frame.
  const frame = $("#head-cover");
  const shapes = $(".cover:not(.photo)", frame);
  if (shapes) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const fit = () => frame.style.setProperty("--k", String(frame.clientWidth / (19 * rem)));
    new ResizeObserver(fit).observe(frame);
    fit();
  }

  // Finding one lesson among many: by a word of its title or by its number.
  const count = $("#lessons-count");
  const total = `${plural(all.length, "lesson")}${course.chapters.length > 1 ? ` in ${plural(course.chapters.length, "chapter")}` : ""}`;
  if (count) count.textContent = many ? total : "";
  const box = $("#find");
  if (box) {
    const look = () => {
      const words = box.value.toLowerCase().trim().replace(/\s+/g, " ");
      let shown = 0;
      for (const chapter of $$(".chapter", main)) {
        let here = 0;
        for (const item of $$("li", chapter)) {
          const fits = item.dataset.words.includes(words);
          item.hidden = !fits;
          if (fits) here++;
        }
        chapter.hidden = here === 0;
        shown += here;
      }
      count.textContent = words.length ? `${shown} of ${plural(all.length, "lesson")}` : total;
      const none = $("#none-found");
      none.hidden = shown > 0;
      none.innerHTML = shown ? "" : `<span>No lesson has “<bdi>${esc(box.value.trim())}</bdi>” in its title.</span><button type="button" class="button" id="show-all">Show all lessons</button>`;
      $("#show-all")?.addEventListener("click", () => { box.value = ""; look(); box.focus(); });
    };
    box.addEventListener("input", look);
    box.addEventListener("keydown", (event) => { if (event.key === "Escape" && box.value) { box.value = ""; look(); } });
  }

  drawMore();
  new ResizeObserver(drawMore).observe($(".course-outline"));
  phone.addEventListener("change", drawMore);
})();
