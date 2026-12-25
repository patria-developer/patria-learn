"use client";

import { ImageOff } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "#lib/utils";

export type LessonImageProps = {
  src: string;
  /** What the picture shows. Empty when it's only decoration. */
  alt: string;
  /** A line under the picture, for every reader. */
  caption?: string;
  /** The picture's own size, so its space is kept before it loads. */
  width?: number;
  height?: number;
};

/** A picture in a lesson, never wider than the text. */
export function LessonImage({ src, alt, caption, width, height }: LessonImageProps) {
  const [failed, setFailed] = useState<string>();
  const [loaded, setLoaded] = useState<string>();
  const ref = useRef<HTMLImageElement>(null);
  // On a page from the server the picture can load or fail before this code runs, and then no event comes.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete) (img.naturalWidth ? setLoaded : setFailed)(src);
  }, [src]);

  /** With a caption, the two are one figure. */
  const captioned = (picture: ReactNode) =>
    caption ? (
      <figure className="flex min-w-0 flex-col gap-2 print:break-inside-avoid">
        {picture}
        {/* dir="auto": the line takes its side from its own words. */}
        <figcaption dir="auto" className={"min-w-0 text-meta leading-normal wrap-anywhere text-muted-foreground"}>
          {caption}
        </figcaption>
      </figure>
    ) : (
      picture
    );

  if (failed === src) {
    return captioned(
      <div className="flex items-start gap-2.5 rounded-lg border bg-muted px-3.5 py-3 text-ui text-muted-foreground">
        <ImageOff aria-hidden="true" className="mt-[3px] size-[18px] shrink-0" />
        <span className="min-w-0">
          {alt && <span dir="auto" className="block font-semibold text-foreground">{alt}</span>}
          This picture can't be shown.
        </span>
      </div>,
    );
  }
  return captioned(
    <img
      ref={ref}
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      onLoad={() => setLoaded(src)}
      onError={() => setFailed(src)}
      // Not before it has loaded: on a dark page that would be a white box.
      className={cn("h-auto max-w-full self-start rounded-lg", loaded === src && "bg-picture")}
    />,
  );
}
