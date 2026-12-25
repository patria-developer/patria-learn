"use client";

import { useEffect, useId, useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent } from "react";
import { placedStyle, type PlacedPicture } from "#lib/cover-placing";
import type { CoverKind } from "#lib/covers";
import { cn } from "#lib/utils";
import { Button } from "#parts/button";
import { CourseCover } from "#parts/course-cover";

export type Placing = { across: number; down: number; zoom: number };

export type CoverFrameProps = {
  /** The course's own picture. Without one the default cover `cover` shows. */
  picture?: PlacedPicture & { width: number; height: number };
  cover?: CoverKind;
  /** The picture was dragged, or moved or zoomed by the keyboard or the slider. */
  onMove: (placing: Placing) => void;
  onFile: (file: File) => void;
  onRemove: () => void;
  /** A picture is on its way. */
  busy?: boolean;
  /** Said under the buttons, such as the largest picture there may be. */
  limit?: string;
};

const within = (number: number, [low, high]: readonly [number, number]) => Math.min(high, Math.max(low, number));
const share = [0, 100] as const;
const zooms = [1, 3] as const;
const tidy = (number: number) => Math.round(number * 100) / 100;

/**
 * The cover in the frame of a course card: a picture to drop, to choose, to drag to the part that should show and to
 * zoom. Arrow keys move it, with Shift in larger steps, and plus and minus zoom.
 */
export function CoverFrame({ picture, cover, onMove, onFile, onRemove, busy, limit }: CoverFrameProps) {
  const id = useId();
  const frame = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLDivElement>(null);
  const from = useRef<{ x: number; y: number; across: number; down: number }>(undefined);
  const [dragging, setDragging] = useState(false);
  const [over, setOver] = useState(false);
  const [wide, setWide] = useState(304);
  // The default cover is drawn as large as it is on a card, and then made as wide as the frame.
  useEffect(() => {
    const element = frame.current!;
    const watch = new ResizeObserver(() => setWide(element.clientWidth));
    watch.observe(element);
    return () => watch.disconnect();
  }, []);

  const move = (next: Partial<Placing>) => {
    if (!picture) return;
    onMove({ across: tidy(within(next.across ?? picture.across, share)), down: tidy(within(next.down ?? picture.down, share)), zoom: tidy(within(next.zoom ?? picture.zoom, zooms)) });
  };
  const open = () => input.current!.click();
  const take = (file: File | undefined) => file && !busy && onFile(file);

  function down(event: PointerEvent) {
    if (!picture || event.button) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    from.current = { x: event.clientX, y: event.clientY, across: picture.across, down: picture.down };
    setDragging(true);
  }
  function drag(event: PointerEvent) {
    const start = from.current;
    if (!start || !picture) return;
    const box = frame.current!;
    // How far the picture reaches past the frame: the room there is to drag.
    const scale = Math.max(box.clientWidth / picture.width, box.clientHeight / picture.height) * picture.zoom;
    const [x, y] = [picture.width * scale - box.clientWidth, picture.height * scale - box.clientHeight];
    // The picture follows the pointer: dragging it right shows more of its left side.
    move({ across: x > 1 ? start.across - ((event.clientX - start.x) / x) * 100 : undefined, down: y > 1 ? start.down - ((event.clientY - start.y) / y) * 100 : undefined });
  }
  const let_go = () => {
    from.current = undefined;
    setDragging(false);
  };
  function keys(event: KeyboardEvent) {
    if (!picture) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open();
      }
      return;
    }
    const step = event.shiftKey ? 10 : 2;
    const moves: Record<string, Partial<Placing>> = {
      ArrowLeft: { across: picture.across + step },
      ArrowRight: { across: picture.across - step },
      ArrowUp: { down: picture.down + step },
      ArrowDown: { down: picture.down - step },
      "+": { zoom: picture.zoom + 0.1 },
      "=": { zoom: picture.zoom + 0.1 },
      "-": { zoom: picture.zoom - 0.1 },
    };
    const next = !event.ctrlKey && !event.metaKey && moves[event.key];
    if (!next) return;
    event.preventDefault();
    move(next);
  }
  function dropped(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    take(event.dataTransfer.files[0]);
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div
        ref={frame}
        tabIndex={0}
        role="group"
        aria-label="The cover picture"
        aria-describedby={`${id}-hint`}
        onPointerDown={down}
        onPointerMove={drag}
        onPointerUp={let_go}
        onPointerCancel={let_go}
        onClick={() => !picture && !busy && open()}
        onKeyDown={keys}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={dropped}
        className={cn(
          // The shape of the cover on a card, 19rem by 9.5rem, so what shows here shows there.
          "relative aspect-[2/1] w-full overflow-hidden rounded-lg bg-secondary",
          picture ? cn("touch-none", dragging ? "cursor-grabbing" : "cursor-grab") : "cursor-pointer",
          over && "outline-3 outline-offset-4 outline-dashed outline-ring",
        )}
      >
        {picture ? (
          <img src={picture.src} alt="" draggable={false} className="pointer-events-none size-full object-cover select-none" style={placedStyle(picture)} />
        ) : (
          <div aria-hidden="true" style={{ width: 304, zoom: wide / 304 }}>
            <CourseCover kind={cover} />
          </div>
        )}
        {!picture && <span className="pointer-events-none absolute right-4 bottom-4 rounded-leaf bg-background px-3.5 py-2 text-ui font-semibold">Drop a picture here</span>}
      </div>
      <p id={`${id}-hint`} className="text-ui text-muted-foreground">
        {picture ? "Drag the picture to the part that should show. The arrow keys move it too." : "Drop a picture on the cover, or upload one."}
      </p>
      <p role="status" className="sr-only">
        {picture ? `Showing ${Math.round(picture.across)}% across and ${Math.round(picture.down)}% down, zoom ${picture.zoom.toFixed(1)}.` : ""}
      </p>
      <div ref={choose} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        {picture && (
          <label className="flex items-center gap-2 text-ui font-semibold pointer-coarse:min-h-11">
            Zoom
            <input type="range" aria-label="Zoom" min={zooms[0]} max={zooms[1]} step={0.05} value={picture.zoom} onChange={(event) => move({ zoom: Number(event.target.value) })} className="w-40 accent-primary pointer-coarse:h-11" />
          </label>
        )}
        <Button loading={busy} busyLabel="Uploading" onClick={open}>
          {picture ? "Upload another picture" : "Upload a picture"}
        </Button>
        {picture && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              onRemove();
              // The button is gone with the picture.
              choose.current?.querySelector("button")?.focus();
            }}
          >
            Remove the picture
          </Button>
        )}
        {limit && <span className="text-meta text-muted-foreground">{limit}</span>}
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          hidden
          aria-label="Upload a picture"
          onChange={(event) => {
            take(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>
    </div>
  );
}
