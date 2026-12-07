import { THEME, type Palette } from "@site";

const VARS: Record<keyof Palette, string> = {
  bg: "--bg",
  bgSunk: "--bg-sunk",
  ink: "--ink",
  ink2: "--ink-2",
  ink3: "--ink-3",
  rule: "--rule",
  ruleStrong: "--rule-strong",
  control: "--control",
  accent: "--accent",
  accentInk: "--accent-ink",
};

/**
 * The palette as CSS custom properties. `light-dark()` follows the OS; the
 * switch only pins `color-scheme` through data-theme on <html>.
 */
export function themeCss(): string {
  const { light, dark } = THEME;
  const colors = (Object.keys(VARS) as (keyof Palette)[])
    .map((key) => `${VARS[key]}:light-dark(${light[key]},${dark[key]});`)
    .join("");
  return [
    `:root{color-scheme:light dark;${colors}}`,
    `:root[data-theme="light"]{color-scheme:light}`,
    `:root[data-theme="dark"]{color-scheme:dark}`,
  ].join("\n");
}
