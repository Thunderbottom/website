# maych.in

An [Astro](https://astro.build) personal site and template for writing, photos,
projects, a now page, and a résumé. It builds to static HTML with no client-side
framework. The photo gallery groups uncropped images by year, reads camera and lens
details from EXIF, and builds a static archive with 12 photos per page.

## Use it as a template

Clone or fork this repo, then run:

```sh
bun install
bun run dev
```

1. Edit [`site.config.ts`](site.config.ts) to set your name, public URL, colors,
   links, and enabled sections. The options are documented there.
2. Replace the sample files in [`src/content/`](src/content). Edit
   [`pages/home.mdx`](src/content/pages/home.mdx) for your introduction.
   Copy the [example post](src/content/blog/example-post.mdx) or
   [example note](src/content/notes/example-note.md) to start writing; remove
   `draft: true` to publish. Use the existing project, now, and résumé files
   as examples for those sections.
3. Add photos to `src/content/photography/images/` and give each a [companion
   MDX file](src/content/photography/2024-03-18-mount-fuji.mdx) with its title,
   date, image filename, and alt text. The optional
   [image scripts](scripts/) can resize photos, strip location metadata, and
   generate the companion files.
4. Replace the [favicons](public/icons/favicon) and any remaining site names
   in the package and deployment files.

## Build and deploy

Run `bun run build` and publish `dist/` on a static host. Use `bun run preview`
to serve the build locally. Set `SITE.URL` to your production URL before
building so feeds, canonical links, and share images point to your site.

For deployment, let HTML revalidate (`Cache-Control: no-cache`) or use a short
browser TTL. Keep year-long immutable caching for fingerprinted assets under
`/_astro/`, not HTML, feeds or other filenames that can change in place. If a CDN
fronts the host, make its browser TTL respect the origin header, then verify the
public response with `curl -sSI https://your-site.example/`.

For development, `bun run test` builds the site and runs browser and template
checks. Install Chromium with `bunx playwright install chromium`, or set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to your local browser. Nix users can run
`nix develop` for the dev shell and `nix build` for the static site.

## Fonts and share images

Fonts are files in `src/assets/fonts`, declared once in `astro.config.mjs`
(Astro's Fonts API hashes them, writes the `@font-face` rules, builds
size-matched fallbacks and preloads the two above the fold). To change a
typeface, replace the file and its entry there.

Every page gets a 1200×630 share image at `/og/<page>.jpg`: the homepage shows
your selected photos, section pages list their latest entries, posts show their
date, reading time and tags, and each photo gets a card with its camera
settings. They are drawn by `src/lib/og/template.ts` from the same palette and
type rules as the site, using static cuts of the three fonts (`og-*.ttf`).

## License

The code is [MIT licensed](LICENSE). Replace the sample writing and photos
with your own. Bundled fonts retain their [own licenses](public/fonts).
