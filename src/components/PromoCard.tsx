import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import type { BannerSlide, Colegio } from '../types';
import { isValidImageSrc, isValidSafeUrl } from '../utils/media';

interface PromoCardProps {
  school: Colegio;
  variant: 'featured' | 'post-action';
  slot?: 'top' | 'bottom';
}

function getValidSlides(school: Colegio | null | undefined, slot: 'top' | 'bottom'): BannerSlide[] {
  if (!school) return [];

  const fromArray = slot === 'bottom' ? school.bannersInferior : school.bannersSuperior;

  if (Array.isArray(fromArray) && fromArray.length > 0) {
    return fromArray
      .filter((s): s is BannerSlide => Boolean(s && typeof s.imagen === 'string'))
      .map((s) => ({
        imagen: (s.imagen || '').trim(),
        url: typeof s.url === 'string' ? s.url.trim() : '',
      }))
      .filter((s) => Boolean(s.imagen) && isValidImageSrc(s.imagen));
  }

  // Respaldo para colegios creados con el campo simple anterior
  const legacyImg = (
    slot === 'bottom' ? school.bannerInferiorImagen : school.bannerSuperiorImagen
  )?.trim();
  const legacyUrl = (
    slot === 'bottom' ? school.bannerInferiorUrl : school.bannerSuperiorUrl
  )?.trim();

  if (legacyImg && isValidImageSrc(legacyImg)) {
    return [{ imagen: legacyImg, url: legacyUrl || '' }];
  }

  return [];
}

export const PromoCard: React.FC<PromoCardProps> = ({
  school,
  variant,
  slot = 'top',
}) => {
  const isBottom = slot === 'bottom';
  const schoolId = school?.id || '';
  const publicidadActiva = school?.publicidadActiva !== false;

  const slides = useMemo(() => {
    if (!publicidadActiva) return [];
    if (variant === 'post-action') {
      const topSlides = getValidSlides(school, 'top');
      return topSlides.length > 0 ? topSlides : getValidSlides(school, 'bottom');
    }
    return getValidSlides(school, slot);
  }, [
    publicidadActiva,
    school,
    slot,
    variant,
  ]);

  const slideCount = slides.length;
  const slideSignature = useMemo(
    () => slides.map((s) => `${s.imagen.length}:${s.imagen.slice(0, 24)}:${s.imagen.slice(-16)}`).join('|'),
    [slides]
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [manualTick, setManualTick] = useState(0);

  // Reiniciar índice solo cuando cambia el colegio o el conjunto real de diapositivas
  useEffect(() => {
    setActiveIndex(0);
  }, [schoolId, slideSignature]);

  // Carrusel automático cada 3.5 segundos cuando hay 2 o más imágenes válidas
  useEffect(() => {
    if (slideCount < 2) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slideCount);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [slideCount, manualTick, schoolId]);

  if (!publicidadActiva || slideCount === 0) {
    return null;
  }

  const safeIndex = activeIndex % slideCount;
  const activeSlide = slides[safeIndex];
  if (!activeSlide?.imagen) {
    return null;
  }

  const activeHref = activeSlide.url && isValidSafeUrl(activeSlide.url) ? activeSlide.url : '';

  const goToSlide = (nextIdx: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const wrapped = ((nextIdx % slideCount) + slideCount) % slideCount;
    setActiveIndex(wrapped);
    setManualTick((t) => t + 1);
  };

  if (variant === 'post-action') {
    const inner = (
      <div className="mt-5 rounded-2xl bg-slate-100 border border-slate-200/80 shadow-sm overflow-hidden transition-all hover:shadow-md">
        <div className="relative w-full h-[104px] sm:h-[124px] overflow-hidden bg-slate-100">
          <img
            src={activeSlide.imagen}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover scale-125 blur-md brightness-95 opacity-45 pointer-events-none select-none"
          />
          <img
            src={activeSlide.imagen}
            alt={`Publicidad ${school?.nombre || 'Colegio'}`}
            referrerPolicy="no-referrer"
            className="relative z-10 w-full h-full object-contain object-center block"
          />
        </div>
        {activeHref && (
          <div className="px-3.5 py-2 bg-white flex items-center justify-end gap-1.5 text-[11px] font-bold text-[#0F294A]">
            <span>Ver más</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[#107C55]" aria-hidden="true" />
          </div>
        )}
      </div>
    );

    if (activeHref) {
      return (
        <a href={activeHref} target="_blank" rel="noopener noreferrer" className="block">
          {inner}
        </a>
      );
    }
    return inner;
  }

  // Banner asimétrico compacto: superior 68% izq, inferior 82% der, altura fija responsive
  const wrapperClass = isBottom
    ? 'w-[82%] max-w-full ml-auto'
    : 'w-[68%] max-w-full mr-auto';

  return (
    <div className={wrapperClass}>
      <div className="rounded-2xl bg-slate-100 shadow-md shadow-slate-900/10 overflow-hidden transition-all duration-150 hover:shadow-lg relative h-[104px] sm:h-[124px]">
        {slides.map((slide, idx) => {
          const isActive = idx === safeIndex;
          const slideHref = slide.url && isValidSafeUrl(slide.url) ? slide.url : '';
          const imageEl = (
            <div className="relative w-full h-full overflow-hidden">
              {/* Fondo ambiental desenfocado */}
              <img
                src={slide.imagen}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover scale-125 blur-md brightness-95 opacity-45 pointer-events-none select-none"
              />
              {/* Imagen principal completa y centrada sin cortes ni deformación */}
              <img
                src={slide.imagen}
                alt={`${isBottom ? 'Banner inferior' : 'Banner superior'} ${idx + 1} - ${school?.nombre || 'Colegio'}`}
                referrerPolicy="no-referrer"
                className="relative z-10 w-full h-full object-contain object-center block"
              />
            </div>
          );

          return (
            <div
              key={`slide-${idx}-${slide.imagen.length}-${slide.imagen.slice(-16)}`}
              aria-hidden={!isActive}
              className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
                isActive ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
              }`}
            >
              {slideHref ? (
                <a
                  href={slideHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={isActive ? 0 : -1}
                  className="block w-full h-full group"
                >
                  {imageEl}
                  <span
                    aria-hidden="true"
                    className="absolute bottom-2 right-2 z-20 h-6 w-6 rounded-lg bg-[#0F294A]/80 text-white flex items-center justify-center shadow-sm group-hover:bg-[#107C55] transition-colors"
                  >
                    <ArrowUpRight className="h-3 w-3" />
                  </span>
                </a>
              ) : (
                imageEl
              )}
            </div>
          );
        })}

        {/* Flechas discretas y puntos indicadores cuando hay 2 o más banners */}
        {slideCount > 1 && (
          <>
            <button
              type="button"
              aria-label="Banner anterior"
              onClick={(e) => goToSlide(safeIndex - 1, e)}
              className="absolute left-1.5 top-1/2 -translate-y-1/2 z-20 h-6 w-6 rounded-full bg-slate-950/35 hover:bg-slate-950/60 text-white flex items-center justify-center backdrop-blur-[2px] transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Banner siguiente"
              onClick={(e) => goToSlide(safeIndex + 1, e)}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 z-20 h-6 w-6 rounded-full bg-slate-950/35 hover:bg-slate-950/60 text-white flex items-center justify-center backdrop-blur-[2px] transition-colors cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <div
              className="absolute bottom-1.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-950/40 backdrop-blur-[2px]"
              aria-label="Indicadores del carrusel"
            >
              {slides.map((_, dotIdx) => (
                <button
                  key={dotIdx}
                  type="button"
                  aria-label={`Ver imagen ${dotIdx + 1}`}
                  aria-current={dotIdx === safeIndex ? 'true' : undefined}
                  onClick={(e) => goToSlide(dotIdx, e)}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    dotIdx === safeIndex ? 'w-3.5 bg-white' : 'w-1.5 bg-white/60 hover:bg-white/90'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
