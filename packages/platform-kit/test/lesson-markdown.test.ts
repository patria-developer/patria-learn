import { describe, expect, test } from "vitest";
import { looksLikeMarkdown, markdownToHtml } from "../src/lib/lesson-markdown";

describe("blocks are offered for what looks like Markdown", () => {
  test.each([
    ["a block of code", "Run this:\n\n```bash\nnpm i\n```"],
    ["a title", "# My course\n\nWords"],
    ["bold words", "This is **important**."],
    ["code in a line", "Run `npm i` first"],
    ["a link", "See [the site](https://example.com)."],
    ["a list", "Bring:\n- one\n- two"],
    ["a table", "Key | Does\n--- | ---\nq | quits"],
  ])("%s", (_, text) => {
    expect(looksLikeMarkdown(text)).toBe(true);
    expect(looksLikeMarkdown(text.replaceAll("\n", "\r\n"))).toBe(true);
  });

  test.each([
    ["words", "Words.\n\nMore words."],
    ["a remark above a command", "# install\nnpm i"],
    ["a script", "#!/bin/bash\n\n# Section\n\necho"],
    ["a settings file", "on:\n  - name: x\n    uses: y\n  - run: z"],
    ["patterns", '"exclude": ["**/node_modules/**", "**/*.ts"]'],
    ["Python", "def __init__(self, **kw):\n    f(**a) + g(**kw)"],
    ["code with lines that end", "/**\n * - **Note** `x`\n */\nlet a = 1;"],
    ["nothing", ""],
  ])("not %s", (_, text) => expect(looksLikeMarkdown(text)).toBe(false));
});

test.each([
  ["titles", "# One\n\n### Three ###\n\n## C#", "<h1>One</h1><h3>Three</h3><h2>C#</h2>"],
  ["titles with a line under them", "One\n===\n\nTwo\n---\nwords", "<h1>One</h1><h2>Two</h2><p>words</p>"],
  ["lines that belong together", "One\ntwo\n\nthree", "<p>One two</p><p>three</p>"],
  ["lines that end", "One  \ntwo\\\nthree<br>four", "<p>One<br>two<br>three<br>four</p>"],
  ["words", "**bold**, ***both***, *thin* and _thin_, `a **b** <c>`, **a *b* c**", "<p><strong>bold</strong>, <strong><em>both</em></strong>, <em>thin</em> and <em>thin</em>, <code>a **b** &lt;c&gt;</code>, <strong>a <em>b</em> c</strong></p>"],
  ["signs that mean nothing", "2 * 3 * 4, 2**10**2, snake_case_name, __init__, 5 < 6 & \"so\", a ` b", "<p>2 * 3 * 4, 2**10**2, snake_case_name, __init__, 5 &lt; 6 &amp; &quot;so&quot;, a ` b</p>"],
  ["signs behind a backslash", "\\*no\\* \\_no\\_ \\`no\\` C:\\dir", "<p>*no* _no_ `no` C:\\dir</p>"],
  ["code with a backtick", "``a`b`` and `` ` ``", "<p><code>a`b</code> and <code>`</code></p>"],
  ["bold words and links around code", "Open **`app.ts`** and [`useState`](https://react.dev/x)", '<p>Open <strong><code>app.ts</code></strong> and <a href="https://react.dev/x"><code>useState</code></a></p>'],
  ["links", '[the site](https://example.com/a_b_c "Title") and [a](https://x.com/*) and [b](https://y.com/*)', '<p><a href="https://example.com/a_b_c">the site</a> and <a href="https://x.com/*">a</a> and <a href="https://y.com/*">b</a></p>'],
  ["addresses", "https://example.com/_foo_/b, <https://a.b/c_d_?e=1&f=2> and **https://a.b**.", '<p><a href="https://example.com/_foo_/b">https://example.com/_foo_/b</a>, <a href="https://a.b/c_d_?e=1&amp;f=2">https://a.b/c_d_?e=1&amp;f=2</a> and <strong><a href="https://a.b">https://a.b</a></strong>.</p>'],
  ["a link whose words are an address", "[https://b.c/_d_](https://e.f)", '<p><a href="https://e.f">https://b.c/_d_</a></p>'],
  ["addresses beside other signs", "[see https://a.b/x] and _https://a.b/x_", '<p>[see <a href="https://a.b/x">https://a.b/x</a>] and <em><a href="https://a.b/x">https://a.b/x</a></em></p>'],
  ["addresses in brackets", "(see https://a.b/c?d=1&e=2) https://a.b/Git_(software).", '<p>(see <a href="https://a.b/c?d=1&amp;e=2">https://a.b/c?d=1&amp;e=2</a>) <a href="https://a.b/Git_(software)">https://a.b/Git_(software)</a>.</p>'],
  ["tabs in code", "```make\nall:\n\tgcc x\n```\n\n1. Do\n\n   ```\n   a:\n   \tb\n   ```\n\nafter\n\n\tx\n\t\ty", "<pre><code>all:\n\tgcc x</code></pre><ol><li><p>Do</p><pre><code>a:\n\tb</code></pre></li></ol><p>after</p><pre><code>x\n\ty</code></pre>"],
  ["an address with brackets", "([Git](https://en.wikipedia.org/wiki/Git_(software)))", '<p>(<a href="https://en.wikipedia.org/wiki/Git_(software)">Git</a>)</p>'],
  ["pictures", "![a *b*](x.png) and [![Build](b.svg)](https://ci.example.com)", '<p>a <em>b</em><img> and <a href="https://ci.example.com">Build<img></a></p>'],
  ["code", "```js\nif (a < b) {\n\n  # no title\n}\n```\nafter", "<pre><code>if (a &lt; b) {\n\n  # no title\n}</code></pre><p>after</p>"],
  ["code that shows how to write code", "````\n```\ninner\n```\n````", "<pre><code>```\ninner\n```</code></pre>"],
  ["code that is only further in", "Run:\n\n    npm i\n\n      x\n\nafter", "<p>Run:</p><pre><code>npm i\n\n  x</code></pre><p>after</p>"],
  ["a list", "- one\n- two\n  goes on\n- [x] three", "<ul><li><p>one</p></li><li><p>two goes on</p></li><li><p>three</p></li></ul>"],
  ["a list in a list", "- one\n  - deeper\n    - more\n- two\n\nafter", "<ul><li><p>one</p><ul><li><p>deeper</p><ul><li><p>more</p></li></ul></li></ul></li><li><p>two</p></li></ul><p>after</p>"],
  ["a list in a numbered list, two spaces in", "1. a\n  - b\n2. c", "<ol><li><p>a</p><ul><li><p>b</p></li></ul></li><li><p>c</p></li></ol>"],
  ["steps with code between them", "1. Install\n\n   ```\n   npm i\n\n     x\n   ```\n\n   Wait.\n\n2. Run", "<ol><li><p>Install</p><pre><code>npm i\n\n  x</code></pre><p>Wait.</p></li><li><p>Run</p></li></ol>"],
  ["a step with code right under it", "1. Install\n    ```\n    npm i\n    ```\n2. Run", "<ol><li><p>Install</p><pre><code>npm i</code></pre></li><li><p>Run</p></li></ol>"],
  ["steps that start later", "3. c\n4. d", '<ol start="3"><li><p>c</p></li><li><p>d</p></li></ol>'],
  ["two kinds of list after each other", "- a\n\n1. b", "<ul><li><p>a</p></li></ul><ol><li><p>b</p></li></ol>"],
  ["a quote with a list and code", "> careful\n> really\n>\n> - one\n>\n> ```\n> x\n> ```", "<p>careful really</p><ul><li><p>one</p></li></ul><pre><code>x</code></pre>"],
  ["a line between two parts", "a\n\n---\n\n* * *\n\nb", "<p>a</p><p>b</p>"],
  ["a table", "| Key | Does |\n|:---|---:|\n| `a \\| b` | quits |", "<table><tr><td>Key</td><td>Does</td></tr><tr><td><code>a | b</code></td><td>quits</td></tr></table>"],
  ["a table without lines beside it", "Key | Does\n--- | ---\nq | quits\n\nafter", "<table><tr><td>Key</td><td>Does</td></tr><tr><td>q</td><td>quits</td></tr></table><p>after</p>"],
])("%s", (_, text, html) => expect(markdownToHtml(text)).toBe(html));

const many = (text: string, letters = 100_000) => text.repeat(Math.ceil(letters / text.length));
test.each(
  Object.entries({
    script: "<script>alert(1)</script>",
    "not an address": '[x](javascript:alert(1)) "><img src=x onerror=alert(1)>[y](x"onclick="a)[`z`](`a`)',
    "nothing inside": "- \n- \n  - \n\n> \n>\n\n|\n|\n\n1.\n2.\n\n#",
    "no end": "```",
    dashes: `# A\n\n${many("-")} x`,
    "dashes and spaces": `# A\n\n${many("- ")}x`,
    "a title with space": `# a${many(" ")}b${many(" #")} c`,
    "empty lines": many("\n"),
    "lines of space": many("   \t\n"),
    brackets: many("["),
    links: many("[a]("),
    "links that don't end": many("[a](http://x "),
    "round brackets": `[a](${many("(")}`,
    titles: `[a](x ${many('" ')}`,
    pictures: many("!["),
    backticks: many("`"),
    "more and more backticks": Array.from({ length: 440 }, (_, at) => "`".repeat(at + 1)).join(" "),
    stars: many("*"),
    "bold that doesn't end": many("**a "),
    "thin that doesn't end": many("*a "),
    lines: many("_a "),
    items: many("- a\n"),
    "items in items": Array.from({ length: 440 }, (_, at) => `${" ".repeat(at)}- a`).join("\n"),
    "items in one line": `${many("- ")}a`,
    quotes: `${many("> ")}a`,
    "quotes without space": `${many(">")}a`,
    "rows of a table": `a|b\n--|--\n${many("a|")}`,
    backslashes: many("\\"),
    "an address with dots": `https://a${many(".")}b https://a${many(")")} https://a${many("(")}`,
    kept: many("\uFDD00\uFDD1`a`"),
  }),
)("odd text ends soon, and never writes HTML of its own: %s", (_, text) => {
  const from = performance.now();
  looksLikeMarkdown(text);
  const html = markdownToHtml(text);
  expect(performance.now() - from).toBeLessThan(1_500);
  expect(html.replace(/<\/?(?:h[1-6]|p|ul|ol|li|pre|code|strong|em|table|tr|td)>|<ol start="\d+">|<a href="[^"<>]*">|<\/a>|<img>|<br>/g, "")).not.toMatch(/[<>\uFDD0]/);
});
