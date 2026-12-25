/* The page a visitor gets instead of the one they asked for: an address that is not there, a page that failed on our
   side, or a page they may not open. One shape for the three, told apart by the drawing and its color.
   `small.stop(main, kind)` draws it into a page's <main>; not-found.html draws the kind its address asks for
   (not-found.html, not-found.html?kind=error, not-found.html?kind=refused). The admin page uses it for a member who is
   no admin. */
(() => {
  const store = window.store;
  /* The logo's three shapes. Not there: the leaf is only its outline. Failed: the leaf has slipped. Refused: the leaf is locked. */
  const field = '<rect width="640" height="640" rx="140" fill="#4254a6"/>';
  const leaf = "M198 385V229a90 90 0 0 1 90-90h110a46 46 0 0 1 46 46v114a86 86 0 0 1-86 86z";
  const block = "M198 453a44 44 0 0 1 44-44h78v82a40 40 0 0 1-40 40h-42a40 40 0 0 1-40-40z";
  const kinds = {
    "not-found": {
      tab: "Page not found",
      title: "This page doesn't exist",
      text: "The link may be wrong, or the page was taken down.",
      drawing: `${field}<path d="${leaf}" fill="none" stroke="#24b9fd" stroke-width="12" stroke-dasharray="30 24" stroke-linecap="round"/><path d="${block}" fill="#fff"/>`,
      ways: () => `<a class="button primary" href="catalog.html">Go to the catalog</a>${history.length > 1 ? '<button class="button" type="button" data-back>Back</button>' : ""}`,
    },
    error: {
      tab: "This page didn't load",
      title: "This page didn't load",
      text: "Something went wrong on our side. Try again now, or come back in a few minutes.",
      drawing: `${field}<path d="${leaf}" fill="#24b9fd" transform="rotate(16 198 385)"/><path d="${block}" fill="#fff" transform="translate(96 28) rotate(-12 259 470)"/>`,
      ways: () => '<button class="button primary" type="button" data-again>Try again</button><a class="button" href="catalog.html">Go to the catalog</a>',
    },
    refused: {
      tab: "Only admins",
      title: "This page is for admins",
      text: "Admins edit the topics and look after what is published.",
      drawing: `${field}<path d="${leaf}" fill="#24b9fd"/><path d="${block}" fill="#fff"/><g fill="none" stroke="#161b33" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"><rect x="272" y="254" width="100" height="78" rx="16" fill="#161b33"/><path d="M294 254v-26a28 28 0 0 1 56 0v26"/></g>`,
      ways: () => `<a class="button primary" href="catalog.html">Go to the catalog</a>${store.me() ? '<a class="button" href="my-courses.html">My courses</a>' : ""}`,
    },
  };

  function stop(main, asked) {
    const kind = kinds[asked] ? asked : "not-found";
    const say = kinds[kind];
    document.title = `${say.tab} · Patria Learn`;
    main.innerHTML = `<div class="stop ${kind}">
      <div class="words"><h1 class="title">${say.title}</h1><p>${say.text}</p><div class="ways">${say.ways()}</div></div>
      <div class="sign" aria-hidden="true"><svg viewBox="0 0 640 640">${say.drawing}</svg></div>
    </div>`;
    main.querySelector("[data-back]")?.addEventListener("click", () => history.back());
    // The page is asked for again. While it loads the button says so.
    main.querySelector("[data-again]")?.addEventListener("click", (event) => window.shell.busy(event.currentTarget, "Trying again…", () => new Promise((done) => setTimeout(() => { location.reload(); done(); }, 400))));
    return kind;
  }

  window.small = { stop };
  const main = document.querySelector("main[data-stop]");
  if (main) stop(main, new URLSearchParams(location.search).get("kind") ?? "not-found");
})();
