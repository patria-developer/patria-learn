"use client";

import type { ReactNode } from "react";

export type FormProps = {
  /** Pressing Enter in a field, or a submit button inside. The browser itself sends nothing. */
  onSubmit: () => void;
  children: ReactNode;
};

/** Fields that belong together. Says nothing about what is wrong: each Field does that. */
export function Form({ onSubmit, children }: FormProps) {
  return (
    <form
      noValidate
      className="flex min-w-0 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {children}
    </form>
  );
}
