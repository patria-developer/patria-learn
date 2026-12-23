import { KitPage } from "@patria/platform-kit/preview";
import type { Metadata } from "next";
import { pageTags } from "@/server/link-tags";

export async function generateMetadata(): Promise<Metadata> {
  const tags = await pageTags({ path: "/kit", title: "Kit", description: "Every part of the site, live, in light and dark." });
  // For the people who build the site, so search engines skip it also when the site is open to them.
  return { ...tags, robots: { index: false } };
}

export default KitPage;
