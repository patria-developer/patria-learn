/** A course's own picture, and the part of it that shows: `across` and `down` from 0 to 100, `zoom` from 1 to 3. */
export type PlacedPicture = { src: string; across: number; down: number; zoom: number };

/** How such a picture sits in its frame, the same in a card, in a row and on the cover page. For an `img` that fills the frame with `object-fit: cover`. */
export const placedStyle = ({ across, down, zoom }: Omit<PlacedPicture, "src">) => ({ objectPosition: `${across}% ${down}%`, transform: `scale(${zoom})`, transformOrigin: `${across}% ${down}%` });
