/** The shared look of text boxes and the select's button. A finger needs 44 px. Under 16px, Safari on a phone or tablet zooms in on a field. */
export const controlClasses =
  "w-full min-w-0 rounded-lg border border-input bg-card text-[0.9375rem] pointer-coarse:min-h-11 pointer-coarse:text-base text-card-foreground transition-[border-color,box-shadow] duration-150 " +
  "focus-visible:border-ring focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-ring/35 " +
  "aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-50";

export const popupClasses =
  "rounded-lg border bg-popover p-1 text-popover-foreground shadow-pop outline-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0";

export const itemClasses =
  "flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-[7px] text-left text-sm no-underline pointer-coarse:min-h-11 outline-none select-none data-highlighted:outline-hidden data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50";
