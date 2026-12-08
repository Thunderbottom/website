import { test, expect } from "@playwright/test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";
import { SITE, THEME } from "../site.config";
import { calendarYear, formatDate } from "../src/lib/date";

// A short list of checks for the things that break quietly. Run them with
// `bun run test`.

const htmlFiles = readdirSync("dist", { recursive: true })
  .map(String)
  .filter((file) => file.endsWith(".html"));
const find = (marker: string) =>
  htmlFiles.find(
    (file) =>
      file.startsWith("blog/") &&
      readFileSync(join("dist", file), "utf8").includes(marker),
  );
const articlePath = find('class="sidenote-ref"');
const tocArticle = find('class="toc-sub"');
const codePost = find('class="expressive-code"');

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

const rgb = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
};

test("the theme switch pins a theme, remembers it, and follows the OS until then", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/");
  const toggle = page.getByRole("switch", { name: "Dark theme" });
  const body = page.locator("body");
  await expect(toggle).not.toBeChecked();
  await expect(body).toHaveCSS("background-color", rgb(THEME.light.bg));
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await expect(toggle).toBeChecked();
  await expect(toggle.locator(".moon")).toHaveCSS("transform", "none");
  await expect(body).toHaveCSS("background-color", rgb(THEME.dark.bg));

  await toggle.press("Space");
  await expect(toggle).not.toBeChecked();
  await expect(body).toHaveCSS("background-color", rgb(THEME.light.bg));
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await expect(toggle.locator(".sun")).toHaveCSS("transform", "none");
  await expect(body).toHaveCSS("background-color", rgb(THEME.light.bg));
  const destination = page.locator(".site-nav a").first();
  if (await destination.count()) {
    await destination.click();
    await expect(
      page.getByRole("switch", { name: "Dark theme" }),
    ).not.toBeChecked();
    await expect(body).toHaveCSS("background-color", rgb(THEME.light.bg));
  }
});

test("the theme is right on first paint, before deferred scripts load", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.addInitScript(() => {
    if (!localStorage.getItem("theme")) localStorage.setItem("theme", "dark");
  });
  await page.route(/\/_astro\/[^/]+\.js(?:\?|$)/, (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("switch", { name: "Dark theme" })).toBeChecked();
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    rgb(THEME.dark.bg),
  );
});

test("code blocks follow the operating system theme", async ({
  browser,
  baseURL,
}) => {
  test.skip(!codePost);
  const backgrounds: string[] = [];
  for (const scheme of ["light", "dark"] as const) {
    const context = await browser.newContext({ baseURL, colorScheme: scheme });
    const page = await context.newPage();
    await page.goto("/" + codePost!.replace(/index\.html$/, ""));
    backgrounds.push(
      await page
        .locator(".expressive-code pre")
        .first()
        .evaluate((pre) => getComputedStyle(pre).backgroundColor),
    );
    await context.close();
  }
  expect(backgrounds[0]).not.toBe(backgrounds[1]);
});

test("all TOC subsection destinations can be reached before scrolling", async ({
  page,
}) => {
  test.skip(!tocArticle);
  await page.goto("/" + tocArticle!.replace(/index\.html$/, ""));
  const toc = page.locator(".post-toc-inline");
  await toc.getByText("On this page", { exact: true }).click();
  const links = toc.locator(".toc-sub a");
  expect(await links.count()).toBeGreaterThan(0);
  await expect(links.first()).not.toBeVisible();
  await expect(toc.locator(".toc-list a").first()).toBeVisible();
  await toc.getByText("Subsections", { exact: true }).click();
  for (const link of await links.all()) await expect(link).toBeVisible();
  const target = await links.last().getAttribute("href");
  await links.last().click();
  await expect(page).toHaveURL(new RegExp(target! + "$"));
  await expect(page.locator(`${target} > .heading-anchor`)).toHaveCSS(
    "opacity",
    "1",
  );
});

test("sidenote references and backlinks work with the keyboard", async ({
  page,
}) => {
  test.skip(!articlePath);
  await page.goto(articlePath!);
  const reference = page
    .getByRole("link", { name: "Note 1", exact: true })
    .first();
  const hash = (await reference.getAttribute("href"))!;
  const note = page.locator(hash);
  await expect(note).toBeVisible();
  await expect(reference.locator("xpath=ancestor::p")).not.toContainText(
    await note.locator(".sidenote-body p").first().innerText(),
  );
  await reference.press("Enter");
  await expect(page).toHaveURL(articlePath! + hash);
  await expect(note).toBeFocused();
  const backlink = note.getByRole("link", {
    name: "Back to reference 1",
    exact: true,
  });
  await backlink.press("Enter");
  await expect(reference).toBeFocused();
});

test("section pages share a heading, body and control layout", async ({
  page,
}) => {
  const routes = [
    "/writing/",
    "/blog/",
    "/notes/",
    "/photography/",
    "/projects/",
    "/now/",
    "/resume",
  ];
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const measurements = [];
    for (const route of routes) {
      await page.goto(route);
      const head = page.locator(".section-head");
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      measurements.push(
        await head.evaluate((header) => {
          const body = header.nextElementSibling!;
          const h1 = header.querySelector("h1")!;
          const intro = header.querySelector(".section-intro")!;
          const rect = h1.getBoundingClientRect();
          const control = header.querySelector(
            ".section-controls :is(a, summary)",
          );
          return {
            x: rect.x,
            top: rect.top,
            titleSize: getComputedStyle(h1).fontSize,
            introSize: getComputedStyle(intro).fontSize,
            bodyGap:
              body.getBoundingClientRect().top -
              header.getBoundingClientRect().bottom,
            controlHeight: control?.getBoundingClientRect().height,
            controlLeft: control?.getBoundingClientRect().left,
          };
        }),
      );
    }
    const { controlHeight, controlLeft, ...standard } = measurements[0];
    for (const {
      controlHeight: height,
      controlLeft: left,
      ...layout
    } of measurements) {
      expect(layout).toEqual(standard);
      if (height !== undefined) {
        expect(height).toBeGreaterThanOrEqual(44);
        expect(height).toBeCloseTo(controlHeight!, 0);
        expect(left).toBeCloseTo(controlLeft!, 0);
      }
    }
  }
  await page.goto("/tags/");
  const back = page.locator(".section-head > .back");
  await expect(back).toHaveAttribute("href", "/writing");
  expect((await back.boundingBox())!.y).toBeLessThan(
    (await page.getByRole("heading", { level: 1 }).boundingBox())!.y,
  );
});

test("entry lists use whitespace inside a group and keep navigation chronological", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const route of ["/blog/", "/projects/", "/resume"]) {
    await page.goto(route);
    const group = page.locator(".band .entry-list").first();
    if (!(await group.count())) continue;
    await expect(group.locator(":scope > li").first()).toHaveCSS(
      "border-bottom-width",
      "0px",
    );
    const spacing = await group.evaluate((list) => {
      const [first, second] = [...list.children];
      return second
        ? second.getBoundingClientRect().top -
            first.getBoundingClientRect().bottom
        : null;
    });
    if (spacing !== null) expect(spacing).toBeGreaterThanOrEqual(16);
    await expect(page.locator(".band .band-body").first()).toHaveCSS(
      "border-top-width",
      "1px",
    );
  }
  for (const [route, selector, name] of [
    ["/blog/", "a.log-row", "More posts"],
    ["/photography/", ".photo-spread-title a", "More photos"],
  ]) {
    await page.goto(route);
    const links = page.locator(selector);
    if ((await links.count()) < 3) continue;
    const newerHref = await links.nth(0).getAttribute("href");
    const olderHref = await links.nth(2).getAttribute("href");
    await links.nth(1).click();
    const nav = page.getByRole("navigation", { name });
    const older = nav.locator('a[rel="prev"]');
    const newer = nav.locator('a[rel="next"]');
    await expect(older).toHaveAttribute("href", olderHref!);
    await expect(newer).toHaveAttribute("href", newerHref!);
    await expect(older.locator('svg[aria-hidden="true"]')).toBeVisible();
    await expect(newer.locator('svg[aria-hidden="true"]')).toBeVisible();
    expect((await older.boundingBox())!.x).toBeLessThan(
      (await newer.boundingBox())!.x,
    );
  }
});

test.describe("photography", () => {
  test("the photo detail showcases the image with its caption below", async ({
    page,
  }) => {
    await page.goto("/photography/");
    const entries = page.locator(".photo-feed .photo-spread");
    const entry = entries.first();
    test.skip(!(await entry.count()), "Needs a published photo");
    const filters = page.getByText("Filter by camera", { exact: true });
    if (await filters.count()) {
      const heading = (await page
        .locator(".section-head .section-intro")
        .boundingBox())!;
      expect((await filters.boundingBox())!.y).toBeGreaterThan(
        heading.y + heading.height,
      );
    }
    const link = entry.locator(".photo-spread-title a");
    const image = entry.locator(".photo-spread-image img");
    const metadata = entry.locator(".photo-spread-caption");
    const second = entries.nth(1);
    for (const row of [entry, second]) {
      if (!(await row.count())) continue;
      const photo = (await row
        .locator(".photo-spread-image img")
        .boundingBox())!;
      expect(
        (await row.locator(".photo-spread-caption").boundingBox())!.y,
      ).toBeGreaterThan(photo.y + photo.height);
    }
    expect(
      await page.evaluate(() => {
        const root = document.documentElement;
        return root.scrollWidth - root.clientWidth;
      }),
    ).toBeLessThanOrEqual(0);
    if (Number(await image.getAttribute("width")) >= 320)
      await expect(image).toHaveAttribute("srcset", /320w/);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    const desktopImage = (await image.boundingBox())!;
    const firstMeta = (await metadata.boundingBox())!;
    expect(firstMeta.x).toBeGreaterThan(desktopImage.x + desktopImage.width);
    expect(firstMeta.y).toBeCloseTo(desktopImage.y, 0);
    expect(firstMeta.x - (desktopImage.x + desktopImage.width)).toBeLessThan(
      50,
    );
    expect(await metadata.evaluate((el) => getComputedStyle(el).position)).toBe(
      "sticky",
    );
    if (desktopImage.height - firstMeta.height > 100) {
      await page.evaluate(
        (y) => window.scrollTo({ top: y, behavior: "instant" }),
        desktopImage.y + 48,
      );
      expect((await metadata.boundingBox())!.y).toBeCloseTo(32, 0);
      await page.evaluate(
        (y) => window.scrollTo({ top: y, behavior: "instant" }),
        desktopImage.y + desktopImage.height - firstMeta.height / 2,
      );
      const released = (await metadata.boundingBox())!;
      const scrolledImage = (await image.boundingBox())!;
      expect(released.y + released.height).toBeCloseTo(
        scrolledImage.y + scrolledImage.height,
        0,
      );
    }
    const href = await link.getAttribute("href");
    const settings = await metadata
      .locator(".photo-equipment")
      .allTextContents();
    await link.click();
    await expect(page).toHaveURL(new RegExp(href! + "$"));
    await expect(page.locator(".photo-page h1")).toBeVisible();
    expect(
      await page.locator(".photo-page .photo-equipment").allTextContents(),
    ).toEqual(settings);
    const detail = page.locator(".photo-page");
    const mainImage = detail.locator(".photo-spread-image img");
    const caption = detail.locator(".photo-spread-caption");
    expect((await mainImage.boundingBox())!.width).toBeGreaterThan(
      desktopImage.width * 1.25,
    );
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const imageBox = (await mainImage.boundingBox())!;
      expect((await caption.boundingBox())!.y).toBeGreaterThan(
        imageBox.y + imageBox.height,
      );
      expect(imageBox.x).toBeGreaterThanOrEqual(0);
      expect(imageBox.x + imageBox.width).toBeLessThanOrEqual(width);
    }
    const settingsCount = await detail.locator(".photo-settings dt").count();
    await expect(
      detail.locator('.photo-settings dd svg[aria-hidden="true"]'),
    ).toHaveCount(settingsCount);
  });

  test("lightbox arrows follow archive order using fragment links", async ({
    page,
  }) => {
    await page.goto("/photography/");
    const feed = page.locator("[data-photo-feed]");
    const boxes = feed.locator(".photo-lightbox");
    test.skip((await boxes.count()) < 2, "Needs two published photos");
    const trigger = feed.locator("a.photo-spread-image").first();
    await trigger.focus();
    await page.keyboard.press("Enter");
    const current = page.locator(".photo-lightbox:target");
    const close = current.getByRole("link", { name: "Close photo" });
    const previous = current.getByRole("link", { name: "Previous photo" });
    const next = current.getByRole("link", { name: "Next photo" });
    const first = await boxes.nth(0).getAttribute("id");
    const second = await boxes.nth(1).getAttribute("id");
    await expect(current).toHaveAttribute("id", first!);
    await expect(previous).toBeHidden();
    const viewport = page.viewportSize()!;
    const closeBox = (await close.boundingBox())!;
    expect(closeBox.y).toBeLessThan(32);
    expect(closeBox.x + closeBox.width).toBeGreaterThan(viewport.width - 40);
    await next.click();
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute("id", second!);
    await previous.click();
    await expect(current).toHaveAttribute("id", first!);
    await close.click();
    await expect(current).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(page).toHaveURL(/\/photography\/#photo-/);
  });

  test("the lightbox can continue across static pages", async ({ page }) => {
    await page.goto("/photography/");
    const pager = page.locator("[data-photo-next]");
    test.skip(!(await pager.count()), "Needs a paginated archive");
    const feed = page.locator("[data-photo-feed]");
    const entries = feed.locator(".photo-spread");
    const count = await entries.count();
    const edge = entries.nth(count - 1);
    const href = (await pager.getAttribute("href"))!;
    await edge
      .locator("a.photo-spread-image")
      .evaluate((link: HTMLAnchorElement) => link.click());
    await expect(feed).toHaveAttribute("data-page", "1");
    const next = edge.getByRole("link", { name: "Next photo" });
    const destination = (await next.getAttribute("href"))!;
    expect(destination).toContain(`${href}#expand-`);
    await next.click();
    await expect(feed).toHaveAttribute("data-page", "2");
    const current = page.getByRole("dialog");
    await expect(current).toBeVisible();
    await expect(page).toHaveURL(new URL(destination, page.url()).href);
    await current.getByRole("link", { name: "Previous photo" }).click();
    await expect(edge.getByRole("dialog")).toBeVisible();
  });

  test("only the document bottom appends one static batch at a time", async ({
    page,
  }) => {
    await page.goto("/photography/");
    const next = page.locator("[data-photo-next]");
    test.skip(!(await next.count()), "Needs a paginated archive");
    const feed = page.locator("[data-photo-feed]");
    const links = feed.locator(".photo-spread-image");
    const initial = await links.count();
    const pager = page.getByRole("navigation", { name: "Photo archive pages" });
    await expect(pager).toHaveCSS("position", "absolute");
    await expect(links.last().locator("img")).toHaveAttribute(
      "loading",
      "lazy",
    );
    if (initial >= 8) {
      await page.waitForLoadState("load");
      expect(
        await links
          .last()
          .locator("img")
          .evaluate((img: HTMLImageElement) => img.currentSrc),
      ).toBe("");
    }
    const calls: string[] = [];
    await page.route("**/photography/archive/**", async (route) => {
      calls.push(new URL(route.request().url()).pathname);
      await route.continue();
    });
    const nearBottom = await page.evaluate(() => {
      const scroller = document.scrollingElement!;
      const bottom = scroller.scrollHeight - scroller.clientHeight;
      window.scrollTo({ top: bottom - 75, behavior: "instant" });
      return bottom;
    });
    await page.evaluate(() => new Promise(requestAnimationFrame));
    expect(calls).toEqual([]);
    await page.evaluate(() =>
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      }),
    );
    await expect(feed).toHaveAttribute("data-page", "2");
    expect(calls).toEqual(["/photography/archive/2/"]);
    expect(await links.count()).toBeGreaterThan(initial);
    expect(
      Math.abs((await page.evaluate(() => scrollY)) - nearBottom),
    ).toBeLessThan(3);
    await expect(links.nth(initial).locator("img")).toHaveAttribute(
      "loading",
      "lazy",
    );
    await expect(page).toHaveURL(/\/photography\/$/);
    await expect(pager).toHaveCSS("position", "absolute");

    while (await next.isVisible()) {
      const current = Number(await feed.getAttribute("data-page"));
      await page.evaluate(() =>
        window.scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: "instant",
        }),
      );
      await expect(feed).toHaveAttribute("data-page", String(current + 1));
    }
    await expect(page.getByRole("status")).toHaveText("End of the archive.");
    const paths = await feed
      .locator(".photo-spread-title a")
      .evaluateAll((anchors) => anchors.map((a) => a.getAttribute("href")));
    expect(new Set(paths).size).toBe(paths.length);
    const ids = await feed
      .locator(".photo-lightbox")
      .evaluateAll((boxes) => boxes.map((box) => box.id));
    expect(new Set(ids).size).toBe(paths.length);
    expect(new Set(calls).size).toBe(calls.length);
    const appended = feed.locator(".photo-spread").nth(initial);
    await appended.locator("a.photo-spread-image").click();
    const dialog = appended.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("link", { name: "Previous photo" }),
    ).toHaveAttribute("href", /^#expand-/);
    await dialog.getByRole("link", { name: "Previous photo" }).click();
    const previous = feed
      .locator(".photo-spread")
      .nth(initial - 1)
      .getByRole("dialog");
    await expect(previous).toBeVisible();
    await previous.getByRole("link", { name: "Close photo" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("Back restores an appended batch and the original scroll position", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/photography/");
    test.skip(
      !(await page.locator("[data-photo-next]").count()),
      "Needs a paginated archive",
    );
    const feed = page.locator("[data-photo-feed]");
    const links = feed.locator(".photo-spread-title a");
    const initial = await links.count();
    await page.evaluate(() => {
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      });
    });
    await expect(feed).toHaveAttribute("data-page", "2");
    const photo = links.nth(initial);
    await page.evaluate(() => document.fonts.ready);
    await photo.evaluate((link: HTMLAnchorElement) => {
      window.scrollBy({
        top: link.getBoundingClientRect().top - 100,
        behavior: "instant",
      });
      link.focus({ preventScroll: true });
    });
    const before = await page.evaluate(() => scrollY);
    await page.keyboard.press("Enter");
    await expect(page.locator(".photo-page h1")).toBeVisible();
    await page.goBack();
    await expect(feed).toHaveAttribute("data-page", "2");
    await expect
      .poll(async () => Math.abs((await page.evaluate(() => scrollY)) - before))
      .toBeLessThan(3);
    await expect(photo).toBeInViewport();
  });

  test("automatic loading stays in the camera filter and falls back to a real page on failure", async ({
    page,
  }) => {
    await page.goto("/photography/");
    const cameras = await page
      .locator(".photo-filters a[href*='/photography/camera/']")
      .evaluateAll((anchors) => anchors.map((a) => a.getAttribute("href")!));
    const next = page.locator("[data-photo-next]");
    for (const camera of cameras) {
      await page.goto(camera);
      if (await next.count()) break;
    }
    test.skip(
      !(await next.count()),
      "Needs a camera filter with multiple pages",
    );
    const href = (await next.getAttribute("href"))!;
    expect(href).toMatch(/\/photography\/camera\//);
    const pager = page.getByRole("navigation", { name: "Photo archive pages" });
    await expect(pager).toHaveCSS("position", "absolute");
    await next.focus();
    await expect(pager).toHaveCSS("position", "static");
    await page.evaluate(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      (document.activeElement as HTMLElement)?.blur();
    });
    let requests = 0;
    await page.route(`**${href}`, async (route) => {
      if (requests++ === 0) await route.fulfill({ status: 503 });
      else await route.continue();
    });
    await page.evaluate(() =>
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      }),
    );
    await expect(page.getByRole("status")).toContainText(
      "Couldn’t load photos automatically",
    );
    await expect(
      page.getByRole("navigation", { name: "Photo archive pages" }),
    ).toHaveCSS("position", "static");
    await expect(page.locator("[data-photo-feed]")).toHaveAttribute(
      "data-page",
      "1",
    );
    await next.focus();
    await next.press("Enter");
    await expect(page).toHaveURL(new RegExp(href + "$"));
    await expect(page.locator("[data-photo-feed]")).toHaveAttribute(
      "data-page",
      "2",
    );
  });

  test("static pagination, lightbox, and photo pages work without JavaScript", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      javaScriptEnabled: false,
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await context.newPage();
      await page.goto("/photography/");
      const next = page.locator("[data-photo-next]");
      if (await next.count()) {
        await next.click();
        await expect(page.locator("[data-photo-feed]")).toHaveAttribute(
          "data-page",
          "2",
        );
        await expect(
          page.getByRole("link", { name: "Newer photos" }),
        ).toBeVisible();
      }
      const entry = page.locator(".photo-feed .photo-spread").first();
      test.skip(!(await entry.count()), "Needs a published photo");
      const trigger = entry.getByRole("link", { name: /^Enlarge photo:/ });
      const dialog = entry.locator(".photo-lightbox");
      const close = dialog.getByRole("link", { name: "Close photo" });
      const expanded = dialog.locator(".photo-lightbox-image");
      await expect(dialog).toBeHidden();
      await expect(expanded).toHaveCSS("background-image", "none");
      const image = page.waitForResponse(
        (response) => response.url().endsWith(".avif") && response.ok(),
      );
      await trigger.focus();
      await page.keyboard.press("Enter");
      await image;
      await expect(dialog).toBeVisible();
      await expect(expanded).toBeInViewport({ ratio: 1 });
      await expect(page.locator(".site-brand")).toBeHidden();
      await page.keyboard.press("Tab");
      await expect(close).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
      await entry.locator(".photo-spread-title a").click();
      await expect(page.locator(".photo-page h1")).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
