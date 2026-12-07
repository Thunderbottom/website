import { SITE as SITE_CONFIG, SOCIALS as SOCIAL_LINKS } from "@site";

import { calendarYear } from "@lib/date";
export { formatDate, calendarYear } from "@lib/date";

export interface PageConfig {
  TITLE: string;
  DESCRIPTION: string;
}

interface NavigationItem {
  name: string;
  url: string;
  /** Path prefixes that light this item up (defaults to `url`). */
  match?: string[];
}

interface SocialLink {
  name: string;
  href: string;
}

export const SITE = SITE_CONFIG;
export const SOCIALS: SocialLink[] = SOCIAL_LINKS;

/** How much of each section the homepage shows. */
export const HOME = { WRITING: 3, PROJECTS: 4, PHOTOS: 3 } as const;

/** Each page's heading and the sentence under it (also its search snippet). */
export const BLOG: PageConfig = {
  TITLE: "Blog",
  DESCRIPTION: "A collection of articles on topics I am passionate about.",
};
export const WRITING: PageConfig = {
  TITLE: "Writing",
  DESCRIPTION: "Long-form posts, and shorter notes in between.",
};
export const NOTES: PageConfig = {
  TITLE: "Notes",
  DESCRIPTION: "Short thoughts, half-formed ideas and things worth keeping.",
};
export const PHOTOGRAPHY: PageConfig = {
  TITLE: "Photos",
  DESCRIPTION: "A collection of moments straight off the camera.",
};
export const PROJECTS_CONFIG: PageConfig = {
  TITLE: "Projects",
  DESCRIPTION: "A collection of what I have been working on.",
};
export const NOW: PageConfig = {
  TITLE: "Now",
  DESCRIPTION: "What I’m up to right now.",
};

export const NAVIGATION: NavigationItem[] = [
  {
    name: "Writing",
    url: "/writing",
    match: ["/writing", "/blog", "/notes", "/tags"],
  },
  { name: "Photos", url: "/photography" },
  { name: "Projects", url: "/projects" },
  { name: "Now", url: "/now" },
];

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
