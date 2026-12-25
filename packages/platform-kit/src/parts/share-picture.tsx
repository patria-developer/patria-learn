import { CourseCover, type CoverKind } from "#parts/course-cover";
import { Logo } from "#parts/logo";

export type SharePictureProps = {
  siteName: string;
  /** One line under the name. */
  line: string;
  cover?: CoverKind;
};

/**
 * The picture a chat app shows next to a link: a cover, the logo and one line, 1200 by 630 pixels. It is photographed
 * once per cover by scripts/preview-pictures.ts, so it is never drawn small. The words are big for that reason.
 */
export function SharePicture({ siteName, line, cover }: SharePictureProps) {
  return (
    <div data-share={cover ?? "indigo"} className="flex h-[630px] w-[1200px] shrink-0 flex-col overflow-hidden bg-background text-foreground">
      {/* The top 132px of the cover, which hold its shapes. Enlarged 3.2 times they fill what the name leaves. */}
      <div className="h-[132px] w-[375px] overflow-hidden [zoom:3.2]">
        <CourseCover kind={cover} />
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-between gap-8 px-16">
        <span className="shrink-0 [zoom:2.6]">
          <Logo name={siteName} size="lg" />
        </span>
        <span className="min-w-0 text-right text-[40px] leading-tight font-semibold text-muted-foreground">{line}</span>
      </div>
    </div>
  );
}
