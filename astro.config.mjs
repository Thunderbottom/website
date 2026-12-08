import { availableParallelism } from "node:os";
import { defineConfig, fontProviders } from "astro/config";
import mdx from "@astrojs/mdx";
import { satteri, satteriHeadingIdsPlugin } from "@astrojs/markdown-satteri";
import sitemap from "@astrojs/sitemap";
import astroExpressiveCode from "astro-expressive-code";
import { sidenotes } from "./src/integrations/sidenotes.mjs";
import { SITE } from "./site.config.ts";

// Fonts are self-hosted files in src/assets/fonts. Astro hashes them for
// long-lived caching, writes the @font-face rules, builds size-matched
// fallbacks (no layout shift while loading) and emits the preload links.
// The CSS variable is the font stack, used as var(--serif) and so on.
const local = fontProviders.local();
const FONTS = [
  {
    name: "Playfair",
    cssVariable: "--serif",
    fallbacks: ["Iowan Old Style", "Palatino Linotype", "Georgia", "serif"],
    variants: [
      {
        src: ["./src/assets/fonts/playfair/playfair.woff2"],
        weight: "500 700",
        style: "normal",
      },
    ],
  },
  {
    name: "Instrument Sans",
    cssVariable: "--sans",
    fallbacks: ["ui-sans-serif", "system-ui", "sans-serif"],
    variants: [
      {
        src: ["./src/assets/fonts/instrument-sans/instrument-sans.woff2"],
        weight: "400 700",
        style: "normal",
      },
      {
        src: [
          "./src/assets/fonts/instrument-sans/instrument-sans-italic.woff2",
        ],
        weight: "400 700",
        style: "italic",
      },
    ],
  },
  {
    name: "IBM Plex Mono",
    cssVariable: "--mono",
    fallbacks: ["ui-monospace", "SF Mono", "Menlo", "monospace"],
    variants: [
      {
        src: ["./src/assets/fonts/ibm-plex-mono/ibm-plex-mono.woff2"],
        weight: 400,
        style: "normal",
      },
    ],
  },
].map(({ variants, ...font }) => ({
  ...font,
  provider: local,
  options: { variants },
}));

// Social card rendering is CPU-bound. Cap the default worker pool so it
// doesn't compete with image processing for every available core.
const prerenderWorkers = Number(
  process.env.ASTRO_PRERENDER_WORKERS ?? Math.min(4, availableParallelism()),
);

export default defineConfig({
  site: SITE.URL,
  fonts: FONTS,
  prefetch: { prefetchAll: false },
  markdown: {
    processor: satteri({
      hastPlugins: [
        sidenotes,
        satteriHeadingIdsPlugin,
        {
          name: "section-permalinks",
          element: {
            filter: ["h2", "h3", "h4"],
            visit(heading, ctx) {
              if (
                !/\/src\/content\/(blog|notes)\//.test(
                  ctx.fileURL?.pathname ?? "",
                )
              )
                return;
              const id = heading.properties.id;
              if (typeof id !== "string" || !id) return;
              // Draw the marker in CSS so Astro's later heading collection
              // still sees only the author's text.
              ctx.appendChild(heading, {
                type: "element",
                tagName: "a",
                properties: {
                  className: ["heading-anchor"],
                  href: `#${encodeURIComponent(id)}`,
                  ariaLabel: `Link to section: ${ctx.textContent(heading)}`,
                },
                children: [],
              });
            },
          },
        },
      ],
    }),
  },

  integrations: [
    astroExpressiveCode({
      defaultProps: {
        showLineNumbers: false,
      },
      themeCssSelector(theme, { styleVariants }) {
        if (styleVariants.length >= 2) {
          const baseTheme = styleVariants[0]?.theme;
          const altTheme = styleVariants.find(
            (v) => v.theme.type !== baseTheme?.type,
          )?.theme;
          if (theme === baseTheme || theme === altTheme)
            return `[data-theme='${theme.type}']`;
        }
        return `[data-theme="${theme.name}"]`;
      },
      themes: ["vitesse-light", "vitesse-dark"],
      styleOverrides: {
        borderColor: ({ theme }) =>
          theme.type === "dark" ? "#2a2a2a" : "#e5e5e5",
        frames: {
          shadowColor: "transparent",
        },
        codeFontFamily: "var(--mono)",
        codeFontSize: "0.875rem",
        codeLineHeight: "1.5",
        uiFontSize: "0.75rem",
        uiFontFamily: "var(--mono)",
        borderRadius: "0",
      },
      useThemedScrollbars: false,
    }),
    mdx(),
    // /resume is noindex, so it stays out of the sitemap too.
    sitemap({
      filter: (page) => !new URL(page).pathname.startsWith("/resume"),
    }),
  ],

  vite: {
    server: {
      host: true,
    },
  },

  build: {
    inlineStylesheets: "never",
  },
  experimental: {
    parallelPrerender:
      Number.isSafeInteger(prerenderWorkers) && prerenderWorkers > 1
        ? { workers: prerenderWorkers }
        : false,
  },
});
