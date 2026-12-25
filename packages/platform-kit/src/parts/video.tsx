export type VideoProps = {
  /** The video's id on YouTube, never an address. */
  videoId: string;
  title?: string;
};

/** A YouTube video, on the address YouTube has for more privacy. The player loads when it comes near the screen. */
export function Video({ videoId, title = "YouTube video" }: VideoProps) {
  const address = `https://youtu.be/${encodeURIComponent(videoId)}`;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-muted print:hidden">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`}
          title={title}
          loading="lazy"
          // YouTube refuses to play without knowing which site asks.
          referrerPolicy="strict-origin-when-cross-origin"
          allow="encrypted-media; picture-in-picture; fullscreen"
          // Otherwise a browser in dark mode paints white behind the player until that has loaded.
          className="size-full border-0 scheme-light"
        />
      </div>
      {/* For who can't play it here: where the player is blocked, and on paper. */}
      <a href={address} rel="nofollow noopener noreferrer" className="self-start rounded-sm text-meta text-muted-foreground underline underline-offset-4 hover:text-foreground">
        <span className="print:hidden">Watch on YouTube</span>
        <span className="hidden print:inline">
          {title}: {address}
        </span>
      </a>
    </div>
  );
}
