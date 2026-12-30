import React, { useEffect, useRef } from 'react';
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
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onFinishRef.current();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, []);

  const splashImage = adConfig.splashImagen || '';
  const splashText = adConfig.splashTexto.trim();
  const rawUrl = adConfig.splashUrl.trim();
  const safeHref = isValidSafeUrl(rawUrl) ? rawUrl : '';
  const showAd = adConfig.activo && (Boolean(splashImage) || Boolean(splashText));

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700 text-white px-5 py-8 sm:py-10 overflow-y-auto">
      {/* Bloque superior: escudo y nombre oficial del colegio */}
      <div className="flex flex-col items-center text-center max-w-sm mt-4 sm:mt-8">
        <div className="p-2.5 rounded-[2rem] bg-white/15 backdrop-blur-sm shadow-2xl shadow-indigo-950/30">
          <SchoolCrest src={school.escudo} name={school.nombre} size="xl" />
        </div>
        <h1 className="mt-5 font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-white text-balance leading-tight">
          {school.nombre}
        </h1>
        {school.ciudad && (
          <p className="mt-1.5 text-sm font-medium text-blue-100">{school.ciudad}</p>
        )}
        <p className="mt-2 text-xs font-bold text-white/75">Mi Colegio Digital</p>
        <div className="mt-5 h-1.5 w-36 overflow-hidden rounded-full bg-white/20">
          <div className="h-full w-full origin-left rounded-full bg-amber-400 animate-[splashProgress_2.5s_linear_forwards]" />
        </div>
      </div>

      {/* Bloque inferior: imagen promocional grande, texto breve y enlace de "1. Splash Screen" */}
      <div className="w-full max-w-md mt-6 pb-safe flex items-end justify-center">
        {showAd && (
          <div className="w-full rounded-3xl bg-white shadow-2xl shadow-indigo-950/30 overflow-hidden text-slate-900">
            {splashImage && (
              <img
                src={splashImage}
                alt={splashText || 'Destacado'}
                className="w-full max-h-56 sm:max-h-64 object-cover block bg-slate-100"
              />
            )}
            {(splashText || safeHref) && (
              <div className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">
                    Destacado
                  </span>
                  {splashText && (
                    <p className="mt-0.5 text-sm sm:text-base font-bold text-slate-900 leading-snug line-clamp-2">
                      {splashText}
                    </p>
                  )}
                </div>
                {safeHref && (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 inline-flex items-center gap-1 min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold shadow-md hover:brightness-105 whitespace-nowrap"
                  >
                    <span>Conocer más</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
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
