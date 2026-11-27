// Build feature/content variants in disposable directories. Never rewrite a
// contributor's config or published content to exercise the template.
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  symlinkSync,
  existsSync,
  readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import sharp from "sharp";

const cover = await sharp({
  create: { width: 1600, height: 800, channels: 3, background: "#15151c" },
})
  .png()
  .toBuffer();

const root = process.cwd();
const disabled = {
  blog: false,
  notes: false,
  photography: false,
  projects: false,
  now: false,
  resume: false,
};
const cases = [
  { name: "all sections disabled", flags: disabled },
  { name: "blog only", flags: { ...disabled, blog: true } },
  { name: "notes only", flags: { ...disabled, notes: true }, notes: true },
  {
    name: "first notes alongside blog",
    flags: { ...disabled, blog: true, notes: true },
    notes: true,
  },
  {
    name: "enabled but empty writing",
    flags: { ...disabled, blog: true, notes: true },
    empty: true,
  },
  {
    name: "all sections enabled with empty collections",
    flags: Object.fromEntries(Object.keys(disabled).map((key) => [key, true])),
    empty: true,
    emptyCollections: true,
  },
];

for (const scenario of cases) {
  const dir = mkdtempSync(join(tmpdir(), "maychin-template-"));
  try {
    for (const path of [
      "src",
      "public",
      "scripts",
      "package.json",
      "astro.config.mjs",
      "site.config.ts",
      "tsconfig.json",
    ]) {
      cpSync(join(root, path), join(dir, path), { recursive: true });
    }
    symlinkSync(resolve("node_modules"), join(dir, "node_modules"), "dir");
    // Astro's default content cache is inside node_modules. Keep each fixture
    // independent, and never leave fixture entries in the working site's cache.
    const astroConfig = join(dir, "astro.config.mjs");
    writeFileSync(
      astroConfig,
      readFileSync(astroConfig, "utf8").replace(
        "export default defineConfig({",
        "export default defineConfig({ cacheDir: './.astro-cache',",
      ),
    );
    const config = readFileSync(join(dir, "site.config.ts"), "utf8");
    writeFileSync(
      join(dir, "site.config.ts"),
      Object.entries(scenario.flags).reduce(
        (text, [key, on]) =>
          text.replace(new RegExp(`(  ${key}: )(true|false)(,)`), `$1${on}$3`),
        config,
      ),
    );
    // Synthetic writing makes the matrix independent of the owner's posts.
    // A clone that deletes the sample articles must still test the same cases.
    for (const collection of ["blog", "notes"]) {
      for (const file of readdirSync(join(dir, "src/content", collection))) {
        if (/\.mdx?$/.test(file))
          rmSync(join(dir, "src/content", collection, file));
      }
    }
    if (scenario.flags.blog && !scenario.empty) {
      writeFileSync(join(dir, "src/content/blog/template-cover.png"), cover);
      writeFileSync(
        join(dir, "src/content/blog/template-post.mdx"),
        `---\ntitle: "Template post"\ndescription: "A published article for the template matrix."\ndate: "2098-01-01"\ntags: "testing"\ncover: "./template-cover.png"\ncoverAlt: "Fixture cover"\n---\n\nAn article for the template test.\n\n## First section\n\nArticle text.\n\n<Chart title="Bars" unit="%" max={100} data={[{ label: "A", value: 25 }, { label: "B", value: 50, note: "Peak" }]} />\n\n### Subsection\n\nA discoverable destination.\n\n<Chart type="line" title="Line" data={[{ label: "Q1", value: 3 }, { label: "Q2", value: 7 }, { label: "Q3", value: 5 }]} />\n\n## First section\n\nA repeated heading keeps a distinct permalink.\n`,
      );
    }
    if (scenario.emptyCollections) {
      for (const collection of ["photography", "projects"]) {
        for (const file of readdirSync(join(dir, "src/content", collection))) {
          if (/\.mdx?$/.test(file))
            rmSync(join(dir, "src/content", collection, file));
        }
      }
      writeFileSync(
        join(dir, "src/content/now.yaml"),
        "- id: now\n  sections: []\n",
      );
    }
    if (scenario.notes) {
      for (const [i, title] of [
        [1, "First published note"],
        [2, "Another note"],
      ]) {
        writeFileSync(
          join(dir, `src/content/notes/fixture-${i}.mdx`),
          `---\ntitle: "${title}"\ndate: "2099-01-0${i}T10:00:00+05:30"\n---\n\nA note for the template test.<Sidenote id="1">Its own annotation.</Sidenote>\n`,
        );
      }
      writeFileSync(
        join(dir, "src/content/notes/plain-markdown.md"),
        `---\ntitle: "Plain Markdown note"\ndate: "2099-01-01"\n---\n\n## Plain section\n\nPlain Markdown also has static permalinks.\n`,
      );
    }
    const build = spawnSync("bun", ["run", "build"], {
      cwd: dir,
      encoding: "utf8",
      timeout: 180_000,
      maxBuffer: 10 * 1024 * 1024,
    });
    assert.equal(
      build.status,
      0,
      `${scenario.name}: ${build.error || ""}\n${build.stdout}\n${build.stderr}`,
    );
    const has = (path) => existsSync(join(dir, "dist", path));
    const html = (path) => readFileSync(join(dir, "dist", path), "utf8");
    for (const [flag, paths] of Object.entries({
      blog: ["blog/index.html", "rss.xml"],
      notes: ["notes/index.html", "notes/rss.xml"],
      photography: ["photography/index.html"],
      projects: ["projects/index.html"],
      now: ["now/index.html"],
      resume: ["resume/index.html"],
    })) {
      for (const path of paths)
        assert.equal(
          has(path),
          scenario.flags[flag],
          `${scenario.name}: ${path}`,
        );
    }
    assert.equal(
      has("writing/index.html"),
      scenario.flags.blog && scenario.flags.notes,
    );
    assert.equal(
      has("tags/index.html"),
      scenario.flags.blog || scenario.flags.notes,
    );
    if (scenario.flags.blog && !scenario.empty) {
      const post = html("blog/template-post/index.html");
      // Two charts, each with its data as a table, drawn without a library.
      assert.equal(post.match(/<figure class="chart"/g)?.length, 2);
      assert.equal(post.match(/<th scope="row">/g)?.length, 5);
      assert(
        post.includes("--v:0.5"),
        "A 50% bar on a 100% scale is half height",
      );
      assert(post.includes("chart-note"), "Bar callouts render");
      assert(/<polyline[^>]+points="0\.00,/.test(post), "Line points render");
      for (const fragment of ["first-section", "first-section-1"]) {
        assert(post.includes(`id="${fragment}"`));
        assert(post.includes(`class="heading-anchor" href="#${fragment}"`));
      }
      const image = /<figure class="post-cover">\s*(<img[^>]+>)/.exec(
        post,
      )?.[1];
      assert(image?.includes('srcset="'));
      assert(image.includes('alt="Fixture cover"'));
      assert(image.includes('fetchpriority="high"'));
    }
    const home = html("index.html");
    if (!scenario.flags.photography)
      assert(
        !/href="\/photography\/?"/.test(home),
        "Disabled photo link must become plain intro text",
      );
    assert(!home.includes('aria-label="Selected photos"'));
    assert(has("og/index.jpg"));
    if (scenario.notes) {
      assert(
        html("notes/plain-markdown/index.html").includes(
          'class="heading-anchor" href="#plain-section"',
        ),
      );
      assert(
        home.includes("Another note"),
        "Latest note must be featured, not an older post",
      );
      const notes = html("notes/index.html");
      const ids = [...notes.matchAll(/(?:^|\s)id="([^"]+)"/g)].map(
        (match) => match[1],
      );
      assert.equal(
        new Set(ids).size,
        ids.length,
        "Inline notes must have unique sidenote IDs",
      );
    }
    const list =
      scenario.flags.blog && scenario.flags.notes
        ? html("writing/index.html")
        : home;
    const mixed = scenario.notes && scenario.flags.blog;
    assert.equal(list.includes('aria-label="Kinds of writing"'), !!mixed);
    if (scenario.empty || !scenario.flags.blog)
      assert(!home.includes('href="/rss.xml"'));
    if (!scenario.notes) assert(!home.includes('href="/notes/rss.xml"'));
    console.log(`✓ ${scenario.name}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
