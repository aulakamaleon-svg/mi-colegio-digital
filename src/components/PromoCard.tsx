import React from 'react';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import type { GlobalAdConfig } from '../types';
import { isValidSafeUrl } from '../utils/media';

interface PromoCardProps {
  adConfig: GlobalAdConfig;
  variant: 'featured' | 'post-action';
  slot?: 'top' | 'bottom';
}

export const PromoCard: React.FC<PromoCardProps> = ({
  adConfig,
  variant,
  slot = 'top',
}) => {
  if (!adConfig.activo) return null;

  const isBottom = slot === 'bottom';
  const image = isBottom ? adConfig.bannerInferiorImagen : adConfig.bannerImagen;
  const title = isBottom ? adConfig.bannerInferiorTitulo.trim() : adConfig.bannerTitulo.trim();
  const subtitle = isBottom
    ? adConfig.bannerInferiorSubtitulo.trim()
    : adConfig.bannerSubtitulo.trim();
  const rawUrl = isBottom ? adConfig.bannerInferiorUrl.trim() : adConfig.bannerUrl.trim();
  const safeHref = isValidSafeUrl(rawUrl) ? rawUrl : '';

  if (variant === 'post-action') {
    const postImage = adConfig.bannerImagen || adConfig.bannerInferiorImagen || adConfig.splashImagen;
    const postTitle =
      adConfig.bannerTitulo.trim() ||
      adConfig.bannerInferiorTitulo.trim() ||
      adConfig.splashTexto.trim();
    const postSubtitle =
      adConfig.bannerSubtitulo.trim() || adConfig.bannerInferiorSubtitulo.trim();
    const postRawUrl =
      adConfig.bannerUrl.trim() || adConfig.bannerInferiorUrl.trim() || adConfig.splashUrl.trim();
    const postHref = isValidSafeUrl(postRawUrl) ? postRawUrl : '';

    if (!postImage && !postTitle) return null;

    const content = (
      <div className="mt-5 rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-left flex items-center gap-3 transition-colors hover:border-indigo-300">
        {postImage ? (
          <img
            src={postImage}
            alt={postTitle || 'Destacado'}
            referrerPolicy="no-referrer"
            className="h-14 w-14 rounded-xl object-cover shrink-0 bg-white shadow-xs"
          />
        ) : (
          <div className="h-14 w-14 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <span className="inline-block text-[10px] font-bold tracking-wide text-indigo-600">
            Destacado
          </span>
          <p className="text-sm font-bold text-slate-900 truncate">
            {postTitle || 'Descubre más'}
          </p>
          {postSubtitle && (
            <p className="text-xs text-slate-500 line-clamp-1">{postSubtitle}</p>
          )}
        </div>
        {postHref && (
          <span className="shrink-0 h-9 w-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
    );

    if (postHref) {
      return (
        <a href={postHref} target="_blank" rel="noopener noreferrer" className="block">
          {content}
        </a>
      );
    }
    return content;
  }

  // Banner horizontal rectangular (Superior o Inferior)
  if (!image && !title && !subtitle) return null;

  // Si solo hay imagen (sin título ni subtítulo), mostrar tarjeta limpia con imagen completa
  const imageOnly = Boolean(image) && !title && !subtitle;

  const cardBody = imageOnly ? (
    <div className="rounded-2xl bg-white shadow-sm border border-slate-200/80 overflow-hidden transition-all duration-150 hover:shadow-md">
      <img
        src={image}
        alt={isBottom ? 'Banner inferior' : 'Banner superior'}
        className="w-full h-28 sm:h-32 object-cover block"
      />
    </div>
  ) : image ? (
    <div className="rounded-2xl bg-white shadow-sm border border-slate-200/80 overflow-hidden transition-all duration-150 hover:shadow-md hover:border-slate-300">
      <img
        src={image}
        alt={title || (isBottom ? 'Banner inferior' : 'Banner superior')}
        className="w-full h-28 sm:h-32 object-cover block"
      />
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          {title && (
            <p className="text-sm font-bold text-slate-900 truncate leading-snug">{title}</p>
          )}
          {subtitle && (
            <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">{subtitle}</p>
          )}
        </div>
        {safeHref && (
          <span className="shrink-0 h-8 w-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
    </div>
  ) : (
    <div className="rounded-2xl bg-white shadow-sm border border-slate-200/80 px-4 py-3.5 flex items-center gap-3 transition-all duration-150 hover:shadow-md hover:border-slate-300">
      <div
        className={`h-11 w-11 rounded-xl text-white flex items-center justify-center shrink-0 ${
          isBottom
            ? 'bg-gradient-to-br from-indigo-500 to-violet-600'
            : 'bg-gradient-to-br from-blue-600 to-indigo-600'
        }`}
      >
        <Sparkles className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        {title && (
          <p className="text-sm font-bold text-slate-900 truncate leading-snug">{title}</p>
        )}
        {subtitle && (
          <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">{subtitle}</p>
        )}
      </div>
      {safeHref && (
        <span className="shrink-0 h-8 w-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </span>
      )}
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
