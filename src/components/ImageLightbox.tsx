import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { ComunicadoImagen } from '../types';

interface ImageLightboxProps {
  title: string;
  images: ComunicadoImagen[];
  initialIndex?: number;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  title,
  images,
  initialIndex = 0,
  onClose,
}) => {
  const [index, setIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setZoom(1);
  }, [index]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && index < images.length - 1) setIndex((i) => i + 1);
      if (e.key === 'ArrowLeft' && index > 0) setIndex((i) => i - 1);
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [index, images.length, onClose]);

  const current = images[index];
  if (!current) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col select-none"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 text-white">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold truncate">{title}</h3>
          <p className="text-xs text-slate-400 tabular-nums">
            Página {index + 1} de {images.length} · Zoom {Math.round(zoom * 100)}%
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
            disabled={zoom <= 1}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 transition-colors cursor-pointer"
            aria-label="Alejar imagen"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
            disabled={zoom >= 3}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 transition-colors cursor-pointer"
            aria-label="Acercar imagen"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          {zoom > 1 && (
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
              aria-label="Restablecer zoom"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] ml-1 flex items-center justify-center rounded-xl bg-white text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer"
            aria-label="Cerrar visor"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div
        className="flex-1 overflow-auto flex items-center justify-center p-4 touch-pan-x touch-pan-y"
        onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2))}
      >
        <img
          src={current.imagenBase64}
          alt={`${title} - página ${index + 1}`}
          referrerPolicy="no-referrer"
          draggable={false}
          className="max-h-full max-w-full rounded-lg shadow-2xl transition-transform duration-200 origin-center"
          style={{
            transform: `scale(${zoom})`,
            touchAction: 'pinch-zoom',
          }}
        />
      </div>

      {images.length > 1 && (
        <div className="flex items-center justify-center gap-4 px-4 py-3 border-t border-white/10">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-white/10 text-white text-sm font-medium hover:bg-white/20 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Anterior</span>
          </button>
          <span className="text-xs text-slate-300 tabular-nums">
            {index + 1} / {images.length}
          </span>
          <button
            type="button"
            disabled={index === images.length - 1}
            onClick={() => setIndex((i) => Math.min(images.length - 1, i + 1))}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-white/10 text-white text-sm font-medium hover:bg-white/20 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <span>Siguiente</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
};
