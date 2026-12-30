import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  ImagePlus,
  Link2,
  Loader2,
  LogOut,
  Megaphone,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ADMIN_MASTER_PASSWORD_HASH, isFirebaseConfigured } from '../firebaseConfig';
import {
  createColegio,
  createSampleSchoolFromAdmin,
  getColegioPinHints,
  getGlobalAdConfig,
  listActiveComunicadosAndCleanup,
  listColegios,
  saveGlobalAdConfig,
  toggleColegioActivo,
  updateColegio,
} from '../services/firestoreService';
import { DEFAULT_AD_CONFIG, type Colegio, type GlobalAdConfig } from '../types';
import { compressImageToJpegBase64, hashText, isValidSafeUrl } from '../utils/media';
import { SchoolCrest } from './SchoolCrest';

interface AdminMasterPanelProps {
  onExit: () => void;
  onDataChanged: () => void;
  onAdsUpdated?: (config: GlobalAdConfig) => void;
}

type AdminTab = 'colegios' | 'publicidad';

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

export const AdminMasterPanel: React.FC<AdminMasterPanelProps> = ({
  onExit,
  onDataChanged,
  onAdsUpdated,
}) => {
  const [masterPassword, setMasterPassword] = useState('');
  const [masterUnlocked, setMasterUnlocked] = useState(false);
  const [verifyingPassword, setVerifyingPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('colegios');
  const [colegios, setColegios] = useState<Colegio[]>([]);
  const [loadingSchools, setLoadingSchools] = useState(false);
  const [pinHintsMap, setPinHintsMap] = useState<
    Record<string, { direccion: string; junta: string; profesores: string }>
  >({});

  // School modal form
  const [showSchoolModal, setShowSchoolModal] = useState(false);
  const [editingSchool, setEditingSchool] = useState<Colegio | null>(null);
  const [nombre, setNombre] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [escudo, setEscudo] = useState('');
  const [cursosText, setCursosText] = useState(DEFAULT_COURSES_TEXT);
  const [activo, setActivo] = useState(true);
  const [pinDireccion, setPinDireccion] = useState('');
  const [pinJunta, setPinJunta] = useState('');
  const [pinProfesores, setPinProfesores] = useState('');
  const [savingSchool, setSavingSchool] = useState(false);
  const [schoolError, setSchoolError] = useState<string | null>(null);
  const [seedingSample, setSeedingSample] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [adminToast, setAdminToast] = useState<string | null>(null);

  // Global ad state
  const [adConfig, setAdConfig] = useState<GlobalAdConfig>({ ...DEFAULT_AD_CONFIG });
  const [loadingAd, setLoadingAd] = useState(false);
  const [savingAd, setSavingAd] = useState(false);
  const [adFeedback, setAdFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadSchools = useCallback(async () => {
    setLoadingSchools(true);
    try {
      const list = await listColegios(false);
      setColegios(list);
      const entries = await Promise.all(
        list.map(async (c) => [c.id, await getColegioPinHints(c.id)] as const)
      );
      const map: Record<string, { direccion: string; junta: string; profesores: string }> = {};
      entries.forEach(([id, hints]) => {
        if (hints) map[id] = hints;
      });
      setPinHintsMap(map);
    } finally {
      setLoadingSchools(false);
    }
  }, []);

  const loadAds = useCallback(async () => {
    setLoadingAd(true);
    try {
      const cfg = await getGlobalAdConfig(true);
      setAdConfig(cfg);
    } finally {
      setLoadingAd(false);
    }
  }, []);

  useEffect(() => {
    if (!masterUnlocked) return;
    void loadSchools();
    void loadAds();
  }, [masterUnlocked, loadSchools, loadAds]);

  const showToast = (msg: string) => {
    setAdminToast(msg);
    window.setTimeout(() => setAdminToast(null), 3000);
  };

  const handleCopySchoolLink = async (schoolId: string) => {
    const url = `${window.location.origin}/?c=${encodeURIComponent(schoolId)}`;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      showToast('Enlace copiado');
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      showToast('Enlace copiado');
    }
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
    setPinDireccion('');
    setPinJunta('');
    setPinProfesores('');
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
    setPinDireccion('');
    setPinJunta('');
    setPinProfesores('');
    setSchoolError(null);
    setShowSchoolModal(true);
  };

  const handleCrestFile = async (file: File | null) => {
    if (!file) return;
    try {
      const compressed = await compressImageToJpegBase64(file, 320, 0.8, 120_000);
      setEscudo(compressed);
    } catch {
      setSchoolError('Error al procesar la imagen.');
    }
  };

  const handleAdImageFile = async (
    target: 'splash' | 'banner' | 'bannerInferior',
    file: File | null
  ) => {
    if (!file) return;
    setAdFeedback(null);
    try {
      const compressed = await compressImageToJpegBase64(
        file,
        target === 'splash' ? 400 : 1000,
        0.75,
        target === 'splash' ? 180_000 : 220_000
      );
      setAdConfig((prev) => {
        if (target === 'splash') return { ...prev, activo: true, splashImagen: compressed };
        if (target === 'banner') return { ...prev, activo: true, bannerImagen: compressed };
        return { ...prev, activo: true, bannerInferiorImagen: compressed };
      });
    } catch {
      setAdFeedback({ type: 'err', text: 'Error al comprimir imagen.' });
    }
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

    if (!editingSchool) {
      if (!/^\d{5}$/.test(pinDireccion) || !/^\d{5}$/.test(pinJunta) || !/^\d{5}$/.test(pinProfesores)) {
        setSchoolError('Los 3 PIN deben tener 5 dígitos.');
        return;
      }
      if (new Set([pinDireccion, pinJunta, pinProfesores]).size !== 3) {
        setSchoolError('Los 3 PIN deben ser diferentes.');
        return;
      }
    } else {
      if (pinDireccion && !/^\d{5}$/.test(pinDireccion)) {
        setSchoolError('PIN Dirección: 5 dígitos.');
        return;
      }
      if (pinJunta && !/^\d{5}$/.test(pinJunta)) {
        setSchoolError('PIN Junta: 5 dígitos.');
        return;
      }
      if (pinProfesores && !/^\d{5}$/.test(pinProfesores)) {
        setSchoolError('PIN Profesores: 5 dígitos.');
        return;
      }
    }

    setSavingSchool(true);
    try {
      if (editingSchool) {
        await updateColegio(editingSchool.id, {
          nombre,
          ciudad,
          escudo,
          cursos,
          activo,
          pinDireccion: pinDireccion || undefined,
          pinJunta: pinJunta || undefined,
          pinProfesores: pinProfesores || undefined,
        });
        showToast('Colegio actualizado');
      } else {
        await createColegio({
          nombre,
          ciudad,
          escudo,
          cursos,
          activo,
          pinDireccion,
          pinJunta,
          pinProfesores,
        });
        showToast('Colegio creado');
      }
      setShowSchoolModal(false);
      await loadSchools();
      onDataChanged();
    } catch {
      setSchoolError('Error al guardar. Revisa tu conexión.');
    } finally {
      setSavingSchool(false);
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

  const handleCreateSample = async () => {
    setSeedingSample(true);
    try {
      await createSampleSchoolFromAdmin();
      await loadSchools();
      onDataChanged();
      showToast('Ejemplo creado (12345 / 23456 / 34567)');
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

  const handleSaveAds = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdFeedback(null);

    if (
      !isValidSafeUrl(adConfig.splashUrl) ||
      !isValidSafeUrl(adConfig.bannerUrl) ||
      !isValidSafeUrl(adConfig.bannerInferiorUrl)
    ) {
      setAdFeedback({
        type: 'err',
        text: 'El enlace debe iniciar con https:// o http://',
      });
      return;
    }

    setSavingAd(true);
    try {
      const saved = await saveGlobalAdConfig({
        activo: adConfig.activo,
        splashImagen: adConfig.splashImagen,
        splashTexto: adConfig.splashTexto,
        splashUrl: adConfig.splashUrl,
        bannerImagen: adConfig.bannerImagen,
        bannerTitulo: adConfig.bannerTitulo,
        bannerSubtitulo: adConfig.bannerSubtitulo,
        bannerUrl: adConfig.bannerUrl,
        bannerInferiorImagen: adConfig.bannerInferiorImagen,
        bannerInferiorTitulo: adConfig.bannerInferiorTitulo,
        bannerInferiorSubtitulo: adConfig.bannerInferiorSubtitulo,
        bannerInferiorUrl: adConfig.bannerInferiorUrl,
      });
      setAdConfig(saved);
      onAdsUpdated?.(saved);
      onDataChanged();
      setAdFeedback({ type: 'ok', text: 'Publicidad guardada y actualizada' });
    } catch (err) {
      setAdFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al guardar publicidad.',
      });
    } finally {
      setSavingAd(false);
    }
  };

  // Acceso directo con contraseña maestra oculta (sin popups de Google)
  if (!masterUnlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700">
        <div className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-2xl shadow-indigo-950/30 text-center">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-blue-600 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/30">
            <ShieldCheck className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-extrabold text-slate-900">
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
                className="w-full min-h-[50px] px-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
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
              className="w-full min-h-[52px] rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white text-sm font-bold shadow-lg shadow-indigo-600/25 hover:opacity-95 disabled:opacity-50 transition-opacity flex items-center justify-center gap-2 cursor-pointer"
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
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-900/15">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-extrabold text-white truncate">
                Admin Master
              </h1>
              <p className="text-[11px] font-medium text-blue-100">
                {isFirebaseConfigured ? 'Firestore conectado' : 'Modo local'}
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
          <div className="rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-bold px-4 py-3 shadow-md">
            {adminToast}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white shadow-sm border border-indigo-100">
            <button
              type="button"
              onClick={() => setTab('colegios')}
              className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'colegios'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-indigo-700'
              }`}
            >
              <Building2 className="h-4 w-4" />
              <span>Colegios ({colegios.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('publicidad')}
              className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'publicidad'
                  ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-orange-600'
              }`}
            >
              <Megaphone className="h-4 w-4" />
              <span>Publicidad</span>
            </button>
          </div>

          {tab === 'colegios' && (
            <div className="flex flex-wrap items-center gap-2">
              {colegios.length > 0 && (
                <button
                  type="button"
                  disabled={cleaning}
                  onClick={handleGlobalCleanup}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-white shadow-sm border border-indigo-100 text-xs font-bold text-slate-700 hover:bg-indigo-50 disabled:opacity-50 cursor-pointer"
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
                className="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs sm:text-sm font-bold shadow-md shadow-emerald-600/20 hover:brightness-105 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Nuevo colegio</span>
              </button>
            </div>
          )}
        </div>

        {/* TAB: COLEGIOS */}
        {tab === 'colegios' && (
          <section className="space-y-4">
            {loadingSchools ? (
              <div className="rounded-3xl bg-white shadow-sm p-10 text-center text-sm font-medium text-indigo-500">
                Cargando...
              </div>
            ) : colegios.length === 0 ? (
              <div className="rounded-3xl bg-white shadow-md shadow-indigo-950/5 p-10 text-center">
                <div className="mx-auto h-14 w-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Building2 className="h-7 w-7" />
                </div>
                <h2 className="mt-3 font-display text-lg font-bold text-slate-900">
                  Sin colegios
                </h2>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={openCreateSchool}
                    className="inline-flex items-center gap-2 min-h-[48px] px-6 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-bold shadow-md cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Crear colegio</span>
                  </button>
                  <button
                    type="button"
                    disabled={seedingSample}
                    onClick={handleCreateSample}
                    className="inline-flex items-center gap-2 min-h-[48px] px-5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-bold hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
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
                  return (
                    <div
                      key={school.id}
                      className={`rounded-3xl bg-white shadow-md shadow-indigo-950/5 border p-5 flex flex-col justify-between gap-4 ${
                        school.activo ? 'border-white' : 'border-amber-300 bg-amber-50/40'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <SchoolCrest src={school.escudo} name={school.nombre} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-display text-base font-bold text-slate-900 truncate">
                              {school.nombre}
                            </h3>
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg shrink-0 ${
                                school.activo
                                  ? 'bg-emerald-500 text-white'
                                  : 'bg-amber-500 text-white'
                              }`}
                            >
                              {school.activo ? 'Activo' : 'Pausado'}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs font-medium text-slate-500 tabular-nums">
                            {school.ciudad ? `${school.ciudad} · ` : ''}
                            {school.cursos.length} cursos
                          </p>
                          {hints && (
                            <p className="mt-2 text-xs text-slate-500 tabular-nums">
                              Dir <strong className="text-blue-700">{hints.direccion}</strong> ·
                              Junta <strong className="text-purple-700">{hints.junta}</strong> ·
                              Prof <strong className="text-slate-800">{hints.profesores}</strong>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => void handleCopySchoolLink(school.id)}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer mr-auto"
                        >
                          <Link2 className="h-4 w-4 text-emerald-600" />
                          <span>Copiar Enlace Único</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleSchool(school)}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                        >
                          {school.activo ? (
                            <>
                              <PauseCircle className="h-4 w-4 text-amber-600" />
                              <span>Pausar</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="h-4 w-4 text-emerald-600" />
                              <span>Activar</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditSchool(school)}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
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
          </section>
        )}

        {/* TAB: PUBLICIDAD GLOBAL */}
        {tab === 'publicidad' && (
          <form
            onSubmit={handleSaveAds}
            className="rounded-3xl bg-white shadow-md shadow-indigo-950/5 border border-white p-5 sm:p-6 space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                Publicidad global
              </h2>
              <label className="inline-flex items-center gap-3 cursor-pointer select-none">
                <span className="text-xs font-bold text-slate-700">
                  {adConfig.activo ? 'Activa' : 'Inactiva'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={adConfig.activo}
                  onClick={() => setAdConfig((p) => ({ ...p, activo: !p.activo }))}
                  className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors cursor-pointer ${
                    adConfig.activo ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
                      adConfig.activo ? 'translate-x-7' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>
            </div>

            {loadingAd ? (
              <div className="py-8 text-center text-sm text-indigo-500">Cargando...</div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* 1. Splash Screen (2 segundos) */}
                <div className="rounded-2xl bg-indigo-50/40 border border-indigo-100 p-4 space-y-3.5">
                  <div>
                    <h3 className="font-display text-sm font-bold text-indigo-700">
                      1. Splash Screen
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Pantalla de bienvenida (2.5 segundos)
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {adConfig.splashImagen ? (
                      <img
                        src={adConfig.splashImagen}
                        alt="Splash"
                        className="h-16 w-16 rounded-2xl object-cover border border-indigo-100 bg-white shrink-0"
                      />
                    ) : (
                      <div className="h-16 w-16 rounded-2xl bg-indigo-100/70 flex items-center justify-center text-indigo-500 shrink-0">
                        <ImagePlus className="h-6 w-6" />
                      </div>
                    )}
                    <div className="flex flex-col gap-1.5">
                      <label className="inline-flex items-center justify-center gap-2 min-h-[38px] px-3.5 rounded-xl bg-white border border-indigo-200 text-xs font-bold text-indigo-700 hover:bg-indigo-50 cursor-pointer">
                        <span>Subir imagen</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            void handleAdImageFile('splash', e.target.files?.[0] || null)
                          }
                        />
                      </label>
                      {adConfig.splashImagen && (
                        <button
                          type="button"
                          onClick={() => setAdConfig((p) => ({ ...p, splashImagen: '' }))}
                          className="text-left text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Quitar imagen
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    maxLength={160}
                    value={adConfig.splashTexto}
                    onChange={(e) => setAdConfig((p) => ({ ...p, splashTexto: e.target.value }))}
                    placeholder="Texto breve"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                  <input
                    type="url"
                    maxLength={500}
                    value={adConfig.splashUrl}
                    onChange={(e) => setAdConfig((p) => ({ ...p, splashUrl: e.target.value }))}
                    placeholder="Enlace de destino (https://...)"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                </div>

                {/* 2. Banner Superior */}
                <div className="rounded-2xl bg-orange-50/40 border border-orange-100 p-4 space-y-3.5">
                  <div>
                    <h3 className="font-display text-sm font-bold text-orange-700">
                      2. Banner Superior
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Arriba de los botones de Licencia y QR
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {adConfig.bannerImagen ? (
                      <img
                        src={adConfig.bannerImagen}
                        alt="Banner Superior"
                        className="h-16 w-24 rounded-xl object-cover border border-orange-100 bg-white shrink-0"
                      />
                    ) : (
                      <div className="h-16 w-24 rounded-xl bg-orange-100/70 flex items-center justify-center text-orange-500 shrink-0">
                        <ImagePlus className="h-6 w-6" />
                      </div>
                    )}
                    <div className="flex flex-col gap-1.5">
                      <label className="inline-flex items-center justify-center gap-2 min-h-[38px] px-3.5 rounded-xl bg-white border border-orange-200 text-xs font-bold text-orange-700 hover:bg-orange-50 cursor-pointer">
                        <span>Subir imagen</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            void handleAdImageFile('banner', e.target.files?.[0] || null)
                          }
                        />
                      </label>
                      {adConfig.bannerImagen && (
                        <button
                          type="button"
                          onClick={() => setAdConfig((p) => ({ ...p, bannerImagen: '' }))}
                          className="text-left text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Quitar imagen
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    maxLength={120}
                    value={adConfig.bannerTitulo}
                    onChange={(e) => setAdConfig((p) => ({ ...p, bannerTitulo: e.target.value }))}
                    placeholder="Título (opcional)"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                  <input
                    type="text"
                    maxLength={200}
                    value={adConfig.bannerSubtitulo}
                    onChange={(e) =>
                      setAdConfig((p) => ({ ...p, bannerSubtitulo: e.target.value }))
                    }
                    placeholder="Subtítulo (opcional)"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                  <input
                    type="url"
                    maxLength={500}
                    value={adConfig.bannerUrl}
                    onChange={(e) => setAdConfig((p) => ({ ...p, bannerUrl: e.target.value }))}
                    placeholder="Enlace de destino (https://...)"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                </div>

                {/* 3. Banner Inferior */}
                <div className="rounded-2xl bg-emerald-50/40 border border-emerald-100 p-4 space-y-3.5">
                  <div>
                    <h3 className="font-display text-sm font-bold text-emerald-700">
                      3. Banner Inferior
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Debajo del botón de Administración
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {adConfig.bannerInferiorImagen ? (
                      <img
                        src={adConfig.bannerInferiorImagen}
                        alt="Banner Inferior"
                        className="h-16 w-24 rounded-xl object-cover border border-emerald-100 bg-white shrink-0"
                      />
                    ) : (
                      <div className="h-16 w-24 rounded-xl bg-emerald-100/70 flex items-center justify-center text-emerald-500 shrink-0">
                        <ImagePlus className="h-6 w-6" />
                      </div>
                    )}
                    <div className="flex flex-col gap-1.5">
                      <label className="inline-flex items-center justify-center gap-2 min-h-[38px] px-3.5 rounded-xl bg-white border border-emerald-200 text-xs font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer">
                        <span>Subir imagen</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            void handleAdImageFile('bannerInferior', e.target.files?.[0] || null)
                          }
                        />
                      </label>
                      {adConfig.bannerInferiorImagen && (
                        <button
                          type="button"
                          onClick={() =>
                            setAdConfig((p) => ({ ...p, bannerInferiorImagen: '' }))
                          }
                          className="text-left text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Quitar imagen
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    maxLength={120}
                    value={adConfig.bannerInferiorTitulo}
                    onChange={(e) =>
                      setAdConfig((p) => ({ ...p, bannerInferiorTitulo: e.target.value }))
                    }
                    placeholder="Título (opcional)"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                  <input
                    type="text"
                    maxLength={200}
                    value={adConfig.bannerInferiorSubtitulo}
                    onChange={(e) =>
                      setAdConfig((p) => ({ ...p, bannerInferiorSubtitulo: e.target.value }))
                    }
                    placeholder="Subtítulo (opcional)"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                  <input
                    type="url"
                    maxLength={500}
                    value={adConfig.bannerInferiorUrl}
                    onChange={(e) =>
                      setAdConfig((p) => ({ ...p, bannerInferiorUrl: e.target.value }))
                    }
                    placeholder="Enlace de destino (https://...)"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                </div>
              </div>
            )}

            {adFeedback && (
              <p
                className={`text-xs font-bold rounded-xl px-4 py-3 ${
                  adFeedback.type === 'ok'
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                {adFeedback.text}
              </p>
            )}

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={savingAd}
                className="inline-flex items-center gap-2 min-h-[50px] px-7 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-bold shadow-md shadow-indigo-600/25 hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {savingAd && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{savingAd ? 'Guardando...' : 'Guardar'}</span>
              </button>
            </div>
          </form>
        )}
      </main>

      {/* Modal Crear / Editar Colegio */}
      {showSchoolModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-sm sm:p-4"
        >
          <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl p-6 pb-safe">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-extrabold text-slate-900">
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

            <form onSubmit={handleSaveSchool} className="mt-5 space-y-4">
              <div className="flex items-center gap-4">
                <SchoolCrest src={escudo} name={nombre || 'Colegio'} size="lg" />
                <label className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-indigo-50 text-xs font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer">
                  <ImagePlus className="h-4 w-4" />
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
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900"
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
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cursos (uno por línea)
                </label>
                <textarea
                  rows={5}
                  value={cursosText}
                  onChange={(e) => setCursosText(e.target.value)}
                  className="w-full p-3 rounded-xl border border-slate-200 text-sm text-slate-900 leading-relaxed"
                />
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-700 mb-2">
                  PINs de 5 dígitos
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-blue-700 mb-1">
                      Dirección
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      required={!editingSchool}
                      value={pinDireccion}
                      onChange={(e) => setPinDireccion(e.target.value.replace(/\D/g, '').slice(0, 5))}
                      placeholder={editingSchool ? 'Igual' : '5 dígitos'}
                      className="w-full min-h-[46px] px-2.5 rounded-xl border border-blue-200 bg-blue-50/40 text-center text-sm font-bold tabular-nums text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-purple-700 mb-1">
                      Junta
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      required={!editingSchool}
                      value={pinJunta}
                      onChange={(e) => setPinJunta(e.target.value.replace(/\D/g, '').slice(0, 5))}
                      placeholder={editingSchool ? 'Igual' : '5 dígitos'}
                      className="w-full min-h-[46px] px-2.5 rounded-xl border border-purple-200 bg-purple-50/40 text-center text-sm font-bold tabular-nums text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Profesores
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      required={!editingSchool}
                      value={pinProfesores}
                      onChange={(e) =>
                        setPinProfesores(e.target.value.replace(/\D/g, '').slice(0, 5))
                      }
                      placeholder={editingSchool ? 'Igual' : '5 dígitos'}
                      className="w-full min-h-[46px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-center text-sm font-bold tabular-nums text-slate-900"
                    />
                  </div>
                </div>
              </div>

              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={activo}
                  onChange={(e) => setActivo(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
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
                  className="min-h-[48px] px-6 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-bold shadow-md disabled:opacity-60 flex items-center gap-2 cursor-pointer"
                >
                  {savingSchool && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{savingSchool ? 'Guardando...' : 'Guardar'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
