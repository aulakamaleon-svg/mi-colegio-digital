import type { Timestamp } from 'firebase/firestore';

/**
 * Comprime una imagen en el navegador usando Canvas a JPEG (por defecto 1000px de ancho, calidad 0.75).
 * Retorna un Data URL Base64 listo para guardar en Firestore.
 */
export async function compressImageToJpegBase64(
  file: File,
  maxWidth = 1000,
  quality = 0.75,
  maxBytes = 500_000
): Promise<string> {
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
  const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
  let targetWidth = Math.max(1, Math.round(img.width * ratio));
  let targetHeight = Math.max(1, Math.round(img.height * ratio));
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar el compresor de imagen.');

  // Fondo blanco para convertir transparencias PNG a JPEG limpio
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let currentQuality = quality;
  let output = canvas.toDataURL('image/jpeg', currentQuality);

  // Reducción progresiva de calidad y resolución si la imagen supera el límite seguro de Firestore
  while (output.length > maxBytes && currentQuality > 0.35) {
    currentQuality -= 0.08;
    output = canvas.toDataURL('image/jpeg', Math.max(0.35, currentQuality));
  }

  let scaleAttempts = 0;
  while (output.length > maxBytes && targetWidth > 360 && scaleAttempts < 4) {
    scaleAttempts += 1;
    targetWidth = Math.max(360, Math.round(targetWidth * 0.78));
    targetHeight = Math.max(1, Math.round(targetHeight * 0.78));
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    output = canvas.toDataURL('image/jpeg', 0.6);
    if (output.length > maxBytes) {
      output = canvas.toDataURL('image/jpeg', 0.45);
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

export function slugifySchoolId(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || 'colegio'}-${suffix}`;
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
