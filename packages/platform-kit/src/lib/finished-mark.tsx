import { Icon } from "#lib/icons";

/** At the end of a lesson's row in a list: this reader finished it. A sign and a word, never the color alone. */
export const FinishedMark = () => (
  <span dir="ltr" className="flex self-center ps-1">
    <Icon name="check" />
    <span className="sr-only">Finished</span>
  </span>
);
