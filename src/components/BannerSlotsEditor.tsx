import React, { useState } from 'react';
import { ImagePlus, Link as LinkIcon, Loader2, Trash2 } from 'lucide-react';
import { BANNER_SLOT_COUNT, type BannerSlide } from '../types';
import { compressImageToJpegBase64, estimateDataUrlKb } from '../utils/media';

interface BannerSlotsEditorProps {
  title: string;
  subtitle: string;
  slides: BannerSlide[];
  onChange: (nextSlides: BannerSlide[]) => void;
  onError: (msg: string) => void;
  sampleSlides?: BannerSlide[];
}

export const BannerSlotsEditor: React.FC<BannerSlotsEditorProps> = ({
  title,
  subtitle,
  slides,
  onChange,
  onError,
  sampleSlides,
}) => {
  const [compressingIdx, setCompressingIdx] = useState<number | null>(null);

  // Asegurar siempre exactamente 5 ranuras en la UI
  const normalized: BannerSlide[] = Array.from({ length: BANNER_SLOT_COUNT }, (_, idx) => ({
    imagen: slides[idx]?.imagen || '',
    url: slides[idx]?.url || '',
  }));

  const filledCount = normalized.filter((s) => Boolean(s.imagen.trim())).length;

  const updateSlot = (idx: number, patch: Partial<BannerSlide>) => {
    const next = normalized.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChange(next);
  };

  const clearSlot = (idx: number) => {
    updateSlot(idx, { imagen: '', url: '' });
  };

  const handleFileUpload = async (idx: number, file: File | null) => {
    if (!file) return;
    setCompressingIdx(idx);
    try {
      // Compresión automática: máx. 800px, WebP/JPEG calidad 0.75, < 120 KB
      const compressed = await compressImageToJpegBase64(file, 800, 0.75, 118_000);
      updateSlot(idx, { imagen: compressed });
    } catch {
      onError(`No se pudo procesar la Imagen ${idx + 1}. Intenta con otro archivo.`);
    } finally {
      setCompressingIdx(null);
    }
  };

  return (
    <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-extrabold text-[#0F294A]">{title}</p>
          <p className="text-[11px] text-slate-500">{subtitle}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {filledCount === 0 && sampleSlides && sampleSlides.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const padded = Array.from({ length: BANNER_SLOT_COUNT }, (_, idx) => ({
                  imagen: sampleSlides[idx]?.imagen || '',
                  url: sampleSlides[idx]?.url || '',
                }));
                onChange(padded);
              }}
              className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-slate-300 text-[#0F294A] hover:bg-slate-100 cursor-pointer"
            >
              Cargar muestra
            </button>
          )}
          <span
            className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-md tabular-nums ${
              filledCount > 0 ? 'bg-emerald-100 text-[#107C55]' : 'bg-slate-200 text-slate-600'
            }`}
          >
            {filledCount} / {BANNER_SLOT_COUNT}
          </span>
        </div>
      </div>

      <p className="text-[11px] font-medium text-[#0F294A]/85 bg-amber-50/90 border border-amber-200/80 rounded-lg px-2.5 py-1.5 leading-snug">
        Sugerencia: Formato horizontal (ej. 800×250 px). Si subes imágenes cuadradas o verticales,
        se adaptarán automáticamente sin recortarse.
      </p>

      <div className="space-y-2.5">
        {normalized.map((slot, idx) => {
          const isDataUrl = slot.imagen.startsWith('data:image/');
          const kbSize = isDataUrl ? estimateDataUrlKb(slot.imagen) : 0;
          const isBusy = compressingIdx === idx;
          const hasContent = Boolean(slot.imagen.trim() || slot.url.trim());

          return (
            <div
              key={idx}
              className="rounded-xl bg-white border border-slate-200/80 p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#0F294A]/10 text-[#0F294A] text-[10px] font-extrabold">
                    Imagen {idx + 1}
                  </span>
                  {isDataUrl && (
                    <span className="text-[10px] font-semibold text-[#107C55] tabular-nums">
                      Optimizada · {kbSize} KB
                    </span>
                  )}
                </div>

                {hasContent && (
                  <button
                    type="button"
                    onClick={() => clearSlot(idx)}
                    aria-label={`Limpiar Imagen ${idx + 1}`}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-md transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Limpiar</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {slot.imagen.trim() ? (
                  <img
                    src={slot.imagen}
                    alt={`Vista previa Imagen ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-12 w-20 rounded-lg object-contain border border-slate-200 bg-slate-100 shrink-0"
                  />
                ) : (
                  <div className="h-12 w-20 rounded-lg bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-slate-400 shrink-0">
                    <ImagePlus className="h-4 w-4" />
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <label
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[32px] px-2.5 rounded-lg border text-[11px] font-bold transition-colors shrink-0 ${
                        isBusy
                          ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-wait'
                          : 'bg-emerald-50 border-emerald-200 text-[#107C55] hover:bg-emerald-100 cursor-pointer'
                      }`}
                    >
                      {isBusy ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin" />
                          <span>Comprimiendo...</span>
                        </>
                      ) : (
                        <>
                          <ImagePlus className="h-3 w-3" />
                          <span>Subir</span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isBusy}
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          e.target.value = '';
                          void handleFileUpload(idx, file);
                        }}
                      />
                    </label>
                    <input
                      type="text"
                      value={isDataUrl ? '' : slot.imagen}
                      onChange={(e) => updateSlot(idx, { imagen: e.target.value })}
                      placeholder={
                        isDataUrl ? 'Reemplazar con URL https://...' : 'O pegar URL de imagen'
                      }
                      className="flex-1 min-w-[120px] min-h-[32px] px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F294A]/15"
                    />
                  </div>

                  <div className="relative">
                    <LinkIcon
                      className="h-3 w-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="url"
                      maxLength={500}
                      value={slot.url}
                      onChange={(e) => updateSlot(idx, { url: e.target.value })}
                      placeholder="Enlace al hacer clic (opcional, https://...)"
                      className="w-full min-h-[32px] pl-7 pr-2.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F294A]/15"
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
