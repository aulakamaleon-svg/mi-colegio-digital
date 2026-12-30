import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  CalendarDays,
  Copy,
  ImagePlus,
  KeyRound,
  Link2,
  Loader2,
  LogOut,
  Megaphone,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ADMIN_MASTER_PASSWORD_HASH, isFirebaseConfigured } from '../firebaseConfig';
import {
  createColegio,
  createSampleSchoolFromAdmin,
  getColegioBanners,
  getColegioPinHints,
  getGlobalAdConfig,
  listActiveComunicadosAndCleanup,
  listColegios,
  migrateLegacySchoolIds,
  saveColegioBanners,
  saveGlobalAdConfig,
  toggleColegioActivo,
  toggleColegioQr,
  updateColegio,
} from '../services/firestoreService';
import {
  BANNER_SLOT_COUNT,
  createEmptyBannerSlots,
  DEFAULT_AD_CONFIG,
  DEFAULT_SAMPLE_BANNERS,
  type BannerSlide,
  type Colegio,
  type ColegioBanners,
  type GlobalAdConfig,
} from '../types';
import {
  compressImageToJpegBase64,
  generateAlphanumericKey,
  hashText,
  isValidAlphanumericKey,
  isValidImageSrc,
  isValidSafeUrl,
} from '../utils/media';
import { BannerSlotsEditor } from './BannerSlotsEditor';
import { SchoolCrest } from './SchoolCrest';

interface AdminMasterPanelProps {
  onExit: () => void;
  onDataChanged: () => void;
  onAdsUpdated?: (config: GlobalAdConfig) => void;
}

const DEFAULT_COURSES_TEXT = [
  '1ro Primaria A',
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
].join('\n');

async function copyTextSafe(text: string): Promise<void> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // Fallback below
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
}

function padSlides(items?: BannerSlide[]): BannerSlide[] {
  return Array.from({ length: BANNER_SLOT_COUNT }, (_, idx) => ({
    imagen: items?.[idx]?.imagen || '',
    url: items?.[idx]?.url || '',
  }));
}

function hasAnySlideImage(items: BannerSlide[]): boolean {
  return items.some((s) => Boolean(s.imagen.trim()));
}

function validateSlides(slides: BannerSlide[]): string | null {
  for (let i = 0; i < slides.length; i += 1) {
    const img = slides[i]?.imagen?.trim() || '';
    const link = slides[i]?.url?.trim() || '';
    if (img && !isValidImageSrc(img)) {
      return `Imagen ${i + 1}: debe ser una URL válida (https://...) o un archivo subido.`;
    }
    if (link && !isValidSafeUrl(link)) {
      return `Imagen ${i + 1}: el enlace de destino debe iniciar con https:// o http://`;
    }
  }
  return null;
}

export const AdminMasterPanel: React.FC<AdminMasterPanelProps> = ({
  onExit,
  onDataChanged,
  onAdsUpdated,
}) => {
  const onDataChangedRef = useRef(onDataChanged);
  useEffect(() => {
    onDataChangedRef.current = onDataChanged;
  }, [onDataChanged]);

  const [masterPassword, setMasterPassword] = useState('');
  const [masterUnlocked, setMasterUnlocked] = useState(false);
  const [verifyingPassword, setVerifyingPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [colegios, setColegios] = useState<Colegio[]>([]);
  const [loadingSchools, setLoadingSchools] = useState(false);
  const [pinHintsMap, setPinHintsMap] = useState<
    Record<string, { direccion: string; junta: string; profesores: string }>
  >({});
  const [bannersMap, setBannersMap] = useState<Record<string, ColegioBanners>>({});

  // Configuración general global (Gestión escolar + Interruptor Asistencia QR)
  const [adConfig, setAdConfig] = useState<GlobalAdConfig>({ ...DEFAULT_AD_CONFIG });
  const [savingSettings, setSavingSettings] = useState(false);
  const [seedingSample, setSeedingSample] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [adminToast, setAdminToast] = useState<string | null>(null);

  // School modal (Crear / Editar colegio con claves alfanuméricas + publicidad individual 5x2)
  const [showSchoolModal, setShowSchoolModal] = useState(false);
  const [editingSchool, setEditingSchool] = useState<Colegio | null>(null);
  const [nombre, setNombre] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [escudo, setEscudo] = useState('');
  const [cursosText, setCursosText] = useState(DEFAULT_COURSES_TEXT);
  const [activo, setActivo] = useState(true);
  const [schoolQrActivo, setSchoolQrActivo] = useState(false);
  const [pinDireccion, setPinDireccion] = useState('');
  const [pinJunta, setPinJunta] = useState('');
  const [pinProfesores, setPinProfesores] = useState('');
  const [schoolPublicidadActiva, setSchoolPublicidadActiva] = useState(true);
  const [schoolSuperiorSlides, setSchoolSuperiorSlides] = useState<BannerSlide[]>(
    createEmptyBannerSlots()
  );
  const [schoolInferiorSlides, setSchoolInferiorSlides] = useState<BannerSlide[]>(
    createEmptyBannerSlots()
  );
  const [savingSchool, setSavingSchool] = useState(false);
  const [schoolError, setSchoolError] = useState<string | null>(null);

  // Dedicated quick modal for per-school advertising (5 slots top + 5 slots bottom)
  const [adsSchool, setAdsSchool] = useState<Colegio | null>(null);
  const [qPubActiva, setQPubActiva] = useState(true);
  const [qSuperiorSlides, setQSuperiorSlides] = useState<BannerSlide[]>(createEmptyBannerSlots());
  const [qInferiorSlides, setQInferiorSlides] = useState<BannerSlide[]>(createEmptyBannerSlots());
  const [savingQuickAds, setSavingQuickAds] = useState(false);
  const [quickAdsError, setQuickAdsError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setAdminToast(msg);
    window.setTimeout(() => setAdminToast(null), 3200);
  };

  const loadSchools = useCallback(async () => {
    setLoadingSchools(true);
    try {
      const migrated = await migrateLegacySchoolIds();
      if (migrated.length > 0) {
        const summary = migrated.map((m) => `${m.nombre} → ${m.to}`).join(', ');
        showToast(`ID actualizado: ${summary}`);
        onDataChangedRef.current();
      }
      const list = await listColegios(false, true);
      setColegios(list);
      const [hintEntries, bannerEntries] = await Promise.all([
        Promise.all(list.map(async (c) => [c.id, await getColegioPinHints(c.id)] as const)),
        Promise.all(list.map(async (c) => [c.id, await getColegioBanners(c.id, c, true)] as const)),
      ]);
      const hMap: Record<string, { direccion: string; junta: string; profesores: string }> = {};
      hintEntries.forEach(([id, hints]) => {
        if (hints) hMap[id] = hints;
      });
      setPinHintsMap(hMap);

      const bMap: Record<string, ColegioBanners> = {};
      bannerEntries.forEach(([id, banners]) => {
        bMap[id] = banners;
      });
      setBannersMap(bMap);
    } finally {
      setLoadingSchools(false);
    }
  }, []);

  const loadPlatformSettings = useCallback(async () => {
    try {
      const cfg = await getGlobalAdConfig(true);
      setAdConfig(cfg);
    } catch {
      // Keep default state
    }
  }, []);

  useEffect(() => {
    if (!masterUnlocked) return;
    void loadSchools();
    void loadPlatformSettings();
  }, [masterUnlocked, loadSchools, loadPlatformSettings]);

  const handleCopySchoolLink = async (schoolId: string) => {
    const url = `${window.location.origin}/?colegio=${schoolId}`;
    await copyTextSafe(url);
    showToast(`Enlace copiado: ${url}`);
  };

  const handleVerifyMasterPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!masterPassword) {
      setAuthError('Ingresa la contraseña.');
      return;
    }
    setVerifyingPassword(true);
    try {
      const digest = await hashText(masterPassword);
      if (digest !== ADMIN_MASTER_PASSWORD_HASH) {
        setAuthError('Contraseña incorrecta.');
        setMasterPassword('');
        return;
      }
      setMasterUnlocked(true);
      setMasterPassword('');
    } catch {
      setAuthError('No se pudo verificar.');
    } finally {
      setVerifyingPassword(false);
    }
  };

  const handleExit = () => {
    setMasterUnlocked(false);
    setMasterPassword('');
    setAuthError(null);
    onExit();
  };

  const openCreateSchool = () => {
    setEditingSchool(null);
    setNombre('');
    setCiudad('');
    setEscudo('');
    setCursosText(DEFAULT_COURSES_TEXT);
    setActivo(true);
    setSchoolQrActivo(false);
    setPinDireccion(generateAlphanumericKey(8));
    setPinJunta(generateAlphanumericKey(8));
    setPinProfesores(generateAlphanumericKey(8));
    setSchoolPublicidadActiva(true);
    setSchoolSuperiorSlides(createEmptyBannerSlots());
    setSchoolInferiorSlides(createEmptyBannerSlots());
    setSchoolError(null);
    setShowSchoolModal(true);
  };

  const openEditSchool = (school: Colegio) => {
    setEditingSchool(school);
    setNombre(school.nombre);
    setCiudad(school.ciudad || '');
    setEscudo(school.escudo || '');
    setCursosText(school.cursos.join('\n'));
    setActivo(school.activo);
    setSchoolQrActivo(Boolean(school.qrActivo));
    setPinDireccion('');
    setPinJunta('');
    setPinProfesores('');
    setSchoolPublicidadActiva(school.publicidadActiva !== false);
    const cached = bannersMap[school.id];
    setSchoolSuperiorSlides(padSlides(cached?.superior));
    setSchoolInferiorSlides(padSlides(cached?.inferior));
    setSchoolError(null);
    setShowSchoolModal(true);
    if (!cached) {
      void getColegioBanners(school.id, school, true).then((loaded) => {
        setBannersMap((prev) => ({ ...prev, [school.id]: loaded }));
        setSchoolSuperiorSlides(padSlides(loaded.superior));
        setSchoolInferiorSlides(padSlides(loaded.inferior));
      });
    }
  };

  const openSchoolAdsModal = (school: Colegio) => {
    setAdsSchool(school);
    setQPubActiva(school.publicidadActiva !== false);
    const cached = bannersMap[school.id];
    setQSuperiorSlides(padSlides(cached?.superior));
    setQInferiorSlides(padSlides(cached?.inferior));
    setQuickAdsError(null);
    if (!cached) {
      void getColegioBanners(school.id, school, true).then((loaded) => {
        setBannersMap((prev) => ({ ...prev, [school.id]: loaded }));
        setQSuperiorSlides(padSlides(loaded.superior));
        setQInferiorSlides(padSlides(loaded.inferior));
      });
    }
  };

  const handleCrestFile = async (file: File | null) => {
    if (!file) return;
    try {
      const compressed = await compressImageToJpegBase64(file, 320, 0.75, 118_000);
      setEscudo(compressed);
    } catch {
      setSchoolError('Error al procesar la imagen del escudo.');
    }
  };

  const handleGenerateAllKeys = () => {
    let k1 = generateAlphanumericKey(8);
    let k2 = generateAlphanumericKey(8);
    while (k2 === k1) k2 = generateAlphanumericKey(8);
    let k3 = generateAlphanumericKey(8);
    while (k3 === k1 || k3 === k2) k3 = generateAlphanumericKey(8);
    setPinDireccion(k1);
    setPinJunta(k2);
    setPinProfesores(k3);
    setSchoolError(null);
  };

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setSchoolError(null);

    if (nombre.trim().length < 2) {
      setSchoolError('Ingresa el nombre del colegio.');
      return;
    }

    const cursos = cursosText
      .split('\n')
      .map((c) => c.trim())
      .filter(Boolean);

    if (cursos.length === 0) {
      setSchoolError('Agrega al menos un curso.');
      return;
    }

    const cleanDir = pinDireccion.trim();
    const cleanJun = pinJunta.trim();
    const cleanPro = pinProfesores.trim();

    if (!editingSchool) {
      if (
        !isValidAlphanumericKey(cleanDir) ||
        !isValidAlphanumericKey(cleanJun) ||
        !isValidAlphanumericKey(cleanPro)
      ) {
        setSchoolError(
          'Las 3 claves deben tener mínimo 8 caracteres alfanuméricos con mayúsculas, minúsculas y números (ej. Edu2026A).'
        );
        return;
      }
      if (new Set([cleanDir, cleanJun, cleanPro]).size !== 3) {
        setSchoolError('Las 3 claves deben ser diferentes.');
        return;
      }
    } else {
      if (cleanDir && !isValidAlphanumericKey(cleanDir)) {
        setSchoolError(
          'Clave Dirección inválida: mínimo 8 caracteres con mayúsculas, minúsculas y números.'
        );
        return;
      }
      if (cleanJun && !isValidAlphanumericKey(cleanJun)) {
        setSchoolError(
          'Clave Junta inválida: mínimo 8 caracteres con mayúsculas, minúsculas y números.'
        );
        return;
      }
      if (cleanPro && !isValidAlphanumericKey(cleanPro)) {
        setSchoolError(
          'Clave Profesores inválida: mínimo 8 caracteres con mayúsculas, minúsculas y números.'
        );
        return;
      }
    }

    const supErr = validateSlides(schoolSuperiorSlides);
    if (supErr) {
      setSchoolError(`Banner Superior · ${supErr}`);
      return;
    }
    const infErr = validateSlides(schoolInferiorSlides);
    if (infErr) {
      setSchoolError(`Banner Inferior · ${infErr}`);
      return;
    }

    setSavingSchool(true);
    try {
      let targetSchoolId: string;
      if (editingSchool) {
        targetSchoolId = editingSchool.id;
        await updateColegio(editingSchool.id, {
          nombre,
          ciudad,
          escudo,
          cursos,
          activo,
          qrActivo: schoolQrActivo,
          publicidadActiva: schoolPublicidadActiva,
          bannerSuperiorImagen: '',
          bannerSuperiorUrl: '',
          bannerInferiorImagen: '',
          bannerInferiorUrl: '',
          pinDireccion: cleanDir || undefined,
          pinJunta: cleanJun || undefined,
          pinProfesores: cleanPro || undefined,
        });
      } else {
        const created = await createColegio({
          nombre,
          ciudad,
          escudo,
          cursos,
          activo,
          qrActivo: schoolQrActivo,
          publicidadActiva: schoolPublicidadActiva,
          bannerSuperiorImagen: '',
          bannerSuperiorUrl: '',
          bannerInferiorImagen: '',
          bannerInferiorUrl: '',
          pinDireccion: cleanDir,
          pinJunta: cleanJun,
          pinProfesores: cleanPro,
        });
        targetSchoolId = created.id;
      }

      const savedBanners = await saveColegioBanners(targetSchoolId, {
        publicidadActiva: schoolPublicidadActiva,
        superior: schoolSuperiorSlides,
        inferior: schoolInferiorSlides,
      });
      setBannersMap((prev) => ({ ...prev, [targetSchoolId]: savedBanners }));
      showToast(editingSchool ? 'Colegio actualizado' : 'Colegio creado con claves alfanuméricas');
      setShowSchoolModal(false);
      await loadSchools();
      onDataChanged();
    } catch (err) {
      setSchoolError(
        err instanceof Error ? err.message : 'Error al guardar. Revisa tu conexión.'
      );
    } finally {
      setSavingSchool(false);
    }
  };

  const handleSaveQuickAds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adsSchool) return;
    setQuickAdsError(null);

    const supErr = validateSlides(qSuperiorSlides);
    if (supErr) {
      setQuickAdsError(`Banner Superior · ${supErr}`);
      return;
    }
    const infErr = validateSlides(qInferiorSlides);
    if (infErr) {
      setQuickAdsError(`Banner Inferior · ${infErr}`);
      return;
    }

    setSavingQuickAds(true);
    try {
      const savedBanners = await saveColegioBanners(adsSchool.id, {
        publicidadActiva: qPubActiva,
        superior: qSuperiorSlides,
        inferior: qInferiorSlides,
      });
      setBannersMap((prev) => ({ ...prev, [adsSchool.id]: savedBanners }));
      setAdsSchool(null);
      await loadSchools();
      onDataChanged();
      showToast('Publicidad exclusiva actualizada');
    } catch (err) {
      setQuickAdsError(
        err instanceof Error ? err.message : 'No se pudo guardar la publicidad.'
      );
    } finally {
      setSavingQuickAds(false);
    }
  };

  const handleToggleSchool = async (school: Colegio) => {
    try {
      await toggleColegioActivo(school.id, !school.activo);
      await loadSchools();
      onDataChanged();
      showToast(school.activo ? 'Colegio pausado' : 'Colegio activado');
    } catch {
      showToast('No se pudo actualizar el estado');
    }
  };

  const handleToggleSchoolQr = async (school: Colegio) => {
    const next = !school.qrActivo;
    try {
      await toggleColegioQr(school.id, next);
      await loadSchools();
      onDataChanged();
      showToast(
        next
          ? `Asistencia QR habilitada en ${school.nombre}`
          : `Asistencia QR desactivada en ${school.nombre}`
      );
    } catch {
      showToast('No se pudo actualizar el estado de QR');
    }
  };

  const handleCreateSample = async () => {
    setSeedingSample(true);
    try {
      await createSampleSchoolFromAdmin();
      await loadSchools();
      onDataChanged();
      showToast('Ejemplo creado (Dir2026A / Jun2026B / Pro2026C)');
    } catch {
      showToast('No se pudo crear el ejemplo');
    } finally {
      setSeedingSample(false);
    }
  };

  const handleGlobalCleanup = async () => {
    setCleaning(true);
    try {
      await Promise.all(colegios.map((c) => listActiveComunicadosAndCleanup(c.id)));
      showToast('Vencidos eliminados (> 7 días)');
    } finally {
      setCleaning(false);
    }
  };

  const handleSaveGlobalSettings = async (override?: Partial<GlobalAdConfig>) => {
    setSavingSettings(true);
    try {
      const merged = {
        ...adConfig,
        ...override,
      };
      const saved = await saveGlobalAdConfig({
        activo: merged.activo,
        splashImagen: merged.splashImagen,
        splashTexto: merged.splashTexto,
        splashUrl: merged.splashUrl,
        bannerImagen: merged.bannerImagen,
        bannerTitulo: merged.bannerTitulo,
        bannerSubtitulo: merged.bannerSubtitulo,
        bannerUrl: merged.bannerUrl,
        bannerInferiorImagen: merged.bannerInferiorImagen,
        bannerInferiorTitulo: merged.bannerInferiorTitulo,
        bannerInferiorSubtitulo: merged.bannerInferiorSubtitulo,
        bannerInferiorUrl: merged.bannerInferiorUrl,
        gestion: merged.gestion || 'Gestión 2026',
        qrActivo: Boolean(merged.qrActivo),
      });
      setAdConfig(saved);
      onAdsUpdated?.(saved);
      onDataChanged();
      showToast(
        override?.qrActivo !== undefined
          ? saved.qrActivo
            ? 'Botón de Asistencia QR habilitado'
            : 'Botón de Asistencia QR bloqueado'
          : 'Configuración general actualizada'
      );
    } catch {
      showToast('No se pudo guardar la configuración');
    } finally {
      setSavingSettings(false);
    }
  };

  // Acceso directo con contraseña maestra oculta (sin popups de Google)
  if (!masterUnlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#0F294A]">
        <div className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-2xl shadow-slate-950/40 text-center">
          <div className="mx-auto h-16 w-16 rounded-2xl overflow-hidden shadow-lg ring-1 ring-slate-200/60">
            <img
              src="/logo-colegio-digital.png"
              alt="Mi Colegio Digital"
              className="h-full w-full object-cover block"
            />
          </div>
          <h1 className="mt-5 font-display text-2xl font-extrabold text-[#0F294A]">
            Admin Master
          </h1>

          <form onSubmit={handleVerifyMasterPassword} className="mt-5 space-y-4 text-left">
            <div>
              <label
                htmlFor="admin-master-password"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Contraseña maestra
              </label>
              <input
                id="admin-master-password"
                type="password"
                autoComplete="off"
                autoFocus
                required
                value={masterPassword}
                onChange={(e) => setMasterPassword(e.target.value)}
                className="w-full min-h-[50px] px-4 rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F294A]/25 focus:border-[#0F294A]"
              />
            </div>

            {authError && (
              <p className="text-xs font-semibold text-rose-700 bg-rose-50 rounded-xl px-3.5 py-2.5 text-center">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={verifyingPassword || !masterPassword}
              className="w-full min-h-[52px] rounded-2xl bg-[#107C55] hover:bg-[#0D6A48] text-white text-sm font-bold shadow-lg disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {verifyingPassword && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{verifyingPassword ? 'Verificando...' : 'Entrar'}</span>
            </button>
          </form>

          <button
            type="button"
            onClick={handleExit}
            className="mt-3 w-full min-h-[44px] rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Volver
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <header className="sticky top-0 z-30 bg-[#0F294A] text-white shadow-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl overflow-hidden shadow-sm ring-1 ring-white/25 shrink-0">
              <img
                src="/logo-colegio-digital.png"
                alt="Mi Colegio Digital"
                className="h-full w-full object-cover block"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-extrabold text-white truncate">
                Admin Master
              </h1>
              <p className="text-[11px] font-medium text-slate-300">
                {isFirebaseConfigured ? 'Firestore conectado' : 'Modo local'} ·{' '}
                {adConfig.gestion || 'Gestión 2026'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleExit}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Salir</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {adminToast && (
          <div className="rounded-2xl bg-[#107C55] text-white text-xs font-bold px-4 py-3 shadow-md">
            {adminToast}
          </div>
        )}

        {/* Configuración Global: Gestión Escolar para todos los colegios */}
        <section className="rounded-2xl bg-white shadow-sm border border-slate-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <label
              htmlFor="global-gestion-input"
              className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#0F294A]"
            >
              <CalendarDays className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
              <span>Gestión Escolar Global</span>
            </label>
            <p className="mt-0.5 text-xs text-slate-500">
              Al actualizar este valor, cambia automáticamente en el encabezado de todos los colegios.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 sm:w-80">
            <input
              id="global-gestion-input"
              type="text"
              maxLength={40}
              value={adConfig.gestion || ''}
              onChange={(e) => setAdConfig((p) => ({ ...p, gestion: e.target.value }))}
              placeholder="Gestión 2026"
              className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-[#0F294A] focus:outline-none focus:ring-2 focus:ring-[#0F294A]/20 focus:border-[#0F294A]"
            />
            <button
              type="button"
              disabled={savingSettings}
              onClick={() => void handleSaveGlobalSettings()}
              className="min-h-[44px] px-5 rounded-xl bg-[#0F294A] hover:bg-[#173A66] text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {savingSettings ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </section>

        {/* Cabecera de la lista de colegios */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-[#0F294A]" />
            <h2 className="font-display text-lg font-extrabold text-[#0F294A]">
              Colegios ({colegios.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {colegios.length > 0 && (
              <button
                type="button"
                disabled={cleaning}
                onClick={handleGlobalCleanup}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-white shadow-sm border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                {cleaning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4 text-rose-500" />
                )}
                <span>Limpiar &gt;7d</span>
              </button>
            )}
            <button
              type="button"
              onClick={openCreateSchool}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-5 rounded-xl bg-[#107C55] hover:bg-[#0D6A48] text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Nuevo colegio</span>
            </button>
          </div>
        </div>

        {/* Lista de Colegios */}
        {loadingSchools ? (
          <div className="rounded-3xl bg-white shadow-sm p-10 text-center text-sm font-medium text-[#0F294A]">
            Cargando colegios...
          </div>
        ) : colegios.length === 0 ? (
          <div className="rounded-3xl bg-white shadow-sm border border-slate-200/80 p-10 text-center">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-[#0F294A]/10 text-[#0F294A] flex items-center justify-center">
              <Building2 className="h-7 w-7" />
            </div>
            <h3 className="mt-3 font-display text-lg font-bold text-[#0F294A]">
              Sin colegios registrados
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Crea un colegio para asignar sus claves alfanuméricas y su publicidad exclusiva.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={openCreateSchool}
                className="inline-flex items-center gap-2 min-h-[46px] px-6 rounded-2xl bg-[#0F294A] hover:bg-[#173A66] text-white text-sm font-bold shadow-md cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Crear colegio</span>
              </button>
              <button
                type="button"
                disabled={seedingSample}
                onClick={handleCreateSample}
                className="inline-flex items-center gap-2 min-h-[46px] px-5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-bold hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
              >
                {seedingSample ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>Crear ejemplo</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {colegios.map((school) => {
              const hints = pinHintsMap[school.id];
              const banners = bannersMap[school.id];
              const topCount = banners
                ? banners.superior.filter((s) => Boolean(s.imagen.trim())).length
                : school.bannerSuperiorImagen?.trim()
                  ? 1
                  : 0;
              const botCount = banners
                ? banners.inferior.filter((s) => Boolean(s.imagen.trim())).length
                : school.bannerInferiorImagen?.trim()
                  ? 1
                  : 0;
              const totalAds = topCount + botCount;
              const adsEnabled = school.publicidadActiva !== false;
              return (
                <div
                  key={school.id}
                  className={`rounded-3xl bg-white shadow-sm border p-5 flex flex-col justify-between gap-4 ${
                    school.activo ? 'border-slate-200/80' : 'border-amber-300 bg-amber-50/40'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <SchoolCrest src={school.escudo} name={school.nombre} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-base font-bold text-[#0F294A] truncate">
                          {school.nombre}
                        </h3>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg shrink-0 ${
                            school.activo
                              ? 'bg-[#107C55] text-white'
                              : 'bg-[#D97706] text-white'
                          }`}
                        >
                          {school.activo ? 'Activo' : 'Pausado'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-slate-500 tabular-nums">
                        {adConfig.gestion || 'Gestión 2026'} ·{' '}
                        {school.ciudad ? `${school.ciudad} · ` : ''}
                        {school.cursos.length} cursos
                      </p>
                      <p
                        className="mt-1 text-[11px] font-mono font-semibold text-[#0F294A]/80 truncate"
                        title={`${window.location.origin}/?colegio=${school.id}`}
                      >
                        {`${window.location.origin}/?colegio=${school.id}`}
                      </p>
                      <p className="mt-1 text-[11px] font-semibold text-slate-600 tabular-nums">
                        Publicidad:{' '}
                        <span
                          className={
                            adsEnabled && totalAds > 0 ? 'text-[#107C55]' : 'text-slate-400'
                          }
                        >
                          {!adsEnabled
                            ? 'Desactivada'
                            : totalAds > 0
                              ? `Sup: ${topCount}/${BANNER_SLOT_COUNT} · Inf: ${botCount}/${BANNER_SLOT_COUNT}`
                              : 'Sin banners'}
                        </span>
                      </p>
                      {hints && (
                        <p className="mt-1 text-xs text-slate-500 tabular-nums">
                          Dir <strong className="text-[#0F294A]">{hints.direccion}</strong> ·
                          Junta <strong className="text-[#D97706]">{hints.junta}</strong> ·
                          Prof <strong className="text-[#107C55]">{hints.profesores}</strong>
                        </p>
                      )}
                      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0F294A]">
                          <QrCode className="h-3.5 w-3.5 text-[#107C55]" aria-hidden="true" />
                          <span>Habilitar Botón QR</span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                              school.qrActivo
                                ? 'bg-emerald-100 text-[#107C55]'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {school.qrActivo ? 'Activo' : 'Inactivo'}
                          </span>
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(school.qrActivo)}
                          aria-label={`Habilitar Botón QR para ${school.nombre}`}
                          onClick={() => void handleToggleSchoolQr(school)}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                            school.qrActivo ? 'bg-[#107C55]' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                              school.qrActivo ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => void handleCopySchoolLink(school.id)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#107C55] hover:bg-emerald-100 cursor-pointer mr-auto"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      <span>Copiar Enlace</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openSchoolAdsModal(school)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-[#B45309] hover:bg-amber-100 cursor-pointer"
                    >
                      <Megaphone className="h-3.5 w-3.5" />
                      <span>Publicidad</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSchool(school)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                    >
                      {school.activo ? (
                        <>
                          <PauseCircle className="h-3.5 w-3.5 text-[#D97706]" />
                          <span>Pausar</span>
                        </>
                      ) : (
                        <>
                          <PlayCircle className="h-3.5 w-3.5 text-[#107C55]" />
                          <span>Activar</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditSchool(school)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-[#0F294A] text-white text-xs font-bold hover:bg-[#173A66] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Editar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Modal rápido: Publicidad Exclusiva por Colegio */}
      {adsSchool && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-sm sm:p-4"
        >
          <div className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl p-6 pb-safe">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-extrabold text-[#0F294A] flex items-center gap-2">
                  <Megaphone className="h-5 w-5 text-[#D97706]" />
                  <span>Publicidad del colegio</span>
                </h2>
                <p className="text-xs font-medium text-slate-500 truncate mt-0.5">
                  {adsSchool.nombre}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdsSchool(null)}
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickAds} className="mt-5 space-y-4">
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3">
                <span className="text-xs font-bold text-[#0F294A]">
                  Mostrar banners en este colegio
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={qPubActiva}
                  onClick={() => setQPubActiva((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    qPubActiva ? 'bg-[#107C55]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                      qPubActiva ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <BannerSlotsEditor
                title="Banner Superior (hasta 5 imágenes)"
                subtitle="Alineado a la izquierda arriba de los botones. 2 o más imágenes rotan cada 3.5 s."
                slides={qSuperiorSlides}
                sampleSlides={DEFAULT_SAMPLE_BANNERS.superior}
                onChange={(next) => {
                  const hadAny = hasAnySlideImage(qSuperiorSlides);
                  setQSuperiorSlides(next);
                  if (!hadAny && hasAnySlideImage(next)) setQPubActiva(true);
                }}
                onError={setQuickAdsError}
              />

              <BannerSlotsEditor
                title="Banner Inferior (hasta 5 imágenes)"
                subtitle="Alineado a la derecha debajo de los botones. 2 o más imágenes rotan cada 3.5 s."
                slides={qInferiorSlides}
                sampleSlides={DEFAULT_SAMPLE_BANNERS.inferior}
                onChange={(next) => {
                  const hadAny = hasAnySlideImage(qInferiorSlides);
                  setQInferiorSlides(next);
                  if (!hadAny && hasAnySlideImage(next)) setQPubActiva(true);
                }}
                onError={setQuickAdsError}
              />

              {quickAdsError && (
                <p className="text-xs font-semibold text-rose-700 bg-rose-50 rounded-xl px-3.5 py-2.5">
                  {quickAdsError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAdsSchool(null)}
                  className="min-h-[46px] px-5 rounded-xl bg-slate-100 text-sm font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingQuickAds}
                  className="min-h-[46px] px-6 rounded-xl bg-[#107C55] hover:bg-[#0D6A48] text-white text-sm font-bold shadow-sm disabled:opacity-60 flex items-center gap-2 cursor-pointer"
                >
                  {savingQuickAds && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{savingQuickAds ? 'Guardando...' : 'Guardar banners'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Crear / Editar Colegio */}
      {showSchoolModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-sm sm:p-4"
        >
          <div className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl p-6 pb-safe">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-extrabold text-[#0F294A]">
                {editingSchool ? 'Editar colegio' : 'Nuevo colegio'}
              </h2>
              <button
                type="button"
                onClick={() => setShowSchoolModal(false)}
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSchool} className="mt-5 space-y-5">
              {/* Escudo + Datos básicos */}
              <div className="flex items-center gap-4">
                <SchoolCrest src={escudo} name={nombre || 'Colegio'} size="lg" />
                <label className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-slate-100 text-xs font-bold text-[#0F294A] hover:bg-slate-200 cursor-pointer">
                  <ImagePlus className="h-4 w-4 text-[#107C55]" />
                  <span>Subir escudo</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleCrestFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nombre</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    placeholder="Unidad Educativa..."
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Ciudad</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={ciudad}
                    onChange={(e) => setCiudad(e.target.value)}
                    placeholder="Ciudad"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 border border-slate-200/80 px-4 py-3">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F294A]">
                    <QrCode className="h-4 w-4 text-[#107C55]" />
                    <span>Habilitar Botón QR</span>
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {schoolQrActivo
                      ? 'Activo en la pantalla de inicio de este colegio'
                      : 'Inactivo por defecto (bloqueado con candado)'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={schoolQrActivo}
                  onClick={() => setSchoolQrActivo((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    schoolQrActivo ? 'bg-[#107C55]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                      schoolQrActivo ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cursos (uno por línea)
                </label>
                <textarea
                  rows={4}
                  value={cursosText}
                  onChange={(e) => setCursosText(e.target.value)}
                  className="w-full p-3 rounded-xl border border-slate-200 text-sm text-slate-900 leading-relaxed"
                />
              </div>

              {/* Claves alfanuméricas */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0F294A]">
                      <KeyRound className="h-4 w-4 text-[#D97706]" />
                      <span>Claves de acceso alfanuméricas</span>
                    </span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Mínimo 8 caracteres: mayúsculas, minúsculas y números (ej. Edu2026A)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateAllKeys}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-[#0F294A] text-white text-[11px] font-bold hover:bg-[#173A66] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Generar 3 claves</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      label: 'Dirección',
                      color: 'text-[#0F294A]',
                      val: pinDireccion,
                      setVal: setPinDireccion,
                    },
                    {
                      label: 'Junta Escolar',
                      color: 'text-[#B45309]',
                      val: pinJunta,
                      setVal: setPinJunta,
                    },
                    {
                      label: 'Profesores',
                      color: 'text-[#107C55]',
                      val: pinProfesores,
                      setVal: setPinProfesores,
                    },
                  ].map((item) => (
                    <div key={item.label} className="space-y-1">
                      <label className={`block text-[11px] font-bold ${item.color}`}>
                        {item.label}
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          maxLength={24}
                          required={!editingSchool}
                          value={item.val}
                          onChange={(e) =>
                            item.setVal(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 24))
                          }
                          placeholder={editingSchool ? 'Igual' : 'Ej. Edu2026A'}
                          className="w-full min-w-0 min-h-[42px] px-2.5 rounded-xl border border-slate-200 bg-white font-mono text-xs font-bold text-[#0F294A]"
                        />
                        <button
                          type="button"
                          title="Generar clave"
                          onClick={() => item.setVal(generateAlphanumericKey(8))}
                          className="h-[42px] w-8 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                        {item.val && (
                          <button
                            type="button"
                            title="Copiar clave"
                            onClick={() => {
                              void copyTextSafe(item.val);
                              showToast(`Clave ${item.label} copiada`);
                            }}
                            className="h-[42px] w-8 rounded-lg bg-white border border-slate-200 text-[#107C55] hover:bg-emerald-50 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Publicidad individual de este colegio */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#0F294A]">
                    <Megaphone className="h-4 w-4 text-[#D97706]" />
                    <span>Publicidad Exclusiva de este Colegio</span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={schoolPublicidadActiva}
                    onClick={() => setSchoolPublicidadActiva((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      schoolPublicidadActiva ? 'bg-[#107C55]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        schoolPublicidadActiva ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <BannerSlotsEditor
                  title="Banner Superior (hasta 5 imágenes)"
                  subtitle="Alineado a la izquierda arriba de los botones. 2 o más imágenes rotan cada 3.5 s."
                  slides={schoolSuperiorSlides}
                  sampleSlides={DEFAULT_SAMPLE_BANNERS.superior}
                  onChange={(next) => {
                    const hadAny = hasAnySlideImage(schoolSuperiorSlides);
                    setSchoolSuperiorSlides(next);
                    if (!hadAny && hasAnySlideImage(next)) setSchoolPublicidadActiva(true);
                  }}
                  onError={setSchoolError}
                />

                <BannerSlotsEditor
                  title="Banner Inferior (hasta 5 imágenes)"
                  subtitle="Alineado a la derecha debajo de los botones. 2 o más imágenes rotan cada 3.5 s."
                  slides={schoolInferiorSlides}
                  sampleSlides={DEFAULT_SAMPLE_BANNERS.inferior}
                  onChange={(next) => {
                    const hadAny = hasAnySlideImage(schoolInferiorSlides);
                    setSchoolInferiorSlides(next);
                    if (!hadAny && hasAnySlideImage(next)) setSchoolPublicidadActiva(true);
                  }}
                  onError={setSchoolError}
                />
              </div>

              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={activo}
                  onChange={(e) => setActivo(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#107C55]"
                />
                <span className="text-sm font-medium text-slate-700">Colegio activo</span>
              </label>

              {schoolError && (
                <p className="text-xs font-semibold text-rose-700 bg-rose-50 rounded-xl px-3.5 py-2.5">
                  {schoolError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSchoolModal(false)}
                  className="min-h-[48px] px-5 rounded-xl bg-slate-100 text-sm font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingSchool}
                  className="min-h-[48px] px-6 rounded-xl bg-[#0F294A] hover:bg-[#173A66] text-white text-sm font-bold shadow-md disabled:opacity-60 flex items-center gap-2 cursor-pointer"
                >
                  {savingSchool && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{savingSchool ? 'Guardando...' : 'Guardar colegio'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
