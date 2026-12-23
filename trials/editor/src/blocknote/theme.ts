import type { Theme } from "@blocknote/mantine";

/** One theme for light and dark: the tokens already switch with the device. */
export const theme: Theme = {
  textColor: {
    primary: "var(--card-foreground)",
    menu: "var(--popover-foreground)",
    tooltip: "var(--foreground)",
    hovered: "var(--accent-foreground)",
    selected: "var(--accent-foreground)",
    disabled: "var(--muted-foreground)",
    muted: "var(--muted-foreground)",
    secondary: "var(--muted-foreground)",
    placeholder: "var(--muted-foreground)",
  },
  backgroundColor: {
    editor: "var(--card)",
    menu: "var(--popover)",
    tooltip: "var(--muted)",
    hovered: "var(--accent)",
    selected: "var(--accent)",
    disabled: "var(--muted)",
    muted: "var(--muted)",
  },
  border: { color: "var(--border)", colorStrong: "var(--input)" },
  focusRing: { color: "var(--ring)" },
  accent: { color: "var(--primary)" },
  shadow: { default: "var(--shadow-pop)", subtle: "var(--shadow-card)" },
  radius: { small: "7px", medium: "10px", large: "10px" },
  fontFamily: { default: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif' },
};
