import type { ReactNode } from "react";
import Link from "#lib/link";
import { GoogleKeeps } from "#parts/google-keeps";

export type SignInDoorProps = {
  title?: string;
  /** What signing in is for, when the visitor was on the way somewhere. */
  lead?: string;
  /** Why the last try didn't work, or why there is no button. */
  said?: string;
  /** The button that signs in. */
  children?: ReactNode;
  back: { label: string; href: string };
};

/** The sign-in page: one indigo shape with the button, and the sky leaf that says what is kept. */
export function SignInDoor({ title = "Sign in", lead, said, children, back }: SignInDoorProps) {
  return (
    <div className="grid min-h-[min(30rem,56vh)] grid-cols-1 items-center gap-x-10 gap-y-6 rounded-leaf-front bg-brand px-10 py-10 text-brand-white max-sm:min-h-0 max-sm:rounded-[24px_24px_24px_6px] max-sm:px-5 max-sm:py-6 min-[56rem]:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] min-[56rem]:pr-8">
      <div className="flex min-w-0 flex-col items-start gap-3">
        <h1 className="text-title font-extrabold wrap-anywhere">{title}</h1>
        {lead && <p className="text-read leading-[1.55]">{lead}</p>}
        {/* White in both modes, so the red of light mode is read on it. */}
        {said && (
          <p role="status" className="light max-w-[40rem] rounded-[4px_14px_14px_14px] bg-card px-4 py-2.5 font-semibold text-destructive">
            {said}
          </p>
        )}
        {/* Google's light button in both modes, on the indigo. Its focus ring has to be white to be seen here. */}
        {children && <div className="light mt-2 max-w-full [&_button:focus-visible]:outline-brand-white">{children}</div>}
      </div>
      <div className="grid min-w-0 justify-items-start gap-3 max-[56rem]:max-w-[30rem]">
        <div className="w-full rounded-leaf-front bg-brand-sky px-6 pt-4 pb-5 text-brand-ink">
          <GoogleKeeps on="leaf" />
        </div>
        <div className="max-w-full rounded-[8px_20px_20px_20px] bg-brand-white px-5 py-3.5 text-brand-ink">
          <Link href={back.href} className="inline-block rounded-sm py-0.5 font-semibold underline underline-offset-[3px] focus-visible:outline-brand pointer-coarse:py-2.5">
            {back.label}
          </Link>
        </div>
      </div>
    </div>
  );
}
