import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  FileText,
  KeyRound,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Users,
  ZoomIn,
} from 'lucide-react';
import {
  listActiveComunicadosAndCleanup,
  loadComunicadoImages,
} from '../services/firestoreService';
import type { Colegio, Comunicado, ComunicadoImagen, GlobalAdConfig, NoticeIssuer } from '../types';
import { daysUntilExpiration, formatShortDate } from '../utils/media';
import { AttendanceQRModal } from './AttendanceQRModal';
import { ImageLightbox } from './ImageLightbox';
import { LeaveRequestModal } from './LeaveRequestModal';
import { PromoCard } from './PromoCard';
import { PWAInstallButton } from './PWAInstallButton';
import { SchoolCrest } from './SchoolCrest';

interface ParentPortalProps {
  school: Colegio;
  adConfig: GlobalAdConfig;
  onChangeSchool: () => void;
  onOpenStaffAccess: () => void;
  onOpenAdminAccess: () => void;
}

interface NoticeCardProps {
  schoolId: string;
  notice: Comunicado;
  onOpenViewer: (title: string, images: ComunicadoImagen[], initialIndex: number) => void;
}

const NoticeCard: React.FC<NoticeCardProps> = ({ schoolId, notice, onOpenViewer }) => {
  const [images, setImages] = useState<ComunicadoImagen[] | null>(null);
  const [loadingImgs, setLoadingImgs] = useState(false);

  useEffect(() => {
    let active = true;
    const fetchPreview = async () => {
      setLoadingImgs(true);
      try {
        const loaded = await loadComunicadoImages(schoolId, notice.id);
        if (active) setImages(loaded);
      } catch {
        if (active) setImages([]);
      } finally {
        if (active) setLoadingImgs(false);
      }
    };
    void fetchPreview();
    return () => {
      active = false;
    };
  }, [schoolId, notice.id]);

  const isDireccion = notice.emisor === 'direccion';
  const remainingDays = daysUntilExpiration(notice.fechaExpiracion);

  return (
    <article
      className={`rounded-2xl bg-white shadow-md shadow-indigo-950/5 border border-white border-l-[6px] overflow-hidden ${
        isDireccion ? 'border-l-blue-600' : 'border-l-fuchsia-600'
      }`}
    >
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold shadow-xs ${
              isDireccion
                ? 'bg-blue-600 text-white'
                : 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white'
            }`}
          >
            {isDireccion ? (
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isDireccion ? 'Dirección' : 'Junta Escolar'}</span>
          </span>
          <span className="text-slate-500 font-medium tabular-nums">
            {formatShortDate(notice.fechaCreacion)} · {remainingDays <= 1 ? 'Hoy' : `${remainingDays} d`}
          </span>
        </div>

        <h3 className="mt-3 font-display text-base sm:text-lg font-bold text-slate-900 leading-snug">
          {notice.titulo}
        </h3>
      </div>

      <div className="px-4 pb-4 sm:px-5 sm:pb-5">
        {loadingImgs ? (
          <div className="h-52 rounded-2xl bg-indigo-50/70 flex flex-col items-center justify-center gap-2 text-indigo-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="text-xs font-medium">Cargando...</span>
          </div>
        ) : images && images.length > 0 ? (
          <div className={`grid gap-2 ${images.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {images.map((img, idx) => (
              <button
                key={img.id}
                type="button"
                onClick={() => onOpenViewer(notice.titulo, images, idx)}
                className="group relative overflow-hidden rounded-2xl bg-slate-100 border border-slate-200/80 cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                <img
                  src={img.imagenBase64}
                  alt={`${notice.titulo} - ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className={`w-full object-cover object-top transition-transform duration-150 group-hover:scale-[1.02] ${
                    images.length > 1 ? 'h-48 sm:h-52' : 'max-h-[380px] h-64 sm:h-80'
                  }`}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent flex items-end justify-between p-2.5">
                  <span className="text-[11px] font-semibold text-white">
                    {images.length > 1 ? `Hoja ${idx + 1}` : 'Ampliar'}
                  </span>
                  <span className="h-8 w-8 rounded-xl bg-white/25 backdrop-blur-sm text-white flex items-center justify-center">
                    <ZoomIn className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="h-24 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center text-xs text-slate-400">
            Sin imagen
          </div>
        )}
      </div>
    </article>
  );
};

export const ParentPortal: React.FC<ParentPortalProps> = ({
  school,
  adConfig,
  onChangeSchool,
  onOpenStaffAccess,
  onOpenAdminAccess,
}) => {
  const [notices, setNotices] = useState<Comunicado[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterIssuer, setFilterIssuer] = useState<'all' | NoticeIssuer>('all');
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showQRModal, setShowQRModal] = useState(false);
  const [viewer, setViewer] = useState<{
    title: string;
    images: ComunicadoImagen[];
    initialIndex: number;
  } | null>(null);

  const loadNotices = useCallback(
    async (forceRefresh = false) => {
      setLoading(true);
      setError(null);
      try {
        const data = await listActiveComunicadosAndCleanup(school.id, forceRefresh);
        setNotices(data);
      } catch {
        setError('No se pudieron cargar los comunicados.');
      } finally {
        setLoading(false);
      }
    },
    [school.id]
  );

  useEffect(() => {
    void loadNotices(false);
  }, [loadNotices]);

  const filteredNotices = useMemo(() => {
    if (filterIssuer === 'all') return notices;
    return notices.filter((n) => n.emisor === filterIssuer);
  }, [notices, filterIssuer]);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-900/15">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <SchoolCrest src={school.escudo} name={school.nombre} size="sm" />
            <h1 className="font-display text-sm sm:text-base font-extrabold text-white truncate">
              {school.nombre}
            </h1>
          </div>
          <button
            type="button"
            onClick={onChangeSchool}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cambiar</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Acciones rápidas y Banner Destacado */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
            <div className="grid grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => setShowLeaveModal(true)}
                className="min-h-[128px] rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 hover:brightness-105 text-white p-4 sm:p-5 text-left flex flex-col justify-between shadow-lg shadow-emerald-600/25 transition-all duration-150 active:scale-[0.97] cursor-pointer"
              >
                <div className="h-12 w-12 rounded-2xl bg-white/20 flex items-center justify-center">
                  <FileText className="h-7 w-7" aria-hidden="true" />
                </div>
                <span className="font-display text-base sm:text-lg font-extrabold leading-tight">
                  Pedir Licencia
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowQRModal(true)}
                className="min-h-[128px] rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 hover:brightness-105 text-white p-4 sm:p-5 text-left flex flex-col justify-between shadow-lg shadow-orange-600/25 transition-all duration-150 active:scale-[0.97] cursor-pointer"
              >
                <div className="h-12 w-12 rounded-2xl bg-white/20 flex items-center justify-center">
                  <QrCode className="h-7 w-7" aria-hidden="true" />
                </div>
                <span className="font-display text-base sm:text-lg font-extrabold leading-tight">
                  Asistencia QR
                </span>
              </button>
            </div>

            <PromoCard adConfig={adConfig} variant="featured" />
          </div>

          {/* Muro de Comunicados */}
          <section className="lg:col-span-7 space-y-4" aria-label="Comunicados">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
                Comunicados
              </h2>
              <button
                type="button"
                onClick={() => void loadNotices(true)}
                disabled={loading}
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-white shadow-sm border border-indigo-100 text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                aria-label="Actualizar"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white shadow-sm border border-indigo-100">
              {(
                [
                  { id: 'all', label: 'Todos', active: 'bg-indigo-600 text-white shadow-xs' },
                  { id: 'direccion', label: 'Dirección', active: 'bg-blue-600 text-white shadow-xs' },
                  {
                    id: 'junta',
                    label: 'Junta',
                    active: 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white shadow-xs',
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterIssuer(tab.id)}
                  className={`min-h-[38px] px-4 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filterIssuer === tab.id ? tab.active : 'text-slate-600 hover:text-indigo-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="space-y-4">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="rounded-2xl bg-white shadow-sm p-5 space-y-3 animate-pulse"
                  >
                    <div className="h-5 w-28 rounded-lg bg-indigo-100" />
                    <div className="h-5 w-3/4 rounded bg-slate-200" />
                    <div className="h-48 rounded-2xl bg-indigo-50" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="rounded-2xl bg-white shadow-sm border border-rose-200 p-5 text-sm font-medium text-rose-700">
                {error}
              </div>
            ) : filteredNotices.length === 0 ? (
              <div className="rounded-2xl bg-white shadow-md shadow-indigo-950/5 p-10 text-center">
                <div className="mx-auto h-14 w-14 rounded-2xl bg-indigo-50 text-indigo-400 flex items-center justify-center">
                  <FileText className="h-7 w-7" aria-hidden="true" />
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                  Sin comunicados vigentes
                </h3>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredNotices.map((notice) => (
                  <NoticeCard
                    key={notice.id}
                    schoolId={school.id}
                    notice={notice}
                    onOpenViewer={(title, images, initialIndex) =>
                      setViewer({ title, images, initialIndex })
                    }
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      <footer className="bg-white/80 backdrop-blur-sm border-t border-indigo-100 mt-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs font-medium text-slate-600">
          <div className="flex items-center gap-4">
            <span>Mi Colegio Digital</span>
            <PWAInstallButton variant="footer" />
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={onOpenStaffAccess}
              className="inline-flex items-center gap-1.5 min-h-[38px] hover:text-indigo-700 transition-colors cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Acceso Personal</span>
            </button>
            <button
              type="button"
              onClick={onOpenAdminAccess}
              className="inline-flex items-center gap-1.5 min-h-[38px] hover:text-indigo-700 transition-colors cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Admin Master</span>
            </button>
          </div>
        </div>
      </footer>

      {showLeaveModal && (
        <LeaveRequestModal
          school={school}
          adConfig={adConfig}
          onClose={() => setShowLeaveModal(false)}
        />
      )}

      {showQRModal && (
        <AttendanceQRModal
          school={school}
          adConfig={adConfig}
          onClose={() => setShowQRModal(false)}
        />
      )}

      {viewer && (
        <ImageLightbox
          title={viewer.title}
          images={viewer.images}
          initialIndex={viewer.initialIndex}
          onClose={() => setViewer(null)}
        />
      )}
    </div>
  );
};
