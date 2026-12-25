/* A course's cover, shared by the catalog, the course page and the cover step.
   A cover is the writer's own picture, placed by x, y (which part shows, 0 to 100) and z (zoom), or one of the four
   default covers made of the logo's two shapes. What a writer changes here stays in this browser (key proto-covers). */
(() => {
  const { esc } = window.proto;
  const key = "proto-covers";
  const own = () => { try { return JSON.parse(localStorage.getItem(key) ?? "{}") ?? {}; } catch { return {}; } };
  const pairs = { indigo: "Indigo with a sky leaf", sky: "Sky with an indigo leaf", soft: "Soft with an indigo leaf", close: "Indigo with a white leaf" };

  /** What a course's cover is now: { src, x, y, z } when it has a picture, and always the default it falls back to. */
  function of(course) {
    const given = window.PHOTOS?.[course.id];
    const changed = own()[course.id];
    const picture = changed ? changed.src && changed : given && { ...given, src: `../${given.src}` };
    return { pair: pairs[changed?.pair ?? course.cover] ? changed?.pair ?? course.cover : "indigo", picture: picture || undefined };
  }
  /** How a picture sits in its frame: the same three numbers place it in a card, in a row and in the cover step. */
  const place = ({ x = 50, y = 50, z = 1 }) => `object-position: ${x}% ${y}%; transform: scale(${z}); transform-origin: ${x}% ${y}%`;
  const plural = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;

  /** The cover at the top of a card. */
  function html(course, cover = of(course)) {
    const count = `<span class="count">${plural(course.lessons, "lesson")}</span>`;
    return cover.picture
      ? `<div class="cover photo" aria-hidden="true"><img src="${esc(cover.picture.src)}" alt="" style="${place(cover.picture)}" decoding="async">${count}</div>`
      : `<div class="cover ${esc(cover.pair)} v${course.id % 3}" aria-hidden="true"><span class="leaf"></span>${count}</div>`;
  }
  /** The small square in a row. */
  function thumb(course, cover = of(course)) {
    return cover.picture
      ? `<span class="mark photo" aria-hidden="true"><img src="${esc(cover.picture.src)}" alt="" style="${place(cover.picture)}" decoding="async"></span>`
      : `<span class="mark ${esc(cover.pair)}" aria-hidden="true">${esc([...course.title.trim()][0] ?? "?")}</span>`;
  }
  /** Keeps a writer's change. False when the browser has no room for the picture. */
  function keep(id, value) {
    const all = own();
    all[id] = value;
    try { localStorage.setItem(key, JSON.stringify(all)); return true; } catch { return false; }
  }
  function forget(id) {
    const all = own();
    delete all[id];
    try { localStorage.setItem(key, JSON.stringify(all)); } catch {}
  }
  window.covers = { of, html, thumb, place, keep, forget, pairs };
})();
