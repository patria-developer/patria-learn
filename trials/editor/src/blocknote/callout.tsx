import { createReactBlockSpec } from "@blocknote/react";

export const callout = createReactBlockSpec(
  { type: "callout", propSchema: {}, content: "inline" },
  { render: ({ contentRef }) => <div className="callout" ref={contentRef} /> },
);
