import { safeImage, safeLink } from "./safe";
import { youtubeId } from "./youtube";

/** A small dialog that asks for one address and says plainly why a wrong one is refused. */
function ask<T>(title: string, read: (value: string) => T | null, refusal: string): Promise<T | null> {
  return new Promise((done) => {
    const dialog = document.createElement("dialog");
    dialog.className = "ask";
    dialog.setAttribute("aria-label", title);
    dialog.innerHTML = `<form method="dialog" novalidate><label></label><input type="url" autocomplete="off" inputmode="url"><p role="alert"></p><menu><button type="button" value="cancel">Cancel</button><button type="submit" class="primary">Add</button></menu></form>`;
    dialog.querySelector("label")!.textContent = title;
    const input = dialog.querySelector("input")!;
    input.setAttribute("aria-label", title);
    let result: T | null = null;
    dialog.querySelector("form")!.addEventListener("submit", (event) => {
      event.preventDefault();
      result = read(input.value);
      if (result === null) dialog.querySelector("p")!.textContent = refusal;
      else finish();
    });
    // Finish in the same turn as the key or click: the "close" event comes later, after the
    // focus is already back in the text, and a fast typist would get in ahead of the new block.
    const finish = () => {
      dialog.close();
      dialog.remove();
      done(result);
    };
    dialog.querySelector("button[value=cancel]")!.addEventListener("click", finish);
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      finish();
    });
    document.body.append(dialog);
    dialog.showModal();
    input.focus();
  });
}

export const askImage = () => ask("Image address", safeImage, "Use an address that starts with https:// or http://.");
export const askVideo = () => ask("YouTube link", youtubeId, "That isn't a YouTube video link. Copy the address of one video and paste it here.");
export const askLink = () => ask("Link address", safeLink, "Use an address that starts with https://, http:// or mailto:.");
