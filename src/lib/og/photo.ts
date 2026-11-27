import sharp from "sharp";

export interface OgPhoto {
  /** A JPEG data URI: satori cannot fetch files itself. */
  src: string;
  width: number;
  height: number;
}

/**
 * A photograph for a share image, uncropped and fitted inside the box. It is
 * encoded at 1.5× so the downscale in the final render stays sharp.
 */
export async function loadOgPhoto(
  source: string,
  box: { width: number; height?: number },
): Promise<OgPhoto> {
  const { data, info } = await sharp(source)
    .rotate() // honour the camera's orientation flag
    .resize({
      width: Math.round(box.width * 1.5),
      height: box.height ? Math.round(box.height * 1.5) : undefined,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  // Reported at 1x: what the layout reserves for it.
  return {
    src: `data:image/jpeg;base64,${data.toString("base64")}`,
    width: Math.round(info.width / 1.5),
    height: Math.round(info.height / 1.5),
  };
}
