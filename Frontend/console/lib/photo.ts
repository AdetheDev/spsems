/**
 * Shrinks a chosen photo to a centred square and returns it as a WebP data URL small enough for
 * the backend (40 KB). Runs in the browser, so the original never leaves the device.
 */
const SIZE = 256;
const MAX_BYTES = 40 * 1024;

export async function squarePhoto(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Choose a PNG, JPEG or WebP image.");
  if (file.size > 15 * 1024 * 1024) throw new Error("That image is too large. Choose one under 15 MB.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("That image couldn't be read. Try another.");
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser couldn't resize the image.");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  for (const quality of [0.86, 0.75, 0.6, 0.45]) {
    const url = canvas.toDataURL("image/webp", quality);
    // Browsers without WebP encoding fall back to PNG, which is usually too large; use JPEG then.
    const fitted = url.startsWith("data:image/webp") ? url : canvas.toDataURL("image/jpeg", quality);
    if ((fitted.length - fitted.indexOf(",") - 1) * 0.75 <= MAX_BYTES) return fitted;
  }
  throw new Error("That image is too detailed to shrink enough. Try another.");
}
