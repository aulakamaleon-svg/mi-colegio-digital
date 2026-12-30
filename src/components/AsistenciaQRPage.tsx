import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { ArrowLeft, Camera, CheckCircle2, FileSpreadsheet, Loader2, QrCode } from 'lucide-react';
import { createAsistencia } from '../services/firestoreService';
import type { Colegio, GlobalAdConfig } from '../types';
import { PromoCard } from './PromoCard';

interface AsistenciaQRPageProps {
  school: Colegio;
  adConfig: GlobalAdConfig;
  onBack: () => void;
  onOpenQrReport: () => void;
}

type Step = 'scan' | 'form' | 'success';

export const AsistenciaQRPage: React.FC<AsistenciaQRPageProps> = ({
  school,
  adConfig,
  onBack,
  onOpenQrReport,
}) => {
  const [step, setStep] = useState<Step>('scan');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [qrFeedback, setQrFeedback] = useState<string | null>(null);
  const [tutor, setTutor] = useState('');
  const [estudiante, setEstudiante] = useState('');
  const [curso, setCurso] = useState(school.cursos[0] || '');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const regionId = 'mi-colegio-qr-reader-page';

  const expectedQrPayload = `AGENDA_ESCOLAR:${school.id}`;

  const stopScanner = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignore teardown errors
      }
    }
  };

  useEffect(() => {
    if (step !== 'scan') return;

    let cancelled = false;
    const startCamera = async () => {
      setCameraError(null);
      try {
        const scanner = new Html5Qrcode(regionId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          async (decodedText) => {
            if (cancelled) return;
            const text = decodedText.trim();
            if (
              text === expectedQrPayload ||
              text === school.id ||
              text.includes(`AGENDA_ESCOLAR:${school.id}`)
            ) {
              await stopScanner();
              setStep('form');
            } else if (text.startsWith('AGENDA_ESCOLAR:')) {
              setQrFeedback('Este QR pertenece a otro colegio.');
            } else {
              await stopScanner();
              setStep('form');
            }
          },
          () => {
            // Silent frame miss
          }
        );
      } catch {
        if (!cancelled) {
          setCameraError('No se pudo abrir la cámara.');
        }
      }
    };

    const timer = window.setTimeout(() => {
      void startCamera();
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      void stopScanner();
    };
  }, [step, expectedQrPayload, school.id]);

  const handleBack = async () => {
    await stopScanner();
    onBack();
  };

  const handleOpenReport = async () => {
    await stopScanner();
    onOpenQrReport();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (tutor.trim().length < 2) {
      setFormError('Ingresa el nombre del tutor.');
      return;
    }
    if (estudiante.trim().length < 2) {
      setFormError('Ingresa el nombre del estudiante.');
      return;
    }
    if (!curso.trim()) {
      setFormError('Selecciona el curso.');
      return;
    }

    setSubmitting(true);
    try {
      await createAsistencia({
        colegioId: school.id,
        tutor,
        estudiante,
        curso,
      });
      setStep('success');
    } catch {
      setFormError('No se pudo registrar.');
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
            onClick={() => void handleBack()}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-2 -ml-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Volver al inicio del colegio</span>
          </button>

          <button
            type="button"
            onClick={() => void handleOpenReport()}
            className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Reporte QR</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-md mx-auto px-4 py-6">
        {step === 'success' ? (
          <div className="rounded-3xl bg-white shadow-sm border border-slate-200/80 p-7 text-center">
            <div className="mx-auto h-16 w-16 rounded-full bg-gradient-to-br from-[#059669] to-[#10B981] text-white flex items-center justify-center shadow-lg shadow-emerald-600/25">
              <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
            </div>
            <h1 className="mt-5 font-display text-xl font-extrabold text-slate-900">
              Asistencia registrada
            </h1>
            <p className="mt-1.5 text-sm font-medium text-slate-500 tabular-nums">
              {new Intl.DateTimeFormat('es-ES', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              }).format(new Date())}
            </p>
            <PromoCard adConfig={adConfig} variant="post-action" />
            <button
              type="button"
              onClick={() => void handleBack()}
              className="mt-6 w-full min-h-[50px] rounded-2xl bg-gradient-to-r from-[#059669] to-[#10B981] text-white text-sm font-bold shadow-md shadow-emerald-600/20 cursor-pointer"
            >
              Volver al inicio del colegio
            </button>
          </div>
        ) : (
          <div className="rounded-3xl bg-white shadow-sm border border-slate-200/80 overflow-hidden">
            <div className="bg-gradient-to-r from-[#059669] to-[#10B981] px-5 py-5 text-white flex items-center gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                <QrCode className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-lg font-extrabold leading-tight">
                  Asistencia QR
                </h1>
                <p className="text-xs font-medium text-emerald-50 truncate">
                  {step === 'scan' ? 'Escanea el código de la reunión' : 'Completa tus datos'}
                </p>
              </div>
            </div>

            <div className="p-5">
              {step === 'scan' ? (
                <div>
                  <div className="overflow-hidden rounded-2xl bg-slate-950 border border-slate-200 aspect-square relative flex items-center justify-center">
                    <div id={regionId} className="w-full h-full" />
                    {cameraError && (
                      <div className="absolute inset-0 bg-slate-900 text-white p-6 flex flex-col items-center justify-center text-center">
                        <Camera className="h-10 w-10 text-emerald-400 mb-3" />
                        <p className="text-sm font-medium text-slate-200">{cameraError}</p>
                      </div>
                    )}
                  </div>

                  {qrFeedback && (
                    <p className="mt-3 text-xs font-bold text-amber-800 bg-amber-50 rounded-xl px-3.5 py-2.5">
                      {qrFeedback}
                    </p>
                  )}

                  {cameraError && (
                    <button
                      type="button"
                      onClick={() => setStep('form')}
                      className="mt-4 w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#059669] to-[#10B981] text-white text-sm font-bold shadow-md cursor-pointer"
                    >
                      Registro manual
                    </button>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Padre / Tutor
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={tutor}
                      onChange={(e) => setTutor(e.target.value)}
                      placeholder="Nombre completo"
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    />
                  </div>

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
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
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
                        className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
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

                  {formError && (
                    <p className="text-xs font-semibold text-rose-700 bg-rose-50 rounded-xl px-3.5 py-2.5">
                      {formError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[52px] rounded-2xl bg-gradient-to-r from-[#059669] to-[#10B981] text-white text-sm font-bold shadow-lg shadow-emerald-600/25 hover:brightness-105 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{submitting ? 'Registrando...' : 'Registrar asistencia'}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
