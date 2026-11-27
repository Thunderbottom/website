import satori from "satori";
import { SITE } from "@lib/config";
import { THEME } from "@site";
import type { FontData } from "@lib/fonts";
import { loadOgPhoto, type OgPhoto } from "@lib/og/photo";
import { photoCaption, type ProcessedPhoto } from "@lib/photo-utils";

/** What a share image says. Which layout it gets follows from what is set. */
export interface OgCard {
  title: string;
  subtitle?: string;
  /** What this is, top right: "Blog post", "Photo". */
  kind?: string;
  /** Mono facts in the margin: a date, a reading time, a byline. */
  meta?: string[];
  /** A short index of the section's latest entries: date or label, then name. */
  items?: { label: string; title: string }[];
  /** A strip of photographs under the title (the home page, the gallery). */
  photos?: ProcessedPhoto[];
  /** One photograph beside its title and camera settings (a photo page). */
  photo?: ProcessedPhoto;
}

// The share image is the site's light theme, drawn by the same rules as the
// site: Playfair names things (the title, the site, each entry), Schibsted
// Grotesk is read (descriptions), Commit Mono is metadata (never uppercase),
// the accent only annotates, photographs are never cropped, and the margin
// holds the labels while the text column holds what you read.
const { ink, ink2, ink3, rule, accent, bg } = THEME.light;

const W = 1200;
const H = 630;
const PAD = 72;
const MARGIN_COL = 176;

type Style = Record<string, unknown>;
type Node = { type: string; props: Record<string, unknown> };

const box = (style: Style, children?: unknown): Node => ({
  type: "div",
  props: {
    style: { display: "flex", boxSizing: "border-box", ...style },
    children,
  },
});
const image = (photo: OgPhoto, style: Style = {}): Node => ({
  type: "img",
  props: {
    src: photo.src,
    width: photo.width,
    height: photo.height,
    style: { width: photo.width, height: photo.height, ...style },
  },
});
const clamp = (lines: number): Style => ({
  display: "-webkit-box",
  WebkitBoxOrient: "vertical",
  WebkitLineClamp: lines,
  overflow: "hidden",
});

/** Titles step down as they lengthen, so none needs more than three lines. */
function titleSize(title: string, max: number): number {
  const step =
    title.length > 70
      ? 0.6
      : title.length > 45
        ? 0.72
        : title.length > 24
          ? 0.86
          : 1;
  return Math.round(max * step);
}

export async function generateOgTemplate(
  card: OgCard,
  fonts: FontData[],
): Promise<string> {
  const has = (name: string) => fonts.some((f) => f.name === name);
  const sans = has("Schibsted Grotesk") ? "Schibsted Grotesk" : "sans-serif";
  const serif = has("Playfair") ? "Playfair" : sans;
  const mono = has("Commit Mono") ? "Commit Mono" : sans;

  const brand = (size = 32) =>
    box(
      {
        fontFamily: serif,
        fontWeight: 600,
        fontSize: size,
        letterSpacing: -0.3,
        color: ink,
      },
      SITE.DOMAIN,
    );
  const kind = card.kind
    ? box(
        {
          fontFamily: mono,
          fontSize: 20,
          color: accent,
          border: `2px solid ${accent}`,
          padding: "3px 12px",
        },
        card.kind,
      )
    : box({}, "");
  const title = (size: number, lines: number, style: Style = {}) =>
    box(
      {
        ...clamp(lines),
        fontFamily: serif,
        fontWeight: 600,
        fontSize: size,
        letterSpacing: -0.02 * size,
        lineHeight: 1.06,
        color: ink,
        ...style,
      },
      card.title,
    );
  const subtitle = (lines: number, style: Style = {}) =>
    card.subtitle
      ? box(
          {
            ...clamp(lines),
            fontFamily: sans,
            fontSize: 30,
            letterSpacing: -0.3,
            lineHeight: 1.38,
            color: ink2,
            ...style,
          },
          card.subtitle,
        )
      : box({}, "");
  const metaLine = (style: Style = {}) =>
    box(
      { fontFamily: mono, fontSize: 21, color: ink3, gap: 20, ...style },
      (card.meta ?? []).flatMap((part, i) => [
        ...(i > 0 ? [box({ color: rule }, "·")] : []),
        box({}, part),
      ]),
    );

  let tree: Node;

  if (card.photo) {
    // A photograph beside its caption, as on the photo page.
    const photo = card.photo;
    const area = { width: 620, height: H - 2 * 64 };
    const shot = await loadOgPhoto(photo.source, area);
    const exif = (label: string) =>
      photo.exifRows.find((row) => row.label === label)?.value;
    const settings = [
      exif("focal length")?.replace(/ \(.*/, ""),
      exif("aperture"),
      exif("shutter"),
      exif("iso") && `ISO ${exif("iso")}`,
    ]
      .filter(Boolean)
      .join("  ·  ");
    const camera = [photo.camera?.name, photo.lens?.name].filter(Boolean);
    const width = W - PAD * 2 - shot.width - 56;

    tree = box(
      {
        width: W,
        height: H,
        backgroundColor: bg,
        padding: `64px ${PAD}px`,
        gap: 56,
      },
      [
        image(shot, { alignSelf: "center" }),
        box(
          {
            flexDirection: "column",
            justifyContent: "space-between",
            width,
            height: "100%",
          },
          [
            box({ justifyContent: "space-between", alignItems: "center" }, [
              box(
                { fontFamily: mono, fontSize: 21, color: ink3 },
                photo.formattedDate,
              ),
              kind,
            ]),
            box({ flexDirection: "column", gap: 28 }, [
              title(titleSize(card.title, 62), 4),
              box(
                {
                  flexDirection: "column",
                  gap: 6,
                  fontFamily: mono,
                  fontSize: 20,
                  lineHeight: 1.4,
                  color: ink2,
                },
                [...camera, settings]
                  .filter(Boolean)
                  .map((line) => box({}, line)),
              ),
            ]),
            box(
              {
                borderTop: `1px solid ${rule}`,
                paddingTop: 20,
                justifyContent: "space-between",
                alignItems: "baseline",
              },
              [
                brand(30),
                box({ fontFamily: mono, fontSize: 20, color: ink3 }, SITE.NAME),
              ],
            ),
          ],
        ),
      ],
    );
  } else if (card.photos && card.photos.length > 0) {
    // The cover: the statement, then photographs at one height, uncropped,
    // each with its camera, like the home page.
    const GAP_MIN = 20;
    const CAPTION = 34;
    const top = 52 + 34 + 28 + 74 + 28;
    const ratios = card.photos.map((p) => {
      const { width, height } = p.images.thumbnailImage.attributes;
      return Number(width) / Number(height);
    });
    const total = ratios.reduce((a, b) => a + b, 0);
    const height = Math.floor(
      Math.min(
        H - top - 44 - CAPTION,
        (W - PAD * 2 - GAP_MIN * (ratios.length - 1)) / total,
      ),
    );
    const shots = await Promise.all(
      card.photos.map((p, i) =>
        loadOgPhoto(p.source, {
          width: Math.round(height * ratios[i]),
          height,
        }),
      ),
    );
    const used = shots.reduce((sum, s) => sum + s.width, 0);
    // Spread across the width, but never so far apart they stop reading as
    // a set: past 48px the row is centred instead.
    const gap =
      shots.length > 1
        ? Math.min(48, Math.floor((W - PAD * 2 - used) / (shots.length - 1)))
        : 0;

    tree = box(
      {
        width: W,
        height: H,
        backgroundColor: bg,
        flexDirection: "column",
        padding: `52px ${PAD}px 44px`,
      },
      [
        box(
          { justifyContent: "space-between", alignItems: "center", height: 34 },
          [metaLine({ gap: 14 }), brand(30)],
        ),
        title(titleSize(card.title, 70), 1, { marginTop: 28, height: 74 }),
        box(
          { marginTop: 28, justifyContent: "center", gap },
          shots.map((shot, i) =>
            box({ flexDirection: "column", width: shot.width }, [
              image(shot),
              box(
                {
                  marginTop: 12,
                  fontFamily: mono,
                  fontSize: 16,
                  color: ink3,
                  ...clamp(1),
                },
                shots[i].width >= 300
                  ? photoCaption(card.photos![i])
                  : (card.photos![i].camera?.name ?? ""),
              ),
            ]),
          ),
        ),
      ],
    );
  } else {
    // Text first: the margin on the left holds the facts, the text column
    // the title and, on an index page, the latest entries.
    const items = card.items ?? [];
    const listed = items.length > 0;
    tree = box(
      {
        width: W,
        height: H,
        backgroundColor: bg,
        flexDirection: "column",
        padding: `52px ${PAD}px 48px`,
      },
      [
        box(
          { justifyContent: "space-between", alignItems: "center", height: 40 },
          [brand(32), kind],
        ),
        box({ flex: 1, paddingTop: 36, flexDirection: "column" }, [
          box({ flex: listed ? undefined : 1 }, [
            box(
              {
                width: MARGIN_COL,
                flexShrink: 0,
                flexDirection: "column",
                gap: 8,
                paddingTop: listed ? 0 : 14,
              },
              (card.meta ?? []).map((part) =>
                box({ fontFamily: mono, fontSize: 21, color: ink3 }, part),
              ),
            ),
            box({ flexDirection: "column", flex: 1 }, [
              title(titleSize(card.title, listed ? 80 : 76), listed ? 1 : 3),
              subtitle(listed ? 1 : 3, {
                marginTop: listed ? 10 : 28,
                fontSize: listed ? 28 : 32,
              }),
            ]),
          ]),
          ...(listed
            ? [
                box(
                  {
                    flexDirection: "column",
                    marginTop: "auto",
                    borderTop: `1px solid ${rule}`,
                  },
                  items.slice(0, 3).map((item) =>
                    box(
                      {
                        alignItems: "baseline",
                        height: 68,
                        borderBottom: `1px solid ${rule}`,
                      },
                      [
                        box(
                          {
                            width: MARGIN_COL,
                            flexShrink: 0,
                            fontFamily: mono,
                            fontSize: 20,
                            color: ink3,
                            ...clamp(1),
                          },
                          item.label,
                        ),
                        box(
                          {
                            flex: 1,
                            fontFamily: serif,
                            fontWeight: 600,
                            fontSize: 32,
                            letterSpacing: -0.4,
                            color: ink,
                            ...clamp(1),
                          },
                          item.title,
                        ),
                      ],
                    ),
                  ),
                ),
              ]
            : []),
        ]),
        ...(listed
          ? []
          : [
              box(
                {
                  borderTop: `1px solid ${rule}`,
                  paddingTop: 22,
                  justifyContent: "space-between",
                  alignItems: "baseline",
                },
                [
                  box(
                    {
                      fontFamily: serif,
                      fontWeight: 600,
                      fontSize: 28,
                      color: ink,
                    },
                    SITE.NAME,
                  ),
                  box(
                    { fontFamily: mono, fontSize: 20, color: ink3 },
                    SITE.DESCRIPTION,
                  ),
                ],
              ),
            ]),
      ],
    );
  }

  return satori(tree as never, {
    width: W,
    height: H,
    fonts: fonts.map((f) => ({
      name: f.name,
      data: f.data,
      weight: f.weight as 400 | 500 | 600,
      style: f.style,
    })),
  });
}
