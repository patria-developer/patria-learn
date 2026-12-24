/**
 * Markdown, as a README or the copy button of an AI chat gives it, as the HTML of a lesson's blocks. It only runs when
 * the author asks for it (paste-offer.ts), because code can look the same: "# install" is also a remark in a script.
 */

const safe = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const blank = (line: string | undefined) => !line?.trim();

/** The signs that open a block of code. Behind them can be the name of the language, but no other backtick. */
const fence = (line: string) => /^\s*(`{3,}|~{3,})([^`]*)$/.exec(line)?.[1];
const closes = (line: string, open: string) => fence(line)?.startsWith(open) && !line.trim().replaceAll(open[0]!, "");
const heading = (line: string) => /^ {0,3}(#{1,6})[ \t]+(\S.*)$/.exec(line);
const item = (line: string) => /^(\s*)([-*+]|(\d{1,9})[.)])([ \t]+)(\S.*)$/.exec(line);
/** The line under the names of a table. */
const isDivider = (line: string | undefined) => line !== undefined && /^[\s:|-]+$/.test(line) && line.includes("|") && line.includes("--");
const isRule = (line: string) => /^(?:\*{3,}|-{3,}|_{3,})$/.test(line.replace(/\s/g, ""));

/** Whether to offer blocks for pasted text. A wrong answer changes nothing in it. */
export function looksLikeMarkdown(text: string) {
  const lines = text.split(/\r\n?|\n/);
  if (lines.some((line, at) => fence(line) || isDivider(lines[at + 1]) || (heading(line) && blank(lines[at - 1]) && blank(lines[at + 1]) && !text.startsWith("#!")))) return true;
  // Lines of code. What follows are only signs that code has too.
  if (lines.some((line) => /^\s*\/[/*]|[;{]$/.test(line.trimEnd()))) return false;
  const items = lines.filter((line) => item(line));
  return (
    // "- name: x" is a settings file.
    (items.length > 1 && !items.some((line) => /^\s*\S+\s+[\w-]+:(?:\s|$)/.test(line))) ||
    /(?<![^\s(])(?:\*\*[\p{L}\p{N}`"(][^*]{0,300}\*\*|`[^`\n]{1,300}`)(?![^\s.,:;!?)])|\]\((?:https?:\/\/|mailto:)/u.test(text)
  );
}

export const markdownToHtml = (text: string) => blocks(text.replace(/[\uFDD0\uFDD1]/g, "").split(/\r\n?|\n/), 0);

/** Spaces in front, a tab counted as four. */
const indentOf = (line: string) => line.slice(0, line.length - line.trimStart().length).replaceAll("\t", "    ").length;
/** Without the first `columns` of the space in front. The rest stays as it is: a Makefile needs its tabs. */
function outdent(line: string, columns: number) {
  let at = 0;
  while (columns > 0 && (line[at] === " " || line[at] === "\t")) columns -= line[at++] === "\t" ? 4 : 1;
  return " ".repeat(Math.max(0, -columns)) + line.slice(at);
}
const code = (lines: string[]) => `<pre><code>${safe(lines.join("\n"))}</code></pre>`;

function blocks(lines: string[], depth: number): string {
  let html = "";
  let at = 0;
  const list = (line: string) => depth < 12 && item(line);
  const starts = (line: string) => blank(line) || fence(line) || heading(line) || isRule(line) || list(line) || /^\s*>/.test(line);

  while (at < lines.length) {
    const line = lines[at]!;
    const open = fence(line);
    const title = heading(line);
    if (blank(line) || isRule(line)) at++;
    else if (open) {
      const inside: string[] = [];
      for (at++; at < lines.length && !closes(lines[at]!, open); at++) inside.push(blank(lines[at]) ? lines[at]! : outdent(lines[at]!, indentOf(line)));
      at++;
      html += code(inside);
    } else if (list(line)) html += readList();
    else if (indentOf(line) >= 4) {
      const inside: string[] = [];
      while (at < lines.length && (blank(lines[at]) || indentOf(lines[at]!) >= 4)) inside.push(outdent(lines[at++]!, 4));
      while (blank(inside.at(-1))) inside.pop();
      html += code(inside);
    } else if (title) {
      at++;
      const size = title[1]!.length;
      html += `<h${size}>${words(title[2]!.trimEnd().replace(/(?<=\s)#+$/, "").trimEnd())}</h${size}>`;
    } else if (/^\s*>/.test(line)) {
      const inside: string[] = [];
      while (at < lines.length && /^\s*>/.test(lines[at]!)) inside.push(lines[at++]!.replace(/^\s*>(?:\s?>)* ?/, ""));
      html += blocks(inside, depth + 1);
    } else if (line.includes("|") && isDivider(lines[at + 1])) {
      const rows = [line];
      for (at += 2; at < lines.length && lines[at]!.includes("|"); at++) rows.push(lines[at]!);
      html += `<table>${rows.map((row) => `<tr>${cells(row).map((cell) => `<td>${words(cell)}</td>`).join("")}</tr>`).join("")}</table>`;
    } else {
      const body = [lines[at++]!];
      while (at < lines.length && !starts(lines[at]!) && !/^\s*=+\s*$/.test(lines[at]!)) body.push(lines[at++]!);
      // A title can also have a line of "=" or "-" under it. A line of "-" by itself only draws a line.
      const under = lines[at] === undefined ? "" : lines[at]!.trim();
      const size = body.length === 1 && /^=+$/.test(under) ? 1 : body.length === 1 && /^-{3,}$/.test(under) ? 2 : 0;
      if (size || /^=+$/.test(under)) at++;
      html += size ? `<h${size}>${words(body[0]!.trim())}</h${size}>` : `<p>${sentence(body)}</p>`;
    }
  }
  return html;

  /** Items as far in as the first one. What is further in belongs to the item above it. */
  function readList() {
    const first = item(lines[at]!)!;
    const indent = indentOf(lines[at]!);
    const numbered = first[3] !== undefined;
    let items = "";
    while (at < lines.length) {
      const found = item(lines[at]!);
      if (!found || indentOf(lines[at]!) > indent + 1 || indentOf(lines[at]!) < indent || (found[3] !== undefined) !== numbered) break;
      const width = indent + found[2]!.length + Math.min(found[4]!.length, 4);
      const inside = [found[5]!.replace(/^\[[ xX]\]\s+/, "")];
      let open = fence(inside[0]!);
      for (at++; at < lines.length; at++) {
        const next = lines[at]!;
        const belongs = blank(next)
          ? indentOf(lines.slice(at, at + 3).find((later) => !blank(later)) ?? "") > indent || Boolean(open)
          : indentOf(next) > indent + (item(next) ? 1 : 0) || (!open && !blank(lines[at - 1]) && !starts(next));
        if (!belongs) break;
        inside.push(outdent(next, width));
        open = open ? (closes(next, open) ? undefined : open) : fence(next);
      }
      items += `<li>${blocks(inside, depth + 1)}</li>`;
      while (at < lines.length && blank(lines[at])) at++;
    }
    const start = Number(first[3] ?? 1);
    return numbered ? `<ol${start === 1 ? "" : ` start="${start}"`}>${items}</ol>` : `<ul>${items}</ul>`;
  }
}

/** Lines that belong together. Two spaces at the end, or a backslash, keep the line's end. */
function sentence(lines: string[]) {
  return lines
    .map((line, at) => {
      const text = line.trimEnd();
      const ends = at < lines.length - 1 && (line.length - text.length > 1 || text.endsWith("\\"));
      return words((ends && text.endsWith("\\") ? text.slice(0, -1) : text).trim()) + (at === lines.length - 1 ? "" : ends ? "<br>" : " ");
    })
    .join("");
}

const cells = (row: string) =>
  row
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replaceAll("\\|", "|"));

/** An address can have brackets itself: https://en.wikipedia.org/wiki/Git_(software). A title behind it is left out. */
const address = String.raw`\(((?:[^()\s\uFDD0]|\([^()\s\uFDD0]{0,500}\)){1,2000})(?:\s+&quot;[^()]{0,300}&quot;)?\)`;
const picture = new RegExp(String.raw`!\[([^\[\]]{0,1000})\]${address}`, "g");
const link = new RegExp(String.raw`\[([^\[\]]{1,1000})\]${address}`, "g");

/** A bare address becomes a link, without the signs that belong to the sentence around it. */
function bareLink(found: string, keep: (html: string) => string) {
  let end = found.length;
  let open = found.split("(").length - found.split(")").length;
  for (; /[.,:!?)\]_]/.test(found[end - 1]!); end--) if (found[end - 1] === ")" && open++ >= 0) break;
  const to = found.slice(0, end);
  return keep(`<a href="${to}">${to}</a>`) + found.slice(end);
}

/** The words of one line. Code and addresses are put away first, because the signs in them mean nothing. */
function words(text: string) {
  const kept: string[] = [];
  const keep = (html: string) => `\uFDD0${kept.push(html) - 1}\uFDD1`;
  const back = (html: string): string => html.replace(/\uFDD0(\d+)\uFDD1/g, (_, at) => back(kept[Number(at)]!));
  return back(
    safe(putCodeAway(text, keep))
      .replace(picture, (_, words) => words + keep("<img>"))
      // An address in the words of a link is only words.
      .replace(link, (_, words: string, to) => `${keep(`<a href="${to}">`)}${words.replace(/https?:\/\/[^\s\uFDD0]+/g, keep)}${keep("</a>")}`)
      .replace(/&lt;(https?:\/\/(?:[^\s&]|&amp;)+)&gt;/g, (_, to) => keep(`<a href="${to}">${to}</a>`))
      .replace(/https?:\/\/(?:[^\s&*\uFDD0]|&amp;)+/g, (found) => bareLink(found, keep))
      .replace(/&lt;br ?\/?&gt;/gi, "<br>")
      .replace(/(?<![\w*])\*\*\*(?=[^\s*])([^*]{1,1000})(?<=\S)\*\*\*/g, "<strong><em>$1</em></strong>")
      .replace(/(?<![\w*])\*\*(?=[^\s*])((?:[^*]|\*(?!\*)){1,1000}?)(?<=\S)\*\*/g, "<strong>$1</strong>")
      .replace(/(?<![\w*])\*(?=[^\s*])([^*]{1,1000})(?<=\S)\*(?![\w*])/g, "<em>$1</em>")
      // Two of them are a name in code: __init__.
      .replace(/(?<!\w)_(?=[^\s_])([^_]{1,1000})(?<=\S)_(?!\w)/g, "<em>$1</em>"),
  );
}

/** Code ends with as many backticks as it starts with. Behind a backslash a sign is only a sign. */
function putCodeAway(text: string, keep: (html: string) => string) {
  const signs = /\\([!-/:-@[-`{-~])|`+/g;
  const without = new Set<number>();
  let out = "";
  let from = 0;
  for (let found = signs.exec(text); found; found = signs.exec(text)) {
    const [sign, escaped] = found;
    out += text.slice(from, found.index);
    from = signs.lastIndex;
    if (escaped) {
      out += keep(safe(escaped));
      continue;
    }
    const runs = /`+/g;
    runs.lastIndex = from;
    let end = without.has(sign.length) ? null : runs.exec(text);
    while (end && end[0].length !== sign.length) end = runs.exec(text);
    if (end) {
      const inside = text.slice(from, end.index);
      out += keep(`<code>${safe(/^ .*\S.* $/.test(inside) ? inside.slice(1, -1) : inside)}</code>`);
      from = signs.lastIndex = runs.lastIndex;
    } else {
      without.add(sign.length);
      out += sign;
    }
  }
  return out + text.slice(from);
}
