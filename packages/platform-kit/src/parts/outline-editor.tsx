"use client";

import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection } from "@dnd-kit/core";
import { createContext, memo, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { buttonClasses } from "#lib/button-classes";
import { controlClasses } from "#lib/control-classes";
import { useTypedEarly } from "#lib/early";
import { Icon, type IconName } from "#lib/icons";
import Link from "#lib/link";
import * as outline from "#lib/outline";
import type { LessonPlace, OutlineChapter } from "#lib/outline";
import { cn } from "#lib/utils";
import { Button } from "#parts/button";
import { ConfirmDialog } from "#parts/confirm-dialog";

export type { OutlineChapter, OutlineLesson } from "#lib/outline";

export type OutlineEditorProps = {
  /**
   * A key has to stay the same while its row is on screen. When saving gives a new chapter or
   * lesson its number, keep the key and hold the number beside it: a new key draws a new row,
   * which drops the focus and what was being typed.
   */
  chapters: OutlineChapter[];
  onChange: (chapters: OutlineChapter[]) => void;
  /** Letters in a title. */
  maxTitle: number;
  maxChapters: number;
  /** In the whole course. */
  maxLessons: number;
  /** A key for a new chapter or lesson. */
  newKey: () => string;
  /**
   * True while a title field holds something that isn't in the outline yet: a new chapter or lesson that
   * wasn't added, or a rename that wasn't kept. False again once none does, also when this part goes away.
   */
  onHalfTyped?: (half: boolean) => void;
  /** A course without chapters starts here: the cursor waits in the field for the first chapter. */
  startAtChapter?: boolean;
  /** The keys of the chapters that are folded at first. */
  startFolded?: readonly string[];
  onFold?: (folded: string[]) => void;
};

/** Each title field says here whether it holds something that isn't in the outline, and in which chapter it is. */
const HalfTyped = createContext<(field: string, half: boolean, chapter?: string) => void>(() => {});
const InChapter = createContext<string | undefined>(undefined);

function useHalfTyped(field: string, half: boolean) {
  const say = useContext(HalfTyped);
  const chapter = useContext(InChapter);
  useEffect(() => {
    if (!half) return;
    say(field, true, chapter);
    return () => say(field, false);
  }, [say, field, half, chapter]);
}

type Kind = "chapter" | "lesson";
type Item = { kind: Kind; key: string };
/** A button of a row, to put the focus back on. */
type Does = "rename" | "up" | "down" | "delete";
/** Something picked up. `to` is where it would land: for a chapter, the chapter key is left empty. */
type Drag = Item & { to: LessonPlace; by: "pointer" | "keys" };

/** What a row asks the outline to do. */
type Ask = {
  keys: (event: KeyboardEvent, item: Item) => void;
  /** Its handle lost the focus. */
  leave: (item: Item) => void;
  step: (item: Item, step: -1 | 1) => void;
  edit: (item: Item) => void;
  stopEditing: (item: Item) => void;
  rename: (item: Item, title: string) => void;
  remove: (item: Item) => void;
  toggle: (chapter: string) => void;
};

/** The same functions for as long as the part is on the page, so a row isn't drawn again for them. Each call runs the latest one. */
function useSteady(latest: Ask): Ask {
  const now = useRef(latest);
  useLayoutEffect(() => {
    now.current = latest;
  });
  const [steady] = useState<Ask>(() => ({
    keys: (event, item) => now.current.keys(event, item),
    leave: (item) => now.current.leave(item),
    step: (item, step) => now.current.step(item, step),
    edit: (item) => now.current.edit(item),
    stopEditing: (item) => now.current.stopEditing(item),
    rename: (item, title) => now.current.rename(item, title),
    remove: (item) => now.current.remove(item),
    toggle: (chapter) => now.current.toggle(chapter),
  }));
  return steady;
}

/* A chapter and a lesson may have the same key, so the kind is part of every id. */
const idOf = ({ kind, key }: Item) => `${kind}:${key}`;
const itemOf = (id: string): Item => {
  const at = id.indexOf(":");
  return { kind: id.slice(0, at) as Kind, key: id.slice(at + 1) };
};

const handleClasses = "grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted-foreground select-none hover:bg-muted pointer-coarse:size-11";
const toolClasses = "grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent pointer-coarse:size-11";

/** Drawing 100 lessons takes a moment. So a page that is typed in elsewhere gives the same props, and nothing is drawn again. */
export const OutlineEditor = memo(function OutlineEditor({ chapters, onChange, maxTitle, maxChapters, maxLessons, newKey, onHalfTyped, startAtChapter, startFolded = [], onFold }: OutlineEditorProps) {
  const id = useId();
  /** The fields that are half typed, and the chapter each one is in. */
  const halves = useRef(new Map<string, string | undefined>());
  /** Those chapters. A folded one says so, because nobody sees the field. */
  const [halfIn, setHalfIn] = useState<readonly (string | undefined)[]>([]);
  const tell = useRef(onHalfTyped);
  useEffect(() => {
    tell.current = onHalfTyped;
  });
  const sayHalf = useCallback((field: string, half: boolean, chapter?: string) => {
    const before = halves.current.size > 0;
    if (half) halves.current.set(field, chapter);
    else halves.current.delete(field);
    setHalfIn([...halves.current.values()]);
    const now = halves.current.size > 0;
    if (now !== before) tell.current?.(now);
  }, []);
  const root = useRef<HTMLDivElement>(null);
  /** The rows whose title can be typed now. More than one, so opening the next doesn't throw away what is typed in the first. */
  const [editing, setEditing] = useState<string[]>([]);
  const stopEditing = (item: Item) => setEditing((now) => now.filter((each) => each !== idOf(item)));
  /** What the dialog asks about, with its words from then: it stays on the screen for a moment after the row is gone. */
  const [doomed, setDoomed] = useState<{ item: Item; title: string; lessons: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const [picked, setDrag] = useState<Drag | null>(null);
  /** Another tab can delete a row while it is held here, and `chapters` arrives without it. Then nothing is held any more. */
  const isThere = ({ kind, key }: Item) => (kind === "chapter" ? chapters.some((chapter) => chapter.key === key) : outline.findLesson(chapters, key) !== undefined);
  const drag = picked && isThere(picked) ? picked : null;
  const lost = picked !== null && drag === null;
  useEffect(() => {
    if (!lost) return;
    // The handle it was picked up by is gone, so the letting go never reaches the drag, and until it ends no click on
    // the page does anything. Escape ends it.
    if (picked?.by === "pointer") document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape" }));
    setDrag(null);
  }, [lost]); // eslint-disable-line react-hooks/exhaustive-deps
  const [folded, setFolded] = useState<readonly string[]>(startFolded);
  /** A lesson held by the keyboard opens the chapter it is over. */
  const isOpen = (key: string) => !folded.includes(key) || (drag?.kind === "lesson" && drag.by === "keys" && drag.to.chapter === key);
  const allFolded = chapters.every((chapter) => folded.includes(chapter.key));
  function fold(next: string[]) {
    setFolded(next);
    onFold?.(next);
  }
  const unfold = (key: string) => folded.includes(key) && fold(folded.filter((each) => each !== key));
  const [said, setSaid] = useState("");
  /** The button of a row that should get the focus, or "add" for the field for a new chapter. */
  const [focusOn, setFocusOn] = useState<{ id: string; does: Does } | "add" | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  // A dialog that is closing puts the focus back itself, a moment later. So wait for that, and look
  // again: the last word on where the focus goes is ours.
  useEffect(() => {
    if (focusOn === null) return;
    const find = () => {
      const within = root.current;
      if (focusOn === "add") return within?.querySelector<HTMLElement>("[data-add-chapter] input");
      const tools = within?.querySelector(`[data-tools="${CSS.escape(focusOn.id)}"]`);
      // At the end of the list an arrow is off: then the other one, or else the handle.
      const other = focusOn.does === "up" ? "down" : focusOn.does === "down" ? "up" : focusOn.does;
      return (
        tools?.querySelector<HTMLElement>(`[data-do="${focusOn.does}"]:not(:disabled)`) ??
        tools?.querySelector<HTMLElement>(`[data-do="${other}"]:not(:disabled)`) ??
        within?.querySelector<HTMLElement>(`[data-handle="${CSS.escape(focusOn.id)}"]`)
      );
    };
    const focus = () => {
      const target = find();
      if (target && document.activeElement !== target) target.focus();
    };
    const first = setTimeout(focus, 30);
    const second = setTimeout(() => {
      focus();
      setFocusOn(null);
    }, 250);
    return () => {
      clearTimeout(first);
      clearTimeout(second);
    };
  }, [focusOn]);

  /** A chapter that was just added: the cursor goes to where its first lesson gets a title, as soon as that is drawn. */
  const nextLessonIn = useRef<string>(undefined);
  useLayoutEffect(() => {
    if (nextLessonIn.current === undefined) return;
    const field = root.current?.querySelector<HTMLElement>(`[data-add-lesson="${CSS.escape(nextLessonIn.current)}"] input`);
    if (!field) return;
    nextLessonIn.current = undefined;
    field.focus();
  }, [chapters]);

  const [first] = useState(() => Boolean(startAtChapter) && chapters.length === 0);
  useEffect(() => {
    // Not when something else has the cursor by now.
    if (first && (!document.activeElement || document.activeElement === document.body)) root.current?.querySelector<HTMLElement>("[data-add-chapter] input")?.focus({ preventScroll: true });
  }, [first]);

  const titleOf = (item: Item) => (item.kind === "chapter" ? chapters.find((chapter) => chapter.key === item.key)?.title : outline.findLesson(chapters, item.key)?.lesson.title) ?? "";
  const named = (item: Item) => `${item.kind} “${titleOf(item)}”`;
  const Named = (item: Item) => named(item).replace(/^./, (letter) => letter.toUpperCase());

  const placeOf = (item: Item): LessonPlace => {
    if (item.kind === "chapter") return { chapter: "", index: chapters.findIndex((chapter) => chapter.key === item.key) };
    const at = outline.findLesson(chapters, item.key)!;
    return { chapter: at.chapter.key, index: at.index };
  };
  const moved = (item: Item, to: LessonPlace) => (item.kind === "chapter" ? outline.moveChapter(chapters, item.key, to.index) : outline.moveLesson(chapters, item.key, to));
  const spot = (list: OutlineChapter[], item: Item) => (item.kind === "chapter" ? outline.chapterSpot(list, item.key) : outline.lessonSpot(list, item.key));

  /** Puts it there for real. */
  function place(item: Item, to: LessonPlace) {
    const next = moved(item, to);
    if (next === chapters) {
      setSaid(`${Named(item)} stayed at ${spot(chapters, item)}.`);
      return;
    }
    onChange(next);
    // So it can be seen where it went.
    if (item.kind === "lesson") unfold(to.chapter);
    setSaid(`Moved ${named(item)} to ${spot(next, item)}.`);
  }

  /** Where one step up or down from `list` would be, or undefined at the very end. */
  function stepped(list: OutlineChapter[], item: Item, step: -1 | 1): LessonPlace | undefined {
    if (item.kind === "lesson") return outline.stepLessonPlace(list, item.key, step);
    const index = list.findIndex((chapter) => chapter.key === item.key) + step;
    return index >= 0 && index < list.length ? { chapter: "", index } : undefined;
  }

  function handleKeys(event: KeyboardEvent, item: Item) {
    const held = drag?.by === "keys" && drag.key === item.key && drag.kind === item.kind ? drag : null;
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      if (event.repeat) return;
      if (held) {
        setDrag(null);
        place(item, held.to);
        setFocusOnHandle(item);
      } else {
        setDrag({ ...item, to: placeOf(item), by: "keys" });
        setSaid(`Picked up ${named(item)}, ${spot(chapters, item)}. Arrow keys move it, Space drops it, Escape cancels.`);
      }
    } else if (held && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      const list = moved(item, held.to);
      const to = stepped(list, item, event.key === "ArrowUp" ? -1 : 1);
      if (!to) return;
      setDrag({ ...held, to });
      const next = item.kind === "chapter" ? outline.moveChapter(list, item.key, to.index) : outline.moveLesson(list, item.key, to);
      setSaid(`${Named(item)} would go to ${spot(next, item)}.`);
    } else if (held && event.key === "Escape") {
      event.preventDefault();
      // So a dialog around the list doesn't close too.
      event.stopPropagation();
      cancel(item);
    }
  }

  const cancel = (item: Item) => {
    setDrag(null);
    setSaid(`Move cancelled. ${Named(item)} is still at ${spot(chapters, item)}.`);
  };

  /** A lesson dropped into another chapter is drawn anew, so its handle has to be found again. */
  function setFocusOnHandle(item: Item) {
    setTimeout(() => root.current?.querySelector<HTMLElement>(`[data-handle="${CSS.escape(idOf(item))}"]`)?.focus(), 30);
  }

  // The kit scrolls pages smoothly. A drag to the edge scrolls in many small steps, and each smooth one
  // would cut off the last, so the page would hardly move.
  const pointed = drag?.by === "pointer";
  useEffect(() => {
    if (!pointed) return;
    const { style } = document.documentElement;
    const before = style.scrollBehavior;
    style.scrollBehavior = "auto";
    return () => {
      style.scrollBehavior = before;
    };
  }, [pointed]);

  // Scroll to where the thing held by the keyboard would land.
  const to = drag?.to;
  const held = drag?.by;
  useEffect(() => {
    if (held === "keys") root.current?.querySelector("[data-drop]")?.scrollIntoView({ block: "nearest" });
  }, [held, to?.chapter, to?.index]);

  const collide: CollisionDetection = ({ active, droppableContainers, droppableRects, pointerCoordinates }) => {
    if (!pointerCoordinates) return [];
    const { y } = pointerCoordinates;
    const dragged = itemOf(String(active.id));
    const boxes = (kind: Kind) =>
      droppableContainers.flatMap((container) => {
        const item = itemOf(String(container.id));
        const rect = droppableRects.get(container.id);
        return item.kind === kind && rect ? [{ key: item.key, top: rect.top, height: rect.height }] : [];
      });
    const others = boxes("chapter").filter((box) => !(dragged.kind === "chapter" && box.key === dragged.key));
    if (dragged.kind === "chapter") return [{ id: "drop", data: { to: { chapter: "", index: outline.dropIndex(others, y) } } }];
    const box = outline.nearestBox(others, y);
    const chapter = chapters.find((one) => one.key === box?.key);
    if (!chapter) return [];
    // Its lessons have no place on the screen, so the new one goes after them.
    if (!isOpen(chapter.key)) return [{ id: "drop", data: { to: { chapter: chapter.key, index: chapter.lessons.filter((lesson) => lesson.key !== dragged.key).length } } }];
    const inside = new Set(chapter.lessons.map((lesson) => lesson.key));
    const rows = boxes("lesson").filter((row) => row.key !== dragged.key && inside.has(row.key));
    return [{ id: "drop", data: { to: { chapter: chapter.key, index: outline.dropIndex(rows, y) } } }];
  };

  /** For one row among others: whether the line goes above it, below it (the last one), or not at all. */
  function lineFor(kind: Kind, list: { key: string }[], key: string, chapterKey: string): Side | undefined {
    if (!drag || drag.kind !== kind || drag.to.chapter !== chapterKey) return undefined;
    const from = placeOf(drag);
    if (from.chapter === drag.to.chapter && from.index === drag.to.index) return undefined;
    const others = list.filter((one) => one.key !== drag.key);
    const index = others.findIndex((one) => one.key === key);
    if (index < 0) return undefined;
    if (index === drag.to.index) return "top";
    return index === others.length - 1 && drag.to.index >= others.length ? "bottom" : undefined;
  }

  function remove(item: Item) {
    const title = titleOf(item);
    if (item.kind === "lesson") {
      const next = outline.afterLesson(chapters, item.key);
      onChange(outline.removeLesson(chapters, item.key));
      setFocusOn(!next ? "add" : { id: idOf("lesson" in next ? { kind: "lesson", key: next.lesson } : { kind: "chapter", key: next.chapter }), does: "delete" });
    } else {
      const next = outline.afterChapter(chapters, item.key);
      onChange(outline.removeChapter(chapters, item.key));
      setFocusOn(next === undefined ? "add" : { id: idOf({ kind: "chapter", key: next }), does: "delete" });
    }
    setSaid(`Deleted ${item.kind} “${title}”.`);
  }

  function rename(item: Item, title: string) {
    if (title !== titleOf(item)) {
      onChange(item.kind === "chapter" ? outline.renameChapter(chapters, item.key, title) : outline.renameLesson(chapters, item.key, title));
      setSaid(`Renamed ${item.kind} to “${title}”.`);
    }
    stopEditing(item);
    setFocusOn({ id: idOf(item), does: "rename" });
  }

  const total = outline.lessonCount(chapters);
  // While no lesson of the course has text, writing the first one is what there is to do.
  const written = chapters.some((chapter) => chapter.lessons.some((lesson) => !lesson.empty));
  const firstLesson = chapters.find((chapter) => chapter.lessons.length)?.lessons[0]?.key;
  const inWords = (item: Item) => ({ item, title: titleOf(item), lessons: chapters.find((chapter) => item.kind === "chapter" && chapter.key === item.key)?.lessons.length ?? 0 });
  /** As it is now for as long as it's there: another tab can add lessons to it while the dialog asks. */
  const asked = doomed && isThere(doomed.item) ? inWords(doomed.item) : doomed;

  const ask = useSteady({
    keys: handleKeys,
    leave: (item) => drag?.by === "keys" && drag.key === item.key && drag.kind === item.kind && cancel(item),
    step: (item, step) => {
      const to = stepped(chapters, item, step);
      if (!to) return;
      place(item, to);
      setFocusOn({ id: idOf(item), does: step === -1 ? "up" : "down" });
    },
    edit: (item) => setEditing((now) => [...now, idOf(item)]),
    stopEditing: (item) => {
      stopEditing(item);
      setFocusOn({ id: idOf(item), does: "rename" });
    },
    rename,
    remove: (item) => {
      // A chapter without lessons takes nothing with it, so nobody has to be asked.
      if (item.kind === "chapter" && inWords(item).lessons === 0) return remove(item);
      setDoomed(inWords(item));
      setAsking(true);
    },
    toggle: (key) => (isOpen(key) ? fold([...folded, key]) : unfold(key)),
  });
  const rowOf = (item: Item) => ({
    ask,
    maxTitle,
    describedBy: `${id}-how`,
    editing: editing.includes(idOf(item)),
    canGoUp: stepped(chapters, item, -1) !== undefined,
    canGoDown: stepped(chapters, item, 1) !== undefined,
  });

  return (
    <HalfTyped value={sayHalf}>
      <div ref={root} className="flex min-w-0 flex-col gap-4">
        <p id={`${id}-how`} hidden>
          Press Space to pick up, the arrow keys to move, Space to drop and Escape to cancel. The arrow buttons of its row move it too.
        </p>
        <p role="status" className="sr-only">
          {said}
        </p>
        <DndContext
          id={id}
          sensors={sensors}
          collisionDetection={collide}
          // Its own announcements would read out ids. Ours are above.
          accessibility={{ announcements: { onDragStart: () => undefined, onDragOver: () => undefined, onDragEnd: () => undefined, onDragCancel: () => undefined }, screenReaderInstructions: { draggable: "" } }}
          onDragStart={({ active }) => {
            const item = itemOf(String(active.id));
            setDrag({ ...item, to: placeOf(item), by: "pointer" });
          }}
          onDragMove={({ collisions }) => {
            const next = collisions?.[0]?.data?.to as LessonPlace | undefined;
            if (next) setDrag((now) => (now && (now.to.chapter !== next.chapter || now.to.index !== next.index) ? { ...now, to: next } : now));
          }}
          onDragEnd={() => {
            if (drag) place(drag, drag.to);
            setDrag(null);
          }}
          onDragCancel={() => drag && cancel(drag)}
        >
          {chapters.length === 0 ? (
            <p className="text-ui text-muted-foreground">This course has no chapters yet. A chapter holds lessons.</p>
          ) : (
            <>
              {chapters.length > 1 && (
                <div className="-mb-2 flex justify-end">
                  <Button variant="ghost" size="sm" onClick={() => fold(allFolded ? [] : chapters.map((chapter) => chapter.key))}>
                    {allFolded ? "Unfold all chapters" : "Fold all chapters"}
                  </Button>
                </div>
              )}
              <ol aria-label="Chapters" className="flex min-w-0 flex-col gap-7">
                {chapters.map((chapter, index) => {
                  const item: Item = { kind: "chapter", key: chapter.key };
                  const open = isOpen(chapter.key);
                  /** A lesson from another chapter would land here. */
                  const incoming = drag?.kind === "lesson" && drag.to.chapter === chapter.key && placeOf(drag).chapter !== chapter.key;
                  return (
                    <Droppable key={chapter.key} item={item} lifted={drag?.kind === "chapter" && drag.key === chapter.key} line={lineFor("chapter", chapters, chapter.key, "")} chapter>
                      <Row kind="chapter" itemKey={chapter.key} title={chapter.title} number={index + 1} open={open} lessons={chapter.lessons.length} half={halfIn.includes(chapter.key)} {...rowOf(item)} />
                      {!open && incoming && <DropLine side="bottom" />}
                      {/* Hidden and not taken away, so a title that is being typed stays. */}
                      <InChapter value={chapter.key}>
                        <div hidden={!open} className="flex min-w-0 flex-col">
                          <div className="relative min-w-0 sm:pl-9">
                            {chapter.lessons.length === 0 ? (
                              <p className="relative border-t px-1 py-3 text-meta text-muted-foreground">
                                {incoming && <DropLine side="top" />}
                                No lessons yet, so readers don't see this chapter
                              </p>
                            ) : (
                              <ol aria-label={`Lessons in “${chapter.title}”`} className="flex min-w-0 flex-col">
                                {chapter.lessons.map((lesson) => (
                                  <LessonRow
                                    key={lesson.key}
                                    itemKey={lesson.key}
                                    title={lesson.title}
                                    href={lesson.href}
                                    note={lesson.note}
                                    empty={lesson.empty}
                                    primary={!written && lesson.key === firstLesson}
                                    lifted={drag?.kind === "lesson" && drag.key === lesson.key}
                                    line={lineFor("lesson", chapter.lessons, lesson.key, chapter.key)}
                                    {...rowOf({ kind: "lesson", key: lesson.key })}
                                  />
                                ))}
                                {/* The chapter's only lesson is the one held: the line still needs a place. */}
                                {incoming && chapter.lessons.every((lesson) => lesson.key === drag.key) && <li className="relative"><DropLine side="top" /></li>}
                              </ol>
                            )}
                          </div>
                          <div data-add-lesson={chapter.key} className="min-w-0 border-t pt-2 sm:ml-9">
                            <AddField
                              label={`New lesson in chapter “${chapter.title}”`}
                              placeholder="Lesson title"
                              button="Add lesson"
                              maxTitle={maxTitle}
                              full={total >= maxLessons ? `A course can have at most ${maxLessons} ${maxLessons === 1 ? "lesson" : "lessons"}.` : undefined}
                              onAdd={(title) => {
                                onChange(outline.addLesson(chapters, chapter.key, newKey(), title));
                                setSaid(`Added lesson “${title}” to chapter “${chapter.title}”.`);
                              }}
                            />
                          </div>
                        </div>
                      </InChapter>
                    </Droppable>
                  );
                })}
              </ol>
            </>
          )}
          <DragOverlay dropAnimation={null}>
            {drag?.by === "pointer" && (
              <div className="flex w-fit max-w-full items-center gap-2 rounded-lg border bg-popover px-3 py-2 text-ui font-semibold text-popover-foreground shadow-pop">
                <Icon name="grip" />
                <span dir="auto" className="min-w-0 truncate">{titleOf(drag)}</span>
              </div>
            )}
          </DragOverlay>
        </DndContext>
        <div data-add-chapter="">
          <AddField
            label="New chapter"
            placeholder="Chapter title"
            button="Add chapter"
            maxTitle={maxTitle}
            full={chapters.length >= maxChapters ? `A course can have at most ${maxChapters} ${maxChapters === 1 ? "chapter" : "chapters"}.` : undefined}
            onAdd={(title) => {
              const key = newKey();
              nextLessonIn.current = key;
              onChange(outline.addChapter(chapters, key, title));
              setSaid(`Added chapter “${title}”.`);
            }}
          />
        </div>
        <ConfirmDialog
          open={asking && doomed !== null && isThere(doomed.item)}
          onOpenChange={setAsking}
          title={asked ? (asked.item.kind === "lesson" ? `Delete “${asked.title}”?` : `Delete chapter “${asked.title}”?`) : "Delete?"}
          description={asked?.item.kind === "chapter" ? outline.chapterLoss(asked.lessons) : "Its text is deleted too."}
          confirmLabel="Delete"
          tone="danger"
          onConfirm={() => {
            if (doomed) remove(doomed.item);
          }}
        />
      </div>
    </HalfTyped>
  );
});

type Side = "top" | "bottom";
/** Shows where a drop would put it, above or below a row. */
const DropLine = ({ side }: { side: Side }) => <span aria-hidden="true" data-drop="" className={cn("pointer-events-none absolute inset-x-0 z-10 h-1 rounded-full bg-ring", side === "top" ? "-top-1" : "-bottom-1")} />;

/** Only plain values and the steady `ask`: with those, `memo` sees that a row is still the same. */
type RowProps = {
  itemKey: string;
  title: string;
  ask: Ask;
  maxTitle: number;
  describedBy: string;
  editing: boolean;
  canGoUp: boolean;
  canGoDown: boolean;
};
type RowKind = { kind: "chapter"; number: number; open: boolean; lessons: number; half: boolean } | { kind: "lesson"; href?: string; note?: string; empty?: boolean; primary?: boolean };

/** The handle, the title and what can be done with it, or the field for a new title. */
const Row = memo(function Row({ itemKey, title, ask, maxTitle, describedBy, editing, canGoUp, canGoDown, ...own }: RowProps & RowKind) {
  const item: Item = { kind: own.kind, key: itemKey };
  const name = `${own.kind} “${title}”`;
  if (editing) return <RenameField label={`New title for ${name}`} initial={title} maxTitle={maxTitle} onKeep={(next) => ask.rename(item, next)} onCancel={() => ask.stopEditing(item)} />;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-1">
      <Handle item={item} label={`Drag ${name}`} describedBy={describedBy} onKeyDown={(event) => ask.keys(event, item)} onBlur={() => ask.leave(item)} />
      {own.kind === "lesson" ? <LessonTitle title={title} href={own.href} note={own.note} empty={own.empty} primary={own.primary} /> : <ChapterTitle title={title} number={own.number} open={own.open} lessons={own.lessons} half={own.half} onToggle={() => ask.toggle(itemKey)} />}
      <span className="ml-auto flex shrink-0" data-tools={idOf(item)}>
        <Tool does="rename" icon="edit" label={`Rename ${name}`} onClick={() => ask.edit(item)} />
        <Tool does="up" icon="arrow-up" label={`Move ${name} up`} disabled={!canGoUp} onClick={() => ask.step(item, -1)} />
        <Tool does="down" icon="arrow-down" label={`Move ${name} down`} disabled={!canGoDown} onClick={() => ask.step(item, 1)} />
        <Tool does="delete" icon="delete" label={`Delete ${name}`} onClick={() => ask.remove(item)} />
      </span>
    </div>
  );
});

function Tool({ does, icon, label, disabled, onClick }: { does: Does; icon: IconName; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" data-do={does} aria-label={label} title={label} disabled={disabled} onClick={onClick} className={cn(toolClasses, does === "delete" && "hover:bg-destructive-soft hover:text-destructive")}>
      <Icon name={icon} />
    </button>
  );
}

const LessonRow = memo(function LessonRow({ lifted, line, ...row }: RowProps & { href?: string; note?: string; empty?: boolean; primary?: boolean; lifted: boolean; line?: Side }) {
  return (
    <Droppable item={{ kind: "lesson", key: row.itemKey }} lifted={lifted} line={line}>
      <Row kind="lesson" {...row} />
    </Droppable>
  );
});

/** From a row to its handle. One useDraggable per row: a second one with the same id would take its place. */
const Grip = createContext<Pick<ReturnType<typeof useDraggable>, "listeners" | "setActivatorNodeRef"> | null>(null);

/** A chapter or a lesson's row: something that can be dragged, and dragged past. */
function Droppable({ item, lifted, line, chapter, children }: { item: Item; lifted: boolean; line?: Side; chapter?: boolean; children: ReactNode }) {
  const draggable = useDraggable({ id: idOf(item) });
  const droppable = useDroppable({ id: idOf(item) });
  return (
    <li
      ref={(element) => {
        draggable.setNodeRef(element);
        droppable.setNodeRef(element);
      }}
      // Lines, not boxes.
      className={cn("relative min-w-0", chapter ? "flex flex-col gap-1 rounded-md" : "border-t py-1", lifted && "rounded-md bg-accent text-accent-foreground outline-2 outline-dashed outline-ring")}
    >
      {line && <DropLine side={line} />}
      <Grip value={draggable}>{children}</Grip>
    </li>
  );
}

function Handle({ item, label, describedBy, onKeyDown, onBlur }: { item: Item; label: string; describedBy: string; onKeyDown: (event: KeyboardEvent) => void; onBlur: () => void }) {
  const grip = useContext(Grip)!;
  return (
    <button
      ref={grip.setActivatorNodeRef}
      type="button"
      aria-label={label}
      aria-describedby={describedBy}
      data-handle={idOf(item)}
      {...grip.listeners}
      onPointerDown={(event) => {
        // A phone scrolls to the field that has the focus, also when it is off the screen, and the page would run away
        // from under the finger. Without a ring, as for any press: the bar at the bottom moves the page for a ring under it.
        event.currentTarget.focus({ preventScroll: true, focusVisible: false });
        grip.listeners?.onPointerDown?.(event);
      }}
      onKeyDown={onKeyDown}
      // Space clicks a button when the key comes up, in some browsers.
      onKeyUp={(event) => event.key === " " && event.preventDefault()}
      onBlur={onBlur}
      className={handleClasses}
    >
      <Icon name="grip" />
    </button>
  );
}

/** Between the handle and the buttons. Where that leaves room for only a few letters, the buttons go below. */
const titleClasses = "min-w-32 flex-1 wrap-anywhere px-1";

function ChapterTitle({ title, number, open, lessons, half, onToggle }: { title: string; number: number; open: boolean; lessons: number; half: boolean; onToggle: () => void }) {
  return (
    <h3 className={cn("text-card-title leading-snug", titleClasses)}>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full min-w-0 items-start gap-1.5 rounded-sm py-1 text-left pointer-coarse:min-h-11 pointer-coarse:py-2">
        <span className={cn("mt-[calc((1lh-1rem)/2)] text-muted-foreground", open && "rotate-90")}>
          <Icon name="chevron" />
        </span>
        <span className="min-w-0">
          <span className="text-muted-foreground tabular-nums">{number}. </span>
          <bdi>{title}</bdi>
          {!open && (
            <span className="text-meta font-normal tracking-normal text-muted-foreground">
              {" "}
              · {lessons === 1 ? "1 lesson" : `${lessons} lessons`}
              {half && " · a title isn't added yet"}
            </span>
          )}
        </span>
      </button>
    </h3>
  );
}

function LessonTitle({ title, href, note, empty, primary }: { title: string; href?: string; note?: string; empty?: boolean; primary?: boolean }) {
  return (
    <div className={cn("flex flex-wrap items-baseline gap-x-4 py-1 leading-snug", titleClasses)}>
      {href ? (
        <Link href={href} className="min-w-0 rounded-sm text-read font-semibold underline decoration-outline underline-offset-4 hover:decoration-primary pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center">
          <span className="min-w-0">{title}</span>
        </Link>
      ) : (
        <span className="min-w-0 text-read font-semibold pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center">{title}</span>
      )}
      {note && <span className="text-meta text-muted-foreground">{note}</span>}
      {/* Every lesson has the button that opens its text, right after its title: "Write" while it is empty, "Edit" after. */}
      {href && (
        <Link href={href} data-write={empty ? "" : undefined} aria-label={`${empty ? "Write" : "Edit"} “${title}”`} className={cn(buttonClasses({ variant: empty && primary ? "primary" : "outline", size: "sm" }), "shrink-0 self-center pointer-coarse:min-h-11")}>
          {empty ? "Write" : "Edit"}
        </Link>
      )}
    </div>
  );
}

const fieldClasses = cn(controlClasses, "h-[2.375rem] min-w-0 px-3 pointer-coarse:h-11");

/** A title field and its button. Enter adds and the focus stays, for the next one. Not a form: the page may be one. */
function AddField({ label, placeholder, button, maxTitle, full, onAdd }: { label: string; placeholder: string; button: string; maxTitle: number; full?: string; onAdd: (title: string) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [empty, setEmpty] = useState(false);
  useHalfTyped(id, value.trim() !== "");
  useTypedEarly(id, value, setValue);

  function add() {
    input.current?.focus();
    if (full) return;
    const title = value.trim();
    setEmpty(!title);
    if (!title) return;
    onAdd(title);
    setValue("");
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-w-0 flex-wrap gap-2">
        <div className="min-w-[min(11.25rem,100%)] flex-1">
          <input
            ref={input}
            id={id}
            aria-label={label}
            aria-describedby={full ? `${id}-full` : empty ? `${id}-empty` : undefined}
            aria-invalid={empty || undefined}
            placeholder={placeholder}
            autoComplete="off"
            value={value}
            maxLength={maxTitle}
            // Read only rather than off, so the focus stays when the last one has just gone in.
            readOnly={Boolean(full)}
            onChange={(event) => {
              setValue(event.target.value);
              setEmpty(false);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              add();
            }}
            className={cn(fieldClasses, "read-only:bg-muted")}
          />
        </div>
        <Button icon="plus" disabled={Boolean(full)} onClick={add}>
          {button}
        </Button>
      </div>
      {full && (
        <p id={`${id}-full`} className="text-meta text-muted-foreground">
          {full}
        </p>
      )}
      {empty && (
        <p id={`${id}-empty`} role="alert" className="text-meta font-semibold text-destructive">
          Type a title first.
        </p>
      )}
    </div>
  );
}

function RenameField({ label, initial, maxTitle, onKeep, onCancel }: { label: string; initial: string; maxTitle: number; onKeep: (title: string) => void; onCancel: () => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initial);
  const [empty, setEmpty] = useState(false);
  useHalfTyped(id, value.trim() !== initial);

  // After the menu that asked for this has given the focus back.
  useEffect(() => {
    const timer = setTimeout(() => {
      input.current?.focus();
      input.current?.select();
    }, 30);
    return () => clearTimeout(timer);
  }, []);

  function keep() {
    const title = value.trim();
    if (title) return onKeep(title);
    setEmpty(true);
    input.current?.focus();
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-w-0 flex-wrap justify-end gap-2">
        <div className="min-w-[min(11.25rem,100%)] flex-1">
          <input
            ref={input}
            aria-label={label}
            aria-describedby={empty ? `${id}-empty` : undefined}
            aria-invalid={empty || undefined}
            value={value}
            maxLength={maxTitle}
            onChange={(event) => {
              setValue(event.target.value);
              setEmpty(false);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
              event.preventDefault();
              event.stopPropagation();
              if (event.key === "Enter") keep();
              else onCancel();
            }}
            className={fieldClasses}
          />
        </div>
        <Button variant="secondary" onClick={keep}>
          Rename
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      {empty && (
        <p id={`${id}-empty`} role="alert" className="text-meta font-semibold text-destructive">
          A title can't be empty. Type one, or choose Cancel to keep the old one.
        </p>
      )}
    </div>
  );
}
