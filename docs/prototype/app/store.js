/* The prototype's stand-in for the server: who is signed in, every course in every state, and the topics.
   It starts from the courses copied from the site (data/site-data.js, data/lessons.js) and keeps what you change in this
   browser only (localStorage, key proto-app). Nothing is sent anywhere. "Start over" in the footer forgets it all.

   The rules are the ones in docs/product.md: any member can publish, only the author edits, an admin can only take a
   course off, drafts save by themselves, and changes to a published course go live on "Save changes". */
(() => {
  const SITE = window.SITE;
  const key = "proto-app";
  const day = 86_400_000;
  /** A fixed "now", so "published 4 days ago" reads the same on every visit. What you do yourself gets the real time. */
  const opened = Date.now();
  const limits = { coursesPerMember: 50, chapters: 30, lessons: 100, title: 120, description: 300, imageBytes: 10_000_000 };
  const people = { Rina: { name: "Rina", admin: false }, "Admin Sari": { name: "Admin Sari", admin: true } };

  const read = () => { try { return JSON.parse(localStorage.getItem(key) ?? "{}") ?? {}; } catch { return {}; } };
  let kept = { me: null, courses: {}, working: {}, removed: [], topics: null, fail: false, next: 5000, ...read() };
  const write = () => { try { localStorage.setItem(key, JSON.stringify(kept)); } catch {} };
  const copy = (value) => JSON.parse(JSON.stringify(value));
  const newId = () => { kept.next += 1; write(); return kept.next; };

  /** The courses as the site has them: all published. A lesson's text is looked up when it is read. */
  const fromSite = SITE.courses.map((course) => ({
    id: course.id,
    title: course.title,
    description: course.description,
    topic: course.topic,
    level: course.level,
    author: course.author,
    cover: course.cover,
    state: "published",
    published: opened - (0.8 + course.newest * 4.3) * day,
    changed: opened - (0.8 + course.newest * 4.3) * day,
    chapters: (SITE.outlines[course.id] ?? []).map((chapter, at) => ({
      id: `${course.id}-${at + 1}`,
      title: chapter.title,
      lessons: chapter.lessons.map((lesson, n) => ({ id: Number(/\/(\d+)(?:-[^/]*)?$/.exec(lesson.href)?.[1] ?? (at + 1) * 100 + n + 1), title: lesson.title, href: lesson.href })),
    })),
  }));
  /** What the practice site also has and a reader never sees: Rina's courses in every other state, and two taken off. */
  const lesson = (id, title, html = "") => ({ id, title, html });
  const seeded = [
    { id: 4001, title: "Draft about Git", description: "", topic: "Backend", level: "Beginner", author: "Rina", cover: "indigo", state: "draft", changed: opened - 7 * 3_600_000, chapters: [{ id: "4001-1", title: "Draft chapter", lessons: [lesson(40011, "Draft lesson", "<p>Not ready.</p>")] }] },
    { id: 4002, title: "Animation with CSS", description: "Move things with transitions and keyframes, without a library.", topic: "Frontend", level: "Beginner", author: "Rina", cover: "soft", state: "draft", changed: opened - 7.2 * 3_600_000, chapters: [{ id: "4002-1", title: "Transitions", lessons: [lesson(40021, "Your first transition", "<p>A <strong>transition</strong> tells the browser to change a value over time instead of at once.</p><pre><code>.button { transition: background-color 0.2s; }</code></pre><p>Hover the button and the color fades in.</p>"), lesson(40022, "Easing")] }] },
    { id: 4003, title: "Naming CSS classes", description: "Names that still make sense next year.", topic: "Frontend", level: "Intermediate", author: "Rina", cover: "sky", state: "unpublished", changed: opened - 31 * day, chapters: [{ id: "4003-1", title: "Names", lessons: [lesson(40031, "Say what it is, not how it looks", "<p>Call it <code>.price</code>, not <code>.red-text</code>. The color will change. What the thing is will not.</p>")] }] },
    { id: 4004, title: "Learn all of CSS in one hour", description: "Everything, fast.", topic: "Frontend", level: "Beginner", author: "Rina", cover: "close", state: "taken-off", changed: opened - 5 * day, takenOff: opened - 6 * day, chapters: [{ id: "4004-1", title: "All of it", lessons: [lesson(40041, "The whole of CSS", "<p>Coming soon.</p>")] }] },
    { id: 4005, title: "Win every argument online", description: "You will not.", topic: "Other", level: "Beginner", author: "Dimas", cover: "indigo", state: "taken-off", changed: opened - 9 * day, takenOff: opened - 9 * day, chapters: [{ id: "4005-1", title: "One", lessons: [lesson(40051, "Start", "<p>Text.</p>")] }] },
    { id: 4006, title: "Get rich with spreadsheets", description: "A promise nobody can keep.", topic: "Other", level: "Beginner", author: "Dimas", cover: "sky", state: "taken-off", changed: opened - 10 * day, takenOff: opened - 10 * day, chapters: [{ id: "4006-1", title: "One", lessons: [lesson(40061, "Start", "<p>Text.</p>")] }] },
  ];
  const starting = [...fromSite, ...seeded];

  /** Every course as it is now: the starting ones with your changes over them, plus the ones you made. */
  const all = () => {
    const ids = new Set(starting.map((course) => course.id));
    const list = starting.map((course) => kept.courses[course.id] ?? course);
    for (const [id, course] of Object.entries(kept.courses)) if (!ids.has(Number(id))) list.push(course);
    return list.filter((course) => !kept.removed.includes(course.id));
  };
  const get = (id) => all().find((course) => course.id === Number(id));
  const put = (course) => { kept.courses[course.id] = course; write(); return course; };
  const change = (id, patch) => put({ ...copy(get(id)), ...patch });

  const lessonsOf = (course) => course.chapters.flatMap((chapter) => chapter.lessons);
  /** A lesson's text: what you wrote, or the text copied from the site. */
  const textOf = (lesson) => lesson.html ?? window.LESSONS?.[lesson.href]?.html ?? "";
  /** A lesson copied from the site always has text (they were all checked when copied), also on pages that don't load the texts. */
  const hasText = (lesson) => (lesson.html === undefined && lesson.href ? true : textOf(lesson).replace(/<[^>]*>/g, "").trim().length > 0 || /<(img|iframe|pre)/.test(textOf(lesson)));
  /** What a reader gets: only lessons with text, and only chapters that still have one. */
  const forReaders = (course) => ({ ...course, chapters: course.chapters.map((chapter) => ({ ...chapter, lessons: chapter.lessons.filter(hasText) })).filter((chapter) => chapter.lessons.length) });

  const me = () => kept.me;
  const mineOnly = (course) => { if (!kept.me || course.author !== kept.me.name) throw new Error("refused"); };
  const adminOnly = () => { if (!kept.me?.admin) throw new Error("refused"); };

  const defaults = () => [...SITE.topics.map((name) => ({ name, hidden: false })), { name: "Data", hidden: true }].sort((a, b) => (a.name === "Other") - (b.name === "Other"));
  const topics = () => kept.topics ?? defaults();

  window.store = {
    limits,
    /** { name, admin } or null. */
    me,
    /** "Rina" has courses in every state, "Admin Sari" is the admin, any other name is a member with nothing yet. */
    signIn(name) { kept.me = people[name] ?? { name: String(name).trim().slice(0, 120), admin: false }; write(); return kept.me; },
    signOut() { kept.me = null; write(); },

    all,
    get,
    /** The catalog: published courses, newest first, as readers get them. */
    published: () => all().filter((course) => course.state === "published").sort((a, b) => b.published - a.published).map(forReaders),
    /** A published course as a reader gets it, or undefined. Its author also gets it in any other state; nobody else does,
        an admin neither (the privacy page says so). */
    forReading(id) {
      const course = get(id);
      if (!course) return undefined;
      if (course.state === "published") return forReaders(course);
      return kept.me?.name === course.author ? forReaders(course) : undefined;
    },
    /** The signed-in member's courses, last changed first. */
    mine: () => (kept.me ? all().filter((course) => course.author === kept.me.name).sort((a, b) => b.changed - a.changed) : []),
    lessonsOf,
    textOf,
    hasText,
    newId,

    /** A new draft of the signed-in member. Refuses over the limit. */
    create(title) {
      if (!kept.me) throw new Error("refused");
      if (this.mine().length >= limits.coursesPerMember) throw new Error("limit");
      return put({ id: newId(), title: String(title).trim().slice(0, limits.title), description: "", topic: "", level: "Beginner", author: kept.me.name, cover: "indigo", state: "draft", changed: Date.now(), chapters: [] });
    },
    /** The copy an author edits. For a published course it is apart from what readers see until goLive. */
    working(id) { const course = get(id); return course && copy(course.state === "published" ? kept.working[course.id] ?? course : course); },
    hasChanges: (id) => Boolean(kept.working[Number(id)]),
    /** Saves the author's copy: a draft at once, a published course only for its author until "Save changes". */
    keep(id, edited) {
      const course = get(id);
      mineOnly(course);
      const next = { ...copy(edited), id: course.id, author: course.author, state: course.state, published: course.published, takenOff: course.takenOff, changed: Date.now() };
      if (course.state === "published") { kept.working[course.id] = next; write(); } else put(next);
      return next;
    },
    /** "Save changes" on a published course: readers get the author's copy. */
    goLive(id) {
      const course = get(id);
      mineOnly(course);
      const next = kept.working[course.id];
      if (!next) return course;
      delete kept.working[course.id];
      return put({ ...next, changed: Date.now() });
    },
    discard(id) { delete kept.working[Number(id)]; write(); },
    /** Why a course can't be published yet, as sentences for its author. Empty when it can. */
    problems(course) {
      const found = [];
      if (!course.title.trim()) found.push("Give the course a title.");
      if (!course.description.trim()) found.push("Add a short description. Readers see it in the catalog.");
      if (!course.topic) found.push("Choose a topic.");
      if (!lessonsOf(course).some(hasText)) found.push("Write at least one lesson. Empty lessons are not shown to readers.");
      return found;
    },
    publish(id) {
      const course = get(id);
      mineOnly(course);
      if (course.state === "taken-off") throw new Error("taken-off");
      if (this.problems(course).length) throw new Error("not-ready");
      return change(id, { state: "published", published: Date.now(), changed: Date.now() });
    },
    unpublish(id) { const course = get(id); mineOnly(course); delete kept.working[course.id]; return change(id, { state: "unpublished", changed: Date.now() }); },
    remove(id) { const course = get(id); mineOnly(course); kept.removed.push(course.id); delete kept.courses[course.id]; delete kept.working[course.id]; write(); },

    /** Admin: off the catalog. Its author can change it, and can publish it again only after allow(). */
    takeOff(id) { adminOnly(); delete kept.working[Number(id)]; return change(id, { state: "taken-off", takenOff: Date.now() }); },
    allow(id) { adminOnly(); return change(id, { state: "unpublished", takenOff: undefined }); },

    /** [{ name, hidden }]. A hidden topic can't be picked and isn't in the catalog's filter; its courses stay published. */
    topics,
    visibleTopics: () => topics().filter((topic) => !topic.hidden).map((topic) => topic.name),
    renameTopic(old, name) {
      adminOnly();
      const next = String(name).trim();
      if (!next) throw new Error("no-name");
      if (topics().some((topic) => topic.name.toLowerCase() === next.toLowerCase() && topic.name !== old)) throw new Error("taken");
      kept.topics = topics().map((topic) => (topic.name === old ? { ...topic, name: next } : topic));
      for (const course of all()) if (course.topic === old) kept.courses[course.id] = { ...copy(course), topic: next };
      write();
    },
    setHidden(name, hidden) {
      adminOnly();
      if (hidden && topics().filter((topic) => !topic.hidden && topic.name !== name).length === 0) throw new Error("last-topic");
      kept.topics = topics().map((topic) => (topic.name === name ? { ...topic, hidden } : topic));
      write();
    },
    addTopic(name) {
      adminOnly();
      const next = String(name).trim();
      if (!next) throw new Error("no-name");
      if (topics().some((topic) => topic.name.toLowerCase() === next.toLowerCase())) throw new Error("taken");
      const list = topics().filter((topic) => topic.name !== "Other");
      kept.topics = [...list, { name: next, hidden: false }, ...topics().filter((topic) => topic.name === "Other")];
      write();
    },

    /** Does `work` the way the server would: after a short wait, and failing once when "Make the next save fail" is on.
        Pages show their saving state while this runs: `await store.send(() => store.publish(id))`. */
    async send(work, wait = 600) {
      await new Promise((done) => setTimeout(done, wait));
      if (kept.fail) { kept.fail = false; write(); dispatchEvent(new Event("proto-fail")); throw new Error("offline"); }
      return work();
    },
    failNext(on) { if (on !== undefined) { kept.fail = Boolean(on); write(); } return kept.fail; },
    /** Forgets everything done in the prototype, the covers and the last lesson read too. */
    reset() { for (const each of [key, "proto-covers", "proto-last", "proto-view"]) localStorage.removeItem(each); kept = { me: null, courses: {}, working: {}, removed: [], topics: null, fail: false, next: 5000 }; },

    /** "4 days ago", as the site says it. */
    ago(time) {
      const minutes = Math.max(0, Math.round((Date.now() - time) / 60_000));
      const say = (n, word) => `${n} ${word}${n === 1 ? "" : "s"} ago`;
      if (minutes < 1) return "just now";
      if (minutes < 60) return say(minutes, "minute");
      if (minutes < 60 * 24) return say(Math.round(minutes / 60), "hour");
      const days = Math.round(minutes / 60 / 24);
      return days < 30 ? say(days, "day") : days < 365 ? say(Math.round(days / 30), "month") : say(Math.round(days / 365), "year");
    },
  };
})();
