import { SITE, formatDate } from "@lib/config";
import { getNotes, getPosts, noteExcerpt, noteHeadline } from "@lib/writing";
import { getEntry } from "astro:content";
import { getAllPhotos, getHomepagePhotos } from "@lib/photo-utils";
import type { OgCard } from "@lib/og/template";

/**
 * Static image paths: metadata belongs to the generated file, not a query.
 * Posts and notes get their own card, photo pages supply theirs, and every
 * other page shows the site card.
 */
export function pathnameToRoute(pathname: string): string {
  const route = pathname.replace(/^\/+|\/+$/g, "");
  return /^(blog|notes)\/.+/.test(route) ? route : "index";
}

export function generateOgImageUrl(
  baseUrl: string | URL,
  route: string,
): string {
  return new URL(`/og/${route || "index"}.jpg`, baseUrl).href;
}

const day = (date: string | Date) => formatDate(date, "%Y-%m-%d");

/** The site card: the homepage statement over the selected photos. */
async function siteCard(): Promise<OgCard> {
  const home = await getEntry("pages", "home");
  return {
    title: home?.data.headline ?? SITE.NAME,
    subtitle: SITE.DESCRIPTION,
    meta: [SITE.NAME, ...(home?.data.tagline?.split(/\s*,\s*/) ?? [])],
    photos: await getHomepagePhotos(),
  };
}

/** The sole resolver of what each share image says, used when prerendering. */
export async function getRouteConfigForOg(route: string): Promise<OgCard> {
  if (route.startsWith("blog/")) {
    const post = (await getPosts()).find((p) => p.id === route.slice(5));
    if (post)
      return {
        title: post.data.title,
        subtitle:
          post.data.description || post.data.summary || SITE.DESCRIPTION,
        kind: "Blog post",
        meta: [day(post.data.date)],
      };
  } else if (route.startsWith("notes/")) {
    const note = (await getNotes()).find((n) => n.id === route.slice(6));
    if (note)
      return {
        title: noteHeadline(note),
        subtitle: note.data.title ? noteExcerpt(note.body, 160) : "",
        kind: "Note",
        meta: [day(note.data.date)],
      };
  } else if (route.startsWith("photography/")) {
    const photo = (await getAllPhotos()).find(
      (p) => p.id === route.slice("photography/".length),
    );
    if (photo) return { title: photo.data.title, kind: "Photo", photo };
  }
  return siteCard();
}
