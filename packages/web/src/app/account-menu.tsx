"use client";

import dynamic from "next/dynamic";

/** The menu comes in the page like everything else, but its scripts only go to someone who is signed in. */
export const AccountMenu = dynamic(() => import("./signed-in-menu").then((file) => file.SignedInMenu));
