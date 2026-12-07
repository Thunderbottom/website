import type { APIRoute } from "astro";
import { Resvg } from "@resvg/resvg-js";
import sharp from "sharp";
import { loadSiteFonts } from "@lib/fonts";
import { generateOgTemplate } from "@lib/og/template";
import { getRouteConfigForOg } from "@lib/og/utils";
import { getPosts, getNotes } from "@lib/writing";
import { getAllPhotos } from "@lib/photo-utils";

// Every share image is a 1200×630 JPEG: the formats social networks accept
// everywhere (not AVIF or WebP), and small even with photographs in them.
export const GET: APIRoute = async ({ params }) => {
  const card = await getRouteConfigForOg(params.route ?? "index");
  const svg = await generateOgTemplate(card, await loadSiteFonts());
  const png = new Resvg(svg, { fitTo: { mode: "width", value: 1200 } })
    .render()
    .asPng();
  const jpeg = await sharp(png).jpeg({ quality: 80, mozjpeg: true }).toBuffer();

  return new Response(new Uint8Array(jpeg), {
    headers: { "Content-Type": "image/jpeg" },
  });
};

export async function getStaticPaths() {
  const [posts, notes, photos] = await Promise.all([
    getPosts(),
    getNotes(),
    getAllPhotos(),
  ]);
  const routes = [
    "index",
    ...posts.map((post) => `blog/${post.id}`),
    ...notes.map((note) => `notes/${note.id}`),
    ...photos.map((photo) => `photography/${photo.id}`),
  ];
  return routes.map((route) => ({ params: { route } }));
}
