/* The admin page: the published courses with "Take off", the courses an admin took off with "Allow again", and the
   topics. An admin can only take a course off the catalog; then its author can publish it again only after an admin
   allows it. The search and the order are in the address, so a reload keeps them. */
(() => {
  const { esc, calm } = window.proto;
  const { store, shell, covers } = window;
  const $ = (selector, root = document) => root.querySelector(selector);

  const me = shell.needMember();
  if (!me) return;
  // A member who is no admin is told so, with the pages that are theirs one press away.
  if (!me.admin) { window.small.stop($("#content"), "refused"); return; }
  $("#admin").hidden = false;

  const orders = ["newest", "title", "author"];
  const firstPart = { published: 12, off: 8 };
  const step = 24;
  const topicLetters = 40;
  const query = new URLSearchParams(location.search);
  const now = { q: (query.get("q") ?? "").trim(), sort: orders.find((each) => each === query.get("sort")) ?? "newest" };
  const shown = { ...firstPart };
  let renaming = null;

  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const quoted = (title) => `“<bdi>${esc(title)}</bdi>”`;
  const wordsOf = (q) => q.toLowerCase().split(/\s+/).filter(Boolean);
  const fits = (course) => wordsOf(now.q).every((word) => `${course.title} ${course.author}`.toLowerCase().includes(word));
  const byText = (a, b) => a.localeCompare(b, "en", { sensitivity: "base" });
  /** Newest first means last published first in one list and last taken off first in the other. */
  const sorted = (list, when) =>
    [...list].sort((a, b) => (now.sort === "title" ? byText(a.title, b.title) : now.sort === "author" ? byText(a.author, b.author) || byText(a.title, b.title) : 0) || b[when] - a[when] || b.id - a.id);
  /** Changes the page so that what stays moves to its new place, where the browser can and the person allows it. */
  const change = (work) => (!calm() && document.startViewTransition ? document.startViewTransition(work) : work());
  const why = (error) => ({ "last-one": "This is the only topic that is shown. Show or add another one first, or nobody could write a course." })[error?.message] ?? shell.why(error);

  /** What the page answers after a press. `act` is one thing to do next: { label, run(button) }. */
  function say(html, { bad = false, act } = {}) {
    const answer = $("#answer");
    answer.className = bad ? "answer bad" : "answer";
    answer.innerHTML = `<span>${html}</span>${act ? `<button type="button" class="button small">${esc(act.label)}</button>` : ""}`;
    if (act) $("button", answer).addEventListener("click", (event) => act.run(event.currentTarget));
    $("#said").focus({ preventScroll: true });
  }
  const quiet = () => { $("#answer").innerHTML = ""; };
  // The answer stays at the top of the window, and what is pinned under it needs to know how high it is.
  new ResizeObserver(() => document.documentElement.style.setProperty("--said", `${$("#said").offsetHeight}px`)).observe($("#said"));

  function courseRow(course, list, named) {
    const published = list === "published";
    const title = `<bdi>${esc(course.title)}</bdi>`;
    const when = published ? `published ${store.ago(course.published)}` : `taken off ${store.ago(course.takenOff)}`;
    return `<li class="row" data-id="${course.id}"${named ? ` style="view-transition-name: c-${course.id}"` : ""}>
      ${covers.thumb({ ...course, lessons: store.lessonsOf(course).length })}
      <div class="main"><p class="name">${published ? `<a href="course.html?c=${course.id}">${title}</a>` : title}</p><p class="under"><bdi>${esc(course.author)}</bdi> · ${published && course.topic ? `<bdi>${esc(course.topic)}</bdi> · ` : ""}${when}</p></div>
      <span class="cell who" title="${esc(course.author)}"><bdi>${esc(course.author)}</bdi></span>${published ? `<span class="cell"><bdi>${esc(course.topic)}</bdi></span>` : ""}<span class="cell">${when}</span>
      <button type="button" class="button small" data-${published ? "take" : "allow"}="${course.id}">${published ? "Take off" : "Allow again"}</button>
    </li>`;
  }

  function drawCourses() {
    const all = store.all();
    const lists = { published: sorted(all.filter((course) => course.state === "published"), "published"), off: sorted(all.filter((course) => course.state === "taken-off"), "takenOff") };
    const found = { published: lists.published.filter(fits), off: lists.off.filter(fits) };
    // Past a hundred rows on screen the browser would move each of them one by one, so only a shorter page moves.
    const named = Math.min(found.published.length, shown.published) + Math.min(found.off.length, shown.off) <= 100;
    for (const list of ["published", "off"]) {
      const total = lists[list].length;
      const rows = found[list];
      $(`#${list}-count`).textContent = now.q ? `${rows.length} of ${total}` : String(total);
      $(`#${list}-list`).innerHTML = rows.slice(0, shown[list]).map((course) => courseRow(course, list, named)).join("");
      const rest = rows.length - shown[list];
      const asking = `“<bdi>${esc(now.q)}</bdi>”`;
      $(`#${list}-more`).innerHTML = rows.length
        ? rest > 0 ? `<p class="more"><button type="button" class="button" data-more="${list}">Show ${Math.min(step, rest)} more</button><span class="meta">${shown[list]} of ${rows.length} shown</span></p>` : ""
        : list === "published"
          ? now.q ? `<div class="empty"><p>No published course matches ${asking}.</p><button type="button" class="button" data-clear>Clear search</button></div>` : '<div class="empty"><p>No published courses. They show up here when a member publishes one.</p></div>'
          : `<p class="none">${now.q ? `No course that was taken off matches ${asking}.` : "Nothing is taken off."}</p>`;
    }
    $("#jump").innerHTML = [["published", "Published", found.published.length], ["taken-off", "Taken off", found.off.length], ["topics", "Topics", store.topics().length]].map(([id, text, n]) => `<a href="#${id}">${text}<small>${n}</small></a>`).join("");
  }

  function drawTopics() {
    const published = store.all().filter((course) => course.state === "published");
    const topics = store.topics();
    $("#topics-count").textContent = String(topics.length);
    $("#topic-list").innerHTML = topics
      .map((topic, at) => {
        const count = plural(published.filter((course) => course.topic === topic.name).length, "published course");
        const name = esc(topic.name);
        return renaming === topic.name
          ? `<li data-topic="${name}"><form class="rename" novalidate><label class="sr" for="rename-field">New name for ${name}</label><div class="pair"><input class="input" id="rename-field" value="${name}" maxlength="${topicLetters}" autocomplete="off" aria-describedby="rename-problem"><button type="submit" class="button small">Save</button><button type="button" class="button small quiet" data-leave>Cancel</button></div><p class="problem" id="rename-problem" role="alert"></p></form></li>`
          : `<li data-topic="${name}" style="view-transition-name: t-${at}"><div class="main"><p class="name${topic.hidden ? " hidden-topic" : ""}"><bdi>${name}</bdi>${topic.hidden ? ' <span class="state">Hidden</span>' : ""}</p><p class="meta">${count}</p></div><div class="acts"><button type="button" class="button small" data-rename>Rename<span class="sr"> ${name}</span></button><button type="button" class="button small" data-hide>${topic.hidden ? "Show" : "Hide"}<span class="sr"> ${name}</span></button></div></li>`;
      })
      .join("");
  }

  function draw() {
    drawCourses();
    drawTopics();
  }

  /** The search and the order go into the address without a new step for Back. */
  function ask(next) {
    Object.assign(now, next);
    Object.assign(shown, firstPart);
    const to = new URLSearchParams();
    if (now.q) to.set("q", now.q);
    if (now.sort !== "newest") to.set("sort", now.sort);
    history.replaceState(null, "", to.size ? `admin.html?${to}` : "admin.html");
    // An answer is about the lists as they were; a new search or order starts fresh.
    change(() => { quiet(); drawCourses(); });
  }

  async function takeOff(id, button, asked = false) {
    const course = store.get(id);
    if (!asked && !(await shell.confirm({ title: `Take “${course.title}” off the catalog?`, text: "Readers can't open it from now on. Its author can publish it again only after an admin allows it.", yes: "Take off", danger: true }))) return;
    try {
      await shell.busy(button, "Taking off…", () => store.send(() => store.takeOff(id)));
    } catch (error) {
      say(`${quoted(course.title)} is still on the catalog. ${esc(why(error))}`, { bad: true, act: { label: "Try again", run: (again) => takeOff(id, again, true) } });
      return;
    }
    await change(() => {
      draw();
      say(`${quoted(course.title)} is off the catalog. <bdi>${esc(course.author)}</bdi> can publish it again only after you allow it.`, { act: { label: "Allow again", run: (undo) => allow(id, undo) } });
    })?.updateCallbackDone;
  }

  async function allow(id, button) {
    const course = store.get(id);
    try {
      await shell.busy(button, "Allowing…", () => store.send(() => store.allow(id)));
    } catch (error) {
      say(`${quoted(course.title)} is still taken off. ${esc(why(error))}`, { bad: true, act: { label: "Try again", run: (again) => allow(id, again) } });
      return;
    }
    await change(() => {
      draw();
      say(`<bdi>${esc(course.author)}</bdi> can publish ${quoted(course.title)} again. It is not back on the catalog until they do.`);
    })?.updateCallbackDone;
  }

  async function setHidden(name, hidden, button) {
    try {
      await shell.busy(button, hidden ? "Hiding…" : "Showing…", () =>
        store.send(() => {
          if (hidden && store.visibleTopics().every((each) => each === name)) throw new Error("last-one");
          store.setHidden(name, hidden);
        }),
      );
    } catch (error) {
      say(`<bdi>${esc(name)}</bdi> is still ${hidden ? "shown" : "hidden"}. ${esc(why(error))}`, { bad: true });
      return;
    }
    change(() => {
      draw();
      say(hidden ? `<bdi>${esc(name)}</bdi> is hidden.` : `<bdi>${esc(name)}</bdi> is shown again.`);
    });
  }

  /** A name is checked here first, the way the form would, and then by the store, the way the server would. */
  const nameProblem = (name) => (name ? (name.length > topicLetters ? `A topic's name has at most ${topicLetters} letters.` : "") : "Give the topic a name.");
  function refuse(field, problem, text) {
    field.setAttribute("aria-invalid", "true");
    problem.textContent = text;
    field.focus();
  }

  async function rename(form) {
    const old = renaming;
    const field = $("input", form);
    const name = field.value.trim().replace(/\s+/g, " ");
    if (name === old) return leave(old);
    const problem = nameProblem(name);
    if (problem) return refuse(field, $(".problem", form), problem);
    try {
      await shell.busy($('button[type="submit"]', form), "Saving…", () => store.send(() => store.renameTopic(old, name)));
    } catch (error) {
      return refuse(field, $(".problem", form), why(error));
    }
    renaming = null;
    change(() => {
      draw();
      say(`<bdi>${esc(old)}</bdi> is now called <bdi>${esc(name)}</bdi>. Its courses keep the topic, under the new name.`);
    });
  }
  /** Leaves the field without saving and puts the cursor back on "Rename". */
  function leave(name) {
    renaming = null;
    drawTopics();
    [...document.querySelectorAll("#topic-list li")].find((row) => row.dataset.topic === name)?.querySelector("[data-rename]")?.focus();
  }

  const admin = $("#admin");
  admin.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const topic = button.closest("[data-topic]")?.dataset.topic;
    if (button.dataset.take) takeOff(Number(button.dataset.take), button);
    else if (button.dataset.allow) allow(Number(button.dataset.allow), button);
    else if (button.dataset.more) {
      const list = button.dataset.more;
      const from = shown[list];
      shown[list] += step;
      drawCourses();
      // The cursor goes to the first course that was added, so a keyboard goes on from there.
      const next = document.querySelectorAll(`#${list}-list > li`)[from];
      (next?.querySelector("a") ?? next?.querySelector("button"))?.focus();
    } else if ("clear" in button.dataset) { $("#q").value = ""; ask({ q: "" }); $("#q").focus(); }
    else if ("rename" in button.dataset) { renaming = topic; quiet(); drawTopics(); const field = $("#rename-field"); field.focus(); field.select(); }
    else if ("leave" in button.dataset) leave(renaming);
    else if ("hide" in button.dataset) setHidden(topic, !store.topics().find((each) => each.name === topic)?.hidden, button);
  });
  admin.addEventListener("submit", (event) => {
    event.preventDefault();
    if (event.target.matches(".rename")) rename(event.target);
  });
  admin.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && event.target.id === "rename-field") { event.stopPropagation(); leave(renaming); }
  });
  admin.addEventListener("input", (event) => {
    if (event.target.matches("#rename-field, #new-topic")) { event.target.removeAttribute("aria-invalid"); $(".problem", event.target.closest("form")).textContent = ""; }
  });

  $("#add").addEventListener("submit", async (event) => {
    event.preventDefault();
    const field = $("#new-topic");
    const name = field.value.trim().replace(/\s+/g, " ");
    const problem = nameProblem(name);
    if (problem) return refuse(field, $("#add-problem"), problem);
    try {
      await shell.busy($("#add-button"), "Adding…", () => store.send(() => store.addTopic(name)));
    } catch (error) {
      return refuse(field, $("#add-problem"), why(error));
    }
    field.value = "";
    change(() => {
      draw();
      say(`<bdi>${esc(name)}</bdi> is a topic now. Authors can pick it, and the catalog shows it.`);
    });
  });

  const box = $("#q");
  box.value = now.q;
  $("#order").value = now.sort;
  let waiting;
  box.addEventListener("input", () => {
    clearTimeout(waiting);
    waiting = setTimeout(() => ask({ q: box.value.trim() }), 150);
  });
  $("#find").addEventListener("submit", (event) => { event.preventDefault(); clearTimeout(waiting); ask({ q: box.value.trim() }); });
  $("#order").addEventListener("change", (event) => ask({ sort: event.target.value }));
  draw();
})();
