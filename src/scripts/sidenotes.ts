// Sidenotes are a CSS checkbox toggle that works without JavaScript. This adds
// the state a screen reader needs (aria-expanded), keyboard activation for the
// role="button" label, and the one-time fade when a note opens inline.
const reduceMotion = matchMedia("(prefers-reduced-motion: no-preference)");

for (const toggle of document.querySelectorAll<HTMLInputElement>(
  ".sidenote-toggle",
)) {
  const label = toggle.previousElementSibling;
  if (!label?.classList.contains("sidenote-ref")) continue;

  const note = document.getElementById(
    label.getAttribute("aria-controls") ?? "",
  );
  // In the margin (it floats there) a note is always shown.
  const inMargin = () => !!note && getComputedStyle(note).float === "right";
  const sync = () =>
    label.setAttribute("aria-expanded", String(toggle.checked || inMargin()));
  sync();

  let pointerOpen = false;
  label.addEventListener("click", (e) => {
    pointerOpen = (e as MouseEvent).detail > 0;
  });
  toggle.addEventListener("change", () => {
    sync();
    note?.classList.toggle(
      "sidenote-enter",
      toggle.checked && !inMargin() && pointerOpen && reduceMotion.matches,
    );
  });
  const finishEntry = () => note?.classList.remove("sidenote-enter");
  note?.addEventListener("animationend", finishEntry);
  note?.addEventListener("animationcancel", finishEntry);
  addEventListener("resize", sync, { passive: true });

  label.addEventListener("keydown", (e) => {
    if (
      (e as KeyboardEvent).key !== "Enter" &&
      (e as KeyboardEvent).key !== " "
    )
      return;
    e.preventDefault();
    pointerOpen = false;
    toggle.click();
  });
}
