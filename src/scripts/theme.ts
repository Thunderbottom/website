// The theme switch. The saved choice is applied before first paint by the tiny
// inline script in PageLayout.astro; this module keeps everything else in
// step: the toggle, the browser's theme colour, and other tabs and the OS.
const root = document.documentElement;
const system = matchMedia("(prefers-color-scheme: dark)");

type Theme = "light" | "dark";

const saved = (): Theme | null => {
  try {
    const value = localStorage.getItem("theme");
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
};
const current = (): Theme => saved() ?? (system.matches ? "dark" : "light");

function apply(theme: Theme) {
  root.dataset.theme = theme;
  // The page colour comes from the palette in site.config.ts.
  const color = getComputedStyle(root).getPropertyValue("--bg").trim();
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute("content", color);
  }
  // A switch's accessible name says what it IS ("Dark theme"); the state
  // lives on aria-checked.
  document
    .getElementById("theme-toggle")
    ?.setAttribute("aria-checked", String(theme === "dark"));
}

apply(current());
system.addEventListener("change", () => apply(current()));
addEventListener("storage", (e) => {
  if (e.key === "theme") apply(current());
});

document.addEventListener("click", (e) => {
  if (!(e.target as Element).closest("#theme-toggle")) return;
  e.preventDefault();
  const next: Theme = root.dataset.theme === "dark" ? "light" : "dark";
  try {
    localStorage.setItem("theme", next);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  apply(next);
});
