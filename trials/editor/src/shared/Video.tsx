import { embedUrl, isVideoId } from "./youtube";

export function Video({ id }: { id: unknown }) {
  if (!isVideoId(id)) return <p className="broken">This video can't be shown.</p>;
  return (
    <iframe
      className="video"
      src={embedUrl(id)}
      title="YouTube video"
      loading="lazy"
      allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}
