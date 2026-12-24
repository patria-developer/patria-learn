import type { Mode } from "#lib/mode";
import { themeColors } from "#lib/theme-colors";

/**
 * Light, until someone picks dark with the ModeSwitch. Their browser remembers it, in localStorage under "mode".
 * The head of the page gets this function as text, so it uses nothing from outside itself.
 */
function show(colors: Record<Mode, string>, chosen?: Mode) {
  const root = document.documentElement;
  let mode: Mode = chosen ?? "light";
  try {
    if (chosen) localStorage.setItem("mode", chosen);
    else mode = localStorage.getItem("mode") === "dark" ? "dark" : "light";
  } catch {
    // This browser keeps nothing for the site, so a choice lasts until the page is loaded again.
  }
  root.classList.toggle("dark", mode === "dark");
  // The browser's address bar.
  let bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!bar) {
    bar = document.createElement("meta");
    bar.name = "theme-color";
    document.head.append(bar);
  }
  bar.content = colors[mode];
}

/** For the head of the page: see ModeHead. */
export const modeScript = `(${show})(${JSON.stringify(themeColors)})`;

/** For a page that React makes in the browser, where a script in the head doesn't run. */
export const showRememberedMode = () => show(themeColors);

export const chooseMode = (mode: Mode) => show(themeColors, mode);
