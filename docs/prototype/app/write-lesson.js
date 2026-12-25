/* Writing a lesson: write-lesson.html?c=<course id>&l=<lesson id>, for the course's author only.
   The page is the lesson as readers get it. The text is a contenteditable with no library under it:
   - what is saved is clean HTML of a few tags only (see `blocks` and `inline`): p, h2, h3, ul, ol, li, pre, code,
     aside.callout, a[href], strong, em, br, figure, img[src][alt], figcaption, div.video[data-href];
   - the same cleaner reads a saved lesson, what is pasted and what is dropped, so nothing else can get in;
   - a picture and a video are islands in the text (contenteditable=false) with their own fields; what they need to be
     edited (marked data-ui) is never saved;
   - undo and redo are the page's own (snapshots), because the browser's forget everything a script changed.
   It saves by itself a second after the last key, through store.send, and keeps what was typed when that fails. */
(() => {
  const { esc } = window.proto;
  const store = window.store;
  const shell = window.shell;
  const $ = (selector, from = document) => from.querySelector(selector);
  const me = shell.needMember();
  if (!me) return;

  const c = Number(shell.param("c"));
  const l = Number(shell.param("l"));
  const live = store.get(c);
  const editor = (lesson) => `write-lesson.html?c=${c}&l=${lesson}`;

  /** Says why there is nothing to write here, with a way out. */
  function refuse(title, text, ways) {
    $("#refused").hidden = false;
    $("#refused").innerHTML = `<h2 class="title">${esc(title)}</h2><p>${text}</p><p class="ways">${ways}</p>`;
    document.title = `${title} · Patria Learn`;
  }
  // A draft never leaks: someone else's course that is not published is said to be not there at all.
  if (!live || (live.author !== me.name && live.state !== "published")) return refuse("There is no course of yours here", "It may have been deleted, or it belongs to another member.", '<a class="button primary" href="my-courses.html">Go to my courses</a><a class="button" href="catalog.html">Go to the catalog</a>');
  if (live.author !== me.name) return refuse("Only its author can write this course", `<bdi>${esc(live.title)}</bdi> was written by <bdi>${esc(live.author)}</bdi>. You can read it.`, `<a class="button primary" href="course.html?c=${c}">Read the course</a><a class="button" href="my-courses.html">My courses</a>`);

  let course = store.working(c);
  const flat = (from) => from.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({ lesson, chapter })));
  const placeOf = (from) => { const list = flat(from); const at = list.findIndex((each) => each.lesson.id === l); return at < 0 ? null : { ...list[at], at, of: list.length, next: list[at + 1]?.lesson }; };
  const place = placeOf(course);
  if (!place) return refuse("This lesson is not in the course", `<bdi>${esc(course.title)}</bdi> has no such lesson. It may have been deleted.`, `<a class="button primary" href="write.html?c=${c}">Back to the course</a><a class="button" href="my-courses.html">My courses</a>`);

  // ---------- The cleaner: any HTML in, the few tags a lesson is made of out ----------
  const DROP = new Set(["SCRIPT", "STYLE", "HEAD", "META", "LINK", "TITLE", "NOSCRIPT", "TEMPLATE", "IFRAME", "OBJECT", "EMBED", "SVG", "MATH", "AUDIO", "VIDEO", "CANVAS", "INPUT", "BUTTON", "SELECT", "TEXTAREA", "HR"]);
  const BOXES = new Set(["DIV", "SECTION", "ARTICLE", "MAIN", "HEADER", "FOOTER", "NAV", "BLOCKQUOTE", "TABLE", "THEAD", "TBODY", "TFOOT", "TR", "TD", "TH", "DL", "DT", "DD", "FIGCAPTION", "DETAILS", "SUMMARY", "CENTER", "ADDRESS", "FIELDSET", "FORM", "LI", "P", "CAPTION"]);
  const blockish = "p,div,h1,h2,h3,h4,h5,h6,ul,ol,pre,aside,figure,img,table,blockquote,section,article,li";
  const text = (words) => String(words).replace(/\u200b/g, "").replace(/[\s\u00a0]+/g, " ").replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]);
  const attr = (value) => String(value).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  const trim = (html) => html.replace(/^(\s|<br>)+|(\s|<br>)+$/g, "");
  const skip = (el) => DROP.has(el.tagName) || el.hasAttribute("data-ui");

  /** An address a link may go to, or null. "example.com" becomes https://example.com. */
  function linkTo(raw) {
    const address = String(raw ?? "").trim();
    if (!address || /\s/.test(address)) return null;
    if (/^(https?:\/\/[^/]+|mailto:[^@]+@.+)/i.test(address)) return address;
    if (/^[a-z][a-z0-9+.-]*:/i.test(address)) return null;
    if (/^[/#]/.test(address)) return address;
    if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]{2,}$/.test(address)) return `mailto:${address}`;
    if (/^[^\s/@]+\.[^\s/@]{2,}(\/|$)/.test(address)) return `https://${address}`;
    return null;
  }
  /** The address of a YouTube video, written one way, or null for anything else. */
  function videoAt(raw) {
    const address = String(raw ?? "").trim();
    if (!address || /\s/.test(address)) return null;
    let url;
    try { url = new URL(/^https?:\/\//i.test(address) ? address : `https://${address}`); } catch { return null; }
    const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
    const id = host === "youtu.be" ? url.pathname.split("/")[1] : host === "youtube.com" || host === "youtube-nocookie.com" ? url.searchParams.get("v") ?? /^\/(?:embed|shorts|live|v)\/([^/?]+)/.exec(url.pathname)?.[1] : null;
    return id && /^[\w-]{6,20}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
  }
  /** A video's address as people read it: without the https://www. */
  const shownAt = (href) => String(href ?? "").replace(/^https:\/\/(www\.)?/, "");
  /** A picture may only be one made here (a data address) or one of the site's own. Never one from another host. */
  const pictureAt = (src) => (/^data:image\/(jpeg|png|gif|webp);base64,[a-z0-9+/=]+$/i.test(src ?? "") || /^(\/(?!\/)|\.\.?\/)[^\s"<>]*$/.test(src ?? "") ? src : null);

  /** The inline part of one node. `styled` is for pasted text, where a span may say bold or italic in its style. */
  function inlineOf(node, on) {
    if (node.nodeType === 3) return text(node.nodeValue);
    if (node.nodeType !== 1 || skip(node)) return "";
    const tag = node.tagName;
    if (tag === "BR") return "<br>";
    if (tag === "IMG") return "";
    if (tag === "CODE" || tag === "KBD" || tag === "SAMP" || tag === "TT") { const words = text(node.textContent); return words.trim() ? `<code>${words}</code>` : words; }
    const weight = node.style?.fontWeight;
    const plain = weight === "normal" || weight === "400";
    let bold = (tag === "STRONG" || tag === "B") && !plain;
    let italic = tag === "EM" || tag === "I";
    if (on.styled && tag === "SPAN") { bold = weight === "bold" || Number(weight) >= 600; italic = node.style.fontStyle === "italic"; }
    if (tag === "A") {
      const href = linkTo(node.getAttribute("href"));
      const inside = inline(node, { ...on, a: true });
      return href && !on.a && inside.trim() ? `<a href="${attr(href)}">${inside}</a>` : inside;
    }
    let inside = inline(node, { ...on, strong: on.strong || bold, em: on.em || italic });
    if (BOXES.has(tag) || tag === "UL" || tag === "OL" || /^H[1-6]$/.test(tag)) return `<br>${trim(inside)}<br>`;
    if (!inside.trim()) return inside;
    if (italic && !on.em) inside = `<em>${inside}</em>`;
    if (bold && !on.strong) inside = `<strong>${inside}</strong>`;
    return inside;
  }
  const inline = (node, on = {}) => [...node.childNodes].map((child) => inlineOf(child, on)).join("").replace(/(<br>){3,}/g, "<br><br>");

  const codeOf = (pre) => {
    const copy = pre.cloneNode(true);
    for (const br of copy.querySelectorAll("br")) br.replaceWith("\n");
    for (const line of copy.querySelectorAll("div, p")) line.append("\n");
    return copy.textContent.replace(/\u200b/g, "").replace(/\r/g, "").replace(/\s+$/, "");
  };
  function listOf(list, on) {
    const items = [];
    for (const child of list.children) {
      if (child.tagName === "UL" || child.tagName === "OL") { const nested = listOf(child, on); if (nested) items.push(items.length ? items.pop() + nested : nested); continue; }
      if (skip(child)) continue;
      let words = "";
      let nested = "";
      for (const part of child.childNodes) {
        if (part.nodeType === 1 && (part.tagName === "UL" || part.tagName === "OL")) nested += listOf(part, on);
        else words += inlineOf(part, on);
      }
      words = trim(words);
      if (words || nested) items.push(words + nested);
    }
    const tag = list.tagName.toLowerCase();
    return items.length ? `<${tag}>${items.map((item) => `<li>${item}</li>`).join("")}</${tag}>` : "";
  }
  const figureOf = (img, caption) => {
    const src = pictureAt(img.getAttribute("src"));
    if (!src) return "";
    const words = caption ? trim(inline(caption)) : "";
    return `<figure><img src="${attr(src)}" alt="${attr((img.getAttribute("alt") ?? "").trim())}">${words ? `<figcaption>${words}</figcaption>` : ""}</figure>`;
  };
  /** The blocks of a lesson, from whatever is in `from`. Text that stands loose becomes a paragraph. */
  function blocks(from, on = {}) {
    let out = "";
    let loose = "";
    const flush = () => { const words = trim(loose); if (words) out += `<p>${words}</p>`; loose = ""; };
    for (const node of from.childNodes) {
      if (node.nodeType === 3) { loose += text(node.nodeValue); continue; }
      if (node.nodeType !== 1 || skip(node)) continue;
      const tag = node.tagName;
      if (tag === "UL" || tag === "OL") { flush(); out += listOf(node, on); }
      else if (tag === "PRE") { flush(); const code = codeOf(node); if (code) out += `<pre><code>${code.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch])}</code></pre>`; }
      else if (/^H[1-6]$/.test(tag)) { flush(); const words = trim(inline(node, { ...on, strong: true })); const h = tag < "H3" ? "h2" : "h3"; if (words) out += `<${h}>${words}</${h}>`; }
      else if (tag === "ASIDE") { flush(); const words = trim(inline(node, on)); if (words) out += `<aside class="callout">${words}</aside>`; }
      else if (tag === "FIGURE") { flush(); const img = $("img", node); out += img ? figureOf(img, $("figcaption", node)) : blocks(node, on); }
      else if (tag === "IMG") { flush(); out += figureOf(node); }
      else if (tag === "DIV" && node.classList.contains("video")) { flush(); const href = videoAt(node.dataset.href); if (href) out += `<div class="video" data-href="${attr(href)}">${text(shownAt(href))}</div>`; }
      else if (BOXES.has(tag)) {
        flush();
        if (node.querySelector(blockish) || tag !== "P") out += blocks(node, on);
        else { const words = trim(inline(node, on)); if (words) out += `<p>${words}</p>`; }
      } else loose += inlineOf(node, on);
    }
    flush();
    return out;
  }
  /** Clean lesson HTML from any HTML. */
  function clean(html, on) {
    const page = new DOMParser().parseFromString(`<!doctype html><body>${html}`, "text/html");
    return blocks(page.body, on);
  }

  // ---------- The page ----------
  const root = $("#text");
  const title = $("#title");
  const sheet = $("#sheet");
  const side = $("#side");
  const problem = $("#problem");
  const menu = $("#menu");
  const line = shell.saving($("#saving"));
  const published = live.state === "published";
  const states = { draft: "Draft", published: "Published", unpublished: "Unpublished", "taken-off": "Taken off the catalog" };
  $("#grid").hidden = false;
  // With the keyboard, "Skip to the lesson" goes past the outline, straight to the title.
  $(".skip").href = "#title";
  // Only once something of this course waits to be shown to readers.
  const waiting = () => { $("#not-live").hidden = !(published && store.hasChanges(c)); };
  waiting();
  $("#back").href = `write.html?c=${c}`;
  $("#see").href = `lesson.html?c=${c}&l=${l}`;
  title.value = place.lesson.title ?? "";
  title.maxLength = store.limits.title;
  // Coming from the course's page, the lesson's row there becomes this title.
  if (!window.proto.calm()) title.style.viewTransitionName = `l-${String(l).replace(/[^\w-]/g, "")}`;
  $("#where").innerHTML = `Lesson ${place.at + 1} of ${place.of}, <bdi>${esc(place.chapter.title)}</bdi>`;

  const named = () => title.value.trim();
  function drawNames() {
    const name = named();
    document.title = `${name || "Untitled lesson"} · Writing · Patria Learn`;
    $("#crumbs").innerHTML = `<a href="my-courses.html">My courses</a><span aria-hidden="true">/</span><a class="ed-name" href="write.html?c=${c}"><bdi>${esc(course.title)}</bdi></a><span aria-hidden="true">/</span><span class="ed-name" aria-current="page"><bdi>${esc(name || "Untitled lesson")}</bdi></span>`;
    const mine = $("#outline a[aria-current] .name");
    if (mine) { mine.textContent = name || "Untitled lesson"; mine.classList.toggle("untitled", !name); }
    $("#title-problem").hidden = Boolean(name) || document.activeElement === title;
  }
  function drawOutline() {
    let n = 0;
    $("#outline").innerHTML = `
      <div class="ed-course"><a href="write.html?c=${c}"><bdi>${esc(course.title)}</bdi></a><span class="state ${esc(live.state)}">${states[live.state] ?? ""}</span></div>
      <div class="ed-list" id="list">${course.chapters.map((chapter, at) => `
        <h3 class="ed-chapter" dir="auto">${esc(chapter.title)}</h3>
        <ol>${chapter.lessons.map((lesson) => {
          n += 1;
          const mine = lesson.id === l;
          const name = mine ? named() : (lesson.title ?? "").trim();
          const empty = mine ? !serialize() : !store.hasText(lesson);
          return `<li><a href="${editor(lesson.id)}"${mine ? ' aria-current="page"' : ""}><span class="n">${n}</span><bdi class="name${name ? "" : " untitled"}">${esc(name || "Untitled lesson")}</bdi><small${empty ? "" : " hidden"}>Empty</small></a></li>`;
        }).join("")}</ol>
        <button type="button" class="button small quiet ed-add" data-add="${at}">Add a lesson</button>`).join("")}
      </div>
      <p class="answer bad" id="outline-answer" role="alert"></p>`;
    // The current lesson is in view, also among a hundred, without moving the page itself.
    const list = $("#list");
    const mine = $("a[aria-current]", list);
    if (mine) list.scrollTop = mine.offsetTop - list.offsetTop - list.clientHeight / 2 + mine.offsetHeight / 2;
  }
  function drawNext() {
    const next = placeOf(course)?.next;
    $("#next").hidden = !next;
    if (next) { $("#next").href = editor(next.id); $("#next").title = next.title ?? ""; }
    $("#next-add").hidden = Boolean(next) || !$("#next-form").hidden;
  }

  // ---------- The text: reading a saved lesson into the page ----------
  /** Gives clean blocks what the page needs to edit them: a direction of their own, and the fields of a picture and a video. */
  function dress(from = root) {
    for (const el of from.querySelectorAll("p, h2, h3, li, aside, figcaption")) if (!el.closest("[data-ui]") && el.getAttribute("dir") !== "auto") el.setAttribute("dir", "auto");
    for (const pre of from.querySelectorAll("pre")) {
      pre.setAttribute("spellcheck", "false");
      let code = pre.firstElementChild;
      if (pre.childNodes.length !== 1 || code?.tagName !== "CODE" || code.childElementCount) {
        const lines = codeOf(pre);
        const had = pre.contains(document.getSelection().anchorNode);
        code = document.createElement("code");
        code.textContent = `${lines}\n`;
        pre.replaceChildren(code);
        if (had) document.getSelection().collapse(code.firstChild, lines.length);
      }
      // A last line break does not show, so the code always ends in one more than it has.
      if (!code.textContent.endsWith("\n")) code.append("\n");
    }
    for (const figure of from.querySelectorAll("figure")) {
      const img = $("img", figure);
      if (!img) { figure.remove(); continue; }
      if (figure.isContentEditable !== false || !$("[data-ui]", figure)) {
        const caption = $("figcaption", figure) ?? document.createElement("figcaption");
        const alt = img.getAttribute("alt") ?? "";
        figure.replaceChildren(img, caption);
        figure.insertAdjacentHTML("beforeend", `<div class="ed-pic" data-ui><label>What the picture shows, for people who can't see it<input class="input" type="text" maxlength="300" dir="auto" value="${attr(alt)}"></label><button type="button" class="button small" data-remove>Remove the picture</button></div>`);
        figure.setAttribute("contenteditable", "false");
        figure.setAttribute("tabindex", "0");
        figure.setAttribute("role", "group");
        figure.setAttribute("aria-label", "Picture. Backspace removes it.");
        img.setAttribute("draggable", "false");
        caption.setAttribute("contenteditable", "true");
        caption.setAttribute("tabindex", "0");
        caption.setAttribute("role", "textbox");
        caption.setAttribute("aria-label", "Caption");
        caption.setAttribute("dir", "auto");
        caption.dataset.placeholder = "A caption, if the picture needs one";
      }
    }
    for (const video of from.querySelectorAll("div.video")) {
      if ($("[data-ui]", video)) continue;
      const shown = shownAt(video.dataset.href);
      video.setAttribute("contenteditable", "false");
      video.setAttribute("tabindex", "0");
      video.setAttribute("role", "group");
      video.setAttribute("aria-label", `YouTube video, ${shown}. Backspace removes it.`);
      video.innerHTML = `<span class="play" data-ui aria-hidden="true"></span><span data-ui dir="ltr">${esc(shown)}</span><button type="button" class="button small" data-ui data-remove>Remove the video</button>`;
    }
  }
  const make = (html) => { const box = document.createElement("div"); box.innerHTML = html; dress(box); return box; };
  const paragraph = () => { const p = document.createElement("p"); p.setAttribute("dir", "auto"); p.append(document.createElement("br")); return p; };
  const isIsland = (el) => el?.nodeType === 1 && el.matches("figure, div.video");
  const said = (el) => el.textContent.replace(/\u200b/g, "");
  const blank = (el) => !said(el).trim() && !el.querySelector("img");
  /** Nothing written yet: one empty line. */
  function isEmpty() { return root.children.length <= 1 && (!root.firstElementChild || (root.firstElementChild.tagName === "P" && blank(root.firstElementChild))); }
  /** The lesson's text as it is saved. */
  const serialize = () => blocks(root);

  root.innerHTML = clean(store.textOf(place.lesson));
  dress();
  if (!root.firstChild) root.append(paragraph());
  try { document.execCommand("defaultParagraphSeparator", false, "p"); document.execCommand("styleWithCSS", false, false); } catch {}

  // ---------- Where the cursor is ----------
  const selection = () => document.getSelection();
  const within = (node) => Boolean(node) && node !== root && root.contains(node);
  const current = () => { const now = selection(); return now.rangeCount && (within(now.anchorNode) || now.anchorNode === root) ? now.getRangeAt(0) : null; };
  const elementOf = (node) => (node?.nodeType === 1 ? node : node?.parentElement);
  const up = (node, selector) => { const found = elementOf(node)?.closest(selector); return found && within(found) ? found : null; };
  /** The line the cursor is in: a paragraph, a heading, a list item, a code block, a callout or a caption. */
  const holderOf = (node) => up(node, "p, h2, h3, li, pre, aside, figcaption");
  /** The block of the lesson a node is in: a child of the text itself. */
  const topOf = (node) => { let el = node; while (el && el.parentNode !== root) el = el.parentNode; return el?.nodeType === 1 ? el : null; };
  function put(node, offset = 0, toNode = node, toOffset = offset) {
    // A caption is a small text of its own inside its picture: the cursor needs the focus to be there.
    const host = up(node, "figcaption") ?? root;
    if (document.activeElement !== host) host.focus({ preventScroll: true });
    selection().setBaseAndExtent(node, offset, toNode, toOffset);
  }
  function putStart(el) {
    if (isIsland(el)) return el.focus();
    if (el.matches("ul, ol")) el = $("li", el) ?? el;
    if (el.matches("pre")) { const code = el.firstElementChild; return put(code.firstChild ?? code, 0); }
    put(el, 0);
  }
  function putEnd(el) {
    if (isIsland(el)) return el.focus();
    if (el.matches("ul, ol")) el = [...el.querySelectorAll("li")].at(-1) ?? el;
    if (el.matches("pre")) {
      const code = el.firstElementChild;
      code.normalize();
      const last = code.lastChild;
      return last?.nodeType === 3 ? put(last, last.data.length - (last.data.endsWith("\n") ? 1 : 0)) : put(code, 0);
    }
    put(el, el.lastChild?.nodeName === "BR" ? el.childNodes.length - 1 : el.childNodes.length);
  }
  /** What is before, or after, the cursor in its line. */
  const partOf = (holder, range, before) => { const part = document.createRange(); part.selectNodeContents(holder); if (before) part.setEnd(range.startContainer, range.startOffset); else part.setStart(range.endContainer, range.endOffset); return part.cloneContents(); };
  const atStart = (holder, range) => { const part = partOf(holder, range, true); return !said(part) && !part.querySelector("br, img"); };
  const atEnd = (holder, range) => { const part = partOf(holder, range, false); return !said(part).replace(/\n$/, "") && part.querySelectorAll("br").length <= 1 && !part.querySelector("img"); };
  const endsInBreak = (part) => { let node = part.lastChild; while (node && ((node.nodeType === 3 && !node.data.replace(/\u200b/g, "")) || (node.nodeType === 1 && node.tagName !== "BR" && !node.lastChild))) node = node.previousSibling; while (node?.nodeType === 1 && node.tagName !== "BR" && node.lastChild) node = node.lastChild; return node?.nodeName === "BR"; };

  /** The last place the cursor was in the text, for a button that took the focus away. */
  let lastRange = null;
  function noteCursor() {
    const range = current();
    if (range && !up(range.startContainer, "[data-ui]")) { lastRange = range.cloneRange(); drawState(); }
    if (menu.dataset.from === "slash" && slashWords() === null) closeMenu();
  }
  document.addEventListener("selectionchange", noteCursor);
  // The browser tells of a moved cursor a moment later: after a key or a press the buttons are right at once.
  root.addEventListener("keyup", noteCursor);
  root.addEventListener("mouseup", noteCursor);
  /** Puts the cursor back in the text. */
  function back() {
    const range = current();
    if (range && root.contains(document.activeElement) && !up(range.startContainer, "[data-ui]")) return range;
    if (lastRange && (within(lastRange.startContainer) || lastRange.startContainer === root)) { put(lastRange.startContainer, lastRange.startOffset, lastRange.endContainer, lastRange.endOffset); return current(); }
    putEnd(root.lastElementChild);
    return current();
  }

  // ---------- Undo and redo ----------
  const path = (node) => { const steps = []; for (let at = node; at !== root; at = at.parentNode) steps.unshift([...at.parentNode.childNodes].indexOf(at)); return steps; };
  const follow = (steps) => steps.reduce((at, step) => at?.childNodes[step], root);
  const where = () => { const now = selection(); return now.rangeCount && root.contains(now.anchorNode) && root.contains(now.focusNode) ? { a: path(now.anchorNode), ao: now.anchorOffset, f: path(now.focusNode), fo: now.focusOffset } : null; };
  const lengthOf = (node) => (node.nodeType === 3 ? node.data.length : node.childNodes.length);
  const past = { undo: [], redo: [], now: null, kind: "", at: 0 };
  const snap = () => ({ html: root.innerHTML, at: where() });
  /** Remembers the text as it is now. Letters typed one after the other are one step. */
  function remember(kind = "", data = "") {
    const next = snap();
    if (past.now && next.html === past.now.html) { past.now.at = next.at; return; }
    const joins = kind && kind === past.kind && Date.now() - past.at < 1500 && /^(insertText|deleteContentBackward|deleteContentForward|alt)$/.test(kind) && data !== " ";
    if (!joins && past.now) {
      past.undo.push(past.now);
      // Pictures are long: keep the steps within what a browser tab can hold.
      let size = past.undo.reduce((sum, each) => sum + each.html.length, 0);
      while (past.undo.length > 200 || (size > 24_000_000 && past.undo.length > 1)) size -= past.undo.shift().html.length;
    }
    past.now = next;
    past.redo.length = 0;
    past.kind = kind;
    past.at = Date.now();
    drawState();
  }
  function show(step) {
    closeMenu();
    root.innerHTML = step.html;
    const a = step.at && follow(step.at.a);
    const f = step.at && follow(step.at.f);
    if (a && f) put(a, Math.min(step.at.ao, lengthOf(a)), f, Math.min(step.at.fo, lengthOf(f)));
    else putEnd(root.lastElementChild);
    past.kind = "";
    refresh();
    changed();
  }
  function undo() { if (!past.undo.length) return; past.redo.push(past.now); past.now = past.undo.pop(); show(past.now); }
  function redo() { if (!past.redo.length) return; past.undo.push(past.now); past.now = past.redo.pop(); show(past.now); }

  // ---------- Keeping the text in shape while it is written ----------
  const INLINE = new Set(["B", "STRONG", "I", "EM", "A", "CODE", "SPAN", "FONT", "U", "BR"]);
  /** Puts `el`'s children in a new element of another kind, and the cursor where it was. */
  function turn(el, tag, className) {
    const next = document.createElement(tag);
    if (className) next.className = className;
    if (!/^(pre)$/.test(tag)) next.setAttribute("dir", "auto");
    const range = current();
    const held = range && [range.startContainer, range.startOffset, range.endContainer, range.endOffset];
    next.append(...el.childNodes);
    el.replaceWith(next);
    if (!next.firstChild) next.append(document.createElement("br"));
    if (held) { for (const at of [0, 2]) if (held[at] === el) held[at] = next; try { put(...held); } catch { putEnd(next); } }
    return next;
  }
  /** After every change: only blocks stand in the text, nothing carries a style, and there is always a line to write on. */
  function tidy() {
    for (const el of root.querySelectorAll("[style]")) if (!el.closest("[data-ui]")) el.removeAttribute("style");
    for (const el of root.querySelectorAll("span, font, u")) if (!el.closest("[data-ui]")) el.replaceWith(...el.childNodes);
    let run = null;
    for (const node of [...root.childNodes]) {
      const loose = node.nodeType === 3 || (node.nodeType === 1 && INLINE.has(node.tagName));
      if (!loose) { run = null; }
      if (node.nodeType === 3 && !node.data.trim() && !run) { if (selection().anchorNode !== node) node.remove(); continue; }
      if (loose) {
        // Text that stands loose in the lesson becomes a paragraph, without moving the cursor out of it.
        if (!run) { run = document.createElement("p"); run.setAttribute("dir", "auto"); node.before(run); }
        const range = current();
        const held = range && [range.startContainer, range.startOffset, range.endContainer, range.endOffset];
        if (held) for (const at of [0, 2]) if (held[at] === root) { held[at] = run; held[at + 1] = run.childNodes.length; }
        run.append(node);
        if (held) try { put(...held); } catch {}
        continue;
      }
      if (node.nodeType !== 1) { node.remove(); continue; }
      const tag = node.tagName;
      if (tag === "DIV" && !node.classList.contains("video")) { if (node.querySelector(blockish)) node.replaceWith(...make(blocks(node)).childNodes); else turn(node, "p"); }
      else if (tag === "P" && node.querySelector("p, div, h1, h2, h3, ul, ol, pre, aside, figure, table")) node.replaceWith(...make(blocks(node)).childNodes);
      else if (/^H[1456]$/.test(tag)) turn(node, tag === "H1" ? "h2" : "h3");
      else if (tag === "ASIDE") { if (!node.classList.contains("callout")) node.className = "callout"; }
      else if (!/^(P|H2|H3|UL|OL|PRE|FIGURE|DIV)$/.test(tag)) node.replaceWith(...make(blocks(node)).childNodes);
    }
    for (const caption of root.querySelectorAll("figcaption")) if (caption.firstChild && !said(caption) && !caption.querySelector("img")) caption.replaceChildren();
    dress();
    if (!root.firstElementChild) { const p = paragraph(); root.replaceChildren(p); put(p, 0); }
    // Under a picture or a video there is always a line, so the lesson can go on.
    if (isIsland(root.lastElementChild)) root.append(paragraph());
  }
  function refresh() {
    root.classList.toggle("is-empty", isEmpty());
    const empty = !serialize();
    $("#see").hidden = empty;
    $("#see-empty").hidden = !empty;
    const mark = $("#outline a[aria-current] small");
    if (mark) mark.hidden = !empty;
    drawState();
  }
  /** After the page itself changed the text (a block, a button, a paste): tidy, remember, save. */
  function touched() { tidy(); remember(); refresh(); changed(); }

  // ---------- The toolbar ----------
  const buttons = Object.fromEntries([...document.querySelectorAll("#tools [data-do]")].map((button) => [button.dataset.do, button]));
  function drawState() {
    const range = current() ?? lastRange;
    const node = range && root.contains(range.startContainer) ? range.startContainer : null;
    const holder = node && holderOf(node);
    const plainOnly = !holder || holder.matches("pre");
    // What the next letter will be, when Bold was pressed with nothing selected. Headings and links are heavy by themselves.
    const typing = range?.collapsed && current() && !plainOnly && !holder.matches("h2, h3") && !up(node, "a");
    const state = (command) => { try { return document.queryCommandState(command); } catch { return false; } };
    const on = {
      strong: !plainOnly && (Boolean(up(node, "b, strong")) || Boolean(typing && state("bold"))),
      em: !plainOnly && (Boolean(up(node, "i, em")) || Boolean(typing && state("italic"))),
      code: !plainOnly && Boolean(up(node, "code")),
      link: !plainOnly && Boolean(up(node, "a")),
    };
    for (const [name, pressed] of Object.entries(on)) buttons[name].setAttribute("aria-pressed", String(pressed));
    buttons.undo.setAttribute("aria-disabled", String(!past.undo.length));
    buttons.redo.setAttribute("aria-disabled", String(!past.redo.length));
  }
  function setProblem(sentence) { problem.textContent = sentence; problem.hidden = !sentence; }

  /** Bold, italic and code, on what is selected or on what is typed next. */
  function format(kind) {
    const range = back();
    const holder = range && holderOf(range.startContainer);
    if (!holder || holder.matches("pre")) return;
    if (past.now) past.now.at = where();
    if (kind === "strong") document.execCommand("bold");
    else if (kind === "em") document.execCommand("italic");
    else {
      const inside = up(range.commonAncestorContainer, "code");
      if (range.collapsed && inside) { const after = document.createTextNode("\u200b"); inside.after(after); put(after, 1); }
      else if (range.collapsed) { const code = document.createElement("code"); code.textContent = "\u200b"; range.insertNode(code); put(code.firstChild, 1); }
      else if (inside) { const kids = [...inside.childNodes]; inside.replaceWith(...kids); if (kids.length) put(kids[0], 0, kids.at(-1), lengthOf(kids.at(-1))); }
      else if (holderOf(range.startContainer) === holderOf(range.endContainer)) {
        const code = document.createElement("code");
        code.textContent = range.extractContents().textContent;
        range.insertNode(code);
        put(code, 0, code, code.childNodes.length);
      }
    }
    touched();
  }

  // The small field under the toolbar: a link's address, a video's link.
  const ask = { form: $("#ask"), value: $("#ask-value"), then: null, other: null };
  function openAsk({ label, value = "", yes, other, placeholder, then, onOther }) {
    closeMenu();
    setProblem("");
    $("#ask-label").textContent = label;
    ask.value.value = value;
    ask.value.placeholder = placeholder;
    ask.value.removeAttribute("aria-invalid");
    $("#ask-yes").textContent = yes;
    $("#ask-other").hidden = !other;
    $("#ask-other").textContent = other ?? "";
    ask.then = then;
    ask.other = onOther;
    ask.form.hidden = false;
    ask.value.focus();
    ask.value.select();
  }
  function closeAsk(toText = true) {
    if (ask.form.hidden) return;
    ask.form.hidden = true;
    setProblem("");
    if (toText) back();
  }
  ask.form.addEventListener("submit", (event) => {
    event.preventDefault();
    const sentence = ask.then(ask.value.value);
    if (sentence) { ask.value.setAttribute("aria-invalid", "true"); setProblem(sentence); ask.value.focus(); } else closeAsk(false);
  });
  $("#ask-no").addEventListener("click", () => closeAsk());
  $("#ask-other").addEventListener("click", () => { ask.other?.(); closeAsk(false); });
  ask.form.addEventListener("keydown", (event) => { if (event.key === "Escape") { event.preventDefault(); closeAsk(); } });
  ask.value.addEventListener("input", () => { ask.value.removeAttribute("aria-invalid"); setProblem(""); });

  function askLink() {
    const range = back();
    const holder = range && holderOf(range.startContainer);
    if (!holder || holder.matches("pre")) return;
    const link = up(range.startContainer, "a");
    openAsk({
      label: "Link address",
      value: link?.getAttribute("href") ?? "",
      yes: link ? "Change the link" : "Add the link",
      other: link ? "Remove the link" : null,
      placeholder: "https://example.com",
      then(value) {
        const href = linkTo(value);
        if (!href) return "That is not an address a link can go to. Write it like https://example.com.";
        const at = back();
        if (past.now) past.now.at = where();
        if (link?.isConnected) link.setAttribute("href", href);
        else if (at.collapsed) { const a = document.createElement("a"); a.href = href; a.textContent = href.replace(/^(https?:\/\/|mailto:)/, ""); at.insertNode(a); const after = document.createTextNode("\u200b"); a.after(after); put(after, 1); }
        else document.execCommand("createLink", false, href);
        touched();
        return "";
      },
      onOther() { if (!link?.isConnected) return; const kids = [...link.childNodes]; link.replaceWith(...kids); if (kids.length) put(kids.at(-1), lengthOf(kids.at(-1))); touched(); },
    });
  }

  $("#tools").addEventListener("mousedown", (event) => { if (event.target.closest("[data-do]")) event.preventDefault(); });
  $("#tools").addEventListener("click", (event) => {
    const button = event.target.closest("[data-do]");
    if (!button || button.getAttribute("aria-disabled") === "true") return;
    const what = button.dataset.do;
    if (what === "undo") { back(); undo(); }
    else if (what === "redo") { back(); redo(); }
    else if (what === "link") askLink();
    else if (what === "plus") { if (menu.hidden || menu.dataset.from !== "plus") { back(); openMenu("plus", "", event.detail === 0); } else closeMenu(true); }
    else format(what);
  });

  // ---------- The blocks, and the menu that offers them ----------
  const icon = (shape) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${shape}</svg>`;
  const kinds = [
    { kind: "h2", name: "Heading", about: "Starts a part of the lesson", also: "title h2 big", icon: icon('<path d="M5 5v14M19 5v14M5 12h14"/>') },
    { kind: "h3", name: "Small heading", about: "Inside a part", also: "subheading h3", icon: icon('<path d="M8 8v10M16 8v10M8 13h8"/>') },
    { kind: "code", name: "Code", about: "Keeps its spaces and line breaks", also: "pre terminal command", icon: icon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 10-2 2 2 2M14 10l2 2-2 2"/>') },
    { kind: "picture", name: "Picture", about: "From your device, up to 10 MB", also: "image photo img screenshot", icon: icon('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="m21 16-5-5-8 8"/>') },
    { kind: "video", name: "YouTube video", about: "From its link", also: "film movie clip", icon: icon('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9.5 5 2.5-5 2.5z"/>') },
    { kind: "callout", name: "Callout", about: "A note that stands out", also: "tip warning box aside", icon: icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>') },
  ];
  let active = 0;
  const offered = () => [...menu.querySelectorAll("button")];
  /** What is typed after the "/" that opened the menu, or null when the line is no longer one. */
  function slashWords() {
    const range = current();
    const holder = range?.collapsed ? holderOf(range.startContainer) : null;
    if (!holder || holder.tagName !== "P" || holder.parentNode !== root) return null;
    const match = /^\/([\p{L}\d]*(?: [\p{L}\d]+)?)$/u.exec(said(holder));
    return match ? match[1] : null;
  }
  function openMenu(from, filter = "", focus = false) {
    const wanted = filter.trim().toLowerCase();
    const list = kinds.filter((each) => !wanted || `${each.name} ${each.also}`.toLowerCase().split(" ").some((word) => word.startsWith(wanted)) || each.name.toLowerCase().startsWith(wanted));
    menu.innerHTML = list.length
      ? list.map((each, at) => `<button type="button" role="menuitem" id="block-${each.kind}" data-kind="${each.kind}" tabindex="-1"${at === 0 ? ' class="on"' : ""}>${each.icon}<b>${each.name}</b><small>${each.about}</small></button>`).join("")
      : `<p>No block is called “${esc(filter)}”.</p>`;
    active = 0;
    menu.dataset.from = from;
    menu.hidden = false;
    buttons.plus.setAttribute("aria-expanded", String(from === "plus"));
    // At the cursor for "/", under the button for "+".
    const range = current();
    const frame = sheet.getBoundingClientRect();
    let spot = from === "plus" ? buttons.plus.getBoundingClientRect() : range?.getClientRects()[0] ?? holderOf(range?.startContainer)?.getBoundingClientRect() ?? root.getBoundingClientRect();
    if (from !== "plus" && !spot.height) spot = (holderOf(range.startContainer) ?? root).getBoundingClientRect();
    // Under the line. Without room there the page moves up to make it; only when it can't, the menu stands above the line.
    const floor = innerHeight - (getComputedStyle($("#end")).position === "fixed" ? $("#end").offsetHeight : 0);
    const short = spot.bottom + menu.offsetHeight + 12 - floor;
    const roof = $("#tools").getBoundingClientRect().bottom + 8;
    let below = short <= 0 || spot.top - menu.offsetHeight - 8 < roof;
    if (!below && from === "slash" && document.documentElement.scrollHeight - innerHeight - scrollY >= short && spot.top - short > roof) {
      scrollBy({ top: short, behavior: window.proto.calm() ? "instant" : "smooth" });
      below = true;
    }
    menu.style.left = `${Math.max(0, Math.min(spot.left - frame.left, sheet.clientWidth - menu.offsetWidth))}px`;
    menu.style.top = `${(below ? spot.bottom + 6 : spot.top - menu.offsetHeight - 6) - frame.top}px`;
    if (from === "slash") { if (list.length) root.setAttribute("aria-activedescendant", `block-${list[0].kind}`); else root.removeAttribute("aria-activedescendant"); }
    else if (focus || from === "plus") offered()[0]?.focus({ preventScroll: true });
  }
  function closeMenu(toText = false) {
    if (menu.hidden) return;
    const from = menu.dataset.from;
    const held = menu.contains(document.activeElement);
    menu.hidden = true;
    menu.dataset.from = "";
    root.removeAttribute("aria-activedescendant");
    buttons.plus.setAttribute("aria-expanded", "false");
    if (toText || (from === "plus" && held)) back();
  }
  function move(by) {
    const list = offered();
    if (!list.length) return;
    active = (active + by + list.length) % list.length;
    list.forEach((button, at) => button.classList.toggle("on", at === active));
    list[active].scrollIntoView({ block: "nearest" });
    if (menu.dataset.from === "slash") root.setAttribute("aria-activedescendant", list[active].id);
    else list[active].focus({ preventScroll: true });
  }
  menu.addEventListener("mousedown", (event) => event.preventDefault());
  menu.addEventListener("click", (event) => { const button = event.target.closest("button"); if (button) choose(button.dataset.kind); });
  menu.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); move(event.key === "ArrowDown" ? 1 : -1); }
    else if (event.key === "Home" || event.key === "End") { event.preventDefault(); active = event.key === "Home" ? -1 : -2; move(1); }
    else if (event.key === "Escape" || event.key === "Tab") { event.preventDefault(); closeMenu(true); }
  });
  document.addEventListener("pointerdown", (event) => { if (!menu.hidden && !menu.contains(event.target) && !event.target.closest?.("#plus")) closeMenu(); });

  /** Where a new block goes: in place of an empty line, or under the block the cursor is in. */
  function target() {
    const range = back();
    const block = topOf(range.startContainer) ?? root.lastElementChild;
    return { block, empty: block.tagName === "P" && blank(block) };
  }
  function insert(el) {
    const { block, empty } = target();
    if (empty) block.replaceWith(el); else block.after(el);
    return el;
  }
  function choose(kind) {
    const fromSlash = menu.dataset.from === "slash";
    closeMenu();
    const range = back();
    if (past.now) past.now.at = where();
    const holder = holderOf(range.startContainer);
    // The "/" and what was typed after it are not part of the lesson.
    if (fromSlash && holder?.tagName === "P" && /^\//.test(said(holder))) { holder.replaceChildren(document.createElement("br")); put(holder, 0); }
    const { block, empty } = target();
    const own = block.tagName === "P" || block.tagName === "H2" || block.tagName === "H3" ? block : null;
    if (kind === "h2" || kind === "h3") {
      if (own) putEnd(turn(own, kind));
      else { const h = document.createElement(kind); h.append(document.createElement("br")); block.after(h); put(h, 0); }
    } else if (kind === "callout") {
      if (own) putEnd(turn(own, "aside", "callout"));
      else { const aside = document.createElement("aside"); aside.className = "callout"; aside.append(document.createElement("br")); block.after(aside); put(aside, 0); }
    } else if (kind === "code") {
      const pre = document.createElement("pre");
      const code = document.createElement("code");
      code.textContent = `${own && !empty ? said(own) : ""}\n`;
      pre.append(code);
      if (own) own.replaceWith(pre); else block.after(pre);
      putEnd(pre);
    } else if (kind === "picture") {
      $("#file").click();
    } else if (kind === "video") {
      return openAsk({
        label: "YouTube link",
        yes: "Add the video",
        placeholder: "https://www.youtube.com/watch?v=…",
        then(value) {
          const href = videoAt(value);
          if (!href) return "That is not a YouTube link. Use the address of a video on youtube.com or youtu.be.";
          const video = document.createElement("div");
          video.className = "video";
          video.dataset.href = href;
          insert(video);
          touched();
          putStart(video.nextElementSibling);
          video.scrollIntoView({ block: "nearest" });
          return "";
        },
      });
    }
    touched();
  }

  // ---------- Pictures ----------
  const widest = 1600;
  /** Takes a file as a picture of the lesson: checks it, makes it at most 1600 px wide, and puts it under `after` (or where the cursor is). */
  function takePicture(file, after) {
    setProblem("");
    if (!file) return;
    if (!file.type.startsWith("image/")) return setProblem("That file is not a picture.");
    if (file.size > store.limits.imageBytes) return setProblem("That picture is over 10 MB. Choose a smaller one.");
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
      const figure = document.createElement("figure");
      const img = document.createElement("img");
      img.src = canvas.toDataURL("image/jpeg", 0.82);
      img.alt = "";
      img.width = canvas.width;
      img.height = canvas.height;
      figure.append(img);
      if (after?.isConnected) after.after(figure); else insert(figure);
      touched();
      // The next thing to do: say what the picture shows.
      $(".ed-pic input", figure).focus({ preventScroll: true });
      figure.scrollIntoView({ block: "nearest" });
    };
    read.onerror = () => { URL.revokeObjectURL(address); setProblem("That file could not be read as a picture."); };
    read.src = address;
  }
  $("#file").addEventListener("change", (event) => { takePicture(event.target.files[0]); event.target.value = ""; });
  const carriesFiles = (event) => [...(event.dataTransfer?.types ?? [])].includes("Files");
  root.addEventListener("dragover", (event) => { if (carriesFiles(event)) { event.preventDefault(); root.classList.add("over"); } });
  root.addEventListener("dragleave", () => root.classList.remove("over"));
  root.addEventListener("dragstart", (event) => { if (event.target.closest?.("figure, .video")) event.preventDefault(); });
  root.addEventListener("drop", (event) => {
    root.classList.remove("over");
    if (carriesFiles(event)) {
      event.preventDefault();
      const under = topOf(document.elementFromPoint(event.clientX, event.clientY));
      takePicture(event.dataTransfer.files[0], under ?? root.lastElementChild);
    } else if (event.dataTransfer?.types.includes("text/html")) {
      // Text dragged in from another page is cleaned like a paste.
      event.preventDefault();
      const at = document.caretRangeFromPoint?.(event.clientX, event.clientY);
      if (at && within(at.startContainer)) put(at.startContainer, at.startOffset);
      pasteIn(event.dataTransfer.getData("text/html"), event.dataTransfer.getData("text/plain"));
    }
  });

  // ---------- Paste: only the tags of a lesson come in ----------
  function pasteIn(html, plain) {
    const range = back();
    if (past.now) past.now.at = where();
    const holder = holderOf(range.startContainer);
    const lines = String(plain ?? "").replace(/\r\n?/g, "\n");
    if (holder?.matches("pre")) { typeInCode(lines); return touched(); }
    const cleaned = html ? clean(html, { styled: true }) : lines.split(/\n{2,}/).map((part) => `<p>${part.split("\n").map((each) => text(each).trim()).filter(Boolean).join("<br>")}</p>`).join("");
    const box = make(html ? cleaned : clean(cleaned));
    if (!box.firstChild) return;
    range.deleteContents();
    const only = box.children.length === 1 && box.firstElementChild.tagName === "P";
    if (!holder || only || !holder.matches("p") || holder.parentNode !== root) {
      // Into a heading, a list item, a callout or a caption, and for one line of text: the words only.
      const words = document.createElement("div");
      words.innerHTML = only ? box.firstElementChild.innerHTML : [...box.children].map((el) => (isIsland(el) ? "" : el.matches("pre") ? text(codeOf(el)) : trim(inline(el)).replace(/(<br>){2,}/g, "<br>"))).filter(Boolean).join("<br>");
      const last = words.lastChild;
      const at = current() ?? range;
      const piece = document.createDocumentFragment();
      piece.append(...words.childNodes);
      at.insertNode(piece);
      if (last) put(last.parentNode, [...last.parentNode.childNodes].indexOf(last) + 1);
    } else {
      // Several blocks into a paragraph: the paragraph is split where the cursor is and the blocks stand between its halves.
      const at = current() ?? range;
      const rest = document.createRange();
      rest.selectNodeContents(holder);
      rest.setStart(at.endContainer, at.endOffset);
      const tail = document.createElement("p");
      tail.setAttribute("dir", "auto");
      tail.append(rest.extractContents());
      const last = box.lastElementChild;
      holder.after(...box.childNodes);
      if (!blank(tail)) last.after(tail);
      if (blank(holder)) holder.remove();
      putEnd(last);
    }
    touched();
  }
  root.addEventListener("paste", (event) => {
    if (event.target.closest?.("[data-ui]")) return;
    event.preventDefault();
    const file = [...(event.clipboardData?.files ?? [])].find((each) => each.type.startsWith("image/"));
    if (file) return takePicture(file);
    pasteIn(event.clipboardData?.getData("text/html"), event.clipboardData?.getData("text/plain"));
  });

  // ---------- Keys ----------
  /** Puts text where the cursor is in a code block. */
  function typeInCode(words) {
    const range = current();
    const code = up(range.startContainer, "code") ?? up(range.startContainer, "pre").firstElementChild;
    range.deleteContents();
    const node = document.createTextNode(words);
    // After the line break that only ends the code there is nothing to write on: go before it.
    const at = current();
    const last = code.lastChild;
    const ends = last?.nodeType === 3 && last.data.endsWith("\n");
    if (ends && ((at.startContainer === last && at.startOffset === last.data.length) || (at.startContainer === code && at.startOffset === code.childNodes.length) || (at.startContainer === code.parentNode && at.startOffset > 0))) at.setStart(last, last.data.length - 1);
    at.collapse(true);
    at.insertNode(node);
    put(node, node.data.length);
    code.normalize();
    if (!code.textContent.endsWith("\n")) code.append("\n");
  }
  /** A new line under the block, with the cursor in it. */
  function lineAfter(block) { const p = paragraph(); block.after(p); put(p, 0); return p; }
  function lineBefore(block) { const p = paragraph(); block.before(p); put(p, 0); return p; }
  function removeIsland(island, forward = false) {
    if (past.now) past.now.at = where();
    const next = island.nextElementSibling;
    const before = island.previousElementSibling;
    // The cursor goes to text when there is some beside it, so one more Backspace does not take the next picture too.
    const order = forward ? [next, before] : [before, next];
    const to = order.find((el) => el && !isIsland(el)) ?? order.find(Boolean);
    island.remove();
    if (!root.firstElementChild) root.append(paragraph());
    const at = to?.isConnected ? to : root.firstElementChild;
    if (at === next) putStart(at); else putEnd(at);
    touched();
  }
  function islandKey(event, island) {
    const key = event.key;
    if (key === "Backspace" || key === "Delete") { event.preventDefault(); removeIsland(island, key === "Delete"); }
    else if (key === "Enter") { event.preventDefault(); lineAfter(island); touched(); }
    else if (key === "ArrowUp" || key === "ArrowLeft") { event.preventDefault(); if (island.previousElementSibling) putEnd(island.previousElementSibling); else { lineBefore(island); touched(); } }
    else if (key === "ArrowDown" || key === "ArrowRight") { event.preventDefault(); if (island.nextElementSibling) putStart(island.nextElementSibling); else { lineAfter(island); touched(); } }
  }

  root.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const from = event.target;
    if (from.closest?.("[data-ui]")) { if (event.key === "Enter" && from.tagName === "INPUT") event.preventDefault(); return; }
    if (isIsland(from)) return islandKey(event, from);
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key;
    if (!menu.hidden && menu.dataset.from === "slash") {
      if (key === "ArrowDown" || key === "ArrowUp") { event.preventDefault(); return move(key === "ArrowDown" ? 1 : -1); }
      if (key === "Escape") { event.preventDefault(); menu.dataset.closed = "yes"; return closeMenu(); }
      if ((key === "Enter" || key === "Tab") && offered().length) { event.preventDefault(); return choose(offered()[active].dataset.kind); }
    }
    if (mod && !event.altKey) {
      const letter = key.toLowerCase();
      if (letter === "z") { event.preventDefault(); return event.shiftKey ? redo() : undo(); }
      if (letter === "y") { event.preventDefault(); return redo(); }
      if (letter === "b") { event.preventDefault(); return format("strong"); }
      if (letter === "i") { event.preventDefault(); return format("em"); }
      if (letter === "e") { event.preventDefault(); return format("code"); }
      if (letter === "k") { event.preventDefault(); return askLink(); }
    }
    const range = current();
    const holder = range && holderOf(range.startContainer);
    if (!holder) return;
    const block = topOf(holder);
    const done = () => { event.preventDefault(); touched(); };
    if (past.now) past.now.at = where();

    if (key === "Enter" && mod) { lineAfter(block); return done(); }
    if (key === "Enter" && !event.shiftKey) {
      if (holder.tagName === "FIGCAPTION") { event.preventDefault(); const figure = holder.parentNode; if (figure.nextElementSibling) putStart(figure.nextElementSibling); else lineAfter(figure); return touched(); }
      if (holder.tagName === "PRE") { typeInCode("\n"); return done(); }
      if (holder.tagName === "ASIDE") {
        // A callout takes line breaks. Enter on its empty last line leaves it.
        const leaves = range.collapsed && atEnd(holder, range) && (blank(holder) || endsInBreak(partOf(holder, range, true)));
        if (!leaves) { event.preventDefault(); document.execCommand("insertLineBreak"); return; }
        while (holder.lastChild && (holder.lastChild.nodeName === "BR" || (holder.lastChild.nodeType === 3 && !holder.lastChild.data.trim()))) holder.lastChild.remove();
        if (!holder.firstChild) { const p = paragraph(); holder.replaceWith(p); put(p, 0); } else lineAfter(holder);
        return done();
      }
      if (holder.tagName === "H2" || holder.tagName === "H3") {
        if (range.collapsed && atEnd(holder, range)) { lineAfter(holder); return done(); }
        if (range.collapsed && atStart(holder, range)) { const p = paragraph(); holder.before(p); return done(); }
      }
      return;
    }
    if (key === "Backspace" && range.collapsed && atStart(holder, range)) {
      if (holder.tagName === "FIGCAPTION") return event.preventDefault();
      if (holder.tagName === "PRE") {
        const lines = codeOf(holder);
        const p = document.createElement("p");
        p.setAttribute("dir", "auto");
        lines.split("\n").forEach((each, at) => { if (at) p.append(document.createElement("br")); p.append(each); });
        if (!lines) p.append(document.createElement("br"));
        holder.replaceWith(p);
        put(p, 0);
        return done();
      }
      if (/^(H2|H3|ASIDE)$/.test(holder.tagName)) { put(turn(holder, "p"), 0); return done(); }
      if (holder.tagName === "P" && holder.parentNode === root) {
        const before = holder.previousElementSibling;
        if (!before) return;
        if (isIsland(before) || before.tagName === "PRE") {
          if (blank(holder) && (holder.nextElementSibling || !isIsland(before))) holder.remove();
          putEnd(before);
          return done();
        }
        if (/^(H2|H3|ASIDE)$/.test(before.tagName)) {
          while (before.lastChild?.nodeName === "BR") before.lastChild.remove();
          const joint = before.childNodes.length;
          if (!blank(holder)) before.append(...holder.childNodes);
          holder.remove();
          if (!before.firstChild) before.append(document.createElement("br"));
          put(before, joint);
          return done();
        }
      }
      return;
    }
    if (key === "Delete" && range.collapsed && atEnd(holder, range)) {
      if (holder.tagName === "FIGCAPTION") return event.preventDefault();
      if (holder.tagName === "LI" && holder !== [...block.querySelectorAll("li")].at(-1)) return;
      const next = block.nextElementSibling;
      if (!next) return;
      if (isIsland(next) || next.tagName === "PRE" || holder.tagName === "PRE") { event.preventDefault(); if (blank(holder) && holder.tagName === "P") holder.remove(); putStart(next); return touched(); }
      return;
    }
    // The arrows step onto a picture or a video, so the keyboard can remove it, and out of the first and last block.
    if (key === "ArrowRight" && range.collapsed && atEnd(holder, range) && isIsland(block.nextElementSibling) && holder.tagName !== "FIGCAPTION" && (holder.tagName !== "LI" || holder === [...block.querySelectorAll("li")].at(-1))) { event.preventDefault(); return block.nextElementSibling.focus(); }
    if (key === "ArrowLeft" && range.collapsed && atStart(holder, range) && isIsland(block.previousElementSibling) && holder.tagName !== "FIGCAPTION" && (holder.tagName !== "LI" || holder === $("li", block))) { event.preventDefault(); return block.previousElementSibling.focus(); }
    if (key === "ArrowDown" && range.collapsed && !block.nextElementSibling && /^(PRE|ASIDE|UL|OL|H2|H3)$/.test(block.tagName) && atEnd(holder, range)) { lineAfter(block); return done(); }
    if (key === "ArrowUp" && range.collapsed && !block.previousElementSibling && /^(PRE|ASIDE|UL|OL)$/.test(block.tagName) && atStart(holder, range)) { lineBefore(block); return done(); }
  });

  root.addEventListener("beforeinput", (event) => {
    if (event.inputType === "historyUndo") { event.preventDefault(); undo(); } else if (event.inputType === "historyRedo") { event.preventDefault(); redo(); } else if (past.now && !event.target.closest?.("[data-ui]")) past.now.at = where();
  });
  let composing = false;
  root.addEventListener("compositionstart", () => { composing = true; });
  root.addEventListener("compositionend", () => { composing = false; onInput({ inputType: "insertText", data: "" }); });
  function onInput(event) {
    if (composing) return;
    tidy();
    const range = current();
    const holder = range?.collapsed ? holderOf(range.startContainer) : null;
    // "- " and "1. " at the start of a line start a list.
    if (event.inputType === "insertText" && holder?.tagName === "P" && holder.parentNode === root) {
      const before = said(partOf(holder, range, true));
      const list = /^[-*][ \u00a0]$/.test(before) ? "ul" : /^1[.)][ \u00a0]$/.test(before) ? "ol" : "";
      if (list) {
        const typed = document.createRange();
        typed.selectNodeContents(holder);
        typed.setEnd(range.startContainer, range.startOffset);
        typed.deleteContents();
        const ul = document.createElement(list);
        const li = document.createElement("li");
        li.setAttribute("dir", "auto");
        li.append(...holder.childNodes);
        if (blank(li)) li.replaceChildren(document.createElement("br"));
        ul.append(li);
        holder.replaceWith(ul);
        put(li, 0);
        remember();
        refresh();
        return changed();
      }
    }
    // "/" at the start of an empty line opens the block menu, and what is typed after it filters.
    const typedSlash = slashWords();
    if (typedSlash === null) { menu.dataset.closed = ""; if (menu.dataset.from === "slash") closeMenu(); }
    else if (menu.dataset.closed !== "yes") openMenu("slash", typedSlash);
    remember(event.inputType, event.data ?? "");
    refresh();
    changed();
  }
  root.addEventListener("input", (event) => {
    const field = event.target.closest?.(".ed-pic input");
    if (field) {
      // What the picture shows goes on the picture itself.
      field.setAttribute("value", field.value);
      $("img", field.closest("figure")).setAttribute("alt", field.value.trim());
      remember("alt");
      return changed();
    }
    onInput(event);
  });
  root.addEventListener("click", (event) => {
    const remove = event.target.closest("[data-remove]");
    if (remove) return removeIsland(remove.closest("figure, .video"));
    const island = event.target.closest("figure, .video");
    if (island && !event.target.closest("figcaption, [data-ui]")) return island.focus();
    // A press under the last block gives a line to go on with.
    if (event.target === root && root.lastElementChild && event.clientY > root.lastElementChild.getBoundingClientRect().bottom) {
      const last = root.lastElementChild;
      if (last.tagName === "P") { if (!current()) putEnd(last); } else { lineAfter(last); touched(); }
    }
  });
  root.addEventListener("focusout", (event) => { if (menu.dataset.from === "slash" && !menu.contains(event.relatedTarget)) closeMenu(); });

  // ---------- The title ----------
  const fit = () => { title.style.height = "auto"; title.style.height = `${title.scrollHeight}px`; };
  title.addEventListener("input", () => { if (/\n/.test(title.value)) title.value = title.value.replace(/\s*\n\s*/g, " "); fit(); drawNames(); changed(); });
  title.addEventListener("keydown", (event) => { if (event.key === "Enter" || (event.key === "ArrowDown" && title.selectionStart === title.value.length)) { event.preventDefault(); putStart(root.firstElementChild); } });
  title.addEventListener("focus", drawNames);
  title.addEventListener("blur", drawNames);
  addEventListener("resize", fit);

  // ---------- Saving: by itself, a second after the last key ----------
  let dirty = false;
  let sending = null;
  let timer;
  /** True when what store.keep returned is what the browser now holds: its storage can be full of pictures. */
  function isKept(kept) {
    try { const held = JSON.parse(localStorage.getItem("proto-app") ?? "{}"); return (published ? held.working : held.courses)?.[c]?.changed === kept.changed; } catch { return false; }
  }
  /** Saves this lesson, and does `more` to the same copy of the course (a new lesson). Gives what `more` gives. */
  async function save(more) {
    clearTimeout(timer);
    while (sending) await sending.catch(() => {});
    const now = { title: named(), html: serialize() };
    dirty = false;
    line.now();
    let out;
    const mine = (sending = store.send(() => {
      const copy = store.working(c);
      const lesson = placeOf(copy)?.lesson;
      if (!lesson) throw new Error("gone");
      lesson.title = now.title;
      lesson.html = now.html;
      out = more?.(copy);
      if (!isKept(store.keep(c, copy))) throw new Error("full");
      course = copy;
    }));
    try {
      await mine;
      if (dirty) timer = setTimeout(() => save().catch(() => {}), 1000); else { line.done(); waiting(); }
      return out;
    } catch (error) {
      dirty = true;
      line.fail(() => save().catch(() => {}));
      if (error.message === "full") setProblem("This browser has no room left for the prototype's pictures. Remove a picture, then try again.");
      throw error;
    } finally {
      if (sending === mine) sending = null;
    }
  }
  function changed() {
    dirty = true;
    // From the first key until the save is through the line says "Saving…": it never says "Saved" over words that are not.
    if (!$("#saving").classList.contains("bad")) line.now();
    clearTimeout(timer);
    timer = setTimeout(() => save().catch(() => {}), 1000);
  }
  const unsaved = () => dirty || Boolean(sending);
  // A link out of the page waits for the save. When it fails, the page stays, with the words.
  document.addEventListener("click", async (event) => {
    const link = event.target.closest?.("a[href]");
    if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || link.target || !unsaved() || root.contains(link)) return;
    event.preventDefault();
    try { await save(); } catch { return; }
    location.href = link.href;
  });
  // Closing the window or typing another address: the words are kept at once, as a real page would send them on its way out.
  addEventListener("pagehide", () => {
    if (!unsaved()) return;
    try { const copy = store.working(c); const lesson = placeOf(copy)?.lesson; if (lesson) { lesson.title = named(); lesson.html = serialize(); store.keep(c, copy); } } catch {}
  });

  // ---------- New lessons ----------
  const full = (copy) => store.lessonsOf(copy).length >= store.limits.lessons;
  const fullSentence = `This course has ${store.limits.lessons} lessons, which is the most a course can have.`;
  $("#outline").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-add]");
    if (!button) return;
    const answer = $("#outline-answer");
    answer.textContent = "";
    if (full(course)) { answer.textContent = fullSentence; return; }
    try {
      const id = await shell.busy(button, "Adding…", () => save((copy) => { const lesson = { id: store.newId(), title: "", html: "" }; copy.chapters[Number(button.dataset.add)].lessons.push(lesson); return lesson.id; }));
      location.href = editor(id);
    } catch (error) { answer.textContent = shell.why(error); }
  });
  const nextForm = $("#next-form");
  const nextProblem = $("#next-problem");
  const sayNext = (sentence) => { nextProblem.textContent = sentence; nextProblem.hidden = !sentence; };
  $("#next-add").addEventListener("click", () => {
    if (full(course)) return sayNext(fullSentence);
    nextForm.hidden = false;
    drawNext();
    $("#next-title").maxLength = store.limits.title;
    $("#next-title").focus();
  });
  const closeNext = () => { nextForm.hidden = true; sayNext(""); drawNext(); $("#next-add").focus(); };
  $("#next-no").addEventListener("click", closeNext);
  nextForm.addEventListener("keydown", (event) => { if (event.key === "Escape") { event.preventDefault(); closeNext(); } });
  $("#next-title").addEventListener("input", () => sayNext(""));
  nextForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = $("#next-title").value.trim();
    if (!name) { sayNext("Give the lesson a title."); return $("#next-title").focus(); }
    sayNext("");
    try {
      const id = await shell.busy($("#next-yes"), "Adding…", () => save((copy) => {
        const lesson = { id: store.newId(), title: name.slice(0, store.limits.title), html: "" };
        const chapter = copy.chapters.find((each) => each.lessons.some((one) => one.id === l));
        chapter.lessons.splice(chapter.lessons.findIndex((one) => one.id === l) + 1, 0, lesson);
        return lesson.id;
      }));
      location.href = editor(id);
    } catch (error) { sayNext(shell.why(error)); }
  });

  // ---------- A phone: the outline and the keys behind one button, the next step at the bottom of the window ----------
  $("#fold").addEventListener("click", () => {
    const open = side.classList.toggle("open");
    $("#fold").setAttribute("aria-expanded", String(open));
    if (open) drawOutline();
  });
  const end = $("#end");
  const measureEnd = () => document.documentElement.style.setProperty("--end-height", `${getComputedStyle(end).position === "fixed" ? end.offsetHeight : 0}px`);
  new ResizeObserver(measureEnd).observe(end);
  addEventListener("resize", measureEnd);

  // ---------- Open ----------
  drawOutline();
  drawNames();
  drawNext();
  line.done();
  past.now = snap();
  refresh();
  fit();
  document.fonts?.ready.then(fit);
  // With a title there, the cursor is in the text. Without one, the title comes first.
  if (named()) putStart(root.firstElementChild); else title.focus({ preventScroll: true });
  window.lessonEditor = { clean, serialize };
})();
