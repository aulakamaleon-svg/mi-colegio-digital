import React, { useEffect, useRef } from 'react';
import { ArrowUpRight, CalendarDays } from 'lucide-react';
import type { Colegio, GlobalAdConfig } from '../types';
import { isValidImageSrc, isValidSafeUrl } from '../utils/media';
import { SchoolCrest } from './SchoolCrest';

interface SplashScreenProps {
  school: Colegio;
  adConfig: GlobalAdConfig;
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ school, adConfig, onFinish }) => {
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onFinishRef.current();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, []);

  const effectiveGestion = adConfig?.gestion?.trim() || 'Gestión 2026';
  const firstTopSlide = Array.isArray(school?.bannersSuperior)
    ? school.bannersSuperior.find((s) => Boolean(s?.imagen?.trim()))
    : undefined;
  const rawSplashImage = (firstTopSlide?.imagen || school?.bannerSuperiorImagen || '').trim();
  const rawUrl = (firstTopSlide?.url || school?.bannerSuperiorUrl || '').trim();
  const safeHref = rawUrl && isValidSafeUrl(rawUrl) ? rawUrl : '';
  const showAd =
    school?.publicidadActiva !== false &&
    Boolean(rawSplashImage) &&
    isValidImageSrc(rawSplashImage);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-gradient-to-b from-[#0F294A] via-[#13335C] to-[#0A1C33] text-white px-5 py-8 sm:py-10 overflow-y-auto">
      {/* Bloque superior: escudo, nombre oficial del colegio y gestión */}
      <div className="flex flex-col items-center text-center max-w-sm mt-4 sm:mt-8">
        <div className="p-2.5 rounded-[2rem] bg-white/10 backdrop-blur-sm shadow-2xl shadow-slate-950/40 ring-1 ring-white/15">
          <SchoolCrest src={school?.escudo} name={school?.nombre || 'Mi Colegio Digital'} size="xl" />
        </div>
        <span className="mt-5 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#D97706] text-white text-xs font-bold shadow-md">
          <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{effectiveGestion}</span>
        </span>
        <h1 className="mt-3.5 font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-white text-balance leading-tight">
          {school?.nombre || 'Mi Colegio Digital'}
        </h1>
        {school?.ciudad && (
          <p className="mt-1.5 text-sm font-medium text-slate-300">{school.ciudad}</p>
        )}
        <p className="mt-2 text-xs font-semibold text-white/70">Mi Colegio Digital</p>
        <div className="mt-5 h-1.5 w-36 overflow-hidden rounded-full bg-white/20">
          <div className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#107C55] via-[#D97706] to-[#107C55] animate-[splashProgress_2.5s_linear_forwards]" />
        </div>
      </div>

      {/* Bloque inferior: únicamente publicidad exclusiva asignada a este colegio */}
      <div className="w-full max-w-md mt-6 pb-safe flex items-end justify-center">
        {showAd && (
          <div className="w-full rounded-3xl bg-slate-100 shadow-2xl shadow-slate-950/40 overflow-hidden text-slate-900">
            <div className="relative w-full h-36 sm:h-44 overflow-hidden bg-slate-100">
              <img
                src={rawSplashImage}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover scale-125 blur-md brightness-95 opacity-45 pointer-events-none select-none"
              />
              <img
                src={rawSplashImage}
                alt={`Publicidad ${school?.nombre || 'Colegio'}`}
                referrerPolicy="no-referrer"
                className="relative z-10 w-full h-full object-contain object-center block"
              />
            </div>
            {safeHref && (
              <div className="px-4 py-3 flex items-center justify-end">
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-1 min-h-[40px] px-4 rounded-xl bg-[#107C55] hover:bg-[#0D6A48] text-white text-xs font-bold shadow-md whitespace-nowrap"
                >
                  <span>Conocer más</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>
        )}
      </div>

      <style>{`
        @keyframes splashProgress {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }
      `}</style>
    </div>
  );
};
