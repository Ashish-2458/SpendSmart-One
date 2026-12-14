export interface CompressedImage {
  base64: string;
  mimeType: string;
}

/**
 * Downscales and compresses a receipt image in the browser so mobile uploads
 * and Gemini Vision requests stay fast and compact.
 */
export function compressImageFile(file: File, maxDim = 900, quality = 0.78): Promise<CompressedImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const parts = dataUrl.split(',');
      const mimeMatch = parts[0]?.match(/data:(.*);base64/);
      const rawBase64 = parts[1] || '';
      const rawMime = mimeMatch ? mimeMatch[1] : file.type || 'image/jpeg';

      // PDFs cannot be drawn onto a canvas; pass through directly
      if (rawMime === 'application/pdf') {
        resolve({ base64: rawBase64, mimeType: rawMime });
        return;
      }

      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ base64: rawBase64, mimeType: rawMime });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve({
          base64: compressed.split(',')[1] || rawBase64,
          mimeType: 'image/jpeg',
        });
      };
      img.onerror = () => resolve({ base64: rawBase64, mimeType: rawMime });
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function splitDataUrl(dataUrl: string): CompressedImage {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/data:(.*);base64/);
  return {
    base64: parts[1] || '',
    mimeType: mimeMatch ? mimeMatch[1] : 'image/jpeg',
  };
}

export async function photoSrcToBase64(src: string): Promise<CompressedImage> {
  if (src.startsWith('data:')) {
    return splitDataUrl(src);
  }
  const res = await fetch(src);
  if (!res.ok) throw new Error('Could not load receipt image');
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to decode receipt image'));
    reader.onload = () => {
      resolve(splitDataUrl(String(reader.result || '')));
    };
    reader.readAsDataURL(blob);
  });
}
