"use client";

import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection } from "@dnd-kit/core";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { controlClasses } from "#lib/control-classes";
import { Icon } from "#lib/icons";
import Link from "#lib/link";
import * as outline from "#lib/outline";
import type { LessonPlace, OutlineChapter, OutlineLesson } from "#lib/outline";
import { cn } from "#lib/utils";
import { Button } from "#parts/button";
import { ConfirmDialog } from "#parts/confirm-dialog";
import { Menu, type MenuItem } from "#parts/menu";
import { StateMessage } from "#parts/state-message";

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
};

/** Each title field says here whether it holds something that isn't in the outline. */
const HalfTyped = createContext<(field: string, half: boolean) => void>(() => {});

function useHalfTyped(field: string, half: boolean) {
  const say = useContext(HalfTyped);
  useEffect(() => {
    if (!half) return;
    say(field, true);
    return () => say(field, false);
  }, [say, field, half]);
}

type Kind = "chapter" | "lesson";
type Item = { kind: Kind; key: string };
/** Something picked up. `to` is where it would land: for a chapter, the chapter key is left empty. */
type Drag = Item & { to: LessonPlace; by: "pointer" | "keys" };

/* A chapter and a lesson may have the same key, so the kind is part of every id. */
const idOf = ({ kind, key }: Item) => `${kind}:${key}`;
const itemOf = (id: string): Item => {
  const at = id.indexOf(":");
  return { kind: id.slice(0, at) as Kind, key: id.slice(at + 1) };
};

const handleClasses = "grid size-9 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted-foreground select-none hover:bg-muted pointer-coarse:size-11";
/* The menu's button is 36px wide by itself on a touch screen. */
const menuClasses = "flex shrink-0 pointer-coarse:[&_button]:min-w-11";

export function OutlineEditor({ chapters, onChange, maxTitle, maxChapters, maxLessons, newKey, onHalfTyped }: OutlineEditorProps) {
  const id = useId();
  const halves = useRef(new Set<string>());
  const tell = useRef(onHalfTyped);
  useEffect(() => {
    tell.current = onHalfTyped;
  });
  const sayHalf = useCallback((field: string, half: boolean) => {
    const before = halves.current.size > 0;
    if (half) halves.current.add(field);
    else halves.current.delete(field);
    const now = halves.current.size > 0;
    if (now !== before) tell.current?.(now);
  }, []);
  const root = useRef<HTMLDivElement>(null);
  /** The rows whose title can be typed now. More than one, so opening the next doesn't throw away what is typed in the first. */
  const [editing, setEditing] = useState<string[]>([]);
  const stopEditing = (item: Item) => setEditing((now) => now.filter((each) => each !== idOf(item)));
  const [doomed, setDoomed] = useState<Item | null>(null);
  const [asking, setAsking] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [said, setSaid] = useState("");
  /** The id of the row whose menu should get the focus, or "add" for the field for a new chapter. */
  const [focusOn, setFocusOn] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  // A menu or a dialog that is closing puts the focus back itself, a moment later. So wait for that,
  // and look again: the last word on where the focus goes is ours.
  useEffect(() => {
    if (focusOn === null) return;
    const focus = () => {
      const target = root.current?.querySelector<HTMLElement>(focusOn === "add" ? "[data-add-chapter] input" : `[data-menu="${CSS.escape(focusOn)}"] button`);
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
    const inside = new Set(chapter.lessons.map((lesson) => lesson.key));
    const rows = boxes("lesson").filter((row) => row.key !== dragged.key && inside.has(row.key));
    return [{ id: "drop", data: { to: { chapter: chapter.key, index: outline.dropIndex(rows, y) } } }];
  };

  /** The line that shows where a drop would put it, drawn above or below a row. */
  const dropLine = (side: "top" | "bottom") => <span aria-hidden="true" data-drop="" className={cn("pointer-events-none absolute inset-x-0 z-10 h-1 rounded-full bg-ring", side === "top" ? "-top-1" : "-bottom-1")} />;

  /** For one row among others: whether the line goes above it, below it (the last one), or not at all. */
  function lineFor(kind: Kind, list: { key: string }[], key: string, chapterKey: string) {
    if (!drag || drag.kind !== kind || drag.to.chapter !== chapterKey) return null;
    const from = placeOf(drag);
    if (from.chapter === drag.to.chapter && from.index === drag.to.index) return null;
    const others = list.filter((one) => one.key !== drag.key);
    const index = others.findIndex((one) => one.key === key);
    if (index < 0) return null;
    if (index === drag.to.index) return dropLine("top");
    return index === others.length - 1 && drag.to.index >= others.length ? dropLine("bottom") : null;
  }

  function options(item: Item): MenuItem[] {
    const up = stepped(chapters, item, -1);
    const down = stepped(chapters, item, 1);
    const move = (to: LessonPlace) => {
      place(item, to);
      setFocusOn(idOf(item));
    };
    return [
      { label: "Rename", icon: "edit", onSelect: () => setEditing((now) => [...now, idOf(item)]) },
      { label: "Move up", icon: "arrow-up", disabled: !up, onSelect: () => up && move(up) },
      { label: "Move down", icon: "arrow-down", disabled: !down, onSelect: () => down && move(down) },
      {
        label: "Delete",
        icon: "delete",
        tone: "danger",
        separated: true,
        onSelect: () => {
          setDoomed(item);
          setAsking(true);
        },
      },
    ];
  }

  function remove(item: Item) {
    const title = titleOf(item);
    if (item.kind === "lesson") {
      const next = outline.afterLesson(chapters, item.key);
      onChange(outline.removeLesson(chapters, item.key));
      setFocusOn(!next ? "add" : "lesson" in next ? idOf({ kind: "lesson", key: next.lesson }) : idOf({ kind: "chapter", key: next.chapter }));
    } else {
      const next = outline.afterChapter(chapters, item.key);
      onChange(outline.removeChapter(chapters, item.key));
      setFocusOn(next === undefined ? "add" : idOf({ kind: "chapter", key: next }));
    }
    setSaid(`Deleted ${item.kind} “${title}”.`);
  }

  function rename(item: Item, title: string) {
    if (title !== titleOf(item)) {
      onChange(item.kind === "chapter" ? outline.renameChapter(chapters, item.key, title) : outline.renameLesson(chapters, item.key, title));
      setSaid(`Renamed ${item.kind} to “${title}”.`);
    }
    stopEditing(item);
    setFocusOn(idOf(item));
  }

  const total = outline.lessonCount(chapters);
  const doomedLessons = doomed?.kind === "chapter" ? (chapters.find((chapter) => chapter.key === doomed.key)?.lessons.length ?? 0) : 0;

  const row = (item: Item, title: ReactNode) => {
    if (editing.includes(idOf(item))) {
      return (
        <RenameField
          label={`New title for ${named(item)}`}
          initial={titleOf(item)}
          maxTitle={maxTitle}
          onKeep={(next) => rename(item, next)}
          onCancel={() => {
            stopEditing(item);
            setFocusOn(idOf(item));
          }}
        />
      );
    }
    return (
      <div className="flex min-w-0 items-start gap-1.5">
        <Handle item={item} label={`Drag ${named(item)}`} describedBy={`${id}-how`} onKeyDown={(event) => handleKeys(event, item)} onBlur={() => drag?.by === "keys" && drag.key === item.key && drag.kind === item.kind && cancel(item)} />
        {title}
        <span className={menuClasses} data-menu={idOf(item)}>
          <Menu label={`Options for ${named(item)}`} trigger="icon" size="sm" items={options(item)} />
        </span>
      </div>
    );
  };

  return (
    <HalfTyped value={sayHalf}>
      <div ref={root} className="flex min-w-0 flex-col gap-4">
        <p id={`${id}-how`} hidden>
          Press Space to pick up, the arrow keys to move, Space to drop and Escape to cancel. The options menu can move it too.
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
            <StateMessage kind="empty" headingLevel={3} title="No chapters yet" description="A course is made of chapters, and each chapter holds lessons. Type a title below to add the first chapter." />
          ) : (
            <ol aria-label="Chapters" className="flex min-w-0 flex-col gap-3">
              {chapters.map((chapter, index) => {
                const item: Item = { kind: "chapter", key: chapter.key };
                return (
                  <Droppable key={chapter.key} item={item} lifted={drag?.kind === "chapter" && drag.key === chapter.key} line={lineFor("chapter", chapters, chapter.key, "")} box>
                    {row(
                      item,
                      <h3 className="min-w-0 flex-1 py-1.5 text-base leading-snug [overflow-wrap:anywhere] pointer-coarse:py-2.5">
                        <span className="text-muted-foreground">{index + 1}. </span>
                        {chapter.title}
                      </h3>,
                    )}
                    <div className="relative min-w-0 sm:pl-6">
                      {chapter.lessons.length === 0 ? (
                        <p className="relative px-2 py-2 text-sm text-muted-foreground">
                          {drag?.kind === "lesson" && drag.to.chapter === chapter.key && placeOf(drag).chapter !== chapter.key && dropLine("top")}
                          No lessons in this chapter.
                        </p>
                      ) : (
                        <ol aria-label={`Lessons in “${chapter.title}”`} className="flex min-w-0 flex-col gap-1">
                          {chapter.lessons.map((lesson) => {
                            const own: Item = { kind: "lesson", key: lesson.key };
                            return (
                              <Droppable key={lesson.key} item={own} lifted={drag?.kind === "lesson" && drag.key === lesson.key} line={lineFor("lesson", chapter.lessons, lesson.key, chapter.key)}>
                                {row(own, <LessonTitle lesson={lesson} />)}
                              </Droppable>
                            );
                          })}
                          {/* The chapter's only lesson is the one held: the line still needs a place. */}
                          {drag?.kind === "lesson" && drag.to.chapter === chapter.key && placeOf(drag).chapter !== chapter.key && chapter.lessons.every((lesson) => lesson.key === drag.key) && <li className="relative">{dropLine("top")}</li>}
                        </ol>
                      )}
                    </div>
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
                  </Droppable>
                );
              })}
            </ol>
          )}
          <DragOverlay dropAnimation={null}>
            {drag?.by === "pointer" && (
              <div className="flex w-fit max-w-full items-center gap-2 rounded-lg border bg-popover px-3 py-2 text-sm font-semibold text-popover-foreground shadow-pop">
                <Icon name="grip" />
                <span className="min-w-0 truncate">{titleOf(drag)}</span>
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
              onChange(outline.addChapter(chapters, newKey(), title));
              setSaid(`Added chapter “${title}”.`);
            }}
          />
        </div>
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={doomed ? (doomed.kind === "lesson" ? `Delete “${titleOf(doomed)}”?` : `Delete chapter “${titleOf(doomed)}”?`) : "Delete?"}
          description={doomed?.kind === "chapter" ? outline.chapterLoss(doomedLessons) : "Its text is deleted too."}
          confirmLabel="Delete"
          tone="danger"
          onConfirm={() => {
            if (doomed) remove(doomed);
          }}
        />
      </div>
    </HalfTyped>
  );
}

/** From a row to its handle. One useDraggable per row: a second one with the same id would take its place. */
const Grip = createContext<Pick<ReturnType<typeof useDraggable>, "listeners" | "setActivatorNodeRef"> | null>(null);

/** A chapter's box or a lesson's row: something that can be dragged, and dragged past. */
function Droppable({ item, lifted, line, box, children }: { item: Item; lifted: boolean; line: ReactNode; box?: boolean; children: ReactNode }) {
  const draggable = useDraggable({ id: idOf(item) });
  const droppable = useDroppable({ id: idOf(item) });
  return (
    <li
      ref={(element) => {
        draggable.setNodeRef(element);
        droppable.setNodeRef(element);
      }}
      className={cn("relative min-w-0", box ? "flex flex-col gap-2 rounded-lg border bg-card p-2 sm:p-3" : "rounded-md", lifted && "bg-accent text-accent-foreground outline-2 outline-dashed outline-ring")}
    >
      {line}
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

function LessonTitle({ lesson }: { lesson: OutlineLesson }) {
  return (
    <div className="min-w-0 flex-1 py-1.5 text-[15px] leading-snug [overflow-wrap:anywhere] pointer-coarse:py-0">
      {lesson.href ? (
        <Link href={lesson.href} className="rounded-sm font-semibold text-primary underline underline-offset-4 pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center">
          <span className="min-w-0">{lesson.title}</span>
        </Link>
      ) : (
        <span className="pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center">{lesson.title}</span>
      )}
      {lesson.note && <span className="block text-[13px] text-muted-foreground">{lesson.note}</span>}
    </div>
  );
}

const fieldClasses = cn(controlClasses, "h-[38px] min-w-0 px-3 pointer-coarse:h-11");

/** A title field and its button. Enter adds and the focus stays, for the next one. Not a form: the page may be one. */
function AddField({ label, placeholder, button, maxTitle, full, onAdd }: { label: string; placeholder: string; button: string; maxTitle: number; full?: string; onAdd: (title: string) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [empty, setEmpty] = useState(false);
  useHalfTyped(id, value.trim() !== "");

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
        <div className="min-w-[min(180px,100%)] flex-1">
          <input
            ref={input}
            aria-label={label}
            aria-describedby={full ? `${id}-full` : empty ? `${id}-empty` : undefined}
            aria-invalid={empty || undefined}
            placeholder={placeholder}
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
        <p id={`${id}-full`} className="text-[13px] text-muted-foreground">
          {full}
        </p>
      )}
      {empty && (
        <p id={`${id}-empty`} role="alert" className="text-[13px] font-semibold text-destructive">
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
        <div className="min-w-[min(180px,100%)] flex-1">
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
        <p id={`${id}-empty`} role="alert" className="text-[13px] font-semibold text-destructive">
          A title can't be empty. Type one, or choose Cancel to keep the old one.
        </p>
      )}
    </div>
  );
}
