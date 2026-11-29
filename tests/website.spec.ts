import { test, expect, type Page } from "@playwright/test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";
import { FEATURES, SITE } from "../site.config";
import { calendarYear, formatDate } from "../src/lib/date";

const htmlFiles = readdirSync("dist", { recursive: true })
  .map(String)
  .filter((file) => file.endsWith(".html"));
const article = htmlFiles.find(
  (file) =>
    file.startsWith("blog/") &&
    readFileSync(join("dist", file), "utf8").includes(
      'class="sidenote-number sidenote-ref"',
    ),
);
const articlePath = article
  ? "/" + article.replace(/index\.html$/, "")
  : undefined;
const chartArticle = htmlFiles.find(
  (file) =>
    file.startsWith("blog/") &&
    readFileSync(join("dist", file), "utf8").includes('data-kind="bar"'),
);
const tocArticle = htmlFiles.find(
  (file) =>
    file.startsWith("blog/") &&
    readFileSync(join("dist", file), "utf8").includes('class="toc-sub"'),
);

for (const timezone of ["UTC", "America/Los_Angeles", "Asia/Kolkata"]) {
  test(`publication dates and year groups are stable in ${timezone}`, () => {
    const previous = process.env.TZ;
    process.env.TZ = timezone;
    try {
      expect(formatDate("2018-08-01T03:48:49+05:30", "%Y-%m-%d %H:%M")).toBe(
        "2018-08-01 03:48",
      );
      expect(calendarYear("2025-01-01T00:10:00+14:00")).toBe(2025);
      expect(formatDate("2024-12-31", "%B %d, %Y")).toBe("December 31, 2024");
      expect(formatDate(new Date("2025-01-01T00:00:00Z"), "%Y-%m-%d")).toBe(
        "2025-01-01",
      );
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  });
}

test("built pages reference real internal destinations and social images", () => {
  const missing: string[] = [];
  for (const file of htmlFiles) {
    const html = readFileSync(join("dist", file), "utf8");
    const urls = [
      ...html.matchAll(/(?:href|src|content)="(\/[^"#]*|https:\/\/[^" ]+)"/g),
    ].map((m) => m[1].replaceAll("&amp;", "&"));
    for (const raw of urls) {
      const url = new URL(raw, SITE.URL);
      if (url.origin !== new URL(SITE.URL).origin) continue;
      const target = resolve("dist", "." + decodeURIComponent(url.pathname));
      const exists =
        existsSync(target) &&
        (statSync(target).isFile() || existsSync(join(target, "index.html")));
      if (!exists) missing.push(`${file}: ${url.pathname}`);
    }
    const og = /property="og:image" content="([^"]+)"/.exec(html)?.[1];
    expect(og, file).toBeTruthy();
    expect(new URL(og!).search, file).toBe("");
  }
  expect(missing).toEqual([]);
});

test("the header keeps the theme switch beside the brand without overflow", async ({
  page,
}) => {
  for (const width of [320, 350, 360, 390, 640, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const box = (await page.locator("#theme-toggle").boundingBox())!;
    const brand = (await page.locator(".site-brand").boundingBox())!;
    expect(box.width, `${width}px target width`).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(
      Math.abs(box.y + box.height / 2 - (brand.y + brand.height / 2)),
      `${width}px theme alignment`,
    ).toBeLessThan(2);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const nav = page.locator(".site-nav a");
    const last = (await nav.count()) ? await nav.last().boundingBox() : null;
    if (last)
      expect(last.y + last.height).toBeLessThan(
        (await page.locator("h1").boundingBox())!.y,
      );
  }
});

test("mobile header tab order follows its visible rows", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip-link")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator(".site-brand")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("switch", { name: "Dark theme" })).toBeFocused();
  for (const link of await page.locator(".site-nav a").all()) {
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
  }
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  await expect(page.locator(".site-header")).not.toHaveCSS(
    "position",
    "sticky",
  );
});

test("enlarged text does not overflow or disappear behind the sticky header", async ({
  page,
}) => {
  const pages = [
    "/",
    ...(chartArticle ? ["/" + chartArticle.replace(/index\.html$/, "")] : []),
  ];
  // Breakpoints are container queries in rem, so enlarged text gets the
  // narrow layout (and inline sidenotes) instead of overflowing.
  for (const [width, path] of [320, 390, 768, 1440].flatMap((width) =>
    pages.map((path) => [width, path] as const),
  )) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `${width}px enlarged text on ${path}`,
    ).toBe(true);
    const header = await page.locator(".site-header").boundingBox();
    const title = await page.locator("h1").boundingBox();
    expect(title!.y).toBeGreaterThan(header!.y + header!.height);
  }
});

test("empty writing kinds are not promoted and home projects are compact", async ({
  page,
}) => {
  const writingPath = FEATURES.blog
    ? FEATURES.notes
      ? "/writing"
      : "/blog"
    : FEATURES.notes
      ? "/notes"
      : null;
  test.skip(!writingPath);
  await page.goto(writingPath!);
  const emptyTabs = page
    .locator('nav[aria-label="Kinds of writing"] a')
    .filter({ hasText: /\b0\b/ });
  await expect(emptyTabs).toHaveCount(0);
  for (const href of ["/rss.xml", "/notes/rss.xml"]) {
    const feed = await page.request.get(href);
    if (feed.ok() && !(await feed.text()).includes("<item>")) {
      await expect(
        page.locator(`a[href="${href}"],link[rel="alternate"][href="${href}"]`),
      ).toHaveCount(0);
    }
  }
  await page.goto("/");
  // The homepage directory is name, outcome and one destination: no boxed
  // stacks or alternative links (those live on /projects).
  for (const item of await page.locator(".project-index > li").all()) {
    await expect(item.locator(".tag, .project-links")).toHaveCount(0);
    expect(await item.locator("a").count()).toBeLessThanOrEqual(1);
  }
});

test("the mobile homepage surfaces the featured title before the quote", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const featured = page.locator(".featured-title");
  test.skip(!(await featured.count()), "Needs published writing");
  await page.evaluate(() => document.fonts.ready);
  const title = (await featured.boundingBox())!;
  const quote = page.locator(".home-quote");
  if (await quote.count()) {
    expect((await quote.boundingBox())!.y).toBeGreaterThan(title.y);
    await page.setViewportSize({ width: 1440, height: 900 });
    const lede = page.locator(".hero .lede");
    if (!(await lede.count())) return;
    const intro = (await lede.boundingBox())!;
    const pullQuote = (await quote.boundingBox())!;
    expect(pullQuote.x).toBeGreaterThanOrEqual(intro.x + intro.width);
    expect(Math.abs(pullQuote.y - intro.y)).toBeLessThan(12);
  }
});

test("the homepage leads with one statement and links hug punctuation", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveCount(1);
  const byline = page.locator(".hero .byline");
  if (await byline.count()) await expect(byline).toContainText(SITE.NAME);
  else await expect(page.locator("h1")).toHaveText(SITE.NAME);
  // Whitespace inside a link renders as a gap before a comma: "photographer ,".
  const padded = await page.evaluate(() =>
    [...document.querySelectorAll(".lede a, .prose a")]
      .map((a) =>
        [...a.childNodes]
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent)
          .join(""),
      )
      .filter((text) => text.trim() && /^\s|\s$/.test(text)),
  );
  expect(padded).toEqual([]);
});

test("only the first-paint fonts are preloaded", async ({ page }) => {
  await page.goto("/");
  const preloads = await page
    .locator('link[rel="preload"][as="font"]')
    .evaluateAll((links) => links.map((l) => l.getAttribute("href")));
  expect(preloads).toHaveLength(2); // serif and sans, upright only
  for (const href of preloads)
    expect((await page.request.get(href!)).ok(), href!).toBe(true);
  // Look at the actual primary faces, not Astro's optional size-adjusted
  // fallbacks, which can be unused or still settling under load.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        const unquote = (family: string) =>
          family.trim().replace(/^["']|["']$/g, "");
        const loaded = [...document.fonts]
          .filter((face) => face.status === "loaded")
          .map((face) => unquote(face.family));
        return ["--serif", "--sans"].every((token) =>
          loaded.includes(unquote(style.getPropertyValue(token).split(",")[0])),
        );
      }),
    )
    .toBe(true);
});

test("bar charts are proportional, labelled, readable without JavaScript and fit a phone", async ({
  browser,
}) => {
  test.skip(!chartArticle);
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto("/" + chartArticle!.replace(/index\.html$/, ""));
  const chart = page.locator('figure.chart[data-kind="bar"]').first();
  await chart.scrollIntoViewIfNeeded();
  const plot = (await chart.locator(".chart-plot").boundingBox())!;
  const columns = chart.locator(".chart-col");
  expect(await columns.count()).toBeGreaterThan(0);
  // One data-table row per bar for screen readers.
  await expect(chart.locator(".chart-data tbody tr")).toHaveCount(
    await columns.count(),
  );
  for (const column of await columns.all()) {
    const share = Number(
      await column.evaluate((el) => el.style.getPropertyValue("--v")),
    );
    const bar = (await column.locator(".chart-bar").boundingBox())!;
    expect(Math.abs(bar.height - share * plot.height)).toBeLessThan(1.5);
    await expect(column.locator(".chart-value")).toBeVisible();
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await context.close();
});

test("all TOC subsection destinations can be reached before scrolling", async ({
  page,
}) => {
  test.skip(!tocArticle);
  await page.goto("/" + tocArticle!.replace(/index\.html$/, ""));
  const toc = page.locator(".post-toc-inline");
  await toc.locator("summary").click();
  const links = toc.locator(".toc-sub a");
  expect(await links.count()).toBeGreaterThan(0);
  for (const link of await links.all()) await expect(link).toBeVisible();
  const target = await links.last().getAttribute("href");
  await links.last().click();
  await expect(page).toHaveURL(new RegExp(target! + "$"));
});

test("sidenotes expose state on their keyboard trigger", async ({ page }) => {
  test.skip(!articlePath);
  await page.goto(articlePath!);
  const trigger = page.locator(".sidenote-ref").first();
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  const id = await trigger.getAttribute("aria-controls");
  await expect(page.locator(`[id="${id}"]`)).toBeVisible();
  expect(
    await page
      .locator(`[id="${id}"]`)
      .evaluate((e) => getComputedStyle(e).animationName),
  ).toBe("none");
  await page.keyboard.press("Space");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("reduced motion avoids forced smooth scrolling and entrances", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(articlePath || (FEATURES.photography ? "/photography" : "/"));
  test.skip(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight + 400,
    ),
    "Needs a scrollable page",
  );
  await page.evaluate(() => window.scrollTo(0, 700));
  await expect(page.locator("#back-to-top")).toHaveAttribute(
    "data-visible",
    "true",
  );
  await page.evaluate(() => {
    window.scrollTo = (options) => {
      document.body.dataset.scrollBehavior =
        typeof options === "object" ? options.behavior : "numeric";
    };
  });
  await page.locator("#back-to-top").click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-scroll-behavior",
    "instant",
  );
  expect(
    await page.locator("h1").evaluate((e) => getComputedStyle(e).animationName),
  ).toBe("none");
});

test("back-to-top appears even when the page cannot scroll 400 pixels", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const height = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.documentElement.scrollHeight;
  });
  const button = page.getByRole("link", { name: "Back to top" });
  await page.setViewportSize({ width: 1440, height: height - 250 });
  await expect(button).toHaveCSS("opacity", "0");
  await page.evaluate(() => scrollTo({ top: 200, behavior: "instant" }));
  expect(await page.evaluate(() => scrollY)).toBe(200);
  await expect(button).toHaveCSS("opacity", "1");
  await expect(button).toBeInViewport();
  await button.click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(button).toHaveCSS("opacity", "0");
});

test("wide article utility dock aligns with the TOC without covering it or prose", async ({
  page,
}) => {
  test.skip(!tocArticle);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/" + tocArticle!.replace(/index\.html$/, ""));
  const button = page.getByRole("link", { name: "Back to top" });
  await page.evaluate(() => scrollTo({ top: 1700, behavior: "instant" }));
  await expect(button).toHaveAttribute("data-docked", "true");
  await expect(button).toHaveAttribute("data-visible", "true");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const dock = await button.boundingBox();
  const rail = await page.locator(".post-toc-side").boundingBox();
  const toc = await page.locator(".post-toc-sticky").boundingBox();
  const prose = await page.locator(".post-main").boundingBox();
  expect(Math.abs(dock!.x - rail!.x)).toBeLessThan(1);
  expect(dock!.x + dock!.width).toBeLessThan(prose!.x);
  expect(toc!.y + toc!.height).toBeLessThanOrEqual(dock!.y - 12);
  await page.evaluate(() => scrollTo({ top: 4000, behavior: "instant" }));
  expect(Math.abs((await button.boundingBox())!.x - dock!.x)).toBeLessThan(1);
  // Enlarged text can consume the gutter: fall back instead of going offscreen.
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  await expect(button).toHaveAttribute("data-docked", "false");
  const enlarged = await button.boundingBox();
  expect(enlarged!.x).toBeGreaterThanOrEqual(0);
  expect(enlarged!.x + enlarged!.width).toBeLessThanOrEqual(1440);
});

test("utility dock uses the widest content shell and a compact mobile fallback", async ({
  page,
}) => {
  test.skip(!FEATURES.photography);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [390, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/photography");
    const button = page.getByRole("link", { name: "Back to top" });
    await expect(button).toHaveAttribute(
      "data-docked",
      width === 1920 ? "true" : "false",
    );
    await button.focus();
    const box = await button.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    if (width === 390) {
      expect(box!.width).toBeLessThan(90);
      await page.evaluate(() =>
        scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: "instant",
        }),
      );
      const footer = await page.locator(".site-footer").boundingBox();
      expect(footer!.y + footer!.height).toBeLessThanOrEqual(
        (await button.boundingBox())!.y,
      );
    }
    if (width === 1920) {
      const gallery = await page.locator("main > .wrap").boundingBox();
      expect(box!.x + box!.width).toBeLessThan(gallery!.x);
    } else expect(box!.x).toBeGreaterThan(width / 2);
  }
});

test("back-to-top stays arrow-only with a quiet, readable progress outline", async ({
  page,
}) => {
  test.skip(!tocArticle);
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/" + tocArticle!.replace(/index\.html$/, ""));
    await page.evaluate(() => scrollTo({ top: 1700, behavior: "instant" }));
    const button = page.getByRole("link", { name: "Back to top" });
    await expect(button).toHaveAttribute("data-visible", "true");
    await expect(button.locator(".to-top-tooltip")).not.toBeVisible();
    await expect(button.locator(".to-top-arrow")).toHaveText("↑");
    const box = await button.boundingBox();
    expect(box!.width).toBe(44);
    expect(box!.height).toBe(44);
    const metrics = await button.evaluate((e) => {
      const style = getComputedStyle(e);
      const ring = getComputedStyle(e.querySelector("rect")!);
      const ctx = document.createElement("canvas").getContext("2d")!;
      const luminance = (color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        return Array.from(ctx.getImageData(0, 0, 1, 1).data)
          .slice(0, 3)
          .reduce((sum, value, i) => {
            const c = value / 255;
            return (
              sum +
              (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) *
                [0.2126, 0.7152, 0.0722][i]
            );
          }, 0);
      };
      const contrast = (color: string) => {
        const a = luminance(color),
          b = luminance(style.backgroundColor);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      };
      return {
        transform: style.transform,
        opacity: style.opacity,
        border: style.borderColor,
        textContrast: contrast(style.color),
        progressContrast: contrast(ring.stroke),
        stroke: ring.strokeWidth,
      };
    });
    expect(metrics.transform).toBe("none");
    expect(metrics.opacity).toBe("1");
    expect(metrics.border).toBe("rgba(0, 0, 0, 0)");
    expect(metrics.stroke).toBe("1px");
    expect(metrics.textContrast).toBeGreaterThanOrEqual(4.5);
    expect(metrics.progressContrast).toBeGreaterThanOrEqual(3);
    const ring = button.locator("rect");
    const before = Number(await ring.evaluate((e) => e.style.strokeDashoffset));
    await page.evaluate(() => scrollTo({ top: 4000, behavior: "instant" }));
    await expect
      .poll(async () =>
        Number(await ring.evaluate((e) => e.style.strokeDashoffset)),
      )
      .toBeLessThan(before);
    await page.evaluate(() =>
      scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      }),
    );
    await expect
      .poll(() => ring.evaluate((e) => e.style.strokeDashoffset))
      .toBe("0");
  }
});

test("back-to-top tooltip is hoverable, keyboard accessible, dismissible and on-screen", async ({
  page,
}) => {
  test.skip(!tocArticle);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/" + tocArticle!.replace(/index\.html$/, ""));
    await page.evaluate(() => scrollTo({ top: 1700, behavior: "instant" }));
    const button = page.getByRole("link", { name: "Back to top" });
    const label = button.locator(".to-top-tooltip");
    await button.hover();
    await expect(label).toBeVisible();
    const box = await label.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    await label.hover();
    await expect(label).toBeVisible();
    await button.hover();
    await page.keyboard.press("Escape");
    await expect(label).not.toBeVisible();
    await button.hover();
    await expect(label).not.toBeVisible();
    await page.mouse.move(0, 0);
    await button.hover();
    await expect(label).toBeVisible();
    await page.mouse.move(0, 0);
    await page.locator(".site-brand").focus();
    await page.keyboard.press("Tab");
    await button.focus();
    await expect(label).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(label).not.toBeVisible();
    await expect(button).toBeFocused();
    await page.locator(".site-brand").focus();
    await button.focus();
    await expect(label).toBeVisible();
  }
});

test.describe("touch utility", () => {
  test.use({ isMobile: true, hasTouch: true });
  test("arrow tap returns to top without a sticky tooltip", async ({
    page,
  }) => {
    test.skip(!tocArticle);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/" + tocArticle!.replace(/index\.html$/, ""));
    await page.evaluate(() => scrollTo({ top: 1700, behavior: "instant" }));
    const button = page.getByRole("link", { name: "Back to top" });
    await expect(button.locator(".to-top-tooltip")).not.toBeVisible();
    await button.tap();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(button.locator(".to-top-tooltip")).not.toBeVisible();
  });
});

test("pointer sidenotes fade once, while keyboard and reduced motion stay immediate", async ({
  page,
}) => {
  test.skip(!articlePath);
  await page.goto(articlePath!);
  await page.evaluate(() =>
    document.addEventListener("animationstart", (e) => {
      document.body.dataset.motionEvents =
        (document.body.dataset.motionEvents || "") + "," + e.animationName;
    }),
  );
  const trigger = page.locator(".sidenote-ref").first();
  const id = await trigger.getAttribute("aria-controls");
  const note = page.locator(`[id="${id}"]`);
  await trigger.click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-motion-events",
    /sidenote-enter/,
  );
  await expect(note).not.toHaveClass(/sidenote-enter/);
  await trigger.click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await trigger.click();
  await expect(note).toBeVisible();
  expect(await note.evaluate((e) => getComputedStyle(e).animationName)).toBe(
    "none",
  );
});

test("control press feedback is pointer-only and respects reduced motion", async ({
  page,
}) => {
  await page.goto("/");
  const button = page.locator("#theme-toggle");
  await button.hover();
  await page.mouse.down();
  await expect
    .poll(() => button.evaluate((e) => getComputedStyle(e).scale))
    .toBe("0.98");
  await page.mouse.up();
  await button.focus();
  await page.keyboard.down("Space");
  expect(await button.evaluate((e) => getComputedStyle(e).scale)).toBe("none");
  await page.keyboard.up("Space");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button.hover();
  await page.mouse.down();
  expect(await button.evaluate((e) => getComputedStyle(e).scale)).toBe("none");
  await page.mouse.up();
});

async function finishPhotoResponse(
  page: Page,
  path: string,
  release: () => void,
) {
  const response = page.waitForResponse(
    (res) => new URL(res.url()).pathname === path,
  );
  release();
  await (await response).finished();
  await page.evaluate(() => new Promise(requestAnimationFrame));
}

test.describe("photography", () => {
  test.skip(!FEATURES.photography);
  test.beforeEach(async ({ page }) => {
    // Keep speculative HTML warming out of deterministic network tests.
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "connection", {
        value: { saveData: true },
      }),
    );
    await page.goto("/photography");
    test.skip(
      (await page.locator("a.photo-card").count()) < 2,
      "Needs two published photos",
    );
  });

  test("the gallery gives landscapes a full row and keeps photos uncropped", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const landscape = page
      .locator(".photo-grid > [data-landscape] img")
      .first();
    const portrait = page
      .locator(".photo-grid > :not([data-landscape]) img")
      .first();
    test.skip(
      !(await landscape.count()) || !(await portrait.count()),
      "Needs both photo orientations",
    );
    const grid = (img: typeof landscape) =>
      img.locator("xpath=ancestor::div[contains(@class, 'photo-grid')]");
    expect((await landscape.boundingBox())!.width).toBeCloseTo(
      (await grid(landscape).boundingBox())!.width,
    );
    expect((await portrait.boundingBox())!.width).toBeCloseTo(
      ((await grid(portrait).boundingBox())!.width - 16) / 2,
    );
    for (const photo of [landscape, portrait]) {
      const measured = await photo.evaluate(
        (img) =>
          img.getBoundingClientRect().width /
          img.getBoundingClientRect().height,
      );
      const intrinsic =
        Number(await photo.getAttribute("width")) /
        Number(await photo.getAttribute("height"));
      expect(measured).toBeCloseTo(intrinsic);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    expect((await portrait.boundingBox())!.width).toBeCloseTo(
      (await grid(portrait).boundingBox())!.width,
    );
  });

  test("gallery years stay in the margin until their photo group ends", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const groups = page
      .locator("main .band")
      .filter({ has: page.locator(".photo-grid") });
    test.skip((await groups.count()) < 2, "Needs photos from two years");
    const group = groups.first();
    const label = group.locator(".band-label");
    const grid = group.locator(".photo-grid");
    const year = (await label.boundingBox())!;
    const photos = (await grid.boundingBox())!;
    expect(year.x + year.width).toBeLessThan(photos.x);
    expect(Math.abs(year.y - photos.y)).toBeLessThan(8);

    await page.evaluate(
      (y) => scrollTo({ top: y, behavior: "instant" }),
      year.y + 30,
    );
    const header = page.locator(".site-header");
    const headerBottom = (await header.boundingBox())!.height;
    expect((await label.boundingBox())!.y).toBeCloseTo(headerBottom + 24);

    await group.evaluate((e) =>
      scrollBy({
        top: e.getBoundingClientRect().bottom - 50,
        behavior: "instant",
      }),
    );
    expect((await label.boundingBox())!.y).toBeLessThan(headerBottom);

    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      if (width === 1440)
        await page.addStyleTag({ content: "html { font-size: 200%; }" });
      await expect(label).toHaveCSS("position", "static");
      expect((await label.boundingBox())!.y).toBeLessThan(
        (await grid.boundingBox())!.y,
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  });

  test("standalone photos lead with a large image, then the story and EXIF", async ({
    page,
  }) => {
    const landscape = page.locator(".photo-grid > [data-landscape] a").first();
    test.skip(!(await landscape.count()), "Needs a landscape photo");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto((await landscape.getAttribute("href"))!);
    const image = page.locator(".photo-stage img");
    const story = page.locator(".photo-text");
    const exif = page.locator(".photo-exif");
    expect((await image.boundingBox())!.width).toBeGreaterThan(52 * 16);
    await expect(story.locator(".photo-date")).toBeVisible();
    await expect(
      exif.getByRole("heading", { name: "EXIF Data" }),
    ).toBeVisible();

    for (const [width, scale] of [
      [1440, 100],
      [390, 100],
      [1440, 200],
      [320, 200],
    ]) {
      await page.setViewportSize({ width, height: 900 });
      if (scale === 200)
        await page.addStyleTag({ content: "html { font-size: 200%; }" });
      const photoBox = (await image.boundingBox())!;
      const storyBox = (await story.boundingBox())!;
      const exifBox = (await exif.boundingBox())!;
      expect(storyBox.y).toBeGreaterThan(photoBox.y + photoBox.height);
      expect(exifBox.y).toBeGreaterThan(storyBox.y + storyBox.height);
      expect(exifBox.x).toBe(storyBox.x);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  });

  test("only pointer opening animates; stepping, keyboard opening and Escape remain immediate", async ({
    page,
  }) => {
    await page.evaluate(() =>
      document.addEventListener("animationstart", (e) => {
        document.body.dataset.motionEvents =
          (document.body.dataset.motionEvents || "") + "," + e.animationName;
      }),
    );
    const card = page.locator("a.photo-card").first();
    await card.click();
    await expect(page.locator("body")).toHaveAttribute(
      "data-motion-events",
      /viewer-enter/,
    );
    await expect(page.locator(".viewer-enter")).toHaveCount(0);
    await page.evaluate(() => {
      document.body.dataset.motionEvents = "";
    });
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".lightbox-body")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await expect(page.locator(".viewer-enter")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/photography\/?$/);
    await card.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".lightbox-body")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await expect(page.locator(".viewer-enter")).toHaveCount(0);
    expect(
      await page.locator("body").getAttribute("data-motion-events"),
    ).not.toContain("viewer-enter");
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/photography\/?$/);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await card.click();
    await expect(page.locator(".lightbox-body")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    expect(
      await page
        .locator("#lightbox .photo-page")
        .evaluate((e) => getComputedStyle(e).animationName),
    ).toBe("none");
  });

  test("Escape does not wait for an unfinished viewer animation", async ({
    page,
  }) => {
    await page.addStyleTag({
      content: ".viewer-enter { animation-play-state: paused !important; }",
    });
    await page.locator("a.photo-card").first().click();
    await expect(page.locator(".viewer-enter")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/photography\/?$/);
    await expect(page.locator("#lightbox")).not.toBeVisible();
  });

  test("slow opening keeps feedback readable at 200% text and cancels cleanly", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    const card = page.locator("a.photo-card").first();
    const href = await card.getAttribute("href");
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    await page.route(`**${href}`, async (route) => {
      await gate;
      await route.continue();
    });
    const before = await page.evaluate(() => history.length);
    await card.click();
    await expect(page.locator("#lightbox")).toBeVisible();
    const status = page.getByRole("status");
    await expect(status).toContainText("Loading photo");
    const statusBox = (await status.boundingBox())!;
    const closeBox = (await page
      .getByRole("button", { name: /Close/ })
      .boundingBox())!;
    expect(statusBox.y).toBeGreaterThanOrEqual(closeBox.y + closeBox.height);
    expect(statusBox.width).toBeGreaterThan(160);
    expect(statusBox.x + statusBox.width).toBeLessThanOrEqual(320);
    await expect(page.locator(".lightbox-body")).toHaveAttribute(
      "aria-busy",
      "true",
    );
    await card.dispatchEvent("click");
    expect(await page.evaluate(() => history.length)).toBe(before + 1);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/photography\/?$/);
    await expect(page.locator("#lightbox")).not.toBeVisible();
    await finishPhotoResponse(page, href!, release);
    await expect(page.locator("#lightbox")).not.toBeVisible();
    await expect(card).toBeFocused();
  });

  test("a slow step to the last photo moves focus and disables old links", async ({
    page,
  }) => {
    const older = page.getByRole("link", { name: "Older photos" });
    while (await older.count()) await older.click();
    const cards = page.locator("a.photo-card");
    test.skip((await cards.count()) < 2, "Needs two cards on the final page");
    const lastPath = (await cards.last().getAttribute("href"))!;
    const body = page.locator(".lightbox-body");
    await cards.nth(-2).click();
    await expect(body).toHaveAttribute("aria-busy", "false");

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(`**${lastPath}`, async (route) => {
      await gate;
      await route.continue();
    });
    try {
      await page.getByRole("button", { name: "Older photo" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("button", { name: /Close/ })).toBeFocused();
      await expect(body).toHaveJSProperty("inert", true);
    } finally {
      release();
    }
    await expect(body).toHaveAttribute("aria-busy", "false");
    await expect(body).toHaveJSProperty("inert", false);
  });

  test("Escape dismisses the standalone photo tooltip before returning to the gallery", async ({
    page,
  }) => {
    const href = (await page
      .locator("a.photo-card")
      .first()
      .getAttribute("href"))!;
    await page.goto(href);
    await page.evaluate(() =>
      scrollTo(0, document.documentElement.scrollHeight),
    );
    const button = page.getByRole("link", { name: "Back to top" });
    await expect(button).toHaveAttribute("data-visible", "true");
    await button.focus();
    const tooltip = button.locator(".to-top-tooltip");
    await expect(tooltip).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tooltip).not.toBeVisible();
    await expect(page).toHaveURL(new RegExp(href + "$"));
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/photography\/?$/);
  });

  test("normal navigation, Back/Forward, focus, and responsive candidates work", async ({
    page,
  }) => {
    const card = page.locator("a.photo-card").first();
    const firstPath = await card.getAttribute("href");
    const secondPath = await page
      .locator("a.photo-card")
      .nth(1)
      .getAttribute("href");
    if (Number(await card.locator("img").getAttribute("width")) >= 320) {
      await expect(card.locator("img")).toHaveAttribute("srcset", /320w/);
    }
    await card.click();
    const body = page.getByRole("region", { name: "Photograph and caption" });
    await expect(body).toHaveAttribute("aria-busy", "false");
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(new RegExp(secondPath! + "$"));
    await expect(page.getByRole("status")).toHaveText(/^2 of \d+$/);
    await expect(
      page.locator("#lightbox .photo-text .photo-date"),
    ).toBeVisible();
    await expect(page.locator("#lightbox .photo-date")).toHaveCount(1);
    await expect(
      page.getByRole("dialog").getByRole("heading", { level: 1 }),
    ).toBeVisible();
    await expect(page.locator("#lightbox img")).toHaveAttribute(
      "sizes",
      /min\(100vw, calc/,
    );
    expect(await body.evaluate((region) => region.scrollTop)).toBe(0);
    const region = page.locator("#lightbox .lightbox-body");
    const image = region.locator(".photo-stage img");
    const caption = region.locator(".photo-text");
    const panel = region.locator(".photo-info");
    const exif = region.locator(".photo-exif");
    const newer = page.getByRole("button", { name: "Newer photo" });
    const older = page.getByRole("button", { name: "Older photo" });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      const photo = (await image.boundingBox())!;
      const story = (await caption.boundingBox())!;
      const reader = (await region.boundingBox())!;
      const prev = (await newer.boundingBox())!;
      const next = (await older.boundingBox())!;
      const footer = (await panel.boundingBox())!;
      const metadata = (await exif.boundingBox())!;
      expect(story.y).toBeGreaterThan(photo.y + photo.height);
      expect(footer.y + footer.height).toBeCloseTo(reader.y + reader.height);
      expect(
        await region.evaluate((el) => el.scrollHeight - el.clientHeight),
      ).toBeLessThanOrEqual(1);
      expect(prev.width).toBeGreaterThanOrEqual(44);
      expect(next.width).toBeGreaterThanOrEqual(44);
      expect(prev.y).toBe(next.y);
      if (width === 390) {
        expect(prev.y).toBeGreaterThan(reader.y + reader.height);
        expect(next.x).toBeGreaterThan(prev.x + prev.width);
        expect(metadata.y).toBeGreaterThan(story.y + story.height);
      } else {
        expect(metadata.x).toBeGreaterThan(story.x + story.width);
        expect(metadata.y).toBe(story.y);
        expect(reader.x + reader.width).toBeGreaterThan(next.x + next.width);
        expect(prev.x + prev.width).toBeLessThan(photo.x);
        expect(next.x).toBeGreaterThan(photo.x + photo.width);
        expect(prev.y).toBeGreaterThan(photo.y);
        expect(prev.y).toBeLessThan(photo.y + photo.height);
      }
    }
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/photography\/?$/);
    await expect(card).toBeFocused();
    await page.goForward();
    await expect(page.locator("#lightbox")).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(page).toHaveURL(new RegExp(firstPath! + "$"));
  });

  test("short viewports with enlarged text can still reach the photo metadata", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 360 });
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    await page.locator("a.photo-card").first().click();
    const reader = page.getByRole("region", { name: "Photograph and caption" });
    await expect(reader).toHaveAttribute("aria-busy", "false");
    const arrow = page.getByRole("button", { name: "Older photo" });
    const readerBox = (await reader.boundingBox())!;
    const arrowBox = (await arrow.boundingBox())!;
    expect(readerBox.x + readerBox.width).toBeGreaterThan(
      arrowBox.x + arrowBox.width,
    );
    expect(
      await reader.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return el.scrollTop;
      }),
    ).toBeGreaterThan(0);
    await expect(
      reader.getByRole("heading", { name: "EXIF Data" }),
    ).toBeInViewport();
    await arrow.click();
    await expect(page.getByRole("status")).toHaveText(/^2 of \d+$/);
    expect(await reader.evaluate((el) => el.scrollTop)).toBe(0);
  });

  test("rapid stepping never lets an older request overwrite the latest photo", async ({
    page,
  }) => {
    test.skip((await page.locator("a.photo-card").count()) < 3);
    const paths = await page
      .locator("a.photo-card")
      .evaluateAll((links) =>
        links.slice(0, 3).map((a) => a.getAttribute("href")!),
      );
    await page.locator("a.photo-card").first().click();
    await expect(page.locator(".lightbox-body")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    await page.route(`**${paths[1]}`, async (route) => {
      await gate;
      await route.continue();
    });
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(new RegExp(paths[1] + "$"));
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(new RegExp(paths[2] + "$"));
    await expect(page.getByRole("status")).toContainText("3 of");
    const title = await page.title();
    await finishPhotoResponse(page, paths[1], release);
    expect(await page.title()).toBe(title);
    await expect(page).toHaveURL(new RegExp(paths[2] + "$"));
  });

  test("camera-filtered navigation stays within the selected gallery", async ({
    page,
  }) => {
    const filter = page
      .getByRole("navigation", { name: "Filter by camera" })
      .getByRole("link")
      .first();
    test.skip((await filter.count()) === 0, "Needs multiple cameras");
    await filter.click();
    const filters = page.getByRole("navigation", { name: "Filter by camera" });
    await expect(filters.locator('[aria-current="true"]')).toHaveCount(1);
    await expect(
      filters.getByRole("link", { name: "All photos" }),
    ).toHaveAttribute("href", "/photography/");
    const older = page.getByRole("link", { name: "Older photos" });
    while (await older.count()) await older.click();
    const galleryPath = new URL(page.url()).pathname;
    const cards = page.locator("a.photo-card");
    const paths = await cards.evaluateAll((links) =>
      links.map((a) => a.getAttribute("href")!),
    );
    await cards.last().click();
    await expect(page.locator(".lightbox-body")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await expect(page.locator('[data-lightbox-step="next"]')).not.toBeVisible();
    if (paths.length > 1) {
      await page.getByRole("button", { name: "Newer photo" }).click();
      await expect(page).toHaveURL(new RegExp(paths.at(-2)! + "$"));
    }
    await page.keyboard.press("Escape");
    expect(new URL(page.url()).pathname).toBe(galleryPath);
    await expect(cards.last()).toBeFocused();
  });

  test("the archive caps thumbnails without splitting the viewer sequence", async ({
    page,
    browser,
    baseURL,
  }) => {
    const next = page.getByRole("link", { name: "Older photos" });
    test.skip(!(await next.count()), "Needs enough photos for an archive page");
    const archive = (await next.getAttribute("href"))!;
    const firstOnNextPage = await page.request.get(archive).then(async (r) => {
      expect(r.ok()).toBe(true);
      return /class="photo-card" href="([^"]+)"/.exec(await r.text())?.[1];
    });
    expect(firstOnNextPage).toBeTruthy();
    const last = page.locator(".photo-card").last();
    await last.click();
    await page.getByRole("button", { name: "Older photo" }).click();
    await expect(page).toHaveURL((url) => url.pathname === firstOnNextPage);
    await page.keyboard.press("Escape");
    await expect(last).toBeFocused();

    const context = await browser.newContext({
      baseURL,
      javaScriptEnabled: false,
    });
    try {
      const fallback = await context.newPage();
      await fallback.goto("/photography/");
      expect(await fallback.locator(".photo-card").count()).toBeLessThanOrEqual(
        12,
      );
      await fallback.getByRole("link", { name: "Older photos" }).click();
      await expect(fallback.locator(".photo-card").first()).toHaveAttribute(
        "href",
        firstOnNextPage!,
      );
      await fallback.getByRole("link", { name: "Newer photos" }).click();
      await expect(fallback).toHaveURL(
        (url) => url.pathname === "/photography/",
      );
    } finally {
      await context.close();
    }
  });

  test("a failed page fetch falls back to the real standalone page", async ({
    page,
  }) => {
    const href = await page
      .locator("a.photo-card")
      .first()
      .getAttribute("href");
    let calls = 0;
    await page.route(`**${href}`, async (route) => {
      if (calls++ === 0)
        await route.fulfill({ status: 503, body: "Unavailable" });
      else await route.continue();
    });
    await page.locator("a.photo-card").first().click();
    await expect(page.locator(".photo-page")).toBeVisible();
    await expect(page.locator("#lightbox")).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(href! + "$"));
  });
});

test.describe("touch photo viewer", () => {
  test.use({ isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  test("swiping, bottom arrows, and close work on a high-DPR touch viewport", async ({
    page,
  }) => {
    test.skip(!FEATURES.photography);
    await page.goto("/photography");
    test.skip((await page.locator("a.photo-card").count()) < 2);
    const first = page.locator("a.photo-card").first();
    const firstPath = await first.getAttribute("href");
    const next = await page.locator("a.photo-card").nth(1).getAttribute("href");
    await first.tap();
    await expect(page.locator(".lightbox-body")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await page.locator("#lightbox .photo-stage").evaluate((stage) => {
      const touch = (x: number) =>
        new Touch({ identifier: 1, target: stage, clientX: x, clientY: 250 });
      stage.dispatchEvent(
        new TouchEvent("touchstart", { bubbles: true, touches: [touch(300)] }),
      );
      stage.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          changedTouches: [touch(50)],
        }),
      );
    });
    await expect(page).toHaveURL(new RegExp(next! + "$"));
    await expect(page.locator(".lightbox-body")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await page.getByRole("button", { name: "Newer photo" }).tap();
    await expect(page).toHaveURL(new RegExp(firstPath! + "$"));
    await page.locator("[data-lightbox-close]").tap();
    await expect(page).toHaveURL(/\/photography\/?$/);
    await expect(page.locator("#lightbox")).not.toBeVisible();
  });
});

test("theme stays hidden and navigation utilities work without JavaScript", async ({
  browser,
  baseURL,
}) => {
  test.skip(!tocArticle);
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    colorScheme: "dark",
    reducedMotion: "reduce",
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    const url = "/" + tocArticle!.replace(/index\.html$/, "");
    await page.goto(url);
    await expect(page.getByRole("switch", { name: "Dark theme" })).toHaveCount(
      0,
    );
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    const link = page.locator(".prose .heading-anchor").first();
    const href = await link.getAttribute("href");
    expect(href).toBeTruthy();
    await page.goto(url + href);
    const target = await page.evaluate(
      () =>
        document
          .getElementById(decodeURIComponent(location.hash.slice(1)))!
          .getBoundingClientRect().top,
    );
    expect(target).toBeGreaterThanOrEqual(0);
    expect(target).toBeLessThan(100);
    await page.getByRole("link", { name: "Back to top" }).press("Enter");
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(page.locator("body")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip-link")).toBeFocused();
  } finally {
    await context.close();
  }
});

test("photo links and inline sidenotes still work without JavaScript", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
    baseURL,
  });
  const page = await context.newPage();
  if (FEATURES.photography) {
    await page.goto("/photography");
    const card = page.locator("a.photo-card").first();
    if (await card.count()) {
      await card.click();
      await expect(page.locator(".photo-page")).toBeVisible();
      await expect(page.locator(".photo-date")).toBeVisible();
      await expect(page.locator("#lightbox")).toHaveCount(0);
    }
  }
  if (articlePath) {
    await page.goto(articlePath);
    const trigger = page.locator(".sidenote-ref").first();
    await trigger.click();
    await expect(page.locator(".sidenote").first()).toBeVisible();
  }
  await context.close();
});

test("the byline's local time appears only with JavaScript and a valid zone", async ({
  browser,
  baseURL,
}) => {
  const html = readFileSync("dist/index.html", "utf8");
  test.skip(!html.includes("data-timezone"), "template has no time zone set");

  const scripted = await browser.newPage();
  await scripted.goto(baseURL + "/");
  const line = scripted.locator(".byline-time");
  await expect(line).toBeVisible();
  await expect(line.locator("time")).toHaveText(/^\d{2}:\d{2}$/);
  await scripted.close();

  const plain = await browser.newContext({ javaScriptEnabled: false });
  const page = await plain.newPage();
  await page.goto(baseURL + "/");
  await expect(page.locator(".byline-time")).toBeHidden();
  await plain.close();
});
