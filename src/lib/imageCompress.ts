export interface CompressedImage {
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

const MAX_DIMENSION = 560;
const TARGET_MAX_CHARS = 280_000;
const HARD_MAX_CHARS = 345_000;

export async function compressProductImageFile(file: File): Promise<CompressedImage> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Only JPG, PNG, or WebP images are supported.');
  }
  if (file.size > 6 * 1024 * 1024) {
    throw new Error('Source image must be smaller than 6 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Selected file is not a valid image.'));
    el.src = rawDataUrl;
  });

  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height, 1));
  let targetW = Math.max(1, Math.round(img.width * scale));
  let targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Your browser could not process this image.');
  }

  const encode = (
    w: number,
    h: number,
    mime: 'image/webp' | 'image/jpeg',
    quality: number
  ): string => {
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = '#F2F2F4';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL(mime, quality);
  };

  let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
  const testWebp = encode(8, 8, 'image/webp', 0.8);
  if (!testWebp.startsWith('data:image/webp;base64,')) {
    mimeType = 'image/jpeg';
  }

  const qualities = [0.82, 0.72, 0.62, 0.5];
  let best = '';
  for (const q of qualities) {
    const candidate = encode(targetW, targetH, mimeType, q);
    best = candidate;
    if (candidate.length <= TARGET_MAX_CHARS) {
      return { dataUrl: candidate, mimeType };
    }
  }

  // One final smaller pass if still large
  targetW = Math.max(1, Math.round(targetW * 0.75));
  targetH = Math.max(1, Math.round(targetH * 0.75));
  best = encode(targetW, targetH, mimeType, 0.68);
  if (best.length > HARD_MAX_CHARS) {
    throw new Error('Image is still too large after compression. Please pick a simpler photo or use an https:// image URL.');
  }
  return { dataUrl: best, mimeType };
}
