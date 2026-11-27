import {
  SITE,
  BLOG,
  WRITING,
  NOTES,
  PHOTOGRAPHY,
  NOW,
  PROJECTS_CONFIG,
  formatDate,
} from "@lib/config";
import {
  getNotes,
  getPosts,
  itemTags,
  getWriting,
  noteExcerpt,
  noteHeadline,
} from "@lib/writing";
import { getEntry } from "astro:content";
import { FEATURES } from "@site";
import { getBodyReadingTime, parseTags, tagToSlug } from "@lib/utils";
import { parseInline } from "@lib/inline";
import { getProjects } from "@lib/projects";
import { getAllPhotos, getHomepagePhotos } from "@lib/photo-utils";
import type { OgCard } from "@lib/og/template";

export const ROUTE_CONFIG: Record<string, OgCard> = {
  index: { title: SITE.NAME, subtitle: SITE.DESCRIPTION },
  blog: { title: BLOG.TITLE, subtitle: BLOG.DESCRIPTION },
  writing: { title: WRITING.TITLE, subtitle: WRITING.DESCRIPTION },
  notes: { title: NOTES.TITLE, subtitle: NOTES.DESCRIPTION },
  photography: { title: PHOTOGRAPHY.TITLE, subtitle: PHOTOGRAPHY.DESCRIPTION },
  projects: {
    title: PROJECTS_CONFIG.TITLE,
    subtitle: PROJECTS_CONFIG.DESCRIPTION,
  },
  now: { title: NOW.TITLE, subtitle: NOW.DESCRIPTION },
  tags: { title: "Tags", subtitle: "Browse writing by tag" },
};

/** Static image paths: metadata belongs to the generated file, not a query. */
export function pathnameToRoute(pathname: string): string {
  const route = pathname.replace(/^\/+|\/+$/g, "");
  if (Object.hasOwn(ROUTE_CONFIG, route)) return route;
  if (/^(blog|notes|tags)\/.+/.test(route)) return route;
  // Photo detail pages supply their own image; camera/lens pages share the
  // gallery card. Error pages and the private resume use the site card.
  if (route.startsWith("photography/")) return "photography";
  return "index";
}

export function generateOgImageUrl(
  baseUrl: string | URL,
  route: string,
): string {
  return new URL(`/og/${route || "index"}.jpg`, baseUrl).href;
}

const day = (date: string | Date) => formatDate(date, "%Y-%m-%d");

/** The newest writing as index rows: its date, then its name. */
const latest = async () =>
  (await getWriting()).slice(0, 3).map((item) => ({
    label: day(item.entry.data.date),
    title:
      item.kind === "post" ? item.entry.data.title : noteHeadline(item.entry),
  }));

/** The sole resolver of what each share image says, used when prerendering. */
export async function getRouteConfigForOg(route: string): Promise<OgCard> {
  switch (route) {
    case "index": {
      const home = await getEntry("pages", "home");
      const byline = [
        SITE.NAME,
        ...(home?.data.tagline?.split(/\s*,\s*/) ?? []),
      ];
      return {
        title: home?.data.headline ?? SITE.NAME,
        subtitle: SITE.DESCRIPTION,
        meta: byline,
        photos: FEATURES.photography ? await getHomepagePhotos() : [],
      };
    }
    case "photography": {
      const photos = await getAllPhotos();
      return {
        ...ROUTE_CONFIG.photography,
        meta: [`${photos.length} photographs`],
        photos: photos.slice(0, 3),
      };
    }
    case "blog":
    case "notes":
    case "writing":
      return { ...ROUTE_CONFIG[route], items: await latest() };
    case "projects":
      return {
        ...ROUTE_CONFIG.projects,
        items: (await getProjects()).slice(0, 3).map((project) => ({
          label: [project.tags?.[0], day(project.date).slice(0, 4)]
            .filter(Boolean)
            .join(" · "),
          title: project.title,
        })),
      };
    case "now": {
      const now = (await getEntry("now", "now"))?.data;
      return {
        ...ROUTE_CONFIG.now,
        items: (now?.sections ?? [])
          .filter((section) => section.items.length > 0)
          .slice(0, 3)
          .map((section) => ({
            label: section.title,
            title: parseInline(section.items[0])
              .map((part) => part.text)
              .join(""),
          })),
      };
    }
  }
  if (Object.hasOwn(ROUTE_CONFIG, route)) return ROUTE_CONFIG[route];

  if (route.startsWith("blog/")) {
    const post = (await getPosts()).find((p) => p.id === route.slice(5));
    if (post)
      return {
        title: post.data.title,
        subtitle:
          post.data.description || post.data.summary || SITE.DESCRIPTION,
        kind: "Blog post",
        meta: [
          day(post.data.date),
          getBodyReadingTime(post.body),
          ...parseTags(post.data.tags),
        ],
      };
  } else if (route.startsWith("notes/")) {
    const note = (await getNotes()).find((n) => n.id === route.slice(6));
    if (note)
      return {
        title: noteHeadline(note),
        subtitle: note.data.title ? noteExcerpt(note.body, 160) : "",
        kind: "Note",
        meta: [day(note.data.date), ...parseTags(note.data.tags)],
      };
  } else if (route.startsWith("tags/")) {
    const slug = route.slice(5);
    for (const item of await getWriting()) {
      const tag = itemTags(item).find((t) => tagToSlug(t) === slug);
      if (tag)
        return {
          title: `Writing tagged “${tag}”`,
          subtitle: `Everything I have written about ${tag}.`,
          kind: "Tag",
        };
    }
  } else if (route.startsWith("photography/")) {
    const photo = (await getAllPhotos()).find(
      (p) => p.id === route.slice("photography/".length),
    );
    if (photo) return { title: photo.data.title, kind: "Photo", photo };
  }
  return ROUTE_CONFIG.index;
}
