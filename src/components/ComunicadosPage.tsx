import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  FileText,
  KeyRound,
  Loader2,
  RefreshCw,
  Users,
  ZoomIn,
} from 'lucide-react';
import {
  listActiveComunicadosAndCleanup,
  loadComunicadoImages,
} from '../services/firestoreService';
import type { Colegio, Comunicado, ComunicadoImagen, NoticeIssuer } from '../types';
import { daysUntilExpiration, formatShortDate } from '../utils/media';
import { ImageLightbox } from './ImageLightbox';

interface ComunicadosPageProps {
  school: Colegio;
  issuer: NoticeIssuer;
  onBack: () => void;
  onOpenPublish: () => void;
}

interface NoticeCardProps {
  schoolId: string;
  notice: Comunicado;
  isDireccion: boolean;
  onOpenViewer: (title: string, images: ComunicadoImagen[], initialIndex: number) => void;
}

const NoticeCard: React.FC<NoticeCardProps> = ({
  schoolId,
  notice,
  isDireccion,
  onOpenViewer,
}) => {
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

  const remainingDays = daysUntilExpiration(notice.fechaExpiracion);

  return (
    <article
      className={`rounded-2xl bg-white shadow-sm border border-slate-200/80 border-l-[5px] overflow-hidden ${
        isDireccion ? 'border-l-blue-600' : 'border-l-purple-600'
      }`}
    >
      <div className="p-4">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold ${
              isDireccion ? 'bg-blue-600 text-white' : 'bg-purple-600 text-white'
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
            {formatShortDate(notice.fechaCreacion)} ·{' '}
            {remainingDays <= 1 ? 'Hoy' : `${remainingDays} d`}
          </span>
        </div>

        <h3 className="mt-2.5 font-display text-base font-bold text-slate-900 leading-snug">
          {notice.titulo}
        </h3>
      </div>

      <div className="px-4 pb-4">
        {loadingImgs ? (
          <div className="h-44 rounded-xl bg-slate-50 flex flex-col items-center justify-center gap-2 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="text-xs font-medium">Cargando imagen...</span>
          </div>
        ) : images && images.length > 0 ? (
          <div className={`grid gap-2 ${images.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {images.map((img, idx) => (
              <button
                key={img.id}
                type="button"
                onClick={() => onOpenViewer(notice.titulo, images, idx)}
                className="group relative overflow-hidden rounded-xl bg-slate-100 border border-slate-200/80 cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                <img
                  src={img.imagenBase64}
                  alt={`${notice.titulo} - ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className={`w-full object-cover object-top transition-transform duration-150 group-hover:scale-[1.02] ${
                    images.length > 1 ? 'h-44' : 'max-h-[360px] h-64'
                  }`}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent flex items-end justify-between p-2.5">
                  <span className="text-[11px] font-semibold text-white">
                    {images.length > 1 ? `Hoja ${idx + 1}` : 'Ampliar con zoom'}
                  </span>
                  <span className="h-8 w-8 rounded-lg bg-white/25 backdrop-blur-sm text-white flex items-center justify-center">
                    <ZoomIn className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="h-20 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-xs text-slate-400">
            Sin imagen
          </div>
        )}
      </div>
    </article>
  );
};

export const ComunicadosPage: React.FC<ComunicadosPageProps> = ({
  school,
  issuer,
  onBack,
  onOpenPublish,
}) => {
  const isDireccion = issuer === 'direccion';
  const [notices, setNotices] = useState<Comunicado[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
        const all = await listActiveComunicadosAndCleanup(school.id, forceRefresh);
        setNotices(all.filter((n) => n.emisor === issuer));
      } catch {
        setError('No se pudieron cargar los comunicados.');
      } finally {
        setLoading(false);
      }
    },
    [school.id, issuer]
  );

  useEffect(() => {
    void loadNotices(false);
  }, [loadNotices]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200/80">
        <div className="max-w-md mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-2 -ml-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Volver al inicio del colegio</span>
          </button>

          <button
            type="button"
            onClick={() => void loadNotices(true)}
            disabled={loading}
            className="h-9 w-9 flex items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer shrink-0"
            aria-label="Actualizar comunicados"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-md mx-auto px-4 py-5 space-y-4">
        <section
          className={`rounded-3xl p-5 text-white shadow-md ${
            isDireccion
              ? 'bg-gradient-to-br from-blue-700 to-blue-600 shadow-blue-700/20'
              : 'bg-gradient-to-br from-indigo-600 to-purple-600 shadow-purple-700/20'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              {isDireccion ? (
                <Building2 className="h-6 w-6" aria-hidden="true" />
              ) : (
                <Users className="h-6 w-6" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-extrabold leading-tight">
                {isDireccion ? 'Comunicación Dirección' : 'Comunicación Junta Escolar'}
              </h1>
              <p className="text-xs font-medium text-white/85 truncate">
                {school.nombre}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenPublish}
            className="mt-4 w-full min-h-[46px] rounded-xl bg-white text-slate-900 text-sm font-bold shadow-sm hover:bg-slate-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <KeyRound
              className={`h-4 w-4 ${isDireccion ? 'text-blue-700' : 'text-purple-700'}`}
              aria-hidden="true"
            />
            <span>Publicar Comunicado (PIN)</span>
          </button>
        </section>

        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-4 space-y-3 animate-pulse"
              >
                <div className="h-5 w-24 rounded-lg bg-slate-200" />
                <div className="h-4 w-3/4 rounded bg-slate-200" />
                <div className="h-44 rounded-xl bg-slate-100" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl bg-white shadow-sm border border-rose-200 p-4 text-sm font-medium text-rose-700">
            {error}
          </div>
        ) : notices.length === 0 ? (
          <div className="rounded-2xl bg-white shadow-sm border border-slate-200/80 p-8 text-center">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
              <FileText className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-bold text-slate-700">
              Sin comunicados vigentes
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Los avisos se muestran durante 7 días.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {notices.map((notice) => (
              <NoticeCard
                key={notice.id}
                schoolId={school.id}
                notice={notice}
                isDireccion={isDireccion}
                onOpenViewer={(title, images, initialIndex) =>
                  setViewer({ title, images, initialIndex })
                }
              />
            ))}
          </div>
        )}
      </main>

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
