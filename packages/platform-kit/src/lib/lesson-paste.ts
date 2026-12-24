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

const asElements = (nodes: Iterable<Node>) => [...nodes].filter((node): node is Element => node.nodeType === Node.ELEMENT_NODE);
const isBlock = (node: Node | null) => node instanceof Element && node.matches("p, div, ul, ol, pre, table, section, header, figure, figcaption, h1, h2, h3, h4, h5, h6");

/** Changed lines on GitHub are a table: numbers, and the line of code in the last cell. */
function codeTables(body: HTMLElement) {
  const number = "[data-line-number], [class*=line-number], [class*=lineno], .blob-num";
  for (const table of body.querySelectorAll("table")) {
    // Without the names above it, and the line that says where in the file this is.
    const rows = [...table.rows].filter((row) => !row.closest("thead") && row.cells.length > 1).map((row) => [...row.cells]);
    if (!rows.length || !rows.every((cells) => cells.slice(0, -1).every((cell) => cell.matches(number) && /^[\d\s+-]*$/.test(cell.textContent)))) continue;
    const pre = body.ownerDocument.createElement("pre");
    pre.textContent = rows.map((cells) => cells.at(-1)!.textContent.replace(/\n$/, "")).join("\n");
    table.replaceWith(pre);
  }
}

/** A box or a tag of its own for each line, with no line ends between them. */
function lineBoxes(code: Element) {
  let holder = code;
  while (holder.children.length === 1 && holder.textContent === holder.children[0]!.textContent) holder = holder.children[0]!;
  const boxes = [...holder.children];
  if (boxes.length < 2 || !boxes.every((box) => box.matches("div, p, li, code"))) return undefined;
  const lines = boxes.map((box) => box.textContent.replace(/\n$/, ""));
  return boxes.map((box) => box.textContent).join("") === holder.textContent && !lines.some((line) => line.includes("\n")) ? lines : undefined;
}

/** Its text, with each block on lines of its own. */
function textOf(element: Element): string {
  let text = "";
  let ended = false;
  for (const node of element.childNodes) {
    if (text && !text.endsWith("\n") && (ended || isBlock(node))) text += "\n";
    text += node instanceof Element ? textOf(node) : node.nodeType === Node.TEXT_NODE ? node.textContent : "";
    ended = isBlock(node);
  }
  return text;
}

/** Code as a web page shows it: with the name of the language above it, a copy button, numbers, or a box for each line. */
function codeBlocks(body: HTMLElement) {
  for (const pre of body.querySelectorAll("pre")) {
    for (const extra of pre.querySelectorAll("button, [role=button], style, script, [aria-hidden=true]")) extra.remove();
    for (const end of pre.querySelectorAll("br")) end.replaceWith("\n");
    const codes = pre.querySelectorAll("code");
    // The name of the language has a block of its own above the code. Other words belong to it: "$ npm i", or what it prints.
    for (const block of pre.querySelectorAll("div, p, header, figcaption")) if (codes[0] && block.compareDocumentPosition(codes[0]) === Node.DOCUMENT_POSITION_FOLLOWING) block.remove();
    const only = codes.length === 1 && codes[0]!.textContent.trim() === pre.textContent.trim() ? codes[0]! : pre;
    const code = body.ownerDocument.createElement("code");
    code.textContent = (lineBoxes(only)?.join("\n") ?? textOf(only)).replace(/\r\n?/g, "\n").replace(/\n$/, "");
    pre.replaceChildren(code);
  }
}

/** What is in a cell, on one line. */
function inOneLine(cell: Element): Node[] {
  return [...cell.childNodes].flatMap((node) => {
    if (node.nodeName === "BR") return [new Text(" ")];
    if (isBlock(node)) return [new Text(" "), ...inOneLine(node as Element), new Text(" ")];
    // A link or a color can have blocks in it.
    if (node instanceof Element) node.replaceChildren(...inOneLine(node));
    return [node];
  });
}

/** A lesson has no tables. Each row becomes a line, "Key | Does", or its cells would run into each other. */
function tableRows(body: HTMLElement) {
  // The inner ones first.
  for (const table of [...body.querySelectorAll("table")].reverse()) {
    const lines = [...table.children].flatMap((part) => {
      const rows = part.matches("tr") ? [part] : part.matches("thead, tbody, tfoot") ? [...part.children] : part.matches("caption") ? [part] : [];
      return rows.flatMap((row) => {
        if (!row.textContent.trim()) return [];
        const parts = row.matches("caption") ? [row] : asElements(row.children);
        // A cell with a list or code in it, or one that only puts things on the page, keeps its blocks.
        if (row.querySelector("ul, ol, pre, h1, h2, h3, h4, h5, h6, td > p + p, th > p + p"))
          return parts.map((cell) => {
            const box = body.ownerDocument.createElement("div");
            box.append(...cell.childNodes);
            return box;
          });
        const line = body.ownerDocument.createElement("p");
        for (const [at, cell] of parts.entries()) line.append(...(at ? [" | "] : []), ...inOneLine(cell));
        return [line];
      });
    });
    table.replaceWith(...lines);
  }
}

/** Google Docs puts line breaks between two blocks for an empty line. Here blocks have room around them already. */
function strayBreaks(body: HTMLElement) {
  for (const parent of new Set([...body.querySelectorAll("br")].map((end) => end.parentElement!))) {
    let before: Node | null = null;
    let breaks: ChildNode[] = [];
    for (const node of [...parent.childNodes, null]) {
      if (node?.nodeName === "BR") breaks.push(node);
      else if (!node || node.nodeType === Node.ELEMENT_NODE || node.textContent?.trim()) {
        if (isBlock(before) || isBlock(node)) for (const end of breaks) end.remove();
        [before, breaks] = [node, []];
      }
    }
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
  // An editor like this one, or this one itself, copies clean blocks.
  if (!body.querySelector("[data-pm-slice]")) {
    codeTables(body);
    codeBlocks(body);
  }
  tableRows(body);
  // Not in a sentence: "Press Copy to go on".
  for (const button of body.querySelectorAll("button, [role=button]")) if (!button.closest("p, li, div")?.matches("p, li") && /^cop(y|ied)\b/i.test((button.textContent.trim() || button.getAttribute("aria-label")) ?? "")) button.remove();
  strayBreaks(body);
  // A lesson has two sizes of heading. The others become the nearest one, not plain text.
  for (const heading of body.querySelectorAll("h1, p.MsoTitle")) rename(heading, "h2");
  for (const heading of body.querySelectorAll("h4, h5, h6")) rename(heading, "h3");
  return { html: body.innerHTML, leftOutPicture };
}
