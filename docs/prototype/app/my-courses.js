/* My courses: everything the signed-in member wrote, in every state, to filter by state and to order.
   What is asked for is in the address, so Back and Forward work. */
(() => {
  const { esc, initials, calm } = window.proto;
  const { store, shell, covers } = window;
  const $ = (selector, root = document) => root.querySelector(selector);

  const me = shell.needMember();
  if (!me) return;
  // A page that comes back from the browser's memory shows what is true now.
  addEventListener("pageshow", (event) => { if (event.persisted) location.reload(); });

  const states = [["", "All"], ["drafts", "Drafts", "draft"], ["published", "Published", "published"], ["unpublished", "Unpublished", "unpublished"], ["taken-off", "Taken off", "taken-off"]];
  const words = { draft: "Draft", published: "Published", unpublished: "Unpublished", "taken-off": "Taken off" };
  const plural = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;

  /** The member's courses as they wrote them last: for a published course that is their own copy, live or not. */
  const mine = () =>
    store.mine().map((live) => {
      const course = store.working(live.id);
      const lessons = store.lessonsOf(course);
      return { ...course, state: live.state, waiting: store.hasChanges(live.id), lessons: lessons.length, empty: lessons.filter((lesson) => !store.hasText(lesson)).length };
    });

  function asked() {
    const query = new URLSearchParams(location.search);
    return { state: states.find((each) => each[0] === query.get("state"))?.[0] ?? "", order: query.get("order") === "title" ? "title" : "changed" };
  }
  function address(change) {
    const next = { ...asked(), ...change };
    const query = new URLSearchParams();
    if (next.state) query.set("state", next.state);
    if (next.order !== "changed") query.set("order", next.order);
    const text = query.toString();
    return text ? `my-courses.html?${text}` : "my-courses.html";
  }

  function row(course) {
    const count = `${plural(course.lessons, "lesson")}${course.empty ? `, ${course.empty} empty` : ""}`;
    const state = `<span class="state ${course.state}">${words[course.state]}</span>`;
    const live = course.waiting ? "Has changes that are not live" : "";
    const see = course.state === "published" ? `<a class="see" href="course.html?c=${course.id}">See what readers see</a>` : "";
    const title = course.title.trim() || "Untitled course";
    return `<article class="row" style="view-transition-name: m-${course.id}">${covers.thumb({ ...course, title })}
      <div><h3><a href="write.html?c=${course.id}" dir="auto">${esc(title)}</a></h3><p class="small">${state}${count}, changed ${esc(store.ago(course.changed))}${live ? `<span class="live">${live}</span>` : ""} ${see}</p></div>
      ${course.description ? `<p class="about" dir="auto">${esc(course.description)}</p>` : '<p class="about none">No description yet</p>'}
      <span class="cell how">${state}${live ? `<small>${live}</small>` : ""}</span>
      <span class="cell n">${count}</span>
      <span class="cell when">Changed ${esc(store.ago(course.changed))}</span>
      ${see || "<span></span>"}</article>`;
  }

  function draw() {
    const now = asked();
    const all = mine();
    const nothing = all.length === 0;
    $("#bar").hidden = nothing;
    $("#write").hidden = nothing;
    $("#first").hidden = !nothing;
    if (nothing) {
      $("#rows").innerHTML = "";
      $("#none-here").hidden = true;
      // The card beside the invitation is the one their course will be.
      $("#first").innerHTML = `<div class="empty"><h2 class="h2">You have not written a course yet</h2><p>A course starts with a title. You can publish it as soon as one lesson has text.</p><a class="button primary" href="write.html">Write a course</a></div>
        <article class="course ghost" aria-hidden="true">${covers.html({ id: 0, cover: "indigo", lessons: 0 })}<h3>Your first course</h3><p class="meta"><span class="avatar">${esc(initials(me.name))}</span><bdi class="name">${esc(me.name)}</bdi></p></article>`;
      return;
    }
    const kind = states.find((each) => each[0] === now.state);
    const found = all
      .filter((course) => !kind[2] || course.state === kind[2])
      .sort((a, b) => (now.order === "title" ? a.title.localeCompare(b.title, "en", { sensitivity: "base" }) : b.changed - a.changed));
    $("#tabs").innerHTML = states
      .map(([value, label, state]) => `<a data-go href="${esc(address({ state: value }))}" aria-current="${now.state === value}">${label}<small>${all.filter((course) => !state || course.state === state).length}</small></a>`)
      .join("");
    $("#order").value = now.order;
    $("#rows").innerHTML = found.map(row).join("");
    const none = $("#none-here");
    none.hidden = found.length > 0;
    none.innerHTML = found.length ? "" : `<p>${{ drafts: "You have no drafts.", published: "None of your courses is published.", unpublished: "None of your courses is unpublished.", "taken-off": "None of your courses was taken off." }[now.state]}</p><a class="button" data-go href="${esc(address({ state: "" }))}">Show all ${all.length === 1 ? "courses" : `${all.length} courses`}</a>`;
    document.title = `${kind[0] ? `${kind[1]} · ` : ""}My courses · Patria Learn`;
  }

  const change = (work) => (!calm() && document.startViewTransition ? document.startViewTransition(work) : work());
  function go(to) {
    history.pushState(null, "", to);
    change(draw);
  }
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-go]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
    event.preventDefault();
    go(link.getAttribute("href"));
  });
  $("#order").addEventListener("change", (event) => go(address({ order: event.target.value })));
  addEventListener("popstate", () => change(draw));

  // What the page before did here, said once: "Deleted …".
  try {
    const said = sessionStorage.getItem("proto-said");
    if (said) { $("#answer").textContent = said; sessionStorage.removeItem("proto-said"); }
  } catch {}
  draw();
})();
