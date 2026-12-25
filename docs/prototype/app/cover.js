/* The cover step of writing a course: choose a picture, drag it to the part that should show, zoom, save.
   Nothing is sent anywhere: the picture is made at most 1600 px wide, as the site does, and kept in this browser.
   Without a picture the cover is one of the four default covers; which one is the course's own `cover`. */
(() => {
  const { esc, initials } = window.proto;
  const { store, shell, covers } = window;
  const $ = (selector) => document.querySelector(selector);

  const me = shell.needMember();
  if (!me) return;
  addEventListener("pageshow", (event) => { if (event.persisted) location.reload(); });

  const id = Number(shell.param("c"));
  const working = store.working(id);
  if (!working || working.author !== me.name) {
    // Anyone but the author: says so, and shows the ways out.
    const found = store.get(id);
    const box = $("#refused");
    box.hidden = false;
    document.title = "Not your course · Patria Learn";
    box.innerHTML = found?.state === "published"
      ? `<h1 class="title">Only its author can change this cover</h1><p><bdi>${esc(found.title)}</bdi> was written by <bdi>${esc(found.author)}</bdi>.</p><p class="ways"><a class="button primary" href="my-courses.html">Go to my courses</a><a class="button" href="course.html?c=${found.id}">Read the course</a></p>`
      : `<h1 class="title">There is no course of yours here</h1><p>It may have been deleted, or it belongs to another member.</p><p class="ways"><a class="button primary" href="my-courses.html">Go to my courses</a><a class="button" href="catalog.html">Go to the catalog</a></p>`;
    return;
  }
  $("#step").hidden = false;
  /** The course as a card needs it: with the number of lessons a reader gets. */
  const course = { ...working, title: working.title.trim() || "Untitled course", lessons: store.lessonsOf(working).filter(store.hasText).length };
  /** The site's limit for one picture. */
  const most = store.limits.imageBytes;
  const widest = 1600;
  const frame = $("#frame");
  const photo = $("#photo");
  const clamp = (n, low = 0, high = 100) => Math.min(high, Math.max(low, n));

  let state;
  function load() {
    const now = covers.of(course);
    state = { pair: now.pair, picture: now.picture ? { x: 50, y: 50, z: 1, ...now.picture } : undefined };
  }
  load();
  document.title = `Cover of ${course.title} · Patria Learn`;
  $("#course-title").textContent = course.title;
  $("#course-link").href = `write.html?c=${id}`;
  frame.style.viewTransitionName = `cover-${id}`;
  $("#pair-list").innerHTML = Object.entries(covers.pairs)
    .map(([pair, name]) => `<label><input type="radio" name="pair" value="${pair}"><span class="cover ${pair}" aria-hidden="true"><span class="leaf"></span></span><span class="sr">${esc(name)}</span></label>`)
    .join("");

  /** Moves the picture in the frame and in both previews, without drawing anything again. */
  function place() {
    if (!state.picture) return;
    const css = covers.place(state.picture);
    for (const img of document.querySelectorAll("#photo, #as-card img, #as-row img")) img.style.cssText = css;
    $("#where").textContent = `Showing ${Math.round(state.picture.x)}% across and ${Math.round(state.picture.y)}% down, zoom ${Number(state.picture.z).toFixed(1)}.`;
  }
  function draw() {
    const has = Boolean(state.picture);
    frame.classList.toggle("has", has);
    photo.hidden = !has;
    if (has && photo.getAttribute("src") !== state.picture.src) photo.src = state.picture.src;
    const plain = $("#default");
    plain.hidden = has;
    plain.innerHTML = has ? "" : covers.html(course, { pair: state.pair });
    plain.style.setProperty("--k", frame.clientWidth / 304);
    $("#drop").hidden = has;
    $("#zoom-row").hidden = !has;
    $("#remove").hidden = !has;
    $("#pairs").hidden = has;
    $("#choose").textContent = has ? "Choose another picture" : "Choose a picture";
    $("#hint").textContent = has ? "Drag the picture to the part that should show. The arrow keys move it too." : "Drop a picture on the cover, or choose one.";
    $("#zoom").value = state.picture?.z ?? 1;
    for (const radio of document.querySelectorAll("#pair-list input")) radio.checked = radio.value === state.pair;
    const shown = { pair: state.pair, picture: state.picture };
    const tags = [course.topic, course.level].filter(Boolean).join(", ");
    $("#as-card").innerHTML = `<article class="course">${covers.html(course, shown)}<h3 dir="auto">${esc(course.title)}</h3>${course.description ? `<p class="about" dir="auto">${esc(course.description)}</p>` : ""}<p class="meta"><span class="avatar" aria-hidden="true">${esc(initials(course.author))}</span><bdi class="name">${esc(course.author)}</bdi><span class="tags">${esc(tags)}</span></p></article>`;
    $("#as-row").innerHTML = `<article class="row">${covers.thumb(course, shown)}<div><h3 dir="auto">${esc(course.title)}</h3><p class="small">${esc(course.level)}, ${course.lessons} ${course.lessons === 1 ? "lesson" : "lessons"}, <bdi>${esc(course.author)}</bdi></p></div></article>`;
    if (!has) $("#where").textContent = "";
    place();
  }
  const saved = $("#saved");
  const changed = () => { saved.textContent = ""; saved.className = ""; };
  function problem(text) {
    $("#problem").textContent = text;
    $("#problem").hidden = !text;
  }

  /** How far the picture reaches past the frame, in px: that is the room there is to drag. */
  function room() {
    const scale = Math.max(frame.clientWidth / photo.naturalWidth, frame.clientHeight / photo.naturalHeight) * state.picture.z;
    return [photo.naturalWidth * scale - frame.clientWidth, photo.naturalHeight * scale - frame.clientHeight];
  }
  let from;
  frame.addEventListener("pointerdown", (event) => {
    if (!state.picture || event.button) return;
    frame.setPointerCapture(event.pointerId);
    from = { px: event.clientX, py: event.clientY, x: state.picture.x, y: state.picture.y };
    frame.classList.add("dragging");
  });
  frame.addEventListener("pointermove", (event) => {
    if (!from) return;
    const [wide, tall] = room();
    // The picture follows the pointer: dragging it right shows more of its left side.
    if (wide > 1) state.picture.x = clamp(from.x - ((event.clientX - from.px) / wide) * 100);
    if (tall > 1) state.picture.y = clamp(from.y - ((event.clientY - from.py) / tall) * 100);
    place();
  });
  const drop = () => { if (from) changed(); from = undefined; frame.classList.remove("dragging"); };
  frame.addEventListener("pointerup", drop);
  frame.addEventListener("pointercancel", drop);
  frame.addEventListener("click", () => { if (!state.picture) $("#file").click(); });
  frame.addEventListener("keydown", (event) => {
    if (!state.picture) { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); $("#file").click(); } return; }
    const step = event.shiftKey ? 10 : 2;
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[event.key];
    if (moves) {
      event.preventDefault();
      state.picture.x = clamp(state.picture.x + moves[0]);
      state.picture.y = clamp(state.picture.y + moves[1]);
    } else if (event.key === "+" || event.key === "=" || event.key === "-") {
      event.preventDefault();
      state.picture.z = clamp(state.picture.z + (event.key === "-" ? -0.1 : 0.1), 1, 3);
      $("#zoom").value = state.picture.z;
    } else return;
    changed();
    place();
  });
  $("#zoom").addEventListener("input", (event) => { state.picture.z = Number(event.target.value); changed(); place(); });

  /** Takes a file as the cover: checks it, makes it at most 1600 px wide and puts it in the middle. */
  function take(file) {
    problem("");
    if (!file) return;
    if (!file.type.startsWith("image/")) return problem("That file is not a picture.");
    if (file.size > most) return problem("That picture is over 10 MB. Choose a smaller one.");
    const address = URL.createObjectURL(file);
    const read = new Image();
    read.onload = () => {
      const scale = Math.min(1, widest / read.naturalWidth);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(read.naturalWidth * scale);
      canvas.height = Math.round(read.naturalHeight * scale);
      const pen = canvas.getContext("2d");
      pen.fillStyle = "#fff";
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.drawImage(read, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(address);
      state.picture = { src: canvas.toDataURL("image/jpeg", 0.82), x: 50, y: 50, z: 1 };
      changed();
      draw();
      frame.focus();
    };
    read.onerror = () => { URL.revokeObjectURL(address); problem("That file could not be read as a picture."); };
    read.src = address;
  }
  $("#choose").addEventListener("click", () => $("#file").click());
  $("#file").addEventListener("change", (event) => { take(event.target.files[0]); event.target.value = ""; });
  frame.addEventListener("dragover", (event) => { event.preventDefault(); frame.classList.add("over"); });
  frame.addEventListener("dragleave", () => frame.classList.remove("over"));
  frame.addEventListener("drop", (event) => { event.preventDefault(); frame.classList.remove("over"); take(event.dataTransfer.files[0]); });
  $("#remove").addEventListener("click", () => { state.picture = undefined; problem(""); changed(); draw(); $("#choose").focus(); });
  $("#pair-list").addEventListener("change", (event) => { state.pair = event.target.value; changed(); draw(); });

  $("#save").addEventListener("click", async () => {
    changed();
    try {
      // The default cover is the course's own; the picture and where it sits are kept beside it.
      const kept = await shell.busy($("#save"), "Saving…", () =>
        store.send(() => {
          const now = store.working(id);
          if (now.cover !== state.pair) store.keep(id, { ...now, cover: state.pair });
          return covers.keep(id, { pair: state.pair, src: state.picture?.src ?? null, x: state.picture?.x, y: state.picture?.y, z: state.picture?.z });
        }));
      saved.innerHTML = kept
        ? `Saved. <a href="write.html?c=${id}">Back to the course</a>`
        : `This prototype keeps pictures in the browser, and this one does not fit there. On the site it would be saved. <a href="write.html?c=${id}">Back to the course</a>`;
    } catch (error) {
      saved.className = "bad";
      saved.textContent = shell.why(error);
    }
  });
  $("#reset").addEventListener("click", () => { covers.forget(id); load(); problem(""); draw(); saved.className = ""; saved.textContent = "The first cover is back."; });
  new ResizeObserver(() => $("#default").style.setProperty("--k", frame.clientWidth / 304)).observe(frame);
  photo.addEventListener("load", place);
  draw();
})();
