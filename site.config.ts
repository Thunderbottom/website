// Your name, links, and colors. Page content and the homepage text live in
// src/content/; the site's structure is deliberately not configurable.

export const SITE = {
  /** Shown in the header's tab title, the footer, feeds and share images. */
  NAME: "Chinmay D. Pai",
  /** Public contact address, linked from the footer and the resume. */
  EMAIL: "chinmaydpai@gmail.com",
  /** Production URL, without a trailing slash. Used in feeds, the sitemap and canonical links. */
  URL: "https://maych.in",
  /** Shown on share images and as the home link in the header. */
  DOMAIN: "maych.in",
  /** The one-line description used in search results and share images. */
  DESCRIPTION: "Notes from the intersection of tech and life",
  /** Language of the site's text: <html lang>, feeds. A BCP 47 tag. */
  LANG: "en",
  /** Photo entry IDs (MDX filenames without the extension) for the homepage strip. Recent photos fill any gaps. */
  HOMEPAGE_PHOTOS: [
    "2024-03-18-mount-fuji",
    "2025-05-08-habitat-mountains",
    "2025-05-18-chelsea-therapup",
  ] as string[],
};

/** Links in the footer, in order. Email is built from SITE.EMAIL. */
export const SOCIALS: { name: string; href: string }[] = [
  { name: "Bluesky", href: "https://bsky.app/profile/maych.in" },
  { name: "GitHub", href: "https://github.com/Thunderbottom" },
  { name: "Lobsters", href: "https://lobste.rs/u/Thunderbottom" },
  { name: "Forgejo", href: "https://git.deku.moe" },
  { name: "Email", href: `mailto:${SITE.EMAIL}` },
];

/** Palette tokens for pages and share images. */
export interface Palette {
  /** Page background. */
  bg: string;
  /** Code blocks, wells, the image-loading background. */
  bgSunk: string;
  /** Body text and headings. */
  ink: string;
  /** Secondary text. */
  ink2: string;
  /** Dates, labels and annotation. Keep at 4.5:1 or better against `bg`. */
  ink3: string;
  /** Hairlines between rows. */
  rule: string;
  /** Heavier lines. */
  ruleStrong: string;
  /** Borders of things you click. Keep at 3:1 or better against `bg`. */
  control: string;
  /** The one accent: active states and anchors. */
  accent: string;
  /** Text on a filled accent. */
  accentInk: string;
}

// Set both palettes. Check contrast for text, links, and controls in each theme.
export const THEME: { light: Palette; dark: Palette } = {
  light: {
    bg: "#fbfbf9",
    bgSunk: "#f1f1ee",
    ink: "#1b1b22",
    ink2: "#44444e",
    ink3: "#686872",
    rule: "#e4e4e2",
    ruleStrong: "#cbcbcc",
    control: "#8b8b94",
    accent: "#a8410f",
    accentInk: "#ffffff",
  },
  dark: {
    bg: "#15151c",
    bgSunk: "#1d1d26",
    ink: "#ecebe6",
    ink2: "#bcbcc4",
    ink3: "#9c9ca7",
    rule: "#2a2a34",
    ruleStrong: "#3e3e4a",
    control: "#77777f",
    accent: "#f0864c",
    accentInk: "#15151c",
  },
};
