"use client";

import { createContext, useContext } from "react";

/**
 * What a Field tells the control inside it. The ids are written while the page is rendered on the
 * server, so the control has its name before any script runs.
 */
export const FieldContext = createContext<{ controlId: string; labelId: string; describedBy?: string; invalid: boolean } | null>(null);

export const useField = () => useContext(FieldContext);
