import sharp from "sharp";
import { z } from "zod";
export const BoxSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().positive().max(1),
  height: z.number().positive().max(1),
});
export const RegionSchema = z.object({ field: z.string(), box: BoxSchema });
export type Region = z.infer<typeof RegionSchema>;
export function pixelBox(
  box: z.infer<typeof BoxSchema>,
  width: number,
  height: number,
) {
  const b = BoxSchema.parse(box);
  if (b.x + b.width > 1.002 || b.y + b.height > 1.002)
    throw Error("Box lies outside image");
  const left = Math.floor(b.x * width),
    top = Math.floor(b.y * height);
  const right = Math.min(width, Math.ceil((b.x + b.width) * width)),
    bottom = Math.min(height, Math.ceil((b.y + b.height) * height));
  if (right <= left || bottom <= top) throw Error("Empty crop");
  return { left, top, width: right - left, height: bottom - top };
}
export async function prepareCropImage(image: Buffer) {
  return sharp(image, { limitInputPixels: 40_000_000 })
    .rotate()
    .raw()
    .toBuffer({ resolveWithObject: true });
}
export async function cropPreparedCell(
  image: Awaited<ReturnType<typeof prepareCropImage>>,
  box: z.infer<typeof BoxSchema>,
  suppressRed = true,
  scale = 3,
) {
  const { data, info } = image;
  const crop = pixelBox(box, info.width, info.height);
  const prepared = sharp(data, {
    raw: { width: info.width, height: info.height, channels: info.channels },
  })
    .extract(crop)
    .resize({
      width: Math.max(1, Math.round(crop.width * scale)),
      height: Math.max(1, Math.round(crop.height * scale)),
    });
  const monochrome = suppressRed
    ? prepared.extractChannel(0)
    : prepared.modulate({ saturation: 1.2 });
  return monochrome.normalize().sharpen().png().toBuffer();
}
export async function cropCell(
  image: Buffer,
  box: z.infer<typeof BoxSchema>,
  suppressRed = true,
) {
  return cropPreparedCell(await prepareCropImage(image), box, suppressRed);
}

/** Round 15: OpenAI "low" detail resamples an image to fit 512×512. A cell is enlarged up to
 * 3× but no further than 512 px on its long edge, so a low-detail read sees exactly the pixels
 * we send (no lossy resample) at a fraction of the tokens. Cells whose long edge is still above
 * 512 px at 1× (long amount-in-words lines) keep "high" detail so no text is shrunk. */
export const LOW_DETAIL_EDGE = 512;
export function cropScale(
  box: z.infer<typeof BoxSchema>,
  width: number,
  height: number,
) {
  const c = pixelBox(box, width, height);
  const edge = Math.max(c.width, c.height);
  const scale = Math.min(3, Math.max(1, LOW_DETAIL_EDGE / edge));
  return {
    scale,
    detail:
      edge * scale <= LOW_DETAIL_EDGE ? ("low" as const) : ("high" as const),
  };
}
export async function cropForRead(
  image: Awaited<ReturnType<typeof prepareCropImage>>,
  box: z.infer<typeof BoxSchema>,
  suppressRed = true,
) {
  const { scale, detail } = cropScale(box, image.info.width, image.info.height);
  return {
    png: await cropPreparedCell(image, box, suppressRed, scale),
    detail,
  };
}
/** Round 15: the full read never needs more than 2000 px on the long edge (the model tiles
 * high-detail images at ≤2048 px anyway). Larger photos are downscaled once, EXIF-rotated,
 * so upload to the model is smaller; crops still use the original pixels. Smaller images and
 * anything sharp cannot decode are passed through byte-for-byte. */
export const MODEL_MAX_EDGE = 2000;
export async function modelImage(bytes: Buffer, type: string) {
  try {
    const meta = await sharp(bytes, {
      limitInputPixels: 40_000_000,
    }).metadata();
    const edge = Math.max(meta.width ?? 0, meta.height ?? 0);
    if (edge <= MODEL_MAX_EDGE) return { bytes, type };
    const out = await sharp(bytes, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: MODEL_MAX_EDGE, height: MODEL_MAX_EDGE, fit: "inside" })
      .jpeg({ quality: 90 })
      .toBuffer();
    return { bytes: out, type: "image/jpeg" };
  } catch {
    return { bytes, type };
  }
}
