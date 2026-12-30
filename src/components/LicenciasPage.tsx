import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardList,
  FileText,
  ImagePlus,
  Loader2,
  X,
} from 'lucide-react';
import { createLicencia } from '../services/firestoreService';
import type { Colegio, GlobalAdConfig, LeaveDays, LeaveReason } from '../types';
import { compressImageToJpegBase64 } from '../utils/media';
import { PromoCard } from './PromoCard';

interface LicenciasPageProps {
  school: Colegio;
  adConfig: GlobalAdConfig;
  onBack: () => void;
  onOpenStaffLicenses: () => void;
}

const REASONS: LeaveReason[] = ['Salud', 'Viaje', 'Asunto Familiar'];
const DAYS_OPTIONS: { value: LeaveDays; label: string }[] = [
  { value: '1', label: '1 día' },
  { value: '2', label: '2 días' },
  { value: '3+', label: '3+ días' },
];

export const LicenciasPage: React.FC<LicenciasPageProps> = ({
  school,
  adConfig,
  onBack,
  onOpenStaffLicenses,
}) => {
  const [estudiante, setEstudiante] = useState('');
  const [curso, setCurso] = useState(school.cursos[0] || '');
  const [motivo, setMotivo] = useState<LeaveReason>('Salud');
  const [dias, setDias] = useState<LeaveDays>('1');
  const [celular, setCelular] = useState('');
  const [respaldoBase64, setRespaldoBase64] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [showPhotoOptions, setShowPhotoOptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoSelected = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const compressed = await compressImageToJpegBase64(file, 800, 0.7, 400_000);
      setRespaldoBase64(compressed);
      setShowPhotoOptions(false);
    } catch {
      setError('No se pudo procesar la foto. Intenta con otra imagen.');
    } finally {
      setCompressing(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (estudiante.trim().length < 2) {
      setError('Ingresa el nombre del estudiante.');
      return;
    }
    if (!curso.trim()) {
      setError('Selecciona el curso.');
      return;
    }
    if (celular.trim().length < 5) {
      setError('Ingresa un celular válido.');
      return;
    }

    setSubmitting(true);
    try {
      await createLicencia({
        colegioId: school.id,
        estudiante,
        curso,
        motivo,
        dias,
        celular,
        respaldoBase64: respaldoBase64 || undefined,
      });
      setSuccess(true);
    } catch {
      setError('No se pudo enviar. Revisa tu conexión.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200/80">
        <div className="max-w-md mx-auto px-4 py-2 min-h-[52px] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-2 -ml-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Volver al inicio del colegio</span>
          </button>

          <button
            type="button"
            onClick={onOpenStaffLicenses}
            className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg bg-orange-50 border border-orange-200/80 text-[11px] font-bold text-orange-700 hover:bg-orange-100 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <ClipboardList className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Ver Licencias (Personal)</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-md mx-auto px-4 py-6">
        {success ? (
          <div className="rounded-3xl bg-white shadow-sm border border-slate-200/80 p-7 text-center">
            <div className="mx-auto h-16 w-16 rounded-full bg-gradient-to-br from-[#059669] to-[#10B981] text-white flex items-center justify-center shadow-lg shadow-emerald-600/25">
              <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
            </div>
            <h1 className="mt-5 font-display text-xl font-extrabold text-slate-900">
              Licencia enviada correctamente
            </h1>
            <PromoCard adConfig={adConfig} variant="post-action" />
            <button
              type="button"
              onClick={onBack}
              className="mt-6 w-full min-h-[50px] rounded-2xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-sm font-bold shadow-md shadow-orange-600/20 cursor-pointer"
            >
              Volver al inicio del colegio
            </button>
          </div>
        ) : (
          <div className="rounded-3xl bg-white shadow-sm border border-slate-200/80 overflow-hidden">
            <div className="bg-gradient-to-r from-[#EA580C] to-[#F97316] px-5 py-5 text-white flex items-center gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                <FileText className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-lg font-extrabold leading-tight">
                  Pedir Licencia
                </h1>
                <p className="text-xs font-medium text-orange-50 truncate">
                  {school.nombre}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Estudiante
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={estudiante}
                  onChange={(e) => setEstudiante(e.target.value)}
                  placeholder="Nombre completo"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Curso / Paralelo
                </label>
                {school.cursos.length > 0 ? (
                  <select
                    required
                    value={curso}
                    onChange={(e) => setCurso(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                  >
                    {school.cursos.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={curso}
                    onChange={(e) => setCurso(e.target.value)}
                    placeholder="Ej. 3ro Primaria A"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900"
                  />
                )}
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-700 mb-1.5">Motivo</span>
                <div className="grid grid-cols-3 gap-2">
                  {REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setMotivo(r)}
                      className={`min-h-[46px] px-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        motivo === r
                          ? 'bg-[#EA580C] text-white shadow-sm'
                          : 'bg-slate-100 text-slate-700 hover:bg-orange-50'
                      }`}
                    >
                      {r === 'Asunto Familiar' ? 'Familiar' : r}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-700 mb-1.5">Días</span>
                <div className="grid grid-cols-3 gap-2">
                  {DAYS_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDias(opt.value)}
                      className={`min-h-[46px] px-2 rounded-xl text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                        dias === opt.value
                          ? 'bg-[#EA580C] text-white shadow-sm'
                          : 'bg-slate-100 text-slate-700 hover:bg-orange-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Celular de referencia
                </label>
                <input
                  type="tel"
                  required
                  maxLength={30}
                  value={celular}
                  onChange={(e) => setCelular(e.target.value)}
                  placeholder="Número de contacto"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                />
              </div>

              {/* Foto de respaldo opcional (comprimida JPEG 800px, calidad 0.70) */}
              <div>
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => void handlePhotoSelected(e.target.files?.[0] || null)}
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handlePhotoSelected(e.target.files?.[0] || null)}
                />

                {respaldoBase64 ? (
                  <div className="rounded-2xl border border-orange-200 bg-orange-50/40 p-3 flex items-center gap-3">
                    <img
                      src={respaldoBase64}
                      alt="Foto de respaldo"
                      className="h-16 w-16 rounded-xl object-cover border border-orange-200 bg-white shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-800">
                        Foto de respaldo lista
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowPhotoOptions((v) => !v)}
                        className="mt-0.5 text-xs font-semibold text-orange-700 hover:underline cursor-pointer"
                      >
                        Cambiar foto
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRespaldoBase64('');
                        setShowPhotoOptions(false);
                      }}
                      className="h-9 w-9 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-rose-600 flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label="Quitar foto"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={compressing}
                    onClick={() => setShowPhotoOptions((v) => !v)}
                    className="w-full min-h-[48px] px-4 rounded-xl border border-dashed border-orange-300 bg-orange-50/40 hover:bg-orange-50 text-xs font-bold text-orange-800 flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {compressing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Comprimiendo foto...</span>
                      </>
                    ) : (
                      <>
                        <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Adjuntar foto de respaldo (Opcional)</span>
                      </>
                    )}
                  </button>
                )}

                {showPhotoOptions && !compressing && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="min-h-[42px] px-3 rounded-xl bg-white border border-orange-200 text-xs font-bold text-orange-700 hover:bg-orange-50 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      <span>Tomar foto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      className="min-h-[42px] px-3 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ImagePlus className="h-4 w-4" aria-hidden="true" />
                      <span>Galería</span>
                    </button>
                  </div>
                )}
              </div>

              {error && (
                <p className="text-xs font-semibold text-rose-700 bg-rose-50 rounded-xl px-3.5 py-2.5">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || compressing}
                className="w-full min-h-[52px] rounded-2xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-sm font-bold shadow-lg shadow-orange-600/25 hover:brightness-105 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{submitting ? 'Enviando...' : 'Enviar solicitud'}</span>
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
};
