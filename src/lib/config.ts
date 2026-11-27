import {
  FEATURES,
  PAGES,
  SITE as SITE_CONFIG,
  SOCIALS as SOCIAL_LINKS,
} from "@site";

import { calendarYear } from "@lib/date";
export { formatDate, calendarYear } from "@lib/date";

export interface PageConfig {
  TITLE: string;
  DESCRIPTION: string;
}

export interface NavigationItem {
  name: string;
  url: string;
  /** Path prefixes that light this item up (defaults to `url`). */
  match?: string[];
}

export interface SocialLink {
  name: string;
  href: string;
}

// The settings themselves live in site.config.ts; they're re-exported here so
// the rest of the code has one place to import them from.
export const SITE = SITE_CONFIG;
export const SOCIALS: SocialLink[] = SOCIAL_LINKS;
export const BLOG: PageConfig = PAGES.blog;
export const WRITING: PageConfig = PAGES.writing;
export const NOTES: PageConfig = PAGES.notes;
export const PHOTOGRAPHY: PageConfig = PAGES.photography;
export const PROJECTS_CONFIG: PageConfig = PAGES.projects;
export const NOW: PageConfig = PAGES.now;

/**
 * Where all the writing lives: the combined page when blog and notes are both
 * on, otherwise whichever one is. Undefined when neither is.
 */
export const WRITING_HOME = FEATURES.blog
  ? FEATURES.notes
    ? "/writing"
    : "/blog"
  : FEATURES.notes
    ? "/notes"
    : undefined;

// The nav follows FEATURES. Writing is one item when both kinds exist.
const writingNav: NavigationItem | undefined =
  WRITING_HOME === "/writing"
    ? {
        name: "Writing",
        url: "/writing",
        match: ["/writing", "/blog", "/notes", "/tags"],
      }
    : WRITING_HOME === "/blog"
      ? { name: "Blog", url: "/blog", match: ["/blog", "/tags"] }
      : WRITING_HOME === "/notes"
        ? { name: "Notes", url: "/notes", match: ["/notes", "/tags"] }
        : undefined;

export const NAVIGATION: NavigationItem[] = [
  writingNav,
  FEATURES.photography && { name: "Photos", url: "/photography" },
  FEATURES.projects && { name: "Projects", url: "/projects" },
  FEATURES.now && { name: "Now", url: "/now" },
].filter((item): item is NavigationItem => Boolean(item));

export interface PhotoGroup {
  key: string;
  label: string;
  /** Photos in the whole year, not just the ones loaded so far. */
  count?: number;
}

export function getPhotoGroup(date: Date | string): PhotoGroup {
  const year = String(calendarYear(date));
  return { key: year, label: year };
}

export const IMAGE_SETTINGS = {
  THUMBNAIL: {
    WIDTH: 1200,
    WIDTHS: [320, 640, 960, 1200],
    QUALITY: 65,
    FORMAT: "avif" as const,
  },
  FULL: {
    WIDTH: 2400,
    WIDTHS: [640, 1200, 1800, 2400],
    QUALITY: 75,
    FORMAT: "avif" as const,
  },
} as const;
