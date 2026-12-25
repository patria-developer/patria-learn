"use client";

import { AdminFind } from "@patria/platform-kit/parts/admin-find";
import { useAnswer } from "@patria/platform-kit/parts/answer-line";
import { useRouter } from "next/navigation";
import { adminPath } from "./address";

const orders = [
  { value: "newest", label: "Newest first" },
  { value: "title", label: "Title, A to Z" },
  { value: "author", label: "Author, A to Z" },
];

export function Find({ search, order }: { search: string; order: string }) {
  const router = useRouter();
  const { quiet } = useAnswer();
  return (
    <AdminFind
      action="/admin"
      label="Search the courses below by title or author"
      placeholder="Search title or author"
      orderLabel="Order of the courses"
      search={search}
      order={order}
      orders={orders}
      onAsk={(asked) => {
        if (asked.search === search && asked.order === order) return;
        // An answer is about the lists as they were; a new search or order starts fresh.
        quiet();
        router.replace(adminPath({ q: asked.search, sort: asked.order }), { scroll: false });
      }}
    />
  );
}
