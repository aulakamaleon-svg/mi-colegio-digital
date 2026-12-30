import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Building2,
  Camera,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  FileText,
  ImagePlus,
  Loader2,
  LogOut,
  Printer,
  QrCode,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import {
  createComunicado,
  deleteComunicado,
  listActiveComunicadosAndCleanup,
  listAsistencias,
  listLicencias,
} from '../services/firestoreService';
import type { Asistencia, Colegio, Comunicado, Licencia, NoticeIssuer, StaffRole, StaffTab } from '../types';
import {
  compressImageToJpegBase64,
  daysUntilExpiration,
  downloadCsv,
  formatDateTime,
  formatISODate,
  formatShortDate,
} from '../utils/media';
import { ImageLightbox } from './ImageLightbox';
import { SchoolCrest } from './SchoolCrest';

interface StaffPanelProps {
  school: Colegio;
  role: StaffRole;
  initialTab?: StaffTab;
  onExit: () => void;
}

const ROLE_LABELS: Record<StaffRole, { title: string; badgeClass: string }> = {
  direccion: { title: 'Dirección', badgeClass: 'bg-blue-500/30 text-white border border-white/25' },
  junta: { title: 'Junta Escolar', badgeClass: 'bg-fuchsia-500/35 text-white border border-white/25' },
  profesores: { title: 'Profesores', badgeClass: 'bg-white/20 text-white border border-white/25' },
};

export const StaffPanel: React.FC<StaffPanelProps> = ({
  school,
  role,
  initialTab,
  onExit,
}) => {
  const defaultTab: StaffTab =
    role === 'profesores'
      ? 'licencias'
      : role === 'junta'
        ? 'comunicados'
        : initialTab || 'comunicados';

  const [activeTab, setActiveTab] = useState<StaffTab>(defaultTab);

  const [notices, setNotices] = useState<Comunicado[]>([]);
  const [loadingNotices, setLoadingNotices] = useState(false);
  const [title, setTitle] = useState('');
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [compressing, setCompressing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishFeedback, setPublishFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [licencias, setLicencias] = useState<Licencia[]>([]);
  const [loadingLicencias, setLoadingLicencias] = useState(false);
  const [cursoFilterLic, setCursoFilterLic] = useState('ALL');
  const [dateFilterLic, setDateFilterLic] = useState('');

  const [asistencias, setAsistencias] = useState<Asistencia[]>([]);
  const [loadingAsistencias, setLoadingAsistencias] = useState(false);
  const [cursoFilterAsis, setCursoFilterAsis] = useState('ALL');
  const [dateFilterAsis, setDateFilterAsis] = useState('');
  const [backupViewer, setBackupViewer] = useState<{ title: string; imageBase64: string } | null>(
    null
  );

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const qrPayload = `AGENDA_ESCOLAR:${school.id}`;

  const loadNotices = useCallback(async () => {
    setLoadingNotices(true);
    try {
      const data = await listActiveComunicadosAndCleanup(school.id);
      setNotices(role === 'junta' ? data.filter((n) => n.emisor === 'junta') : data);
    } catch {
      setPublishFeedback({ type: 'err', text: 'Error al cargar comunicados.' });
    } finally {
      setLoadingNotices(false);
    }
  }, [school.id, role]);

  const loadLicencias = useCallback(async () => {
    setLoadingLicencias(true);
    try {
      const data = await listLicencias(school.id);
      setLicencias(data);
    } catch {
      // Handled gracefully
    } finally {
      setLoadingLicencias(false);
    }
  }, [school.id]);

  const loadAsistencias = useCallback(async () => {
    setLoadingAsistencias(true);
    try {
      const data = await listAsistencias(school.id);
      setAsistencias(data);
    } catch {
      // Handled gracefully
    } finally {
      setLoadingAsistencias(false);
    }
  }, [school.id]);

  useEffect(() => {
    if (role === 'direccion') {
      void loadNotices();
      void loadLicencias();
      void loadAsistencias();
    } else if (role === 'junta') {
      void loadNotices();
    } else {
      void loadLicencias();
      void listActiveComunicadosAndCleanup(school.id).catch(() => undefined);
    }
  }, [role, school.id, loadNotices, loadLicencias, loadAsistencias]);

  useEffect(() => {
    if (role !== 'direccion') return;
    QRCode.toDataURL(qrPayload, {
      width: 640,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [role, qrPayload]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setPublishFeedback(null);
    const remainingSlots = 2 - selectedImages.length;
    if (remainingSlots <= 0) {
      setPublishFeedback({ type: 'err', text: 'Máximo 2 imágenes.' });
      return;
    }

    setCompressing(true);
    try {
      const toProcess = Array.from(files).slice(0, remainingSlots);
      const compressed = await Promise.all(
        toProcess.map((f) => compressImageToJpegBase64(f, 1000, 0.75, 450_000))
      );
      setSelectedImages((prev) => [...prev, ...compressed].slice(0, 2));
    } catch (err) {
      setPublishFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al comprimir.',
      });
    } finally {
      setCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishFeedback(null);
    if (title.trim().length < 2) {
      setPublishFeedback({ type: 'err', text: 'Escribe un título.' });
      return;
    }
    if (selectedImages.length === 0) {
      setPublishFeedback({ type: 'err', text: 'Adjunta al menos 1 foto.' });
      return;
    }

    setPublishing(true);
    try {
      await createComunicado({
        colegioId: school.id,
        titulo: title,
        emisor: (role === 'junta' ? 'junta' : 'direccion') as NoticeIssuer,
        imagenesBase64: selectedImages,
      });
      setTitle('');
      setSelectedImages([]);
      setPublishFeedback({ type: 'ok', text: 'Publicado · Vigencia 7 días' });
      await loadNotices();
    } catch {
      setPublishFeedback({ type: 'err', text: 'No se pudo publicar.' });
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteNotice = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteComunicado(school.id, id);
      setNotices((prev) => prev.filter((n) => n.id !== id));
    } catch {
      setPublishFeedback({ type: 'err', text: 'Error al eliminar.' });
    } finally {
      setDeletingId(null);
    }
  };

  const filteredLicencias = useMemo(() => {
    return licencias.filter((item) => {
      if (cursoFilterLic !== 'ALL' && item.curso !== cursoFilterLic) return false;
      if (dateFilterLic && formatISODate(item.fechaCreacion) !== dateFilterLic) return false;
      return true;
    });
  }, [licencias, cursoFilterLic, dateFilterLic]);

  const filteredAsistencias = useMemo(() => {
    return asistencias.filter((item) => {
      if (cursoFilterAsis !== 'ALL' && item.curso !== cursoFilterAsis) return false;
      if (dateFilterAsis && formatISODate(item.fechaCreacion) !== dateFilterAsis) return false;
      return true;
    });
  }, [asistencias, cursoFilterAsis, dateFilterAsis]);

  const availableCourses = useMemo(() => {
    const set = new Set<string>(school.cursos);
    licencias.forEach((l) => set.add(l.curso));
    asistencias.forEach((a) => set.add(a.curso));
    return Array.from(set).sort();
  }, [school.cursos, licencias, asistencias]);

  const handleExportAsistenciasCsv = () => {
    downloadCsv(
      `asistencias-${school.id}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Fecha y Hora', 'Padre / Tutor', 'Estudiante', 'Curso / Paralelo'],
      filteredAsistencias.map((a) => [
        formatDateTime(a.fechaCreacion),
        a.tutor,
        a.estudiante,
        a.curso,
      ])
    );
  };

  const handleDownloadQR = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `QR-asistencia-${school.id}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const roleMeta = ROLE_LABELS[role];

  const tabs: { id: StaffTab; label: string; icon: React.ReactNode; activeClass: string }[] =
    role === 'direccion'
      ? [
          { id: 'comunicados', label: 'Comunicados', icon: <FileText className="h-4 w-4" />, activeClass: 'bg-blue-600 text-white' },
          { id: 'licencias', label: 'Licencias', icon: <ClipboardList className="h-4 w-4" />, activeClass: 'bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white' },
          { id: 'asistencias', label: 'Asistencias', icon: <CheckCircle2 className="h-4 w-4" />, activeClass: 'bg-gradient-to-r from-[#059669] to-[#10B981] text-white' },
          { id: 'qr', label: 'QR', icon: <QrCode className="h-4 w-4" />, activeClass: 'bg-indigo-600 text-white' },
        ]
      : role === 'junta'
        ? [{ id: 'comunicados', label: 'Mis comunicados', icon: <FileText className="h-4 w-4" />, activeClass: 'bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] text-white' }]
        : [{ id: 'licencias', label: 'Licencias', icon: <ClipboardList className="h-4 w-4" />, activeClass: 'bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white' }];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-900/15">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <SchoolCrest src={school.escudo} name={school.nombre} size="sm" />
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-extrabold text-white truncate">
                {school.nombre}
              </h1>
              <span
                className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md ${roleMeta.badgeClass}`}
              >
                {roleMeta.title}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Salir</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {tabs.length > 1 && (
          <div className="overflow-x-auto pb-1">
            <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white shadow-sm border border-indigo-100">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === tab.id
                      ? `${tab.activeClass} shadow-xs`
                      : 'text-slate-600 hover:text-indigo-700'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* TAB: COMUNICADOS */}
        {activeTab === 'comunicados' && (role === 'direccion' || role === 'junta') && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-5 rounded-3xl bg-white shadow-md shadow-indigo-950/5 p-5 sm:p-6">
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                Nuevo comunicado
              </h2>

              <form onSubmit={handlePublish} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Título
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ej. Reunión general"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <span className="block text-xs font-bold text-slate-700 mb-2">
                    Fotos ({selectedImages.length}/2)
                  </span>

                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => void handleFilesSelected(e.target.files)}
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleFilesSelected(e.target.files)}
                  />

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={compressing || selectedImages.length >= 2}
                      onClick={() => cameraInputRef.current?.click()}
                      className="min-h-[50px] px-3 rounded-xl bg-indigo-50 text-xs font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Camera className="h-4 w-4" />
                      <span>Cámara</span>
                    </button>
                    <button
                      type="button"
                      disabled={compressing || selectedImages.length >= 2}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[50px] px-3 rounded-xl bg-violet-50 text-xs font-bold text-violet-700 hover:bg-violet-100 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ImagePlus className="h-4 w-4" />
                      <span>Galería</span>
                    </button>
                  </div>

                  {compressing && (
                    <div className="mt-3 flex items-center gap-2 text-xs font-medium text-indigo-600">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Comprimiendo...</span>
                    </div>
                  )}

                  {selectedImages.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-2.5">
                      {selectedImages.map((src, idx) => (
                        <div
                          key={idx}
                          className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
                        >
                          <img
                            src={src}
                            alt={`Foto ${idx + 1}`}
                            className="h-32 w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedImages((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="absolute top-1.5 right-1.5 h-8 w-8 rounded-lg bg-slate-900/75 text-white flex items-center justify-center cursor-pointer"
                            aria-label="Quitar"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {publishFeedback && (
                  <p
                    className={`text-xs font-bold rounded-xl px-3.5 py-2.5 ${
                      publishFeedback.type === 'ok'
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {publishFeedback.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={publishing || compressing}
                  className={`w-full min-h-[52px] rounded-2xl text-white text-sm font-bold shadow-lg disabled:opacity-60 transition-opacity flex items-center justify-center gap-2 cursor-pointer ${
                    role === 'junta'
                      ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 shadow-purple-600/25'
                      : 'bg-gradient-to-r from-blue-600 to-indigo-600 shadow-blue-600/25'
                  }`}
                >
                  {publishing && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{publishing ? 'Publicando...' : 'Publicar (7 días)'}</span>
                </button>
              </form>
            </section>

            <section className="lg:col-span-7 rounded-3xl bg-white shadow-md shadow-indigo-950/5 overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-extrabold text-slate-900 tabular-nums">
                  Activos ({notices.length})
                </h2>
                <button
                  type="button"
                  onClick={loadNotices}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 hover:bg-indigo-100 cursor-pointer"
                  aria-label="Actualizar"
                >
                  <RefreshCw className={`h-4 w-4 ${loadingNotices ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {loadingNotices ? (
                <div className="p-8 text-center text-sm text-indigo-500">Cargando...</div>
              ) : notices.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">Sin comunicados</div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {notices.map((n) => {
                    const isDir = n.emisor === 'direccion';
                    const canDelete = role === 'direccion' || n.emisor === 'junta';
                    return (
                      <li
                        key={n.id}
                        className="p-4 sm:p-5 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 font-bold px-2.5 py-0.5 rounded-lg text-white ${
                                isDir
                                  ? 'bg-blue-600'
                                  : 'bg-gradient-to-r from-fuchsia-600 to-purple-600'
                              }`}
                            >
                              {isDir ? (
                                <Building2 className="h-3 w-3" />
                              ) : (
                                <Users className="h-3 w-3" />
                              )}
                              <span>{isDir ? 'Dirección' : 'Junta'}</span>
                            </span>
                            <span className="text-slate-500 tabular-nums">
                              {formatShortDate(n.fechaCreacion)} · {daysUntilExpiration(n.fechaExpiracion)} d
                            </span>
                          </div>
                          <p className="mt-1.5 text-sm font-bold text-slate-900 truncate">
                            {n.titulo}
                          </p>
                        </div>

                        {canDelete && (
                          <button
                            type="button"
                            disabled={deletingId === n.id}
                            onClick={() => void handleDeleteNotice(n.id)}
                            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-40 cursor-pointer"
                            aria-label="Eliminar"
                          >
                            {deletingId === n.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* TAB: LICENCIAS */}
        {activeTab === 'licencias' && (role === 'direccion' || role === 'profesores') && (
          <section className="rounded-3xl bg-white shadow-md shadow-indigo-950/5 overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-extrabold text-slate-900 tabular-nums">
                Licencias ({filteredLicencias.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={cursoFilterLic}
                  onChange={(e) => setCursoFilterLic(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Todos los cursos</option>
                  {availableCourses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={dateFilterLic}
                  onChange={(e) => setDateFilterLic(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                />
                {dateFilterLic && (
                  <button
                    type="button"
                    onClick={() => setDateFilterLic('')}
                    className="min-h-[42px] px-3 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Todas
                  </button>
                )}
                <button
                  type="button"
                  onClick={loadLicencias}
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 cursor-pointer"
                  aria-label="Actualizar"
                >
                  <RefreshCw className={`h-4 w-4 ${loadingLicencias ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {loadingLicencias ? (
              <div className="p-8 text-center text-sm text-indigo-500">Cargando...</div>
            ) : filteredLicencias.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">Sin licencias</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-emerald-50/70 text-xs font-bold text-emerald-900 border-b border-emerald-100">
                    <tr>
                      <th className="px-5 py-3">Fecha</th>
                      <th className="px-5 py-3">Estudiante</th>
                      <th className="px-5 py-3">Curso</th>
                      <th className="px-5 py-3">Motivo</th>
                      <th className="px-5 py-3">Días</th>
                      <th className="px-5 py-3">Celular</th>
                      <th className="px-5 py-3">Respaldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLicencias.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                          {formatDateTime(l.fechaCreacion)}
                        </td>
                        <td className="px-5 py-3.5 font-bold text-slate-900">{l.estudiante}</td>
                        <td className="px-5 py-3.5 text-slate-700 whitespace-nowrap">{l.curso}</td>
                        <td className="px-5 py-3.5 text-slate-700">{l.motivo}</td>
                        <td className="px-5 py-3.5 text-slate-700 tabular-nums">
                          {l.dias === '1' ? '1 d' : `${l.dias} d`}
                        </td>
                        <td className="px-5 py-3.5 text-slate-700 tabular-nums whitespace-nowrap">
                          {l.celular}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {l.respaldoBase64 ? (
                            <button
                              type="button"
                              onClick={() =>
                                setBackupViewer({
                                  title: `Respaldo · ${l.estudiante}`,
                                  imageBase64: l.respaldoBase64!,
                                })
                              }
                              className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg bg-orange-50 border border-orange-200 text-xs font-bold text-orange-700 hover:bg-orange-100 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Ver respaldo</span>
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* TAB: ASISTENCIAS QR */}
        {activeTab === 'asistencias' && role === 'direccion' && (
          <section className="rounded-3xl bg-white shadow-md shadow-indigo-950/5 overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-extrabold text-slate-900 tabular-nums">
                Asistencias QR ({filteredAsistencias.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={cursoFilterAsis}
                  onChange={(e) => setCursoFilterAsis(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Todos los cursos</option>
                  {availableCourses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={dateFilterAsis}
                  onChange={(e) => setDateFilterAsis(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                />
                <button
                  type="button"
                  onClick={handleExportAsistenciasCsv}
                  disabled={filteredAsistencias.length === 0}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>Excel / CSV</span>
                </button>
              </div>
            </div>

            {loadingAsistencias ? (
              <div className="p-8 text-center text-sm text-indigo-500">Cargando...</div>
            ) : filteredAsistencias.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">Sin asistencias</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-amber-50 text-xs font-bold text-amber-900 border-b border-amber-100">
                    <tr>
                      <th className="px-5 py-3">Fecha y Hora</th>
                      <th className="px-5 py-3">Tutor</th>
                      <th className="px-5 py-3">Estudiante</th>
                      <th className="px-5 py-3">Curso</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAsistencias.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                          {formatDateTime(a.fechaCreacion)}
                        </td>
                        <td className="px-5 py-3.5 font-bold text-slate-900">{a.tutor}</td>
                        <td className="px-5 py-3.5 text-slate-700">{a.estudiante}</td>
                        <td className="px-5 py-3.5 text-slate-700 whitespace-nowrap">{a.curso}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* TAB: CODIGO QR */}
        {activeTab === 'qr' && role === 'direccion' && (
          <section className="max-w-lg mx-auto rounded-3xl bg-white shadow-md shadow-indigo-950/5 p-6 sm:p-8 text-center">
            <div className="qr-print-area flex flex-col items-center">
              <SchoolCrest src={school.escudo} name={school.nombre} size="lg" />
              <h2 className="mt-4 font-display text-xl font-extrabold text-slate-900">
                {school.nombre}
              </h2>
              <p className="mt-1 text-sm font-medium text-indigo-600">
                Asistencia de reunión
              </p>

              <div className="mt-6 p-4 rounded-3xl bg-white border-2 border-indigo-100 shadow-sm inline-block">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR ${school.nombre}`}
                    className="h-64 w-64"
                  />
                ) : (
                  <div className="h-64 w-64 flex items-center justify-center text-indigo-400">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                )}
              </div>

              <p className="mt-4 text-xs font-medium text-slate-400">
                Mi Colegio Digital
              </p>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleDownloadQR}
                disabled={!qrDataUrl}
                className="min-h-[50px] px-4 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-bold shadow-md disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Descargar</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                disabled={!qrDataUrl}
                className="min-h-[50px] px-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 text-white text-sm font-bold shadow-md disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                <span>Imprimir</span>
              </button>
            </div>
          </section>
        )}
      </main>

      {backupViewer && (
        <ImageLightbox
          title={backupViewer.title}
          images={[
            {
              id: 'respaldo',
              colegioId: school.id,
              comunicadoId: 'respaldo',
              orden: 0,
              imagenBase64: backupViewer.imageBase64,
            },
          ]}
          initialIndex={0}
          onClose={() => setBackupViewer(null)}
        />
      )}
    </div>
  );
};
