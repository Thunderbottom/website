import type { APIRoute } from "astro";
import { Resvg } from "@resvg/resvg-js";
import sharp from "sharp";
import { loadSiteFonts } from "@lib/fonts";
import { generateOgTemplate } from "@lib/og/template";
import { getRouteConfigForOg } from "@lib/og/utils";
import { getPosts, getNotes } from "@lib/writing";
import { getAllPhotos } from "@lib/photo-utils";
import { parseTags, tagToSlug } from "@lib/utils";
import { FEATURES } from "@site";

// Every share image is a 1200×630 JPEG: the formats social networks accept
// everywhere (not AVIF or WebP), and small even with photographs in them.
export const GET: APIRoute = async ({ params }) => {
  const card = await getRouteConfigForOg(params.route ?? "index");
  const svg = await generateOgTemplate(card, await loadSiteFonts());
  const png = new Resvg(svg, { fitTo: { mode: "width", value: 1200 } })
    .render()
    .asPng();
  const jpeg = await sharp(png).jpeg({ quality: 88, mozjpeg: true }).toBuffer();

  return new Response(new Uint8Array(jpeg), {
    headers: { "Content-Type": "image/jpeg" },
  });
};

export async function getStaticPaths() {
  const routes = ["index"];
  if (FEATURES.blog) routes.push("blog");
  if (FEATURES.notes) routes.push("notes");
  if (FEATURES.blog && FEATURES.notes) routes.push("writing");
  if (FEATURES.photography) routes.push("photography");
  if (FEATURES.projects) routes.push("projects");
  if (FEATURES.now) routes.push("now");
  if (FEATURES.blog || FEATURES.notes) routes.push("tags");

  const [posts, notes] = await Promise.all([getPosts(), getNotes()]);
  routes.push(
    ...posts.map((post) => `blog/${post.id}`),
    ...notes.map((note) => `notes/${note.id}`),
  );
  const tags = new Set(
    [...posts, ...notes].flatMap((item) =>
      parseTags(item.data.tags).map(tagToSlug),
    ),
  );
  routes.push(...[...tags].map((tag) => `tags/${tag}`));
  if (FEATURES.photography) {
    routes.push(...(await getAllPhotos()).map((p) => `photography/${p.id}`));
  }

  return routes.map((route) => ({ params: { route } }));
}
