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
  DEFAULT_AD_CONFIG,
  type Asistencia,
  type Colegio,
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
import { hashSchoolPin, slugifySchoolId } from '../utils/media';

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
    };
  }

  if (!forceRefresh) {
    const cached = cacheRead<GlobalAdConfig>('publicidad', CACHE_TTL_ADS_MS);
    if (cached) {
      return {
        ...DEFAULT_AD_CONFIG,
        ...cached,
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
      updatedAt: null,
    };
    cacheWrite('publicidad', normalized);
    return normalized;
  } catch (error) {
    console.warn('No se pudo leer configuración de publicidad:', error);
    const stale = cacheRead<GlobalAdConfig>('publicidad', 24 * 60 * 60 * 1000);
    return stale ? { ...DEFAULT_AD_CONFIG, ...stale } : { ...DEFAULT_AD_CONFIG };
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

export async function listColegios(onlyActive = false, forceRefresh = false): Promise<Colegio[]> {
  if (!isFirebaseConfigured) {
    const items = lsRead<Colegio[]>('colegios', []);
    return (onlyActive ? items.filter((c) => c.activo) : items).sort((a, b) =>
      a.nombre.localeCompare(b.nombre)
    );
  }

  const cacheKey = onlyActive ? 'colegios_active' : 'colegios_all';
  if (!forceRefresh) {
    const cached = cacheRead<Colegio[]>(cacheKey, CACHE_TTL_SCHOOLS_MS);
    if (cached) return cached;
  }

  try {
    const q = query(collection(db, 'colegios'), orderBy('nombre', 'asc'), limit(100));
    const snap = await getDocs(q);
    const allItems: Colegio[] = snap.docs.map((d) => {
      const raw = d.data() as Omit<Colegio, 'id'>;
      return {
        id: d.id,
        nombre: raw.nombre,
        ciudad: raw.ciudad || '',
        escudo: raw.escudo || '',
        cursos: Array.isArray(raw.cursos) ? raw.cursos : [],
        activo: Boolean(raw.activo),
      };
    });
    const activeItems = allItems.filter((c) => c.activo);
    cacheWrite('colegios_all', allItems);
    cacheWrite('colegios_active', activeItems);
    return onlyActive ? activeItems : allItems;
  } catch (error) {
    const stale = cacheRead<Colegio[]>(cacheKey, 24 * 60 * 60 * 1000);
    if (stale) return stale;
    handleFirestoreError(error, OperationType.LIST, 'colegios');
  }
}

export async function getColegioById(
  colegioId: string,
  forceRefresh = false
): Promise<Colegio | null> {
  if (!isFirebaseConfigured) {
    return lsRead<Colegio[]>('colegios', []).find((c) => c.id === colegioId) || null;
  }

  const cacheKey = `colegio_${colegioId}`;
  if (!forceRefresh) {
    const cachedSingle = cacheRead<Colegio>(cacheKey, CACHE_TTL_SCHOOLS_MS);
    if (cachedSingle) return cachedSingle;

    const cachedAll = cacheRead<Colegio[]>('colegios_all', CACHE_TTL_SCHOOLS_MS);
    const hit = cachedAll?.find((c) => c.id === colegioId);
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
    const raw = snap.data() as Omit<Colegio, 'id'>;
    const item: Colegio = {
      id: snap.id,
      nombre: raw.nombre,
      ciudad: raw.ciudad || '',
      escudo: raw.escudo || '',
      cursos: Array.isArray(raw.cursos) ? raw.cursos : [],
      activo: Boolean(raw.activo),
    };
    cacheWrite(cacheKey, item);
    return item;
  } catch (error) {
    const stale = cacheRead<Colegio>(cacheKey, 24 * 60 * 60 * 1000);
    if (stale) return stale;
    handleFirestoreError(error, OperationType.GET, `colegios/${colegioId}`);
  }
}

function maskPinHint(pin: string): string {
  const clean = pin.trim();
  if (clean.length < 2) return '•••••';
  return `•••${clean.slice(-2)}`;
}

export async function createColegio(input: {
  nombre: string;
  ciudad: string;
  escudo: string;
  cursos: string[];
  activo: boolean;
  pinDireccion: string;
  pinJunta: string;
  pinProfesores: string;
}): Promise<Colegio> {
  const id = slugifySchoolId(input.nombre);
  const cursosClean = input.cursos
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 40);

  const [hDir, hJun, hPro] = await Promise.all([
    hashSchoolPin(id, input.pinDireccion),
    hashSchoolPin(id, input.pinJunta),
    hashSchoolPin(id, input.pinProfesores),
  ]);

  const schoolObj: Colegio = {
    id,
    nombre: input.nombre.trim().slice(0, 120),
    ciudad: input.ciudad.trim().slice(0, 80),
    escudo: (input.escudo || '').slice(0, 180000),
    cursos: cursosClean,
    activo: input.activo,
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
    pinDireccion?: string;
    pinJunta?: string;
    pinProfesores?: string;
  }
): Promise<void> {
  const cursosClean = input.cursos
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 40);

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
          : existing?.pinDireccionHash || (await hashSchoolPin(id, '00000')),
        pinJuntaHash: input.pinJunta
          ? await hashSchoolPin(id, input.pinJunta)
          : existing?.pinJuntaHash || (await hashSchoolPin(id, '00000')),
        pinProfesoresHash: input.pinProfesores
          ? await hashSchoolPin(id, input.pinProfesores)
          : existing?.pinProfesoresHash || (await hashSchoolPin(id, '00000')),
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
      updatedAt: serverTimestamp(),
    });

    if (hasPinUpdate) {
      const existingSnap = await getDoc(doc(db, 'colegios', id, 'seguridad', 'pines'));
      const existing = existingSnap.exists() ? (existingSnap.data() as ColegioPines) : null;

      const pinDireccionHash = input.pinDireccion
        ? await hashSchoolPin(id, input.pinDireccion)
        : existing?.pinDireccionHash || (await hashSchoolPin(id, '00000'));
      const pinJuntaHash = input.pinJunta
        ? await hashSchoolPin(id, input.pinJunta)
        : existing?.pinJuntaHash || (await hashSchoolPin(id, '00000'));
      const pinProfesoresHash = input.pinProfesores
        ? await hashSchoolPin(id, input.pinProfesores)
        : existing?.pinProfesoresHash || (await hashSchoolPin(id, '00000'));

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
  if (!/^\d{5}$/.test(cleanPin)) return null;

  if (!isFirebaseConfigured || colegioId === DEMO_SCHOOL_ID) {
    const data = lsRead<Record<string, Omit<ColegioPines, 'updatedAt'>>>('pines', {})[colegioId];
    if (!data) return null;
    const enteredHash = await hashSchoolPin(colegioId, cleanPin);
    if (enteredHash === data.pinDireccionHash) return 'direccion';
    if (enteredHash === data.pinJuntaHash) return 'junta';
    if (enteredHash === data.pinProfesoresHash) return 'profesores';
    return null;
  }

  try {
    const [snap, enteredHash] = await Promise.all([
      getDoc(doc(db, 'colegios', colegioId, 'seguridad', 'pines')),
      hashSchoolPin(colegioId, cleanPin),
    ]);
    if (!snap.exists()) return null;
    const data = snap.data() as ColegioPines;
    if (enteredHash === data.pinDireccionHash) return 'direccion';
    if (enteredHash === data.pinJuntaHash) return 'junta';
    if (enteredHash === data.pinProfesoresHash) return 'profesores';
    return null;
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
    pinDireccion: '12345',
    pinJunta: '23456',
    pinProfesores: '34567',
  });
}
