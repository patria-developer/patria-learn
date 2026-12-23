/**
 * Tidies pasted HTML before the editor reads it. The editor keeps only the blocks and marks it knows,
 * so colors and fonts fall away by themselves. This handles what would otherwise be lost or come out wrong.
 */

/** A paragraph of a list, as Word writes it: `mso-list:l0 level2 lfo1`. */
const wordItem = /mso-list:\s*l(\d+)\s+level(\d+)/i;
/** The marker of a numbered item: "1.", "a)", "iv." */
const numberMarker = /^\s*\(?([0-9]{1,3}|[a-z]|[ivxl]{1,5})[.)]/i;

/** Word has no lists in its HTML, only paragraphs that look like one. */
function wordLists(body: HTMLElement) {
  type Level = { list: HTMLElement; level: number };
  let open: Level[] = [];
  let listId: string | undefined;
  for (const paragraph of [...body.querySelectorAll("p")]) {
    const found = wordItem.exec(paragraph.getAttribute("style") ?? "");
    if (!found) continue;
    const [, id, depth] = found;
    const level = Number(depth);
    const marker = [...paragraph.querySelectorAll("span")].find((span) => /mso-list:\s*Ignore/i.test(span.getAttribute("style") ?? ""));
    const numbered = numberMarker.test(marker?.textContent ?? "");
    marker?.remove();

    // Anything but white space between two items ends the list.
    const before = paragraph.previousElementSibling;
    if (!open.length || before !== open[0]!.list || id !== listId) open = [];
    listId = id;
    while (open.length && open.at(-1)!.level > level) open.pop();
    const tag = numbered ? "ol" : "ul";
    let current = open.at(-1);
    if (!current || current.level < level || current.list.tagName.toLowerCase() !== tag) {
      if (current && current.level === level) open.pop();
      const list = body.ownerDocument.createElement(tag);
      const parent = open.at(-1)?.list.lastElementChild;
      if (parent) parent.append(list);
      else paragraph.before(list);
      current = { list, level };
      open.push(current);
    }
    const item = body.ownerDocument.createElement("li");
    const text = body.ownerDocument.createElement("p");
    text.append(...paragraph.childNodes);
    item.append(text);
    current.list.append(item);
    paragraph.remove();
  }
}

function rename(element: Element, tag: string) {
  const next = element.ownerDocument.createElement(tag);
  next.append(...element.childNodes);
  element.replaceWith(next);
}

export function tidyPaste(html: string): { html: string; leftOutPicture: boolean } {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const { body } = parsed;
  let leftOutPicture = false;
  for (const picture of body.querySelectorAll("img:not([data-lesson-image])")) {
    leftOutPicture = true;
    picture.remove();
  }
  wordLists(body);
  // A lesson has two sizes of heading. The others become the nearest one, not plain text.
  for (const heading of body.querySelectorAll("h1, p.MsoTitle")) rename(heading, "h2");
  for (const heading of body.querySelectorAll("h4, h5, h6")) rename(heading, "h3");
  return { html: body.innerHTML, leftOutPicture };
}
