/* Sign in, as a page: where a visitor lands who opened a page that needs a member. Everywhere else signing in is the
   panel under "Sign in" in the header. One button; it opens the practice step (shell.practice), and then the page
   the visitor was going to opens. */
(() => {
  const { esc, initials } = window.proto;
  const { store, shell } = window;
  const $ = (selector, root = document) => root.querySelector(selector);

  // Only pages of this site can come after signing in.
  const asked = shell.param("next") ?? "";
  const next = /^[a-z-]+\.html(\?[^#]*)?$/.test(asked) && !asked.startsWith("sign-in.html") ? asked : "my-courses.html";
  if (store.me()) { location.replace(next); return; }
  // A page that comes back from the browser's memory may be signed in by now.
  addEventListener("pageshow", (event) => { if (event.persisted) location.reload(); });

  // What signing in is for depends on where the visitor was going.
  $("#lead").textContent = next === "write.html" ? "Then you can start your course." : /^(write|cover)/.test(next) ? "Then you can go on writing." : "";
  $("#lead").hidden = !$("#lead").textContent;
  $("#door").hidden = false;

  $("#google").addEventListener("click", () => shell.practice({ next, back: $("#google"), said: $("#said") }));
})();
