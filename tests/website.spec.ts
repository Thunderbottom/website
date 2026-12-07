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

test.describe("photography", () => {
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
    const details = region.getByRole("button", { name: "Details" });
    const detailPanel = region.getByRole("region", { name: "Photo details" });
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
      await expect(details).toHaveAttribute("aria-expanded", "false");
      await expect(exif).not.toBeVisible();
      await expect(region.locator(".photo-note")).not.toBeVisible();
      expect(story.y).toBeGreaterThanOrEqual(photo.y + photo.height);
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
        expect(photo.width).toBeGreaterThanOrEqual(width - 1);
      } else {
        expect(reader.x + reader.width).toBeGreaterThan(next.x + next.width);
        expect(prev.x + prev.width).toBeLessThan(photo.x);
        expect(next.x).toBeGreaterThan(photo.x + photo.width);
        expect(prev.y).toBeGreaterThan(photo.y);
        expect(prev.y).toBeLessThan(photo.y + photo.height);
      }
      await details.focus();
      await page.keyboard.press("Enter");
      await expect(details).toHaveAttribute("aria-expanded", "true");
      await expect(
        detailPanel.getByRole("heading", { name: "EXIF Data" }),
      ).toBeVisible();
      const note = (await detailPanel.locator(".photo-note").boundingBox())!;
      const metadata = (await exif.boundingBox())!;
      if (width === 390)
        expect(metadata.y).toBeGreaterThan(note.y + note.height);
      else {
        expect(metadata.x).toBeGreaterThan(note.x + note.width);
        expect(metadata.y).toBe(note.y);
      }
      await page.keyboard.press("Tab");
      await expect(detailPanel).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(details).toBeFocused();
      await expect(details).toHaveAttribute("aria-expanded", "false");
      await expect(page).toHaveURL(new RegExp(secondPath! + "$"));
    }
    // Repeated disclosures must not exhaust the native dialog's close watcher.
    await page.keyboard.press("Enter");
    await expect(details).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(details).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/photography\/?$/);
    await expect(card).toBeFocused();
    await page.goForward();
    await expect(page.locator("#lightbox")).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(page).toHaveURL(new RegExp(firstPath! + "$"));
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
