# maych.in

My personal site: writing, photos, projects, and a now page. It's a static
[Astro](https://astro.build) site with almost no JavaScript, built to be read.

- **Writing**: long posts and short notes, with margin sidenotes, a table of
  contents, and topics for browsing related pieces.
- **Photos**: a photo journal with uncropped images, captions, camera settings, and static pagination enhanced with infinite scroll.
- **Everything else**: projects, a now page, and a résumé.

## Run it

```sh
bun install
bun run dev          # http://localhost:4321
bun run build        # static site in dist/
bun run test         # build, then browser checks
bun run lint:unused  # Knip: unused files, exports, and dependencies
```

With Nix, `nix develop` gives you a shell and `nix build` builds the site.
Astro uses up to four prerender workers for static routes, including social
images. Set `ASTRO_PRERENDER_WORKERS=1` for a serial build if you hit a memory
limit or need to debug a build issue.

Knip runs on demand via `bunx` and isn't shipped with the site. Review its
findings; it doesn't track CSS selector usage.

## Make it yours

You're welcome to fork this. The structure is fixed on purpose: you change the
content and the look, not which features exist.

- [`site.config.ts`](site.config.ts): your name, URL, links, and colors. Colors
  are written once and follow light or dark automatically.
- [`src/content/`](src/content): everything you write.
  - [`pages/home.mdx`](src/content/pages/home.mdx): the homepage introduction.
  - `blog/` and `notes/`: copy the example file in each to start a new piece,
    then set `draft: false`.
  - `photography/`: add an image with a unique basename to `images/` and a
    short `.mdx` file that references it. A published photo with a missing
    image fails the build. The scripts in [`scripts/`](scripts) can resize
    photos and write the content files.
  - `projects/`, `now.yaml`, and `resume.yaml`.
- [`src/lib/config.ts`](src/lib/config.ts): page headings and how much of each
  section the homepage shows.
- [`src/layouts/SectionLayout.astro`](src/layouts/SectionLayout.astro): shared
  heading, intro, back link, and controls for section pages. Use its default
  slot for section content, `controls` for links or filters, and `meta` for
  small annotations. Posts and notes keep their separate reading layouts.
- [`DESIGN.md`](DESIGN.md): how to handle spacing, rules, links, and new UI
  without inventing a second design system.

Footnotes (`[^1]`) become sidenotes in the margin on wide screens and sit
below their paragraph on narrow ones. Comma-separated `tags` in a post or note
show up on the Topics page.

## Deploy

Publish `dist/` on any static host. Set the URL in `site.config.ts` first so
feeds, share images, and links point at your domain. Let HTML revalidate and
cache the hashed files in `/_astro/` for a year. Configure compression on the
host or CDN; the build does not emit precompressed sidecars.

## License

The code is MIT licensed. Replace the sample writing and photos with your own;
the bundled fonts keep their own licenses in [`public/fonts`](public/fonts).
