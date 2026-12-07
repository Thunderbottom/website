// Inlined in the head. The palette follows the OS through CSS alone; this only
// remembers a manual choice and keeps the switch's state accurate.
(() => {
  const root = document.documentElement;
  const system = matchMedia("(prefers-color-scheme: dark)");
  const isDark = () =>
    (root.dataset.theme ?? (system.matches ? "dark" : "light")) === "dark";
  const sync = () =>
    document
      .getElementById("theme-toggle")
      ?.setAttribute("aria-checked", String(isDark()));

  try {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") root.dataset.theme = saved;
  } catch {}

  document.addEventListener("DOMContentLoaded", sync);
  system.addEventListener("change", sync);
  document.addEventListener("click", (event) => {
    if (!event.target.closest?.("#theme-toggle")) return;
    const next = isDark() ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // If storage is unavailable, the choice lasts for this page only.
    }
    sync();
  });
})();
