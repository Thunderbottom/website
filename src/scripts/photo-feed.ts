interface FeedPosition {
  page: number;
  top: number;
}

export function enhancePhotoFeed() {
  const feed = document.querySelector<HTMLElement>("[data-photo-feed]");
  const pagination = document.querySelector<HTMLElement>(
    "[data-photo-pagination]",
  );
  const next =
    pagination?.querySelector<HTMLAnchorElement>("[data-photo-next]");
  const status = document.querySelector<HTMLElement>("[data-photo-status]");
  if (!feed || !pagination || !next || !status) return;

  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection;
  if (connection?.saveData) return;

  pagination.dataset.auto = "";
  const firstPage = Number(feed.dataset.page);
  let page = firstPage;
  let more: URL | null = new URL(next.href);
  let busy = false;

  // A bfcache return already has its original DOM. If the browser instead
  // reloads the document on Back, rebuild the previously visited batches.
  const navigation = performance.getEntriesByType("navigation")[0] as
    PerformanceNavigationTiming | undefined;
  const saved =
    navigation?.type === "back_forward"
      ? (history.state?.photoFeed as FeedPosition | undefined)
      : undefined;
  window.addEventListener("pagehide", () => {
    if (page > firstPage) {
      history.replaceState(
        { ...history.state, photoFeed: { page, top: window.scrollY } },
        "",
      );
    }
  });

  async function appendBatch(url: URL) {
    if (!feed || !next || url.origin !== location.origin)
      throw new Error("Invalid archive URL");
    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!response.ok || new URL(response.url).origin !== location.origin)
      throw new Error("Archive unavailable");

    // Inert parsing doesn't start image requests or run the fetched scripts.
    const template = document.createElement("template");
    template.innerHTML = await response.text();
    const batch =
      template.content.querySelector<HTMLElement>("[data-photo-feed]");
    const href = template.content
      .querySelector("[data-photo-next]")
      ?.getAttribute("href");
    const following = href ? new URL(href, response.url) : null;
    if (
      !batch?.childElementCount ||
      Number(batch.dataset.page) !== page + 1 ||
      (following &&
        (following.origin !== location.origin || following.href === url.href))
    )
      throw new Error("Unexpected archive page");

    for (const image of batch.querySelectorAll<HTMLImageElement>(
      "img[loading='eager']",
    )) {
      image.loading = "lazy";
      image.sizes = `auto, ${image.sizes}`;
      image.removeAttribute("fetchpriority");
    }
    const added = batch.childElementCount;
    feed.append(...batch.children);
    feed.dataset.page = String(++page);
    more = following;
    if (following) next.href = following.href;
    else if (document.activeElement === next)
      next.addEventListener(
        "blur",
        () => {
          next.hidden = true;
        },
        { once: true },
      );
    else next.hidden = true;
    return added;
  }

  async function load(restore?: FeedPosition) {
    if (!more || !pagination || !status) return;
    busy = true;
    status.classList.remove("sr-only");
    status.textContent = restore
      ? "Restoring photo gallery…"
      : "Loading photos…";
    try {
      let added = 0;
      do {
        added += await appendBatch(more);
      } while (more && restore && page < restore.page);
      if (restore) {
        await document.fonts.ready;
        window.scrollTo({ top: restore.top, behavior: "instant" });
      }
      status.classList.add("sr-only");
      status.textContent = more
        ? `${added} more ${added === 1 ? "photo" : "photos"} loaded.`
        : "End of the archive.";
      if (!more) window.removeEventListener("scroll", atBottom);
    } catch {
      delete pagination.dataset.auto;
      status.textContent =
        "Couldn’t load photos automatically. Use the Older photos link to continue.";
      window.removeEventListener("scroll", atBottom);
    } finally {
      busy = false;
    }
  }

  function atBottom() {
    const root = document.scrollingElement;
    if (
      !root?.scrollTop ||
      busy ||
      !more ||
      root.scrollHeight - root.clientHeight - root.scrollTop > 1 ||
      feed?.querySelector(".photo-lightbox:target")
    )
      return;
    if (document.activeElement?.closest(".photo-pagination, .site-footer"))
      return;
    void load();
  }

  window.addEventListener("scroll", atBottom, { passive: true });
  if (saved && saved.page > firstPage && Number.isFinite(saved.top))
    void load(saved);
}
