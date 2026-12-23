/** Only the video id is stored. The player address is always built here, on the nocookie host. */
const ID = /^[\w-]{11}$/;

export function youtubeId(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^(www|m)\./, "");
  const [first, second] = url.pathname.slice(1).split("/");
  let id: string | null | undefined;
  if (host === "youtu.be") id = first;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (first === "watch") id = url.searchParams.get("v");
    else if (["embed", "shorts", "live"].includes(first ?? "")) id = second;
  }
  return id && ID.test(id) ? id : null;
}

export const isVideoId = (value: unknown): value is string => typeof value === "string" && ID.test(value);
export const embedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}`;
