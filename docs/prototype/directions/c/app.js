/* Direction C, "The board". Plain JavaScript for both pages: catalog.html draws the board, lesson.html the lesson. */
(() => {
  const SITE = window.SITE;
  const { esc } = window.proto;
  const $ = (selector, from = document) => from.querySelector(selector);
  const slug = (level) => level.toLowerCase();
  const lessonsWord = (n) => (n === 0 ? "No lessons yet" : n === 1 ? "1 lesson" : `${n} lessons`);
  const coursesWord = (n) => (n === 1 ? "1 course" : `${n} courses`);
  const arrow = (flip) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${flip ? ' style="transform:scaleX(-1)"' : ""}><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;

  document.addEventListener("click", (event) => {
    const mode = event.target.closest(".mode");
    if (mode) mode.setAttribute("aria-label", window.proto.toggleMode() === "dark" ? "Switch to light" : "Switch to dark");
  });
  const modeButton = $(".mode");
  if (modeButton) modeButton.setAttribute("aria-label", window.proto.mode === "dark" ? "Switch to light" : "Switch to dark");

  if (document.body.classList.contains("page-catalog")) catalog();
  if (document.body.classList.contains("page-lesson")) lesson();

  // ------------------------------------------------------------------ The board
  function catalog() {
    const topics = SITE.topics;
    const levels = SITE.levels;
    // A course of a topic that the list hides stands under "Other".
    const topicOf = (course) => (topics.includes(course.topic) ? course.topic : "Other");
    const courses = SITE.courses.map((course) => ({
      ...course,
      topic: topicOf(course),
      words: [course.title, course.description, course.author, course.topic, course.level].join(" ").toLowerCase(),
    }));
    const board = $(".board");
    const sorts = { newest: (a, b) => a.newest - b.newest, title: (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }), short: (a, b) => a.lessons - b.lessons || a.newest - b.newest };

    /** What the address asks for. Something it doesn't know counts as not asked. */
    function asked() {
      const query = new URLSearchParams(location.search);
      return {
        topic: topics.find((each) => each === query.get("topic")),
        level: levels.find((each) => slug(each) === query.get("level")),
        sort: Object.hasOwn(sorts, query.get("sort") ?? "") ? query.get("sort") : "newest",
        q: (query.get("q") ?? "").trim(),
      };
    }
    /** The address of the board with something changed. */
    function address(change) {
      const now = { ...asked(), ...change };
      const query = new URLSearchParams();
      if (now.topic) query.set("topic", now.topic);
      if (now.level) query.set("level", slug(now.level));
      if (now.sort !== "newest") query.set("sort", now.sort);
      if (now.q) query.set("q", now.q);
      const text = query.toString();
      return text ? `?${text}` : location.pathname.split("/").pop();
    }

    // Built once, so a column can widen and narrow without the board being drawn again.
    board.innerHTML =
      `<div class="heads"><span class="corner"></span>${levels.map((level) => `<a class="head lv-${slug(level)}" data-level="${level}" data-nav href="#"><b>${level}</b><span></span></a>`).join("")}</div>` +
      topics
        .map((topic, index) => {
          const cells = levels
            .map((level) => {
              const here = courses.filter((course) => course.topic === topic && course.level === level);
              const items = here
                .map(
                  (course) =>
                    `<li data-id="${course.id}"><a class="course" href="lesson.html${course.id === 21 ? "?long=1" : ""}"><bdi class="t">${esc(course.title)}</bdi>${course.description ? `<bdi class="d">${esc(course.description)}</bdi>` : ""}<span class="m">${lessonsWord(course.lessons)}, <bdi>${esc(course.author)}</bdi></span></a></li>`,
                )
                .join("");
              return `<ul class="cell lv-${slug(level)}" data-level="${level}" aria-label="${level} courses in ${esc(topic)}"><li class="lv-li"><h3 class="lv">${level}</h3></li>${items}<li class="more" hidden><a class="plain" data-nav href="#"></a></li><li class="tally-li"><a class="tally" data-nav href="#"></a></li></ul>`;
            })
            .join("");
          const any = courses.some((course) => course.topic === topic);
          return `<section class="row" data-topic="${esc(topic)}" aria-labelledby="topic-${index}"><h2 class="topic" id="topic-${index}"><a data-nav href="#">${esc(topic)}</a><span></span></h2>${
            any ? cells : `<p class="invite">Nobody has written a ${esc(topic)} course yet.<a class="plain" href="#write">Write the first one</a></p>`
          }</section>`;
        })
        .join("");

    const input = $(".search input");
    const narrow = matchMedia("(max-width: 899.98px)");
    const roomy = matchMedia("(min-width: 1600px)");
    const small = matchMedia("(max-width: 599.98px)");

    function draw() {
      const now = asked();
      const found = now.q ? now.q.toLowerCase().split(/\s+/) : [];
      const fits = (course) => found.every((word) => course.words.includes(word));
      const match = courses.filter(fits);
      const shown = match.filter((course) => (!now.topic || course.topic === now.topic) && (!now.level || course.level === now.level));
      const open = Boolean(now.topic || now.level);

      if (document.activeElement !== input) input.value = now.q;
      board.toggleAttribute("data-level", Boolean(now.level));
      board.toggleAttribute("data-topic", Boolean(now.topic));

      // The three columns: wider where the community has more courses, and the picked one widest.
      const perLevel = levels.map((level) => match.filter((course) => course.level === level && (!now.topic || course.topic === now.topic)).length);
      const least = Math.max(1, Math.min(...perLevel.filter(Boolean), Infinity) || 1);
      const most = roomy.matches ? 3 : 1.8;
      const weights = narrow.matches ? [1, 1, 1] : perLevel.map((n) => Math.min(most, Math.max(1, Math.sqrt(n / least))));
      const sum = weights.reduce((a, b) => a + b, 0);
      levels.forEach((level, index) => {
        const rest = "(100% - var(--side) - var(--gaps))";
        board.style.setProperty(`--c${index + 1}`, !now.level ? `calc(${rest} * ${(weights[index] / sum).toFixed(4)})` : now.level === level ? `calc(${rest} - 15.5rem)` : "calc(7.75rem + 0%)");
      });

      for (const head of board.querySelectorAll(".head")) {
        const level = head.dataset.level;
        const on = now.level === level;
        head.classList.toggle("on", on);
        head.href = address({ level: on ? undefined : level });
        head.setAttribute("aria-current", on ? "true" : "false");
        head.lastElementChild.textContent = coursesWord(perLevel[levels.indexOf(level)]);
      }

      for (const row of board.querySelectorAll(".row")) {
        const topic = row.dataset.topic;
        const inTopic = match.filter((course) => course.topic === topic);
        const link = $(".topic a", row);
        link.href = address({ topic: now.topic === topic ? undefined : topic });
        link.setAttribute("aria-current", now.topic === topic ? "true" : "false");
        // A phone shows one level's courses alone, so there the count is of that level.
        const counted = small.matches && now.level ? inTopic.filter((course) => course.level === now.level) : inTopic;
        $(".topic span", row).textContent = counted.length ? coursesWord(counted.length) : "";
        const empty = !courses.some((course) => course.topic === topic);
        row.hidden = Boolean((now.topic && now.topic !== topic) || (empty ? now.q || now.level : !inTopic.some((course) => !now.level || course.level === now.level)));
        for (const cell of row.querySelectorAll(".cell")) {
          const level = cell.dataset.level;
          const here = inTopic.filter((course) => course.level === level).sort(sorts[now.sort]);
          const cap = open ? Infinity : 6;
          const more = $(".more", cell);
          const tally = $(".tally-li", cell);
          cell.classList.toggle("on", now.level === level);
          cell.classList.toggle("none", !here.length);
          for (const item of cell.querySelectorAll("li[data-id]")) item.hidden = true;
          here.forEach((course, index) => {
            const item = $(`li[data-id="${course.id}"]`, cell);
            item.hidden = index >= cap;
            cell.insertBefore(item, more);
          });
          more.hidden = here.length <= cap;
          more.firstElementChild.textContent = `All ${here.length} ${level} courses in ${topic}`;
          more.firstElementChild.href = address({ topic, level });
          tally.firstElementChild.textContent = here.length ? coursesWord(here.length) : "";
          tally.firstElementChild.href = address({ level });
          tally.firstElementChild.hidden = !here.length;
          tally.firstElementChild.setAttribute("aria-label", `${coursesWord(here.length)}: show ${level}`);
        }
      }

      $(".count").textContent = now.q ? (shown.length === 1 ? "1 course matches" : `${shown.length} courses match`) : coursesWord(shown.length);
      for (const link of document.querySelectorAll(".order a")) {
        link.href = address({ sort: link.dataset.sort });
        if (link.dataset.sort === now.sort) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      }
      $(".back").hidden = !now.topic;
      $(".back a").href = address({ topic: undefined });
      const none = $(".none-found");
      // A topic nobody has written for keeps its invitation; a level or topic with nothing keeps the heads, so there is a way back.
      const invited = Boolean(now.topic) && !now.q && !now.level && !courses.some((course) => course.topic === now.topic);
      none.hidden = shown.length > 0 || invited;
      board.hidden = shown.length === 0 && !now.topic && !now.level;
      $("p", none).textContent = now.q ? `No course matches “${now.q}”${now.topic || now.level ? " here" : ""}.` : `No ${[now.level, now.topic].filter(Boolean).join(" ")} courses yet.`;
      $("button", none).textContent = now.q ? "Clear search" : "Show all courses";

      // A phone has no heads to press: three buttons and two lists do it.
      const phone = $(".phone-filters");
      phone.toggleAttribute("data-level", Boolean(now.level));
      for (const pick of phone.querySelectorAll(".pick")) {
        const level = pick.dataset.level;
        pick.classList.toggle("on", now.level === level);
        pick.href = address({ level: now.level === level ? undefined : level });
        pick.setAttribute("aria-current", now.level === level ? "true" : "false");
        pick.lastElementChild.textContent = perLevel[levels.indexOf(level)];
      }
      const pickTopic = $("#pick-topic");
      pickTopic.innerHTML = `<option value="">All topics (${match.filter((course) => !now.level || course.level === now.level).length})</option>${topics
        .map((topic) => `<option${now.topic === topic ? " selected" : ""} value="${esc(topic)}">${esc(topic)} (${match.filter((course) => course.topic === topic && (!now.level || course.level === now.level)).length})</option>`)
        .join("")}`;
      $("#pick-order").value = now.sort;
    }

    const go = (to, replace) => {
      history[replace ? "replaceState" : "pushState"](null, "", to);
      draw();
    };
    document.addEventListener("click", (event) => {
      const link = event.target.closest("a[data-nav]");
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
      event.preventDefault();
      go(link.getAttribute("href"));
    });
    // Typing narrows the board at once. It changes the address in place, so Back leaves the search in one step.
    input.addEventListener("input", () => go(address({ q: input.value.trim() }), Boolean(asked().q)));
    $(".tools").addEventListener("submit", (event) => event.preventDefault());
    $(".none-found button").addEventListener("click", () => {
      go(asked().q ? address({ q: "" }) : address({ topic: undefined, level: undefined }));
      input.focus();
    });
    $("#pick-topic").addEventListener("change", (event) => go(address({ topic: event.target.value || undefined })));
    $("#pick-order").addEventListener("change", (event) => go(address({ sort: event.target.value })));
    addEventListener("popstate", () => { input.value = asked().q ?? ""; draw(); });
    narrow.addEventListener("change", draw);
    roomy.addEventListener("change", draw);
    small.addEventListener("change", draw);
    draw();
  }

  // ------------------------------------------------------------------ The lesson
  function lesson() {
    const query = new URLSearchParams(location.search);
    const long = query.has("long");
    const course = SITE.courses.find((each) => each.id === (long ? 21 : 39));
    const outline = SITE.outlines[course.id];
    const flat = outline.flatMap((chapter, at) => chapter.lessons.map((each) => ({ ...each, chapter: at, id: each.href.match(/\/(\d+)[^/]*$/)[1] })));
    // The long course has no text in the prototype's data: it borrows a lesson of "Intro to Git", to show the list of 100.
    const index = long ? Math.min(flat.length, Math.max(1, Number(query.get("n")) || 37)) - 1 : Math.max(0, flat.findIndex((each) => each.id === (query.get("l") ?? "91")));
    const current = flat[index];
    const body = long ? SITE.lessons["/courses/39-intro-to-git/91-your-first-commit"].html : SITE.lessons[current.href].html;
    const hrefOf = (at) => (long ? `lesson.html?long=1&n=${at + 1}` : `lesson.html?l=${flat[at].id}`);
    const level = course.level.toLowerCase();
    const many = flat.length > 12;

    document.body.classList.add(`lv-${level}`);
    document.title = `${current.title} · ${course.title} · Patria Learn`;
    const here = `Lesson ${index + 1} of ${flat.length}`;

    const track = outline
      .map((chapter, at) => {
        const own = flat.map((each, n) => ({ ...each, n })).filter((each) => each.chapter === at);
        if (!own.length) return "";
        const state = (n) => (n < index ? "done" : n === index ? "now" : "");
        const marks = many
          ? `<div class="ticks" aria-hidden="true">${own.map((each) => `<i class="${state(each.n)}"></i>`).join("")}</div>`
          : `<ol class="marks">${own
              .map((each) => `<li><a class="${state(each.n)}" href="${hrefOf(each.n)}" data-say="Lesson ${each.n + 1}: ${esc(each.title)}" aria-label="Lesson ${each.n + 1}: ${esc(each.title)}"${each.n === index ? ' aria-current="page"' : ""}><span></span></a></li>`)
              .join("")}</ol>`;
        return `<div class="grp"${many ? "" : ` role="group" aria-label="Chapter ${at + 1}: ${esc(chapter.title)}"`}><p class="ch"><bdi>${esc(chapter.title)}</bdi></p>${marks}</div>`;
      })
      .join("");

    $(".band .in").innerHTML = `
      <nav aria-label="Where you are"><ol class="crumbs">
        <li><a href="catalog.html">Catalog</a></li>
        <li><a href="catalog.html?topic=${encodeURIComponent(SITE.topics.includes(course.topic) ? course.topic : "Other")}">${esc(course.topic)}</a></li>
        <li><a href="${hrefOf(0)}" title="${esc(course.title)}"><bdi>${esc(course.title)}</bdi></a></li>
      </ol></nav>
      <h1>${esc(current.title)}</h1>
      <p class="by"><bdi>${esc(course.author)}</bdi></p>
      <nav class="track${many ? " long" : ""}" aria-label="Lessons of this course">${track}</nav>
      <div class="where"><p id="where">${here}</p><button type="button" aria-haspopup="dialog">All lessons</button></div>`;

    // The text, in rows: a paragraph, and beside it the code that follows it.
    const holder = document.createElement("template");
    holder.innerHTML = body;
    const rows = [];
    for (const block of [...holder.content.children]) {
      if (block.tagName === "PRE") {
        if (!rows.length) rows.push({ prose: [], code: [] });
        block.setAttribute("tabindex", "0");
        block.setAttribute("role", "group");
        block.setAttribute("aria-label", "Code");
        block.setAttribute("dir", "ltr");
        rows.at(-1).code.push(block.outerHTML);
      } else rows.push({ prose: [block.outerHTML], code: [] });
    }
    const hasCode = rows.some((row) => row.code.length);
    const next = flat[index + 1];
    const previous = flat[index - 1];
    const article = $(".lesson");
    article.classList.toggle("has-code", hasCode);
    document.body.classList.toggle("has-code", hasCode);
    article.innerHTML =
      rows.map((row) => `<div class="rowl"><div class="prose">${row.prose.join("")}</div>${row.code.length ? `<div class="bench">${row.code.join("")}</div>` : ""}</div>`).join("") +
      `<nav class="end" aria-label="Previous and next lesson">${
        next
          ? `<a class="next" href="${hrefOf(index + 1)}"><div><span>Lesson ${index + 2} of ${flat.length}</span><b><bdi>${esc(next.title)}</bdi></b></div>${arrow()}</a>`
          : `<div class="finish"><b>That was the last lesson of <bdi>${esc(course.title)}</bdi>.</b><div><a href="${hrefOf(0)}">Back to the course</a><a href="catalog.html">Browse the catalog</a></div></div>`
      }${previous ? `<a class="prev" href="${hrefOf(index - 1)}">${arrow(true)}<span>Previous: <bdi>${esc(previous.title)}</bdi></span></a>` : ""}</nav>`;

    // A mark says its lesson's title where the line under the track is.
    const where = $("#where");
    const say = (event) => {
      const mark = event.target.closest?.(".marks a");
      where.textContent = mark && event.type !== "mouseout" && event.type !== "focusout" ? mark.dataset.say : here;
    };
    for (const type of ["mouseover", "mouseout", "focusin", "focusout"]) $(".track").addEventListener(type, say);

    // The full list, as a panel.
    const panel = $(".panel");
    $(".panel .list").innerHTML = outline
      .map((chapter, at) => {
        const own = flat.map((each, n) => ({ ...each, n })).filter((each) => each.chapter === at);
        return `<h3><bdi>${at + 1}. ${esc(chapter.title)}</bdi></h3><ol>${own.map((each) => `<li><a href="${hrefOf(each.n)}"${each.n === index ? ' aria-current="page"' : ""}><i>${each.n + 1}</i><bdi>${esc(each.title)}</bdi></a></li>`).join("")}</ol>`;
      })
      .join("");
    $(".panel .bar h2").innerHTML = `<bdi>${esc(course.title)}</bdi>`;
    $(".where button").addEventListener("click", () => {
      panel.showModal();
      $('.panel a[aria-current="page"]')?.scrollIntoView({ block: "center" });
    });
    $(".panel .bar button").addEventListener("click", () => panel.close());
    panel.addEventListener("click", (event) => event.target === panel && panel.close());
  }
})();
