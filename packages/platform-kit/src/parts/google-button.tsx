"use client";

import { LoaderCircle } from "lucide-react";
import { useFormStatus } from "react-dom";
import { cn } from "#lib/utils";

/*
 * "Continue with Google", after Google's branding rules: https://developers.google.com/identity/branding-guidelines
 * The colors (in tokens.css) and sizes are theirs, and the "G" is drawn from their own file (signin-assets.zip, April 2026), so
 * nothing loads from Google. They ask for the font Google Sans, which the site doesn't ship: a computer without it
 * shows Roboto or its own font.
 */
const shape =
  "path('M19.399 8.181H9.985V12.044H15.36C15.129 13.294 14.429 14.36 13.368 15.071C12.475 15.672 11.327 16.021 9.985 16.021C7.386 16.021 5.182 14.267 4.395 11.9C4.195 11.299 4.085 10.66 4.085 9.998C4.085 9.337 4.195 8.697 4.395 8.096C5.182 5.731 7.386 3.976 9.985 3.976C11.452 3.976 12.767 4.482 13.804 5.471L16.665 2.606C14.936 0.991 12.679 0 9.985 0C6.083 0 2.705 2.241 1.062 5.508C0.383 6.859 0 8.383 0 9.999C0 11.616 0.383 13.14 1.062 14.491C2.705 17.76 6.083 20 9.985 20C12.68 20 14.948 19.114 16.602 17.586C18.489 15.845 19.573 13.27 19.573 10.227C19.573 9.518 19.513 8.835 19.399 8.183V8.181Z')";
const sweep =
  "conic-gradient(from 45deg at 9.68px 9.79px,var(--google-g-red) 0deg,var(--google-g-red) 4.14555deg,var(--google-g-blue) 39.154deg,var(--google-g-blue) 72.0044deg,var(--google-g-teal) 96.7463deg,var(--google-g-green) 120.897deg,var(--google-g-green) 154.722deg,var(--google-g-lime) 179.136deg,var(--google-g-yellow) 203.588deg,var(--google-g-gold) 226.915deg,var(--google-g-yellow) 251.688deg,var(--google-g-orange) 273.129deg,var(--google-g-coral) 289.305deg,var(--google-g-red) 359.593deg,var(--google-g-red) 360deg)";
/** Soft spots of color on top of the sweep. */
const spots = [
  { left: 4.65, top: 7.41, width: 10.79, height: 5.67, background: "var(--google-g-blue)", rotate: "24.45deg" },
  { left: 15.91, top: 5.12, width: 14.88, height: 6.19, background: "var(--google-g-blue)" },
  { left: 7.87, top: 3.84, width: 14.82, height: 4.76, background: "var(--google-g-red)" },
  { left: 12.13, top: 0.55, width: 14.82, height: 4.76, background: "var(--google-g-pink)" },
  { left: 5.98, top: 6.77, width: 17.01, height: 6.22, background: "var(--google-g-blue)" },
  { left: 10.65, top: 1.64, width: 9.08, height: 4.76, background: "var(--google-g-red)", rotate: "-28.66deg" },
];

/** Plain HTML cut to the shape of the "G", which every browser draws the same way. */
function GoogleG() {
  return (
    <span aria-hidden="true" className="relative block size-5 shrink-0" style={{ clipPath: shape, background: sweep }}>
      {spots.map((spot, i) => (
        <span key={i} className="absolute rounded-[50%] blur-[1px]" style={spot} />
      ))}
    </span>
  );
}

export type GoogleButtonProps = {
  /** What a press does. A server action also works before the page's code has loaded. */
  action: (data: FormData) => void | Promise<void>;
  /** Sent along with the press, such as where to go afterwards. */
  fields?: Record<string, string>;
  /** For a preview: shows what a press looks like. */
  loading?: boolean;
  /** Takes the full width of what holds it. */
  block?: boolean;
};

/** The button, with the form that it sends. */
export function GoogleButton({ action, fields = {}, loading, block }: GoogleButtonProps) {
  return (
    <form action={action} className={block ? "w-full" : undefined}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Press loading={loading} block={block} />
    </form>
  );
}

/** A part of its own, because only something inside a form knows that it's on its way. */
function Press({ loading, block }: { loading?: boolean; block?: boolean }) {
  const { pending } = useFormStatus();
  const busy = loading || pending;
  return (
    <button
      type="submit"
      aria-disabled={busy || undefined}
      aria-busy={busy || undefined}
      onClick={busy ? (event) => event.preventDefault() : undefined}
      className={cn(block && "w-full", "inline-flex min-h-10 max-w-full items-center justify-center gap-2.5 rounded border border-google-outline bg-google-fill px-3 py-2 font-[family-name:Google_Sans,Roboto,system-ui,sans-serif] text-ui leading-5 font-medium text-google-text hover:bg-[color-mix(in_srgb,var(--google-text)_8%,var(--google-fill))] pointer-coarse:min-h-11 aria-disabled:pointer-events-none aria-disabled:opacity-60")}
    >
      {busy ? <LoaderCircle aria-hidden="true" className="size-5 shrink-0 animate-spin" /> : <GoogleG />}
      <span className="min-w-0">Continue with Google</span>
    </button>
  );
}
