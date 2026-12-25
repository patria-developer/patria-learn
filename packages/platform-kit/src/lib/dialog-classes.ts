export const backdropClasses = "fixed inset-0 z-40 bg-overlay data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0";

/* A dialog has the leaf corner, and rises a little as it comes. Its edge shows only in high contrast. */
export const dialogClasses =
  "fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-32px)] w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-leaf-cover border border-transparent bg-card p-6 text-left text-card-foreground shadow-dialog " +
  "duration-[180ms] ease-out data-open:animate-in data-open:fade-in-0 data-open:slide-in-from-bottom-2 data-closed:animate-out data-closed:fade-out-0";
