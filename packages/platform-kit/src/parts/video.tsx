export type VideoProps = {
  /** The video's id on YouTube, never an address. */
  videoId: string;
  title?: string;
};

/** A YouTube video, on the address YouTube has for more privacy. The player loads when it comes near the screen. */
export function Video({ videoId, title = "YouTube video" }: VideoProps) {
  return (
    <div className="aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-muted">
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`}
        title={title}
        loading="lazy"
        // YouTube refuses to play without knowing which site asks.
        referrerPolicy="strict-origin-when-cross-origin"
        allow="encrypted-media; picture-in-picture; fullscreen"
        className="size-full border-0"
      />
    </div>
  );
}
