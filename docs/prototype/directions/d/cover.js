/* Direction D, the cover step of writing a course: choose a picture, drag it to the part that should show, zoom, save.
   Nothing is sent anywhere: the picture is made at most 1600 px wide, as the site does, and kept in this browser. */
(() => {
  const SITE = window.SITE;
  const { esc, initials } = window.proto;
  const covers = window.covers;
  const $ = (selector) => document.querySelector(selector);

  const modeButton = $("#mode");
  const nameMode = () => modeButton.setAttribute("aria-label", window.proto.mode === "dark" ? "Switch to light" : "Switch to dark");
  modeButton.addEventListener("click", () => { window.proto.toggleMode(); nameMode(); });
  nameMode();

  const asked = Number(new URLSearchParams(location.search).get("course"));
  const course = SITE.courses.find((each) => each.id === asked) ?? SITE.courses.find((each) => each.id === 39) ?? SITE.courses[0];
  /** The site's limit for one picture. */
  const most = 10_000_000;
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
  $("#course-title").textContent = course.title;
  $("#me").textContent = initials(course.author);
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
    $("#as-card").innerHTML = `<article class="course">${covers.html(course, shown)}<h3 dir="auto">${esc(course.title)}</h3>${course.description ? `<p class="about" dir="auto">${esc(course.description)}</p>` : ""}<p class="meta"><span class="avatar" aria-hidden="true">${esc(initials(course.author))}</span><bdi class="name">${esc(course.author)}</bdi><span class="tags">${esc(course.level)}</span></p></article>`;
    $("#as-row").innerHTML = `<article class="row">${covers.thumb(course, shown)}<div><h3 dir="auto">${esc(course.title)}</h3><p class="small">${esc(course.level)}, ${course.lessons} ${course.lessons === 1 ? "lesson" : "lessons"}, <bdi>${esc(course.author)}</bdi></p></div></article>`;
    if (!has) $("#where").textContent = "";
    place();
  }
  const changed = () => { $("#saved").textContent = ""; };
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

  $("#save").addEventListener("click", () => {
    const button = $("#save");
    button.disabled = true;
    button.textContent = "Saving…";
    $("#saved").textContent = "";
    // The wait stands in for the server.
    setTimeout(() => {
      const kept = covers.keep(course.id, { pair: state.pair, src: state.picture?.src ?? null, x: state.picture?.x, y: state.picture?.y, z: state.picture?.z });
      button.disabled = false;
      button.textContent = "Save cover";
      $("#saved").innerHTML = kept
        ? `Saved. <a href="catalog.html?topic=${encodeURIComponent(course.topic)}">See it in the catalog</a>`
        : "This prototype keeps pictures in the browser, and this one does not fit there. On the site it would be saved.";
    }, 500);
  });
  $("#reset").addEventListener("click", () => { covers.forget(course.id); load(); problem(""); draw(); $("#saved").textContent = "The first cover is back."; });
  new ResizeObserver(() => $("#default").style.setProperty("--k", frame.clientWidth / 304)).observe(frame);
  photo.addEventListener("load", place);
  draw();
})();
