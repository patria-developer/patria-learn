/* What every page of the prototype shares: the header, the footer, and a few helpers (window.shell).
   A page has <header class="site-header" id="site-header" data-current="catalog"></header>, <main id="content">,
   <footer class="site-footer" id="site-footer"></footer>, and loads store.js before this file. */
(() => {
  const { esc, initials } = window.proto;
  const store = window.store;
  const $ = (selector, root = document) => root.querySelector(selector);
  const me = store.me();
  const header = $("#site-header");
  const current = header?.dataset.current ?? "";
  const here = `${location.pathname.split("/").pop()}${location.search}`;

  if (header) {
    const link = (href, text, name) => `<a href="${href}"${current === name ? ' aria-current="page"' : ""}>${text}</a>`;
    header.innerHTML = `
      <a class="logo" href="catalog.html">
        <svg viewBox="0 0 640 640" aria-hidden="true"><rect width="640" height="640" rx="140" fill="#4254a6"/><path d="M198 385V229a90 90 0 0 1 90-90h110a46 46 0 0 1 46 46v114a86 86 0 0 1-86 86z" fill="#24b9fd"/><path d="M198 453a44 44 0 0 1 44-44h78v82a40 40 0 0 1-40 40h-42a40 40 0 0 1-40-40z" fill="#fff"/></svg>
        Patria Learn
      </a>
      <nav class="site-nav" aria-label="Site">
        ${link("catalog.html", "Catalog", "catalog")}
        ${me ? link("my-courses.html", "My courses", "my-courses") : ""}
        ${me?.admin ? link("admin.html", "Admin", "admin") : ""}
      </nav>
      <form class="search" role="search" id="search" action="catalog.html">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input type="search" name="q" placeholder="Search courses and lessons" aria-label="Search courses and lessons" autocomplete="off">
        <kbd aria-hidden="true">/</kbd>
      </form>
      <div class="end">
        <button class="icon-button" id="mode" type="button">
          <svg class="icon moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
          <svg class="icon sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>
        </button>
        ${me
          ? `${/^(my-courses\.html|write\.html$)/.test(here) ? "" : '<a class="button" href="write.html">Write a course</a>'}
             <details class="account"><summary aria-label="Account of ${esc(me.name)}"><span class="avatar" aria-hidden="true">${esc(initials(me.name))}</span></summary>
               <div class="menu"><p class="who"><bdi>${esc(me.name)}</bdi></p><a href="my-courses.html">My courses</a><a class="only-phone" href="write.html">Write a course</a>${me.admin ? '<a href="admin.html">Admin</a>' : ""}<button type="button" id="sign-out">Sign out</button></div>
             </details>`
          : current === "sign-in"
            ? '<a class="quiet-link" href="sign-in.html?next=catalog.html" aria-current="page">Sign in</a>'
            // Signing in is one button, so it needs no page of its own: it opens under the word, and the reader stays where they are.
            // On the real site this is a <details> too, and works without JavaScript; the button is the link to Google.
            : `<details class="account sign" id="sign-in"><summary class="quiet-link">Sign in</summary>
               <div class="menu">
                 <button class="button primary" id="panel-google" type="button"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12h-8M20 12a8 8 0 1 1-2.34-5.66"/></svg>Continue with Google</button>
                 <p class="said" id="panel-said" role="status"></p>
                 <p class="keeps-title">What the site keeps from Google</p>
                 <ul class="keeps"><li>Your name and picture<span>Shown beside the courses you write.</span></li><li>Your email address<span>Only for signing in. It is never shown.</span></li></ul>
               </div>
             </details>`}
      </div>`;
    const mode = $("#mode");
    const nameMode = () => mode.setAttribute("aria-label", window.proto.mode === "dark" ? "Switch to light" : "Switch to dark");
    mode.addEventListener("click", () => { window.proto.toggleMode(); nameMode(); });
    nameMode();
    $("#sign-out")?.addEventListener("click", () => { store.signOut(); location.href = "catalog.html"; });
    const account = $(".account");
    if (account?.classList.contains("sign")) {
      // catalog.html#sign-in opens it, so a link can lead straight to the open panel.
      if (location.hash === "#sign-in") account.open = true;
      $("#panel-google").addEventListener("click", () => window.shell.practice({ back: $("#panel-google"), said: $("#panel-said") }));
    }
    if (account) {
      addEventListener("click", (event) => { if (account.open && !account.contains(event.target) && !event.target.closest?.("dialog")) account.open = false; });
      // The practice step is a dialog on top: the panel under it stays open, so cancelling comes back to it.
      account.addEventListener("focusout", (event) => { if (account.open && event.relatedTarget && !account.contains(event.relatedTarget) && !event.relatedTarget.closest("dialog")) account.open = false; });
      addEventListener("keydown", (event) => { if (event.key === "Escape" && account.open) { account.open = false; $("summary", account).focus(); } });
    }
    // "/" puts the cursor in the search box, on every page.
    addEventListener("keydown", (event) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const at = document.activeElement;
      if (at && (/^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName) || at.isContentEditable)) return;
      event.preventDefault();
      $("#search input").focus();
    });
  }

  const footer = $("#site-footer");
  if (footer) {
    const notes = () => document.documentElement.dataset.notes !== "off";
    try { if (localStorage.getItem("proto-notes") === "off") document.documentElement.dataset.notes = "off"; } catch {}
    footer.innerHTML = `<span>Patria Learn</span><a href="privacy.html">Privacy</a>
      <span class="tools"><span>Prototype:</span><a href="../index.html">Start page</a><button type="button" id="notes"></button><button type="button" id="fail"></button><button type="button" id="reset">Start over</button></span>`;
    const draw = () => {
      $("#notes").textContent = notes() ? "Hide the notes" : "Show the notes";
      $("#fail").textContent = store.failNext() ? "The next save will fail" : "Make the next save fail";
      $("#fail").setAttribute("aria-pressed", String(store.failNext()));
    };
    $("#notes").addEventListener("click", () => {
      document.documentElement.dataset.notes = notes() ? "off" : "on";
      try { localStorage.setItem("proto-notes", document.documentElement.dataset.notes); } catch {}
      draw();
    });
    $("#fail").addEventListener("click", () => { store.failNext(!store.failNext()); draw(); });
    addEventListener("proto-fail", draw);
    $("#reset").addEventListener("click", async () => {
      if (await window.shell.confirm({ title: "Start the prototype over?", text: "Everything you wrote, published or took off here is forgotten, and you are signed out.", yes: "Start over", danger: true })) { store.reset(); location.href = "catalog.html"; }
    });
    draw();
  }

  // A page that comes back with the browser's Back button may be an old copy: draw it again from what is kept now.
  addEventListener("pageshow", (event) => { if (event.persisted) location.reload(); });

  // For the checks: did this page arrive with movement?
  addEventListener("pagereveal", (event) => { window.arrivedMoving = Boolean(event.viewTransition); });

  window.shell = {
    param: (name) => new URLSearchParams(location.search).get(name),
    /** For a page that needs a member: sends anyone else to sign in and back. Gives the member, or null while leaving. */
    needMember() {
      if (store.me()) return store.me();
      location.replace(`sign-in.html?next=${encodeURIComponent(here)}`);
      return null;
    },
    /** Asks before something that can't be undone. Gives true for yes. */
    /** The practice step, which stands where Google's own page would be: choose one of the made-up people or type
        another name. Then `next` opens, or the page the visitor is on loads again, signed in. */
    practice({ next, back, said } = {}) {
      if (said) said.textContent = "";
      const people = [["Rina", "Has courses in every state"], ["Admin Sari", "The admin"]];
      const dialog = document.createElement("dialog");
      dialog.className = "ask practice";
      dialog.setAttribute("aria-labelledby", "practice-title");
      dialog.innerHTML = `
        <p class="note">On the real site this is Google's own page.</p>
        <h2 id="practice-title">Practice sign-in</h2>
        <p>This is not Google. The people here are made up, and nobody is asked for a password.</p>
        <div class="people">${people.map(([name, what]) => `<button type="button" class="button person" data-name="${esc(name)}"><span class="avatar" aria-hidden="true">${esc(initials(name))}</span><span>${esc(name)}<small>${esc(what)}</small></span></button>`).join("")}</div>
        <form id="other" novalidate>
          <div class="field"><label for="name">Another name</label><input class="input" id="name" maxlength="60" autocomplete="off" aria-describedby="name-help"><p class="help" id="name-help">A new member, with no courses yet.</p><p class="problem" id="name-problem" role="alert" hidden>Type a name first.</p></div>
          <button class="button" type="submit">Sign in with this name</button>
        </form>
        <div class="acts"><button type="button" class="button" id="cancel">Cancel</button></div>`;
      document.body.append(dialog);
      let leaving = false;
      const close = () => {
        dialog.close();
        dialog.remove();
        if (said) said.textContent = "You did not sign in.";
        const panel = back?.closest("details");
        if (panel) panel.open = true;
        back?.focus();
      };
      const enter = async (name, button) => {
        if (leaving) return;
        leaving = true;
        // The wait stands in for Google answering.
        await this.busy(button, "Signing in…", () => new Promise((done) => setTimeout(done, 350)));
        store.signIn(name);
        if (next) location.replace(next);
        else { history.replaceState(null, "", location.pathname + location.search); location.reload(); }
      };
      dialog.addEventListener("click", (event) => {
        const person = event.target.closest(".person");
        if (person) enter(person.dataset.name, person);
        else if (event.target.closest("#cancel") && !leaving) close();
      });
      $("#other", dialog).addEventListener("submit", (event) => {
        event.preventDefault();
        const field = $("#name", dialog);
        const name = field.value.trim();
        $("#name-problem", dialog).hidden = Boolean(name);
        if (!name) { field.setAttribute("aria-invalid", "true"); field.focus(); return; }
        enter(name, $('button[type="submit"]', dialog));
      });
      $("#name", dialog).addEventListener("input", (event) => { event.target.removeAttribute("aria-invalid"); $("#name-problem", dialog).hidden = true; });
      dialog.addEventListener("cancel", (event) => { event.preventDefault(); if (!leaving) close(); });
      dialog.showModal();
      $(".person", dialog).focus();
    },
    confirm({ title, text = "", yes = "Yes", no = "Cancel", danger = false }) {
      return new Promise((done) => {
        const dialog = document.createElement("dialog");
        dialog.className = "ask";
        dialog.setAttribute("aria-labelledby", "ask-title");
        dialog.innerHTML = `<h2 id="ask-title">${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ""}<div class="acts"><button type="button" class="button" value="no">${esc(no)}</button><button type="button" class="button ${danger ? "danger" : "primary"}" value="yes">${esc(yes)}</button></div>`;
        document.body.append(dialog);
        const close = (answer) => { dialog.close(); dialog.remove(); done(answer); };
        dialog.addEventListener("click", (event) => { const button = event.target.closest("button"); if (button) close(button.value === "yes"); });
        dialog.addEventListener("cancel", (event) => { event.preventDefault(); close(false); });
        dialog.showModal();
        $('button[value="no"]', dialog).focus();
      });
    },
    /** While `work` runs, the button can't be pressed and says `label` ("Publishing…"). Gives what `work` gives; lets its error through. */
    async busy(button, label, work) {
      const was = button.innerHTML;
      button.disabled = true;
      button.classList.add("busy");
      // The walking dots stand for the three dots of "Publishing…".
      button.textContent = label.replace(/…$/, "");
      button.setAttribute("aria-label", label);
      const held = document.activeElement === button;
      try { return await work(); } finally {
        button.disabled = false;
        button.classList.remove("busy");
        button.removeAttribute("aria-label");
        button.innerHTML = was;
        // A button can't keep the focus while it can't be pressed: give it back, unless the page has put it somewhere.
        if (held && (document.activeElement === document.body || !document.activeElement) && button.isConnected && !button.hidden) button.focus();
      }
    },
    /** The "Saving…", "Saved", "Not saved" line of a page that saves by itself. `again` runs when "Try again" is pressed. */
    saving(line) {
      line.classList.add("saving");
      line.setAttribute("role", "status");
      return {
        now() { line.classList.remove("bad"); line.textContent = "Saving…"; },
        done() { line.classList.remove("bad"); line.textContent = "Saved"; },
        fail(again) {
          line.classList.add("bad");
          line.innerHTML = 'Not saved. Your words are still here. <button type="button" class="button small">Try again</button>';
          $("button", line).addEventListener("click", again);
        },
      };
    },
    /** A sentence for a failed send, for the person who pressed the button. */
    why(error) {
      return { offline: "That did not go through. Check your connection and try again.", refused: "You can't do that with this account.", limit: `You have ${store.limits.coursesPerMember} courses, which is the most one member can have.`, "taken-off": "An admin took this course off. It can be published again after an admin allows it.", "not-ready": "This course is not ready to publish yet.", taken: "There is already a topic with that name.", "no-name": "Give the topic a name.", "last-topic": "One topic has to stay shown." }[error?.message] ?? "Something went wrong. Try again.";
    },
  };
})();
