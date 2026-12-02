export const IMAGE_LONG_EDGE = 1600;
export const IMAGE_JPEG_QUALITY = 0.82;
export function uploadDimensions(width: number, height: number) {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  )
    throw new Error("Ảnh không có kích thước hợp lệ.");
  const scale = Math.min(1, IMAGE_LONG_EDGE / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
/** Decode EXIF orientation exactly once, then encode normalized JPEG pixels. */
export async function resizeWebImage(blob: Blob) {
  let image: ImageBitmap | HTMLImageElement | undefined;
  let url: string | undefined;
  try {
    try {
      image = await createImageBitmap(blob, { imageOrientation: "from-image" });
    } catch {
      url = URL.createObjectURL(blob);
      image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () =>
          reject(new Error("Chưa đọc được ảnh. Bạn chọn ảnh khác nhé."));
        img.src = url!;
      });
    }
    const width = "naturalWidth" in image ? image.naturalWidth : image.width;
    const height =
      "naturalHeight" in image ? image.naturalHeight : image.height;
    const size = uploadDimensions(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Trình duyệt chưa xử lý được ảnh.");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.drawImage(image, 0, 0, size.width, size.height);
    const output = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Chưa thu nhỏ được ảnh."))),
        "image/jpeg",
        IMAGE_JPEG_QUALITY,
      ),
    );
    if (output.type !== "image/jpeg" || !output.size)
      throw new Error("Chưa tạo được ảnh JPEG.");
    // Ảnh đã nhỏ (không phải thu nhỏ, bản mới không nhẹ hơn) → giữ nguyên, khỏi nén lại làm mờ chữ.
    if (
      size.width === width &&
      size.height === height &&
      output.size >= blob.size &&
      /^image\/(jpeg|png|webp)$/.test(blob.type)
    )
      return {
        blob,
        width,
        height,
        originalBytes: blob.size,
        bytes: blob.size,
      };
    return {
      blob: output,
      ...size,
      originalBytes: blob.size,
      bytes: output.size,
    };
  } finally {
    if (url) URL.revokeObjectURL(url);
    if (image && "close" in image) image.close();
  }
}
