import React, { useEffect } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { Colegio, GlobalAdConfig } from '../types';
import { isValidSafeUrl } from '../utils/media';
import { SchoolCrest } from './SchoolCrest';

interface SplashScreenProps {
  school: Colegio;
  adConfig: GlobalAdConfig;
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ school, adConfig, onFinish }) => {
  useEffect(() => {
    const timer = window.setTimeout(onFinish, 2500);
    return () => window.clearTimeout(timer);
  }, [onFinish]);

  const showAd =
    adConfig.activo &&
    (Boolean(adConfig.splashImagen) ||
      Boolean(adConfig.splashTexto.trim()) ||
      Boolean(adConfig.bannerTitulo.trim()));
  const rawUrl = adConfig.splashUrl.trim() || adConfig.bannerUrl.trim();
  const safeHref = isValidSafeUrl(rawUrl) ? rawUrl : '';
  const adImage = adConfig.splashImagen || adConfig.bannerImagen;
  const adText = adConfig.splashTexto.trim() || adConfig.bannerTitulo.trim() || 'Descubre nuestras apps';

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700 text-white px-5 py-10">
      {/* Bloque superior: escudo y nombre oficial del colegio */}
      <div className="flex flex-col items-center text-center max-w-sm mt-6 sm:mt-10">
        <div className="p-2.5 rounded-[2rem] bg-white/15 backdrop-blur-sm shadow-2xl shadow-indigo-950/30">
          <SchoolCrest src={school.escudo} name={school.nombre} size="xl" />
        </div>
        <h1 className="mt-6 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white text-balance">
          {school.nombre}
        </h1>
        {school.ciudad && (
          <p className="mt-1.5 text-sm font-medium text-blue-100">{school.ciudad}</p>
        )}
        <p className="mt-2.5 text-xs font-bold text-white/75">Mi Colegio Digital</p>
        <div className="mt-6 h-1.5 w-36 overflow-hidden rounded-full bg-white/20">
          <div className="h-full w-full origin-left rounded-full bg-amber-400 animate-[splashProgress_2.5s_linear_forwards]" />
        </div>
      </div>

      {/* Bloque inferior: tarjeta promocional elegante con botón "Conocer más" */}
      <div className="w-full max-w-md min-h-[76px] flex items-end justify-center pb-safe">
        {showAd && (
          <div className="w-full rounded-2xl bg-white/95 backdrop-blur-md p-4 shadow-2xl shadow-indigo-950/25 flex items-center gap-3.5 text-slate-900">
            {adImage && (
              <img
                src={adImage}
                alt="Destacado"
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-xl object-cover shrink-0 bg-slate-100 shadow-xs"
              />
            )}
            <div className="min-w-0 flex-1">
              <span className="inline-block text-[10px] font-extrabold text-indigo-600">
                Destacado
              </span>
              <p className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                {adText}
              </p>
            </div>
            {safeHref && (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 inline-flex items-center gap-1 min-h-[40px] px-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold shadow-md hover:opacity-95 whitespace-nowrap"
              >
                <span>Conocer más</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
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
