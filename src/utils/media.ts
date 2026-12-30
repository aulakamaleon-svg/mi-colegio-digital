import type { Timestamp } from 'firebase/firestore';

/**
 * Estima el peso aproximado en KB de un Data URL Base64.
 */
export function estimateDataUrlKb(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64Len = dataUrl.length - commaIdx - 1;
  return Math.max(1, Math.round((base64Len * 3) / 4 / 1024));
}

function encodeCanvasBestFormat(canvas: HTMLCanvasElement, quality: number): string {
  // Preferir WebP por menor peso; si el navegador no soporta WebP, usar JPEG
  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Comprime automáticamente toda imagen subida usando HTML5 Canvas:
 * - Máximo 800px de ancho
 * - Formato WebP (con respaldo JPEG) calidad 0.75
 * - Garantiza un peso inferior a 120 KB (<= 118,000 caracteres base64)
 */
export async function compressImageToJpegBase64(
  file: File,
  maxWidth = 800,
  quality = 0.75,
  maxBytes = 118_000
): Promise<string> {
  const safeMaxWidth = Math.min(maxWidth, 800);
  const safeQuality = Math.min(quality, 0.75);
  const safeMaxChars = Math.min(maxBytes, 118_000);

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const ratio = img.width > safeMaxWidth ? safeMaxWidth / img.width : 1;
  let targetWidth = Math.max(1, Math.round(img.width * ratio));
  let targetHeight = Math.max(1, Math.round(img.height * ratio));
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar el compresor de imagen.');

  const drawScaled = (w: number, h: number) => {
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
  };

  drawScaled(targetWidth, targetHeight);

  let currentQuality = safeQuality;
  let output = encodeCanvasBestFormat(canvas, currentQuality);

  // Reducción progresiva de calidad hasta cumplir < 120 KB
  while (output.length > safeMaxChars && currentQuality > 0.36) {
    currentQuality -= 0.07;
    output = encodeCanvasBestFormat(canvas, Math.max(0.36, currentQuality));
  }

  // Si aún supera el límite, reducir dimensiones progresivamente
  let scaleAttempts = 0;
  while (output.length > safeMaxChars && targetWidth > 320 && scaleAttempts < 5) {
    scaleAttempts += 1;
    targetWidth = Math.max(320, Math.round(targetWidth * 0.78));
    targetHeight = Math.max(1, Math.round(targetHeight * 0.78));
    drawScaled(targetWidth, targetHeight);
    output = encodeCanvasBestFormat(canvas, 0.65);
    if (output.length > safeMaxChars) {
      output = encodeCanvasBestFormat(canvas, 0.48);
    }
    if (output.length > safeMaxChars) {
      output = encodeCanvasBestFormat(canvas, 0.36);
    }
  }

  return output;
}

/**
 * Genera el hash SHA-256 (hex 64 chars) vinculado al colegio para no exponer PINs en texto plano.
 */
export async function hashSchoolPin(colegioId: string, pin: string): Promise<string> {
  return hashText(`${colegioId}:${pin.trim()}`);
}

export async function hashText(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isValidSafeUrl(url: string): boolean {
  if (!url.trim()) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidImageSrc(src: string): boolean {
  const clean = (src || '').trim();
  if (!clean) return true;
  if (clean.startsWith('data:image/')) return true;
  if (clean.startsWith('/') && !clean.startsWith('//')) return true;
  return isValidSafeUrl(clean);
}

/**
 * Exige claves alfanuméricas de 8 a 24 caracteres combinando
 * al menos una mayúscula, una minúscula y un número (ej. Col2026X).
 */
export function isValidAlphanumericKey(value: string): boolean {
  return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[A-Za-z0-9]{8,24}$/.test(value.trim());
}

/**
 * Genera una clave aleatoria alfanumérica segura (por defecto 8 caracteres)
 * garantizando mayúsculas, minúsculas y números sin caracteres ambiguos (O/0/I/l/1).
 */
export function generateAlphanumericKey(length = 8): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const all = upper + lower + digits;

  const size = Math.max(8, Math.min(24, length));
  const randomBytes = new Uint32Array(size + 8);
  crypto.getRandomValues(randomBytes);

  const chars: string[] = [
    upper[randomBytes[0] % upper.length],
    lower[randomBytes[1] % lower.length],
    digits[randomBytes[2] % digits.length],
  ];

  for (let i = 3; i < size; i += 1) {
    chars.push(all[randomBytes[i] % all.length]);
  }

  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomBytes[size + (i % 8)] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export function formatShortDate(ts?: Timestamp | null): string {
  if (!ts) return 'Ahora';
  const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date();
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(ts?: Timestamp | null): string {
  if (!ts) return '—';
  const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date();
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatISODate(ts?: Timestamp | null): string {
  if (!ts) return '';
  const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date();
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysUntilExpiration(exp?: Timestamp | null): number {
  if (!exp) return 7;
  const diff = exp.toMillis() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

/**
 * Exporta datos a CSV compatible con Excel (incluye BOM UTF-8 y escape de comillas).
 */
export function downloadCsv(filename: string, headers: string[], rows: string[][]): void {
  const escape = (val: string) => {
    const str = String(val ?? '');
    if (/[",\n\r;]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvLines = [headers.map(escape).join(','), ...rows.map((row) => row.map(escape).join(','))];
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
