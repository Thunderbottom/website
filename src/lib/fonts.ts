import { readFile } from "node:fs/promises";
import path from "node:path";

export interface FontData {
  name: string;
  data: ArrayBuffer;
  weight: number;
  style: "normal" | "italic";
}

// The share-image generator (satori) needs static TTF/WOFF files, not the
// variable WOFF2 the site serves: static cuts of the same three families
// (Playfair at its display optical size), each subset to Latin.
const FONTS = [
  { file: "playfair/og-playfair-600.ttf", name: "Playfair", weight: 600 },
  {
    file: "schibsted-grotesk/og-schibsted-400.ttf",
    name: "Schibsted Grotesk",
    weight: 400,
  },
  { file: "commit-mono/commit-mono-og.ttf", name: "Commit Mono", weight: 400 },
] as const;

/** Fonts for share images. Missing files fall back to satori's default. */
export async function loadSiteFonts(): Promise<FontData[]> {
  const dir = path.join(process.cwd(), "src/assets/fonts");
  const loaded = await Promise.all(
    FONTS.map(async ({ file, name, weight }) => {
      try {
        const buf = await readFile(path.join(dir, file));
        const data = buf.buffer.slice(
          buf.byteOffset,
          buf.byteOffset + buf.byteLength,
        ) as ArrayBuffer;
        return { name, data, weight, style: "normal" as const };
      } catch (e) {
        console.warn(`Share-image font ${file} failed to load:`, e);
        return undefined;
      }
    }),
  );
  return loaded.filter((font) => font !== undefined);
}
