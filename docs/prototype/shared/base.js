/* What every prototype page shares: light is the default, a switch remembers dark, and small helpers.
   Put <script src="…/shared/base.js"></script> in the head, before the style sheet paints. */
(() => {
  const key = "proto-mode";
  const read = () => (localStorage.getItem(key) === "dark" ? "dark" : "light");
  const show = (mode) => {
    document.documentElement.dataset.mode = mode;
    document.documentElement.style.colorScheme = mode;
  };
  show(read());
  window.proto = {
    get mode() { return read(); },
    /** Switches light and dark, remembers it, and tells the page. */
    toggleMode() {
      const next = read() === "dark" ? "light" : "dark";
      localStorage.setItem(key, next);
      show(next);
      document.dispatchEvent(new CustomEvent("proto-mode", { detail: next }));
      return next;
    },
    /** Text that is safe to put into HTML. */
    esc: (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`),
    /** The letters to show for a name: "Patria Developer" gives "PD". Works for any script. */
    initials: (name) => { const parts = String(name).trim().split(/\s+/).filter(Boolean); return ((parts[0] ? [...parts[0]][0] : "?") + (parts.length > 1 ? [...parts.at(-1)][0] : "")).toUpperCase(); },
    /** True when the reader asked the device for less movement. */
    calm: () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  };
})();
