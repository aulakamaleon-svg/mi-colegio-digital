import React from 'react';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import type { GlobalAdConfig } from '../types';
import { isValidSafeUrl } from '../utils/media';

interface PromoCardProps {
  adConfig: GlobalAdConfig;
  variant: 'featured' | 'post-action';
}

export const PromoCard: React.FC<PromoCardProps> = ({ adConfig, variant }) => {
  const hasContent =
    adConfig.activo &&
    (Boolean(adConfig.bannerImagen) ||
      Boolean(adConfig.bannerTitulo.trim()) ||
      Boolean(adConfig.splashTexto.trim()));

  if (!hasContent) return null;

  const title = adConfig.bannerTitulo.trim() || adConfig.splashTexto.trim() || 'Descubre nuestras apps';
  const subtitle =
    adConfig.bannerSubtitulo.trim() ||
    (variant === 'post-action' ? 'Conoce más herramientas útiles' : '');
  const image = adConfig.bannerImagen || adConfig.splashImagen;
  const rawUrl = adConfig.bannerUrl.trim() || adConfig.splashUrl.trim();
  const safeHref = isValidSafeUrl(rawUrl) ? rawUrl : '';

  if (variant === 'post-action') {
    const content = (
      <div className="mt-5 rounded-2xl bg-gradient-to-br from-indigo-50 via-violet-50 to-sky-50 border border-indigo-200/80 p-3.5 text-left flex items-center gap-3 transition-colors hover:border-indigo-300">
        {image ? (
          <img
            src={image}
            alt={title}
            referrerPolicy="no-referrer"
            className="h-14 w-14 rounded-xl object-cover shrink-0 shadow-xs bg-white"
          />
        ) : (
          <div className="h-14 w-14 rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white flex items-center justify-center shrink-0">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <span className="inline-block text-[10px] font-extrabold tracking-wide text-indigo-700">
            Destacado
          </span>
          <p className="text-sm font-extrabold text-slate-900 truncate">{title}</p>
          {subtitle && (
            <p className="text-xs text-slate-600 line-clamp-1">{subtitle}</p>
          )}
        </div>
        {safeHref && (
          <span className="shrink-0 h-9 w-9 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm">
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
    );

    if (safeHref) {
      return (
        <a href={safeHref} target="_blank" rel="noopener noreferrer" className="block">
          {content}
        </a>
      );
    }
    return content;
  }

  const cardBody = (
    <div className="rounded-2xl bg-white shadow-md shadow-indigo-950/10 border border-indigo-100 overflow-hidden transition-all duration-150 hover:shadow-lg hover:border-indigo-300">
      <div className="h-1.5 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600" />
      <div className="p-4 flex items-center gap-3.5">
        {image ? (
          <img
            src={image}
            alt={title}
            referrerPolicy="no-referrer"
            className="h-16 w-16 rounded-2xl object-cover shrink-0 shadow-xs bg-slate-100"
          />
        ) : (
          <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-blue-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Sparkles className="h-7 w-7" aria-hidden="true" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-[10px] font-bold">
            Destacado
          </span>
          <p className="mt-1 text-sm sm:text-base font-extrabold text-slate-900 truncate">
            {title}
          </p>
          {subtitle && (
            <p className="text-xs font-medium text-slate-500 line-clamp-1 mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
        {safeHref && (
          <span className="shrink-0 inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl bg-indigo-600 text-white text-xs font-bold shadow-xs">
            <span>Abrir</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        )}
      </div>
    </div>
  );

  if (safeHref) {
    return (
      <a href={safeHref} target="_blank" rel="noopener noreferrer" className="block">
        {cardBody}
      </a>
    );
  }

  return cardBody;
};
