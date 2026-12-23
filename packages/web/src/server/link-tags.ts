/** The tags that say what a page is: to the browser, to search engines and to an app that shows a link. */
import type { CoverKind } from "@patria/platform-kit/parts/course-cover";
import type { Metadata } from "next";
import { connection } from "next/server";
import { previewPictures, previewSize } from "../previews";
import { siteName } from "../site";
import { settings } from "./settings";

export type Page = {
  /** The page's one address, without the site in front. */
  path: string;
  /** Empty for the front page, which has only the site's name. */
  title?: string;
  description: string;
  cover?: CoverKind;
};

/** Apps show two or three lines of a description. Cut between characters, so an emoji stays whole. */
const clip = (text: string, most = 200) => {
  const all = [...text];
  return all.length <= most ? text : `${all.slice(0, most - 1).join("").trimEnd()}…`;
};

/**
 * Every address starts with `site`, which is SITE_ADDRESS and never what the visitor's request says. The title goes
 * into the tags as it is written: Next escapes it.
 */
export function tagsFor(site: string, { path, title, description, cover = "indigo" }: Page): Metadata {
  const url = new URL(path, site).href;
  const { file, alt } = previewPictures[cover];
  const images = [{ url: new URL(typeof file === "string" ? file : file.src, site).href, ...previewSize, alt }];
  const shown = { title: title || siteName, description: clip(description) };
  return {
    title: { absolute: title ? `${title} · ${siteName}` : siteName },
    description: shown.description,
    alternates: { canonical: url },
    openGraph: { type: "website", siteName, url, images, ...shown },
    twitter: { card: "summary_large_image", images, ...shown },
  };
}

/** `tagsFor` with the setting, read when the page is visited. */
export async function pageTags(page: Page): Promise<Metadata> {
  await connection();
  return tagsFor(settings().SITE_ADDRESS, page);
}
