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
) {
  const { data, info } = image;
  const crop = pixelBox(box, info.width, info.height);
  const prepared = sharp(data, {
    raw: { width: info.width, height: info.height, channels: info.channels },
  })
    .extract(crop)
    .resize({ width: crop.width * 3, height: crop.height * 3 });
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
