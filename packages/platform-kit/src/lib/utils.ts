import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const merge = extendTailwindMerge({ extend: { theme: {
      radius: ["leaf", "leaf-cover", "leaf-front"],
      shadow: ["pop", "dialog"],
      // Without these, `cn` takes a size such as text-ui for a color and drops one of the two.
      text: ["meta", "ui", "read", "card-title", "h2", "title"],
    } } });

export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}
