import {
  ArrowLeft,
  ArrowRight,
  Ellipsis,
  Pencil,
  Plus,
  Search,
  Settings,
  Share2,
  Trash2,
} from "lucide-react";

const icons = {
  "arrow-left": ArrowLeft,
  "arrow-right": ArrowRight,
  edit: Pencil,
  more: Ellipsis,
  plus: Plus,
  search: Search,
  settings: Settings,
  share: Share2,
  delete: Trash2,
};

/** Icons are picked by name, so a page never imports an icon library. */
export type IconName = keyof typeof icons;

export function Icon({ name }: { name: IconName }) {
  const Glyph = icons[name];
  return <Glyph aria-hidden="true" className="size-4 shrink-0" />;
}
