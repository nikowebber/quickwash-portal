/**
 * Shrinks a photo in the browser before it's uploaded: longest side 1280px, JPEG quality 0.7.
 * A 4-8 MB phone photo comes out around 150-250 KB, which is plenty to see swirls, chips and scratches
 * on a phone or laptop screen and keeps the free 1 GB of photo storage good for roughly 5,000 photos.
 */
export const MAX_SIDE = 1280;
export const QUALITY = 0.7;

export async function shrinkImage(file: File): Promise<File> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), "image/jpeg", QUALITY));
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}
