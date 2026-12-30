import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { isFirebaseConfigured } from '../firebaseConfig';
import {
  BANNER_SLOT_COUNT,
  DEFAULT_AD_CONFIG,
  DEFAULT_SAMPLE_BANNERS,
  type Asistencia,
  type BannerSlide,
  type Colegio,
  type ColegioBanners,
  type ColegioPines,
  type Comunicado,
  type ComunicadoImagen,
  type GlobalAdConfig,
  type LeaveDays,
  type LeaveReason,
  type Licencia,
  type NoticeIssuer,
  type StaffRole,
} from '../types';
import { hashSchoolPin } from '../utils/media';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const AD_DOC_PATH = 'configuracion_global/publicidad';

// Cache ligero en memoria para imágenes ya abiertas
const imagesCache = new Map<string, ComunicadoImagen[]>();

// Cache ultraliviano en localStorage para evitar lecturas repetitivas en Firestore
const CACHE_PREFIX = 'micolegio_cache_v1_';
const CACHE_TTL_SCHOOLS_MS = 5 * 60 * 1000; // 5 min
const CACHE_TTL_ADS_MS = 5 * 60 * 1000; // 5 min
const CACHE_TTL_NOTICES_MS = 3 * 60 * 1000; // 3 min

interface CachedEntry<T> {
  savedAt: number;
  data: T;
}

interface SerializedComunicado {
  id: string;
  colegioId: string;
  titulo: string;
  emisor: NoticeIssuer;
  imagenCount: number;
  createdMs: number;
  expiresMs: number;
}

function cacheRead<T>(key: string, ttlMs: number): T | null {
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CachedEntry<T>;
    if (!entry || Date.now() - entry.savedAt > ttlMs) return null;
    return entry.data;
  } catch {
    return null;
  }
}

function cacheWrite(key: string, data: unknown): void {
  try {
    const entry: CachedEntry<unknown> = { savedAt: Date.now(), data };
    window.localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(entry));
  } catch {
    // Remove stale entry if storage quota overflows so old data never gets stuck
    try {
      window.localStorage.removeItem(CACHE_PREFIX + key);
    } catch {
      // Ignore
    }
  }
}

function cacheRemove(key: string): void {
  try {
    window.localStorage.removeItem(CACHE_PREFIX + key);
  } catch {
    // Ignore
  }
}

export function clearNoticeImageCache(comunicadoId?: string): void {
  if (comunicadoId) {
    imagesCache.delete(comunicadoId);
  } else {
    imagesCache.clear();
  }
}

export function invalidateAdCache(): void {
  cacheRemove('publicidad');
  if (isFirebaseConfigured) {
    try {
      window.localStorage.removeItem(LS_PREFIX + 'publicidad');
    } catch {
      // Ignore
    }
  }
}

export function invalidateSchoolCache(colegioId?: string): void {
  cacheRemove('colegios_all');
  cacheRemove('colegios_active');
  if (colegioId) {
    cacheRemove(`colegio_${colegioId}`);
    cacheRemove(`comunicados_${colegioId}`);
    cacheRemove(`banners_${colegioId}`);
  }
}

/* ============================================================================
 * ALMACENAMIENTO LOCAL (FALLBACK SI FIREBASE NO ESTA CONFIGURADO)
 * ============================================================================ */

const LS_PREFIX = 'micolegio_local_v1_';

function lsRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(LS_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function lsWrite(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
  } catch {
    // Ignore quota overflow silently
  }
}

function tsFromMs(ms: number): Timestamp {
  return Timestamp.fromMillis(ms);
}

/* ============================================================================
 * PUBLICIDAD GLOBAL
 * ============================================================================ */

export async function getGlobalAdConfig(forceRefresh = false): Promise<GlobalAdConfig> {
  if (!isFirebaseConfigured) {
    const raw = lsRead<Partial<GlobalAdConfig>>('publicidad', {});
    return {
      ...DEFAULT_AD_CONFIG,
      ...raw,
      activo: Boolean(raw.activo),
      splashImagen: raw.splashImagen || '',
      splashTexto: raw.splashTexto || '',
      splashUrl: raw.splashUrl || '',
      bannerImagen: raw.bannerImagen || '',
      bannerTitulo: raw.bannerTitulo || '',
      bannerSubtitulo: raw.bannerSubtitulo || '',
      bannerUrl: raw.bannerUrl || '',
      bannerInferiorImagen: raw.bannerInferiorImagen || '',
      bannerInferiorTitulo: raw.bannerInferiorTitulo || '',
      bannerInferiorSubtitulo: raw.bannerInferiorSubtitulo || '',
      bannerInferiorUrl: raw.bannerInferiorUrl || '',
      gestion: (raw.gestion || 'Gestión 2026').trim().slice(0, 40) || 'Gestión 2026',
      qrActivo: Boolean(raw.qrActivo),
    };
  }

  if (!forceRefresh) {
    const cached = cacheRead<GlobalAdConfig>('publicidad', CACHE_TTL_ADS_MS);
    if (cached) {
      return {
        ...DEFAULT_AD_CONFIG,
        ...cached,
        gestion: (cached.gestion || 'Gestión 2026').trim().slice(0, 40) || 'Gestión 2026',
        qrActivo: Boolean(cached.qrActivo),
      };
    }
  }

  try {
    const snap = await getDoc(doc(db, 'configuracion_global', 'publicidad'));
    if (!snap.exists()) {
      cacheRemove('publicidad');
      return { ...DEFAULT_AD_CONFIG };
    }
    const data = snap.data() as Partial<GlobalAdConfig>;
    const normalized: GlobalAdConfig = {
      activo: Boolean(data.activo),
      splashImagen: data.splashImagen || '',
      splashTexto: data.splashTexto || '',
      splashUrl: data.splashUrl || '',
      bannerImagen: data.bannerImagen || '',
      bannerTitulo: data.bannerTitulo || '',
      bannerSubtitulo: data.bannerSubtitulo || '',
      bannerUrl: data.bannerUrl || '',
      bannerInferiorImagen: data.bannerInferiorImagen || '',
      bannerInferiorTitulo: data.bannerInferiorTitulo || '',
      bannerInferiorSubtitulo: data.bannerInferiorSubtitulo || '',
      bannerInferiorUrl: data.bannerInferiorUrl || '',
      gestion: (data.gestion || 'Gestión 2026').trim().slice(0, 40) || 'Gestión 2026',
      qrActivo: Boolean(data.qrActivo),
      updatedAt: null,
    };
    cacheWrite('publicidad', normalized);
    return normalized;
  } catch (error) {
    console.warn('No se pudo leer configuración de publicidad:', error);
    const stale = cacheRead<GlobalAdConfig>('publicidad', 24 * 60 * 60 * 1000);
    return stale
      ? {
          ...DEFAULT_AD_CONFIG,
          ...stale,
          gestion: (stale.gestion || 'Gestión 2026').trim().slice(0, 40) || 'Gestión 2026',
          qrActivo: Boolean(stale.qrActivo),
        }
      : { ...DEFAULT_AD_CONFIG };
  }
}

export async function saveGlobalAdConfig(
  config: Omit<GlobalAdConfig, 'updatedAt'>
): Promise<GlobalAdConfig> {
  const splashImagen = config.splashImagen || '';
  const bannerImagen = config.bannerImagen || '';
  const bannerInferiorImagen = config.bannerInferiorImagen || '';

  if (
    splashImagen.length > 250000 ||
    bannerImagen.length > 250000 ||
    bannerInferiorImagen.length > 250000
  ) {
    throw new Error('Una de las imágenes supera el tamaño máximo permitido (250 KB). Vuelve a subirla.');
  }

  const payload: GlobalAdConfig = {
    activo: Boolean(config.activo),
    splashImagen,
    splashTexto: (config.splashTexto || '').trim().slice(0, 160),
    splashUrl: (config.splashUrl || '').trim().slice(0, 500),
    bannerImagen,
    bannerTitulo: (config.bannerTitulo || '').trim().slice(0, 120),
    bannerSubtitulo: (config.bannerSubtitulo || '').trim().slice(0, 200),
    bannerUrl: (config.bannerUrl || '').trim().slice(0, 500),
    bannerInferiorImagen,
    bannerInferiorTitulo: (config.bannerInferiorTitulo || '').trim().slice(0, 120),
    bannerInferiorSubtitulo: (config.bannerInferiorSubtitulo || '').trim().slice(0, 200),
    bannerInferiorUrl: (config.bannerInferiorUrl || '').trim().slice(0, 500),
    gestion: (config.gestion || 'Gestión 2026').trim().slice(0, 40) || 'Gestión 2026',
    qrActivo: Boolean(config.qrActivo),
    updatedAt: null,
  };

  invalidateAdCache();

  if (!isFirebaseConfigured) {
    lsWrite('publicidad', payload);
    cacheWrite('publicidad', payload);
    return payload;
  }

  try {
    const { updatedAt: _omit, ...firestoreFields } = payload;
    await setDoc(doc(db, 'configuracion_global', 'publicidad'), {
      ...firestoreFields,
      updatedAt: serverTimestamp(),
    });
    cacheWrite('publicidad', payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, AD_DOC_PATH);
  }
}

/* ============================================================================
 * COLEGIOS Y PINES
 * ============================================================================ */

export function isSequentialSchoolId(id: string): boolean {
  return /^colegio-[1-9]\d*$/.test(id);
}

function parseSequentialSchoolNumber(id: string): number {
  const match = /^colegio-([1-9]\d*)$/.exec(id);
  return match ? parseInt(match[1], 10) : Number.MAX_SAFE_INTEGER;
}

function sortColegiosSequentially(items: Colegio[]): Colegio[] {
  return [...items].sort((a, b) => {
    const na = parseSequentialSchoolNumber(a.id);
    const nb = parseSequentialSchoolNumber(b.id);
    if (na !== nb) return na - nb;
    return a.nombre.localeCompare(b.nombre);
  });
}

function mapColegioDoc(id: string, raw: Partial<Colegio>): Colegio {
  return {
    id,
    nombre: raw.nombre || '',
    ciudad: raw.ciudad || '',
    escudo: raw.escudo || '',
    cursos: Array.isArray(raw.cursos) ? raw.cursos : [],
    activo: Boolean(raw.activo),
    gestion: typeof raw.gestion === 'string' ? raw.gestion : '',
    qrActivo: Boolean(raw.qrActivo),
    publicidadActiva: raw.publicidadActiva !== false,
    bannerSuperiorImagen:
      typeof raw.bannerSuperiorImagen === 'string' ? raw.bannerSuperiorImagen : '',
    bannerSuperiorUrl: typeof raw.bannerSuperiorUrl === 'string' ? raw.bannerSuperiorUrl : '',
    bannerInferiorImagen:
      typeof raw.bannerInferiorImagen === 'string' ? raw.bannerInferiorImagen : '',
    bannerInferiorUrl: typeof raw.bannerInferiorUrl === 'string' ? raw.bannerInferiorUrl : '',
    legacyId: typeof raw.legacyId === 'string' ? raw.legacyId : '',
    migradoA: typeof raw.migradoA === 'string' ? raw.migradoA : '',
  };
}

export async function listColegios(onlyActive = false, forceRefresh = false): Promise<Colegio[]> {
  if (!isFirebaseConfigured) {
    const items = lsRead<Colegio[]>('colegios', []).filter((c) => !c.migradoA);
    return sortColegiosSequentially(onlyActive ? items.filter((c) => c.activo) : items);
  }

  const cacheKey = onlyActive ? 'colegios_active' : 'colegios_all';
  if (!forceRefresh) {
    const cached = cacheRead<Colegio[]>(cacheKey, CACHE_TTL_SCHOOLS_MS);
    if (cached) return sortColegiosSequentially(cached.filter((c) => !c.migradoA));
  }

  try {
    const q = query(collection(db, 'colegios'), orderBy('nombre', 'asc'), limit(100));
    const snap = await getDocs(q);
    const allItems: Colegio[] = sortColegiosSequentially(
      snap.docs
        .map((d) => mapColegioDoc(d.id, d.data() as Partial<Colegio>))
        .filter((c) => !c.migradoA)
    );
    const activeItems = allItems.filter((c) => c.activo);
    cacheWrite('colegios_all', allItems);
    cacheWrite('colegios_active', activeItems);
    return onlyActive ? activeItems : allItems;
  } catch (error) {
    const stale = cacheRead<Colegio[]>(cacheKey, 24 * 60 * 60 * 1000);
    if (stale) return sortColegiosSequentially(stale.filter((c) => !c.migradoA));
    handleFirestoreError(error, OperationType.LIST, 'colegios');
  }
}

export async function getColegioById(
  colegioId: string,
  forceRefresh = false,
  _redirectDepth = 0
): Promise<Colegio | null> {
  if (_redirectDepth > 3) return null;

  if (!isFirebaseConfigured) {
    const found = lsRead<Colegio[]>('colegios', []).find(
      (c) => c.id === colegioId || c.legacyId === colegioId
    );
    if (!found) return null;
    if (found.migradoA) {
      return getColegioById(found.migradoA, true, _redirectDepth + 1);
    }
    return found;
  }

  const cacheKey = `colegio_${colegioId}`;
  if (!forceRefresh) {
    const cachedSingle = cacheRead<Colegio>(cacheKey, CACHE_TTL_SCHOOLS_MS);
    if (cachedSingle) {
      if (cachedSingle.migradoA) {
        return getColegioById(cachedSingle.migradoA, false, _redirectDepth + 1);
      }
      return cachedSingle;
    }

    const cachedAll = cacheRead<Colegio[]>('colegios_all', CACHE_TTL_SCHOOLS_MS);
    const hit = cachedAll?.find((c) => c.id === colegioId || c.legacyId === colegioId);
    if (hit) {
      cacheWrite(cacheKey, hit);
      return hit;
    }
  }

  try {
    const snap = await getDoc(doc(db, 'colegios', colegioId));
    if (!snap.exists()) {
      cacheRemove(cacheKey);
      return null;
    }
    const item = mapColegioDoc(snap.id, snap.data() as Partial<Colegio>);
    if (item.migradoA) {
      return getColegioById(item.migradoA, true, _redirectDepth + 1);
    }
    cacheWrite(cacheKey, item);
    return item;
  } catch (error) {
    const stale = cacheRead<Colegio>(cacheKey, 24 * 60 * 60 * 1000);
    if (stale && !stale.migradoA) return stale;
    handleFirestoreError(error, OperationType.GET, `colegios/${colegioId}`);
  }
}

function maskPinHint(pin: string): string {
  const clean = pin.trim();
  if (clean.length < 2) return '•••••';
  return `•••${clean.slice(-2)}`;
}

async function getNextSequentialSchoolId(): Promise<string> {
  const existingIds: string[] = [];

  if (!isFirebaseConfigured) {
    lsRead<Colegio[]>('colegios', []).forEach((c) => existingIds.push(c.id));
  } else {
    try {
      const snap = await getDocs(query(collection(db, 'colegios'), limit(500)));
      snap.docs.forEach((d) => existingIds.push(d.id));
    } catch {
      const cached = cacheRead<Colegio[]>('colegios_all', 24 * 60 * 60 * 1000);
      cached?.forEach((c) => existingIds.push(c.id));
    }
  }

  let maxNum = 0;
  for (const existingId of existingIds) {
    const match = /^colegio-(\d+)$/.exec(existingId);
    if (match) {
      const num = parseInt(match[1], 10);
      if (Number.isFinite(num) && num > maxNum) {
        maxNum = num;
      }
    }
  }

  const existingSet = new Set(existingIds);
  let nextNum = maxNum + 1;
  while (existingSet.has(`colegio-${nextNum}`)) {
    nextNum += 1;
  }
  return `colegio-${nextNum}`;
}

export interface SchoolMigrationResult {
  from: string;
  to: string;
  nombre: string;
}

let legacyMigrationInFlight: Promise<SchoolMigrationResult[]> | null = null;

/**
 * Reasigna automáticamente cualquier colegio creado con slug aleatorio antiguo
 * (ej. "bolivia-5p5z") al siguiente ID secuencial limpio ("colegio-1", "colegio-2", ...),
 * copiando sus claves, banners, comunicados vigentes, licencias y asistencias.
 */
export async function migrateLegacySchoolIds(): Promise<SchoolMigrationResult[]> {
  if (legacyMigrationInFlight) return legacyMigrationInFlight;

  legacyMigrationInFlight = (async (): Promise<SchoolMigrationResult[]> => {
    const migrated: SchoolMigrationResult[] = [];

    if (!isFirebaseConfigured) {
      const list = lsRead<Colegio[]>('colegios', []);
      const usedIds = new Set(list.map((c) => c.id));
      let changed = false;
      const pinsMap = lsRead<Record<string, Omit<ColegioPines, 'updatedAt'>>>('pines', {});

      const nextList = list.map((school) => {
        if (school.migradoA || school.id === DEMO_SCHOOL_ID || isSequentialSchoolId(school.id)) {
          return school;
        }
        let num = 1;
        while (usedIds.has(`colegio-${num}`)) num += 1;
        const newId = `colegio-${num}`;
        const oldId = school.id;
        usedIds.add(newId);
        changed = true;

        if (pinsMap[oldId]) {
          pinsMap[newId] = pinsMap[oldId];
          delete pinsMap[oldId];
        }
        const banners = lsRead<ColegioBanners | null>(`banners_${oldId}`, null);
        if (banners) {
          lsWrite(`banners_${newId}`, banners);
        }
        const comunicados = lsRead<Array<Record<string, unknown>>>(`comunicados_${oldId}`, []);
        if (comunicados.length > 0) {
          lsWrite(
            `comunicados_${newId}`,
            comunicados.map((c) => ({ ...c, colegioId: newId }))
          );
        }
        const licencias = lsRead<Array<Record<string, unknown>>>(`licencias_${oldId}`, []);
        if (licencias.length > 0) {
          lsWrite(
            `licencias_${newId}`,
            licencias.map((l) => ({ ...l, colegioId: newId }))
          );
        }
        const asistencias = lsRead<Array<Record<string, unknown>>>(`asistencias_${oldId}`, []);
        if (asistencias.length > 0) {
          lsWrite(
            `asistencias_${newId}`,
            asistencias.map((a) => ({ ...a, colegioId: newId }))
          );
        }

        migrated.push({ from: oldId, to: newId, nombre: school.nombre });
        return { ...school, id: newId, legacyId: school.legacyId || oldId };
      });

      if (changed) {
        lsWrite('colegios', nextList);
        lsWrite('pines', pinsMap);
        invalidateSchoolCache();
      }
      return migrated;
    }

    try {
      const snap = await getDocs(query(collection(db, 'colegios'), limit(500)));
      const allDocs = snap.docs.map((d) => ({
        id: d.id,
        raw: d.data() as Partial<Colegio> & { createdAt?: Timestamp | null },
      }));

      const usedIds = new Set(allDocs.map((d) => d.id));
      const legacyDocs = allDocs
        .filter(
          (d) =>
            !d.raw.migradoA &&
            d.id !== DEMO_SCHOOL_ID &&
            !isSequentialSchoolId(d.id)
        )
        .sort((a, b) => {
          const ta = a.raw.createdAt?.toMillis?.() ?? 0;
          const tb = b.raw.createdAt?.toMillis?.() ?? 0;
          if (ta !== tb) return ta - tb;
          return (a.raw.nombre || '').localeCompare(b.raw.nombre || '');
        });

      if (legacyDocs.length === 0) return [];

      const nowMs = Date.now();
      const maxExpMs = nowMs + 7 * 24 * 60 * 60 * 1000;

      for (const entry of legacyDocs) {
        const oldId = entry.id;
        const raw = entry.raw;

        let num = 1;
        while (usedIds.has(`colegio-${num}`)) num += 1;
        const newId = `colegio-${num}`;
        usedIds.add(newId);

        const schoolPayload: Record<string, unknown> = {
          nombre: (raw.nombre || 'Colegio').trim().slice(0, 120),
          ciudad: (raw.ciudad || '').trim().slice(0, 80),
          escudo: (raw.escudo || '').slice(0, 180000),
          cursos: Array.isArray(raw.cursos) ? raw.cursos.slice(0, 40) : [],
          activo: Boolean(raw.activo),
          gestion: typeof raw.gestion === 'string' ? raw.gestion.slice(0, 40) : '',
          qrActivo: Boolean(raw.qrActivo),
          publicidadActiva: raw.publicidadActiva !== false,
          bannerSuperiorImagen:
            typeof raw.bannerSuperiorImagen === 'string'
              ? raw.bannerSuperiorImagen.slice(0, 250000)
              : '',
          bannerSuperiorUrl:
            typeof raw.bannerSuperiorUrl === 'string' ? raw.bannerSuperiorUrl.slice(0, 500) : '',
          bannerInferiorImagen:
            typeof raw.bannerInferiorImagen === 'string'
              ? raw.bannerInferiorImagen.slice(0, 250000)
              : '',
          bannerInferiorUrl:
            typeof raw.bannerInferiorUrl === 'string' ? raw.bannerInferiorUrl.slice(0, 500) : '',
          legacyId: raw.legacyId || oldId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        await setDoc(doc(db, 'colegios', newId), schoolPayload);

        // 1. Copiar pines de acceso (se valida también con legacyId en verifyStaffPin)
        try {
          const pinsSnap = await getDoc(doc(db, 'colegios', oldId, 'seguridad', 'pines'));
          if (pinsSnap.exists()) {
            const p = pinsSnap.data() as Partial<ColegioPines>;
            await setDoc(doc(db, 'colegios', newId, 'seguridad', 'pines'), {
              pinDireccionHash: p.pinDireccionHash || '',
              pinJuntaHash: p.pinJuntaHash || '',
              pinProfesoresHash: p.pinProfesoresHash || '',
              pinDireccionHint: p.pinDireccionHint || '•••••',
              pinJuntaHint: p.pinJuntaHint || '•••••',
              pinProfesoresHint: p.pinProfesoresHint || '•••••',
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.warn(`No se pudieron migrar pines de ${oldId}:`, err);
        }

        // 2. Copiar banners 5x2 (subcolección publicidad)
        for (const slot of ['superior', 'inferior'] as const) {
          try {
            const adSnap = await getDoc(doc(db, 'colegios', oldId, 'publicidad', slot));
            if (adSnap.exists()) {
              const items = normalizeBannerSlides(
                (adSnap.data() as { items?: unknown }).items
              );
              await setDoc(doc(db, 'colegios', newId, 'publicidad', slot), {
                items,
                updatedAt: serverTimestamp(),
              });
            }
          } catch (err) {
            console.warn(`No se pudo migrar banner ${slot} de ${oldId}:`, err);
          }
        }

        // 3. Copiar comunicados vigentes e imágenes
        try {
          const comSnap = await getDocs(
            query(
              collection(db, 'colegios', oldId, 'comunicados'),
              where('colegioId', '==', oldId),
              limit(100)
            )
          );
          for (const comDoc of comSnap.docs) {
            const c = comDoc.data() as Partial<Comunicado>;
            const expMs = c.fechaExpiracion?.toMillis?.() ?? 0;
            if (expMs <= nowMs) continue;
            const safeExp = Timestamp.fromMillis(Math.min(expMs, maxExpMs));
            await setDoc(doc(db, 'colegios', newId, 'comunicados', comDoc.id), {
              colegioId: newId,
              titulo: (c.titulo || 'Comunicado').slice(0, 140),
              emisor: c.emisor === 'junta' ? 'junta' : 'direccion',
              imagenCount: c.imagenCount === 2 ? 2 : 1,
              fechaCreacion: serverTimestamp(),
              fechaExpiracion: safeExp,
            });
            const imgSnap = await getDocs(
              query(
                collection(db, 'colegios', oldId, 'comunicados', comDoc.id, 'comunicados_imagenes'),
                where('colegioId', '==', oldId),
                where('comunicadoId', '==', comDoc.id),
                limit(2)
              )
            );
            for (const imgDoc of imgSnap.docs) {
              const img = imgDoc.data() as Partial<ComunicadoImagen>;
              await setDoc(
                doc(
                  db,
                  'colegios',
                  newId,
                  'comunicados',
                  comDoc.id,
                  'comunicados_imagenes',
                  imgDoc.id
                ),
                {
                  colegioId: newId,
                  comunicadoId: comDoc.id,
                  orden: img.orden === 1 ? 1 : 0,
                  imagenBase64: img.imagenBase64 || '',
                  fechaExpiracion: safeExp,
                }
              );
            }
          }
        } catch (err) {
          console.warn(`No se pudieron migrar comunicados de ${oldId}:`, err);
        }

        // 4. Copiar licencias
        try {
          const licSnap = await getDocs(
            query(
              collection(db, 'colegios', oldId, 'licencias'),
              where('colegioId', '==', oldId),
              limit(200)
            )
          );
          for (const licDoc of licSnap.docs) {
            const l = licDoc.data() as Partial<Licencia>;
            const licPayload: Record<string, unknown> = {
              colegioId: newId,
              estudiante: (l.estudiante || '').slice(0, 120),
              curso: (l.curso || '').slice(0, 80),
              motivo:
                l.motivo === 'Viaje' || l.motivo === 'Asunto Familiar' ? l.motivo : 'Salud',
              dias: l.dias === '2' || l.dias === '3+' ? l.dias : '1',
              celular: (l.celular || '').slice(0, 30),
              fechaCreacion: serverTimestamp(),
            };
            if (typeof l.respaldoBase64 === 'string' && l.respaldoBase64.length > 0) {
              licPayload.respaldoBase64 = l.respaldoBase64.slice(0, 450000);
            }
            await setDoc(doc(db, 'colegios', newId, 'licencias', licDoc.id), licPayload);
          }
        } catch (err) {
          console.warn(`No se pudieron migrar licencias de ${oldId}:`, err);
        }

        // 5. Copiar asistencias
        try {
          const asiSnap = await getDocs(
            query(
              collection(db, 'colegios', oldId, 'asistencias'),
              where('colegioId', '==', oldId),
              limit(250)
            )
          );
          for (const asiDoc of asiSnap.docs) {
            const a = asiDoc.data() as Partial<Asistencia>;
            await setDoc(doc(db, 'colegios', newId, 'asistencias', asiDoc.id), {
              colegioId: newId,
              tutor: (a.tutor || '').slice(0, 120),
              estudiante: (a.estudiante || '').slice(0, 120),
              curso: (a.curso || '').slice(0, 80),
              fechaCreacion: serverTimestamp(),
            });
          }
        } catch (err) {
          console.warn(`No se pudieron migrar asistencias de ${oldId}:`, err);
        }

        // 6. Marcar el documento antiguo como migrado y pausado para que no se duplique
        await updateDoc(doc(db, 'colegios', oldId), {
          activo: false,
          migradoA: newId,
          updatedAt: serverTimestamp(),
        });

        invalidateSchoolCache(oldId);
        invalidateSchoolCache(newId);
        migrated.push({ from: oldId, to: newId, nombre: raw.nombre || oldId });
      }

      if (migrated.length > 0) {
        invalidateSchoolCache();
      }
      return migrated;
    } catch (error) {
      console.warn('Error durante la migración de IDs secuenciales:', error);
      return migrated;
    }
  })().finally(() => {
    legacyMigrationInFlight = null;
  });

  return legacyMigrationInFlight;
}

export async function createColegio(input: {
  nombre: string;
  ciudad: string;
  escudo: string;
  cursos: string[];
  activo: boolean;
  gestion?: string;
  qrActivo?: boolean;
  publicidadActiva?: boolean;
  bannerSuperiorImagen?: string;
  bannerSuperiorUrl?: string;
  bannerInferiorImagen?: string;
  bannerInferiorUrl?: string;
  pinDireccion: string;
  pinJunta: string;
  pinProfesores: string;
}): Promise<Colegio> {
  const id = await getNextSequentialSchoolId();
  const cursosClean = input.cursos
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 40);

  const bannerSuperiorImagen = (input.bannerSuperiorImagen || '').trim();
  const bannerInferiorImagen = (input.bannerInferiorImagen || '').trim();
  if (bannerSuperiorImagen.length > 250000 || bannerInferiorImagen.length > 250000) {
    throw new Error('Una de las imágenes de banner supera el límite permitido (250 KB).');
  }

  const [hDir, hJun, hPro] = await Promise.all([
    hashSchoolPin(id, input.pinDireccion),
    hashSchoolPin(id, input.pinJunta),
    hashSchoolPin(id, input.pinProfesores),
  ]);

  const cleanGestion = (input.gestion || '').trim().slice(0, 40);

  const schoolObj: Colegio = {
    id,
    nombre: input.nombre.trim().slice(0, 120),
    ciudad: input.ciudad.trim().slice(0, 80),
    escudo: (input.escudo || '').slice(0, 180000),
    cursos: cursosClean,
    activo: input.activo,
    gestion: cleanGestion,
    qrActivo: Boolean(input.qrActivo),
    publicidadActiva: input.publicidadActiva !== false,
    bannerSuperiorImagen,
    bannerSuperiorUrl: (input.bannerSuperiorUrl || '').trim().slice(0, 500),
    bannerInferiorImagen,
    bannerInferiorUrl: (input.bannerInferiorUrl || '').trim().slice(0, 500),
  };

  if (!isFirebaseConfigured) {
    const list = lsRead<Colegio[]>('colegios', []);
    lsWrite('colegios', [...list, schoolObj]);
    const pinsMap = lsRead<Record<string, Omit<ColegioPines, 'updatedAt'>>>('pines', {});
    pinsMap[id] = {
      pinDireccionHash: hDir,
      pinJuntaHash: hJun,
      pinProfesoresHash: hPro,
      pinDireccionHint: maskPinHint(input.pinDireccion),
      pinJuntaHint: maskPinHint(input.pinJunta),
      pinProfesoresHint: maskPinHint(input.pinProfesores),
    };
    lsWrite('pines', pinsMap);
    invalidateSchoolCache();
    return schoolObj;
  }

  try {
    await setDoc(doc(db, 'colegios', id), {
      nombre: schoolObj.nombre,
      ciudad: schoolObj.ciudad,
      escudo: schoolObj.escudo,
      cursos: schoolObj.cursos,
      activo: schoolObj.activo,
      gestion: cleanGestion,
      qrActivo: Boolean(schoolObj.qrActivo),
      publicidadActiva: schoolObj.publicidadActiva,
      bannerSuperiorImagen: schoolObj.bannerSuperiorImagen,
      bannerSuperiorUrl: schoolObj.bannerSuperiorUrl,
      bannerInferiorImagen: schoolObj.bannerInferiorImagen,
      bannerInferiorUrl: schoolObj.bannerInferiorUrl,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'colegios', id, 'seguridad', 'pines'), {
      pinDireccionHash: hDir,
      pinJuntaHash: hJun,
      pinProfesoresHash: hPro,
      pinDireccionHint: maskPinHint(input.pinDireccion),
      pinJuntaHint: maskPinHint(input.pinJunta),
      pinProfesoresHint: maskPinHint(input.pinProfesores),
      updatedAt: serverTimestamp(),
    });

    invalidateSchoolCache();
    return schoolObj;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `colegios/${id}`);
  }
}

export async function updateColegio(
  id: string,
  input: {
    nombre: string;
    ciudad: string;
    escudo: string;
    cursos: string[];
    activo: boolean;
    gestion?: string;
    qrActivo?: boolean;
    publicidadActiva?: boolean;
    bannerSuperiorImagen?: string;
    bannerSuperiorUrl?: string;
    bannerInferiorImagen?: string;
    bannerInferiorUrl?: string;
    pinDireccion?: string;
    pinJunta?: string;
    pinProfesores?: string;
  }
): Promise<void> {
  const cursosClean = input.cursos
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 40);
  const cleanGestion = (input.gestion || '').trim().slice(0, 40);

  const bannerSuperiorImagen = (input.bannerSuperiorImagen || '').trim();
  const bannerInferiorImagen = (input.bannerInferiorImagen || '').trim();
  if (bannerSuperiorImagen.length > 250000 || bannerInferiorImagen.length > 250000) {
    throw new Error('Una de las imágenes de banner supera el límite permitido (250 KB).');
  }

  const adsFields = {
    publicidadActiva: input.publicidadActiva !== false,
    bannerSuperiorImagen,
    bannerSuperiorUrl: (input.bannerSuperiorUrl || '').trim().slice(0, 500),
    bannerInferiorImagen,
    bannerInferiorUrl: (input.bannerInferiorUrl || '').trim().slice(0, 500),
  };

  const qrField = input.qrActivo !== undefined ? { qrActivo: Boolean(input.qrActivo) } : {};

  const hasPinUpdate = Boolean(input.pinDireccion || input.pinJunta || input.pinProfesores);

  if (!isFirebaseConfigured) {
    const list = lsRead<Colegio[]>('colegios', []);
    lsWrite(
      'colegios',
      list.map((c) =>
        c.id === id
          ? {
              ...c,
              nombre: input.nombre.trim().slice(0, 120),
              ciudad: input.ciudad.trim().slice(0, 80),
              escudo: (input.escudo || '').slice(0, 180000),
              cursos: cursosClean,
              activo: input.activo,
              gestion: cleanGestion,
              ...qrField,
              ...adsFields,
            }
          : c
      )
    );
    if (hasPinUpdate) {
      const pinsMap = lsRead<Record<string, Omit<ColegioPines, 'updatedAt'>>>('pines', {});
      const existing = pinsMap[id];
      pinsMap[id] = {
        pinDireccionHash: input.pinDireccion
          ? await hashSchoolPin(id, input.pinDireccion)
          : existing?.pinDireccionHash || (await hashSchoolPin(id, 'Dir0000A')),
        pinJuntaHash: input.pinJunta
          ? await hashSchoolPin(id, input.pinJunta)
          : existing?.pinJuntaHash || (await hashSchoolPin(id, 'Jun0000B')),
        pinProfesoresHash: input.pinProfesores
          ? await hashSchoolPin(id, input.pinProfesores)
          : existing?.pinProfesoresHash || (await hashSchoolPin(id, 'Pro0000C')),
        pinDireccionHint: input.pinDireccion
          ? maskPinHint(input.pinDireccion)
          : existing?.pinDireccionHint || '•••••',
        pinJuntaHint: input.pinJunta
          ? maskPinHint(input.pinJunta)
          : existing?.pinJuntaHint || '•••••',
        pinProfesoresHint: input.pinProfesores
          ? maskPinHint(input.pinProfesores)
          : existing?.pinProfesoresHint || '•••••',
      };
      lsWrite('pines', pinsMap);
    }
    invalidateSchoolCache(id);
    return;
  }

  try {
    await updateDoc(doc(db, 'colegios', id), {
      nombre: input.nombre.trim().slice(0, 120),
      ciudad: input.ciudad.trim().slice(0, 80),
      escudo: (input.escudo || '').slice(0, 180000),
      cursos: cursosClean,
      activo: input.activo,
      gestion: cleanGestion,
      ...qrField,
      ...adsFields,
      updatedAt: serverTimestamp(),
    });

    if (hasPinUpdate) {
      const existingSnap = await getDoc(doc(db, 'colegios', id, 'seguridad', 'pines'));
      const existing = existingSnap.exists() ? (existingSnap.data() as ColegioPines) : null;

      const pinDireccionHash = input.pinDireccion
        ? await hashSchoolPin(id, input.pinDireccion)
        : existing?.pinDireccionHash || (await hashSchoolPin(id, 'Dir0000A'));
      const pinJuntaHash = input.pinJunta
        ? await hashSchoolPin(id, input.pinJunta)
        : existing?.pinJuntaHash || (await hashSchoolPin(id, 'Jun0000B'));
      const pinProfesoresHash = input.pinProfesores
        ? await hashSchoolPin(id, input.pinProfesores)
        : existing?.pinProfesoresHash || (await hashSchoolPin(id, 'Pro0000C'));

      await setDoc(doc(db, 'colegios', id, 'seguridad', 'pines'), {
        pinDireccionHash,
        pinJuntaHash,
        pinProfesoresHash,
        pinDireccionHint: input.pinDireccion
          ? maskPinHint(input.pinDireccion)
          : existing?.pinDireccionHint || '•••••',
        pinJuntaHint: input.pinJunta
          ? maskPinHint(input.pinJunta)
          : existing?.pinJuntaHint || '•••••',
        pinProfesoresHint: input.pinProfesores
          ? maskPinHint(input.pinProfesores)
          : existing?.pinProfesoresHint || '•••••',
        updatedAt: serverTimestamp(),
      });
    }
    invalidateSchoolCache(id);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `colegios/${id}`);
  }
}

export async function toggleColegioQr(id: string, qrActivo: boolean): Promise<void> {
  if (!isFirebaseConfigured) {
    const list = lsRead<Colegio[]>('colegios', []);
    lsWrite(
      'colegios',
      list.map((c) => (c.id === id ? { ...c, qrActivo } : c))
    );
    invalidateSchoolCache(id);
    return;
  }

  try {
    await updateDoc(doc(db, 'colegios', id), {
      qrActivo: Boolean(qrActivo),
      updatedAt: serverTimestamp(),
    });
    invalidateSchoolCache(id);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `colegios/${id}`);
  }
}

function normalizeBannerSlides(raw: unknown): BannerSlide[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, BANNER_SLOT_COUNT)
    .map((item) => {
      const obj = (item || {}) as Partial<BannerSlide>;
      return {
        imagen: typeof obj.imagen === 'string' ? obj.imagen.trim() : '',
        url: typeof obj.url === 'string' ? obj.url.trim().slice(0, 500) : '',
      };
    })
    .filter((s) => Boolean(s.imagen));
}

export async function getColegioBanners(
  colegioId: string,
  legacySchool?: Pick<
    Colegio,
    | 'bannerSuperiorImagen'
    | 'bannerSuperiorUrl'
    | 'bannerInferiorImagen'
    | 'bannerInferiorUrl'
    | 'legacyId'
  >,
  forceRefresh = false
): Promise<ColegioBanners> {
  const buildLegacyFallback = (): ColegioBanners => ({
    superior: legacySchool?.bannerSuperiorImagen?.trim()
      ? [
          {
            imagen: legacySchool.bannerSuperiorImagen.trim(),
            url: (legacySchool.bannerSuperiorUrl || '').trim(),
          },
        ]
      : DEFAULT_SAMPLE_BANNERS.superior,
    inferior: legacySchool?.bannerInferiorImagen?.trim()
      ? [
          {
            imagen: legacySchool.bannerInferiorImagen.trim(),
            url: (legacySchool.bannerInferiorUrl || '').trim(),
          },
        ]
      : DEFAULT_SAMPLE_BANNERS.inferior,
  });

  if (!isFirebaseConfigured || colegioId === DEMO_SCHOOL_ID) {
    const stored = lsRead<Partial<ColegioBanners> | null>(`banners_${colegioId}`, null);
    if (!stored) {
      if (legacySchool?.legacyId && legacySchool.legacyId !== colegioId) {
        const legacyStored = lsRead<Partial<ColegioBanners> | null>(
          `banners_${legacySchool.legacyId}`,
          null
        );
        if (legacyStored) {
          return {
            superior: normalizeBannerSlides(legacyStored.superior),
            inferior: normalizeBannerSlides(legacyStored.inferior),
          };
        }
      }
      return buildLegacyFallback();
    }
    return {
      superior: normalizeBannerSlides(stored.superior),
      inferior: normalizeBannerSlides(stored.inferior),
    };
  }

  const cacheKey = `banners_${colegioId}`;
  if (!forceRefresh) {
    const cached = cacheRead<ColegioBanners>(cacheKey, CACHE_TTL_ADS_MS);
    if (cached) {
      return {
        superior: normalizeBannerSlides(cached.superior),
        inferior: normalizeBannerSlides(cached.inferior),
      };
    }
  }

  try {
    const [supSnap, infSnap] = await Promise.all([
      getDoc(doc(db, 'colegios', colegioId, 'publicidad', 'superior')),
      getDoc(doc(db, 'colegios', colegioId, 'publicidad', 'inferior')),
    ]);

    const legacy = buildLegacyFallback();
    let superior = supSnap.exists()
      ? normalizeBannerSlides((supSnap.data() as { items?: unknown }).items)
      : null;
    let inferior = infSnap.exists()
      ? normalizeBannerSlides((infSnap.data() as { items?: unknown }).items)
      : null;

    // Si se migró desde un ID antiguo y algún carrusel quedó vacío/sin documento, recuperar del ID anterior
    const legacyId = legacySchool?.legacyId?.trim();
    if (legacyId && legacyId !== colegioId) {
      if (!superior || superior.length === 0) {
        try {
          const oldSupSnap = await getDoc(doc(db, 'colegios', legacyId, 'publicidad', 'superior'));
          if (oldSupSnap.exists()) {
            const recovered = normalizeBannerSlides(
              (oldSupSnap.data() as { items?: unknown }).items
            );
            if (recovered.length > 0) {
              superior = recovered;
              void setDoc(doc(db, 'colegios', colegioId, 'publicidad', 'superior'), {
                items: recovered,
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          }
        } catch {
          // Ignore recovery read failure
        }
      }
      if (!inferior || inferior.length === 0) {
        try {
          const oldInfSnap = await getDoc(doc(db, 'colegios', legacyId, 'publicidad', 'inferior'));
          if (oldInfSnap.exists()) {
            const recovered = normalizeBannerSlides(
              (oldInfSnap.data() as { items?: unknown }).items
            );
            if (recovered.length > 0) {
              inferior = recovered;
              void setDoc(doc(db, 'colegios', colegioId, 'publicidad', 'inferior'), {
                items: recovered,
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          }
        } catch {
          // Ignore recovery read failure
        }
      }
    }

    const result: ColegioBanners = {
      superior: superior !== null ? superior : legacy.superior,
      inferior: inferior !== null ? inferior : legacy.inferior,
    };
    cacheWrite(cacheKey, result);
    return result;
  } catch (error) {
    console.warn('No se pudieron leer los banners del colegio:', error);
    const stale = cacheRead<ColegioBanners>(cacheKey, 24 * 60 * 60 * 1000);
    return stale || buildLegacyFallback();
  }
}

export async function saveColegioBanners(
  colegioId: string,
  input: {
    publicidadActiva: boolean;
    superior: BannerSlide[];
    inferior: BannerSlide[];
  }
): Promise<ColegioBanners> {
  const superior = normalizeBannerSlides(input.superior);
  const inferior = normalizeBannerSlides(input.inferior);

  for (const slide of [...superior, ...inferior]) {
    if (slide.imagen.length > 130000) {
      throw new Error('Una de las imágenes supera el tamaño máximo permitido (120 KB). Vuelve a subirla.');
    }
  }

  const result: ColegioBanners = { superior, inferior };

  if (!isFirebaseConfigured || colegioId === DEMO_SCHOOL_ID) {
    lsWrite(`banners_${colegioId}`, result);
    const list = lsRead<Colegio[]>('colegios', []);
    lsWrite(
      'colegios',
      list.map((c) =>
        c.id === colegioId
          ? {
              ...c,
              publicidadActiva: Boolean(input.publicidadActiva),
              bannerSuperiorImagen: '',
              bannerSuperiorUrl: '',
              bannerInferiorImagen: '',
              bannerInferiorUrl: '',
            }
          : c
      )
    );
    invalidateSchoolCache(colegioId);
    return result;
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'colegios', colegioId, 'publicidad', 'superior'), {
      items: superior,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'colegios', colegioId, 'publicidad', 'inferior'), {
      items: inferior,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'colegios', colegioId), {
      publicidadActiva: Boolean(input.publicidadActiva),
      bannerSuperiorImagen: '',
      bannerSuperiorUrl: '',
      bannerInferiorImagen: '',
      bannerInferiorUrl: '',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    invalidateSchoolCache(colegioId);
    cacheWrite(`banners_${colegioId}`, result);
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `colegios/${colegioId}/publicidad`);
  }
}

export async function saveColegioAds(
  id: string,
  ads: {
    publicidadActiva: boolean;
    bannerSuperiorImagen: string;
    bannerSuperiorUrl: string;
    bannerInferiorImagen: string;
    bannerInferiorUrl: string;
  }
): Promise<void> {
  await saveColegioBanners(id, {
    publicidadActiva: ads.publicidadActiva,
    superior: ads.bannerSuperiorImagen
      ? [{ imagen: ads.bannerSuperiorImagen, url: ads.bannerSuperiorUrl }]
      : [],
    inferior: ads.bannerInferiorImagen
      ? [{ imagen: ads.bannerInferiorImagen, url: ads.bannerInferiorUrl }]
      : [],
  });
}

export async function toggleColegioActivo(id: string, activo: boolean): Promise<void> {
  if (!isFirebaseConfigured) {
    const list = lsRead<Colegio[]>('colegios', []);
    lsWrite(
      'colegios',
      list.map((c) => (c.id === id ? { ...c, activo } : c))
    );
    invalidateSchoolCache(id);
    return;
  }

  try {
    await updateDoc(doc(db, 'colegios', id), {
      activo,
      updatedAt: serverTimestamp(),
    });
    invalidateSchoolCache(id);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `colegios/${id}`);
  }
}

export async function getColegioPinHints(colegioId: string): Promise<{
  direccion: string;
  junta: string;
  profesores: string;
} | null> {
  if (!isFirebaseConfigured) {
    const data = lsRead<Record<string, Omit<ColegioPines, 'updatedAt'>>>('pines', {})[colegioId];
    if (!data) return null;
    return {
      direccion: data.pinDireccionHint || '•••••',
      junta: data.pinJuntaHint || '•••••',
      profesores: data.pinProfesoresHint || '•••••',
    };
  }

  try {
    const snap = await getDoc(doc(db, 'colegios', colegioId, 'seguridad', 'pines'));
    if (!snap.exists()) return null;
    const data = snap.data() as ColegioPines;
    return {
      direccion: data.pinDireccionHint || '•••••',
      junta: data.pinJuntaHint || '•••••',
      profesores: data.pinProfesoresHint || '•••••',
    };
  } catch (error) {
    console.warn('Error leyendo pistas de PIN:', error);
    return null;
  }
}

export const DEMO_SCHOOL_ID = 'colegio-demo';

export async function verifyStaffPin(colegioId: string, pin: string): Promise<StaffRole | null> {
  const cleanPin = pin.trim();
  if (!/^[A-Za-z0-9]{5,24}$/.test(cleanPin)) return null;

  const checkHashes = async (data: ColegioPines | Omit<ColegioPines, 'updatedAt'>, legacyId?: string): Promise<StaffRole | null> => {
    const candidateIds = [colegioId];
    if (legacyId && legacyId !== colegioId) {
      candidateIds.push(legacyId);
    }
    for (const saltId of candidateIds) {
      const enteredHash = await hashSchoolPin(saltId, cleanPin);
      if (enteredHash === data.pinDireccionHash) return 'direccion';
      if (enteredHash === data.pinJuntaHash) return 'junta';
      if (enteredHash === data.pinProfesoresHash) return 'profesores';
    }
    return null;
  };

  if (!isFirebaseConfigured || colegioId === DEMO_SCHOOL_ID) {
    const data = lsRead<Record<string, Omit<ColegioPines, 'updatedAt'>>>('pines', {})[colegioId];
    if (!data) return null;
    const school = lsRead<Colegio[]>('colegios', []).find((c) => c.id === colegioId);
    return checkHashes(data, school?.legacyId);
  }

  try {
    const [pinSnap, schoolSnap] = await Promise.all([
      getDoc(doc(db, 'colegios', colegioId, 'seguridad', 'pines')),
      getDoc(doc(db, 'colegios', colegioId)),
    ]);
    if (!pinSnap.exists()) return null;
    const data = pinSnap.data() as ColegioPines;
    const legacyId = schoolSnap.exists()
      ? (schoolSnap.data() as Partial<Colegio>).legacyId
      : undefined;
    return checkHashes(data, legacyId);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `colegios/${colegioId}/seguridad/pines`);
  }
}

/* ============================================================================
 * COMUNICADOS (CON CACHE localStorage, SUBCOLECCION Y LIMPIEZA A 7 DIAS)
 * ============================================================================ */

interface LocalNotice {
  id: string;
  colegioId: string;
  titulo: string;
  emisor: NoticeIssuer;
  imagenCount: number;
  createdMs: number;
  expiresMs: number;
  images: string[];
}

function hydrateComunicados(items: SerializedComunicado[]): Comunicado[] {
  const nowMs = Date.now();
  return items
    .filter((n) => n.expiresMs > nowMs)
    .sort((a, b) => b.createdMs - a.createdMs)
    .map((n) => ({
      id: n.id,
      colegioId: n.colegioId,
      titulo: n.titulo,
      emisor: n.emisor,
      imagenCount: n.imagenCount,
      fechaCreacion: tsFromMs(n.createdMs),
      fechaExpiracion: tsFromMs(n.expiresMs),
    }));
}

export async function listActiveComunicadosAndCleanup(
  colegioId: string,
  forceRefresh = false
): Promise<Comunicado[]> {
  if (!isFirebaseConfigured || colegioId === DEMO_SCHOOL_ID) {
    const all = lsRead<LocalNotice[]>(`comunicados_${colegioId}`, []);
    const nowMs = Date.now();
    const active = all.filter((n) => n.expiresMs > nowMs);
    if (active.length !== all.length) {
      lsWrite(`comunicados_${colegioId}`, active);
    }
    return hydrateComunicados(active);
  }

  const cacheKey = `comunicados_${colegioId}`;
  if (!forceRefresh) {
    const cached = cacheRead<SerializedComunicado[]>(cacheKey, CACHE_TTL_NOTICES_MS);
    if (cached) {
      return hydrateComunicados(cached);
    }
  }

  const path = `colegios/${colegioId}/comunicados`;
  try {
    const q = query(
      collection(db, 'colegios', colegioId, 'comunicados'),
      where('colegioId', '==', colegioId),
      orderBy('fechaCreacion', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    const nowMs = Date.now();
    const activeSerialized: SerializedComunicado[] = [];
    const expiredIds: string[] = [];

    for (const d of snap.docs) {
      const data = d.data() as Omit<Comunicado, 'id'>;
      const createdMs = data.fechaCreacion?.toMillis?.() ?? nowMs;
      const expiresMs = data.fechaExpiracion?.toMillis?.() ?? nowMs + SEVEN_DAYS_MS;
      if (expiresMs <= nowMs) {
        expiredIds.push(d.id);
      } else {
        activeSerialized.push({
          id: d.id,
          colegioId: data.colegioId,
          titulo: data.titulo,
          emisor: data.emisor,
          imagenCount: data.imagenCount,
          createdMs,
          expiresMs,
        });
      }
    }

    cacheWrite(cacheKey, activeSerialized);

    if (expiredIds.length > 0) {
      void cleanupExpiredComunicados(colegioId, expiredIds);
    }

    return hydrateComunicados(activeSerialized);
  } catch (error) {
    const stale = cacheRead<SerializedComunicado[]>(cacheKey, 24 * 60 * 60 * 1000);
    if (stale) return hydrateComunicados(stale);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function cleanupExpiredComunicados(colegioId: string, expiredIds: string[]): Promise<void> {
  for (const comunicadoId of expiredIds) {
    try {
      await deleteComunicado(colegioId, comunicadoId);
    } catch (err) {
      console.warn(`Limpieza diferida de comunicado ${comunicadoId}:`, err);
    }
  }
}

export async function createComunicado(input: {
  colegioId: string;
  titulo: string;
  emisor: NoticeIssuer;
  imagenesBase64: string[];
}): Promise<string> {
  const imgs = input.imagenesBase64.slice(0, 2);
  if (imgs.length === 0) {
    throw new Error('Debes adjuntar al menos 1 imagen para publicar el comunicado.');
  }

  if (!isFirebaseConfigured) {
    const id = `com-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = Date.now();
    const all = lsRead<LocalNotice[]>(`comunicados_${input.colegioId}`, []);
    lsWrite(`comunicados_${input.colegioId}`, [
      {
        id,
        colegioId: input.colegioId,
        titulo: input.titulo.trim().slice(0, 140),
        emisor: input.emisor,
        imagenCount: imgs.length,
        createdMs: now,
        expiresMs: now + SEVEN_DAYS_MS,
        images: imgs,
      },
      ...all,
    ]);
    cacheRemove(`comunicados_${input.colegioId}`);
    return id;
  }

  const comunicadoRef = doc(collection(db, 'colegios', input.colegioId, 'comunicados'));
  const expiresAt = Timestamp.fromMillis(Date.now() + SEVEN_DAYS_MS);

  try {
    const batch = writeBatch(db);
    batch.set(comunicadoRef, {
      colegioId: input.colegioId,
      titulo: input.titulo.trim().slice(0, 140),
      emisor: input.emisor,
      imagenCount: imgs.length,
      fechaCreacion: serverTimestamp(),
      fechaExpiracion: expiresAt,
    });

    imgs.forEach((base64, idx) => {
      const imgRef = doc(
        collection(db, 'colegios', input.colegioId, 'comunicados', comunicadoRef.id, 'comunicados_imagenes')
      );
      batch.set(imgRef, {
        colegioId: input.colegioId,
        comunicadoId: comunicadoRef.id,
        orden: idx,
        imagenBase64: base64.slice(0, 750000),
        fechaExpiracion: expiresAt,
      });
    });

    await batch.commit();
    cacheRemove(`comunicados_${input.colegioId}`);
    return comunicadoRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `colegios/${input.colegioId}/comunicados`);
  }
}

export async function loadComunicadoImages(
  colegioId: string,
  comunicadoId: string
): Promise<ComunicadoImagen[]> {
  const cached = imagesCache.get(comunicadoId);
  if (cached) return cached;

  if (!isFirebaseConfigured) {
    const match = lsRead<LocalNotice[]>(`comunicados_${colegioId}`, []).find(
      (n) => n.id === comunicadoId
    );
    const items = (match?.images || []).map((img, idx) => ({
      id: `${comunicadoId}-img-${idx}`,
      colegioId,
      comunicadoId,
      orden: idx,
      imagenBase64: img,
      fechaExpiracion: match ? tsFromMs(match.expiresMs) : null,
    }));
    imagesCache.set(comunicadoId, items);
    return items;
  }

  const path = `colegios/${colegioId}/comunicados/${comunicadoId}/comunicados_imagenes`;
  try {
    const q = query(
      collection(db, 'colegios', colegioId, 'comunicados', comunicadoId, 'comunicados_imagenes'),
      where('colegioId', '==', colegioId),
      where('comunicadoId', '==', comunicadoId),
      limit(4)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ComunicadoImagen, 'id'>) }))
      .sort((a, b) => a.orden - b.orden);
    imagesCache.set(comunicadoId, items);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteComunicado(colegioId: string, comunicadoId: string): Promise<void> {
  if (!isFirebaseConfigured) {
    const all = lsRead<LocalNotice[]>(`comunicados_${colegioId}`, []);
    lsWrite(
      `comunicados_${colegioId}`,
      all.filter((n) => n.id !== comunicadoId)
    );
    clearNoticeImageCache(comunicadoId);
    cacheRemove(`comunicados_${colegioId}`);
    return;
  }

  const path = `colegios/${colegioId}/comunicados/${comunicadoId}`;
  try {
    const imgQ = query(
      collection(db, 'colegios', colegioId, 'comunicados', comunicadoId, 'comunicados_imagenes'),
      where('colegioId', '==', colegioId),
      where('comunicadoId', '==', comunicadoId),
      limit(5)
    );
    const imgSnap = await getDocs(imgQ);
    const batch = writeBatch(db);
    imgSnap.docs.forEach((imgDoc) => batch.delete(imgDoc.ref));
    batch.delete(doc(db, 'colegios', colegioId, 'comunicados', comunicadoId));
    await batch.commit();
    clearNoticeImageCache(comunicadoId);
    cacheRemove(`comunicados_${colegioId}`);
  } catch (error) {
    try {
      await deleteDoc(doc(db, 'colegios', colegioId, 'comunicados', comunicadoId));
      clearNoticeImageCache(comunicadoId);
      cacheRemove(`comunicados_${colegioId}`);
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.DELETE, path);
    }
  }
}

/* ============================================================================
 * LICENCIAS (SOLICITUDES DE PADRES)
 * ============================================================================ */

interface LocalLicencia {
  id: string;
  colegioId: string;
  estudiante: string;
  curso: string;
  motivo: LeaveReason;
  dias: LeaveDays;
  celular: string;
  respaldoBase64?: string;
  createdMs: number;
}

export async function createLicencia(input: {
  colegioId: string;
  estudiante: string;
  curso: string;
  motivo: LeaveReason;
  dias: LeaveDays;
  celular: string;
  respaldoBase64?: string;
}): Promise<void> {
  const cleanRespaldo = (input.respaldoBase64 || '').slice(0, 440000);

  if (!isFirebaseConfigured || input.colegioId === DEMO_SCHOOL_ID) {
    const list = lsRead<LocalLicencia[]>(`licencias_${input.colegioId}`, []);
    lsWrite(`licencias_${input.colegioId}`, [
      {
        id: `lic-${Date.now()}`,
        colegioId: input.colegioId,
        estudiante: input.estudiante.trim().slice(0, 120),
        curso: input.curso.trim().slice(0, 80),
        motivo: input.motivo,
        dias: input.dias,
        celular: input.celular.trim().slice(0, 30),
        ...(cleanRespaldo ? { respaldoBase64: cleanRespaldo } : {}),
        createdMs: Date.now(),
      },
      ...list,
    ]);
    return;
  }

  const path = `colegios/${input.colegioId}/licencias`;
  try {
    const payload: Record<string, unknown> = {
      colegioId: input.colegioId,
      estudiante: input.estudiante.trim().slice(0, 120),
      curso: input.curso.trim().slice(0, 80),
      motivo: input.motivo,
      dias: input.dias,
      celular: input.celular.trim().slice(0, 30),
      fechaCreacion: serverTimestamp(),
    };
    if (cleanRespaldo) {
      payload.respaldoBase64 = cleanRespaldo;
    }
    await addDoc(collection(db, 'colegios', input.colegioId, 'licencias'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listLicencias(colegioId: string): Promise<Licencia[]> {
  if (!isFirebaseConfigured || colegioId === DEMO_SCHOOL_ID) {
    return lsRead<LocalLicencia[]>(`licencias_${colegioId}`, [])
      .sort((a, b) => b.createdMs - a.createdMs)
      .map((l) => ({
        id: l.id,
        colegioId: l.colegioId,
        estudiante: l.estudiante,
        curso: l.curso,
        motivo: l.motivo,
        dias: l.dias,
        celular: l.celular,
        respaldoBase64: l.respaldoBase64 || undefined,
        fechaCreacion: tsFromMs(l.createdMs),
      }));
  }

  const path = `colegios/${colegioId}/licencias`;
  try {
    const q = query(
      collection(db, 'colegios', colegioId, 'licencias'),
      where('colegioId', '==', colegioId),
      orderBy('fechaCreacion', 'desc'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Licencia, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/* ============================================================================
 * ASISTENCIAS QR
 * ============================================================================ */

interface LocalAsistencia {
  id: string;
  colegioId: string;
  tutor: string;
  estudiante: string;
  curso: string;
  createdMs: number;
}

export async function createAsistencia(input: {
  colegioId: string;
  tutor: string;
  estudiante: string;
  curso: string;
}): Promise<void> {
  if (!isFirebaseConfigured || input.colegioId === DEMO_SCHOOL_ID) {
    const list = lsRead<LocalAsistencia[]>(`asistencias_${input.colegioId}`, []);
    lsWrite(`asistencias_${input.colegioId}`, [
      {
        id: `asi-${Date.now()}`,
        colegioId: input.colegioId,
        tutor: input.tutor.trim().slice(0, 120),
        estudiante: input.estudiante.trim().slice(0, 120),
        curso: input.curso.trim().slice(0, 80),
        createdMs: Date.now(),
      },
      ...list,
    ]);
    return;
  }

  const path = `colegios/${input.colegioId}/asistencias`;
  try {
    await addDoc(collection(db, 'colegios', input.colegioId, 'asistencias'), {
      colegioId: input.colegioId,
      tutor: input.tutor.trim().slice(0, 120),
      estudiante: input.estudiante.trim().slice(0, 120),
      curso: input.curso.trim().slice(0, 80),
      fechaCreacion: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listAsistencias(colegioId: string): Promise<Asistencia[]> {
  if (!isFirebaseConfigured || colegioId === DEMO_SCHOOL_ID) {
    return lsRead<LocalAsistencia[]>(`asistencias_${colegioId}`, [])
      .sort((a, b) => b.createdMs - a.createdMs)
      .map((a) => ({
        id: a.id,
        colegioId: a.colegioId,
        tutor: a.tutor,
        estudiante: a.estudiante,
        curso: a.curso,
        fechaCreacion: tsFromMs(a.createdMs),
      }));
  }

  const path = `colegios/${colegioId}/asistencias`;
  try {
    const q = query(
      collection(db, 'colegios', colegioId, 'asistencias'),
      where('colegioId', '==', colegioId),
      orderBy('fechaCreacion', 'desc'),
      limit(250)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Asistencia, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/* ============================================================================
 * UTILIDAD DE EJEMPLO (SOLO POR ACCION EXPLICITA DEL ADMIN MASTER)
 * ============================================================================ */

export async function createSampleSchoolFromAdmin(): Promise<Colegio> {
  return createColegio({
    nombre: 'Unidad Educativa San Martín',
    ciudad: 'La Paz',
    escudo: '',
    cursos: [
      '1ro Primaria A',
      '1ro Primaria B',
      '2do Primaria A',
      '3ro Primaria A',
      '4to Primaria A',
      '5to Primaria A',
      '6to Primaria A',
      '1ro Secundaria A',
      '2do Secundaria A',
      '3ro Secundaria A',
      '4to Secundaria A',
      '5to Secundaria A',
      '6to Secundaria A',
    ],
    activo: true,
    pinDireccion: 'Dir2026A',
    pinJunta: 'Jun2026B',
    pinProfesores: 'Pro2026C',
  });
}
