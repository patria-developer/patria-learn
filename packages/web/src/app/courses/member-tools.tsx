"use client";

import dynamic from "next/dynamic";

/** What a member can do under a lesson. It comes in the page like everything else, but its scripts only go to someone who is signed in. */
export const MemberTools = dynamic(() => import("./lesson-note").then((file) => file.LessonNote));
