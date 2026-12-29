import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CheckCircle2, Loader2, QrCode, X } from 'lucide-react';
import { createAsistencia } from '../services/firestoreService';
import type { Colegio, GlobalAdConfig } from '../types';
import { PromoCard } from './PromoCard';

interface AttendanceQRModalProps {
  school: Colegio;
  adConfig: GlobalAdConfig;
  onClose: () => void;
}

type Step = 'scan' | 'form' | 'success';

export const AttendanceQRModal: React.FC<AttendanceQRModalProps> = ({
  school,
  adConfig,
  onClose,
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
  const regionId = 'agenda-escolar-qr-reader';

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
          { fps: 10, qrbox: { width: 230, height: 230 } },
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

  const handleClose = async () => {
    await stopScanner();
    onClose();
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
      if (!adConfig.activo) {
        window.setTimeout(() => {
          onClose();
        }, 2000);
      }
    } catch {
      setFormError('No se pudo registrar.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-sm sm:p-4"
    >
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl">
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mt-3 sm:hidden" />

        {step === 'success' ? (
          <div className="p-8 text-center">
            <div className="mx-auto h-16 w-16 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/30">
              <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
            </div>
            <h2 className="mt-5 font-display text-xl font-extrabold text-slate-900">
              Asistencia registrada
            </h2>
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
              onClick={handleClose}
              className="mt-6 w-full min-h-[50px] rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-sm font-bold shadow-md cursor-pointer"
            >
              Listo
            </button>
          </div>
        ) : (
          <div className="p-6 pb-safe">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-orange-600/20">
                  <QrCode className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 id="qr-modal-title" className="font-display text-lg font-extrabold text-slate-900">
                  {step === 'scan' ? 'Asistencia QR' : 'Confirmar'}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {step === 'scan' ? (
              <div className="mt-5">
                <div className="overflow-hidden rounded-2xl bg-slate-950 border border-slate-200 aspect-square relative flex items-center justify-center">
                  <div id={regionId} className="w-full h-full" />
                  {cameraError && (
                    <div className="absolute inset-0 bg-slate-900 text-white p-6 flex flex-col items-center justify-center text-center">
                      <Camera className="h-10 w-10 text-amber-400 mb-3" />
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
                    className="mt-4 w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 text-white text-sm font-bold cursor-pointer"
                  >
                    Registro manual
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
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

                {formError && (
                  <p className="text-xs font-semibold text-rose-700 bg-rose-50 rounded-xl px-3.5 py-2.5">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[52px] rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 text-white text-sm font-bold shadow-lg shadow-orange-600/25 hover:brightness-105 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{submitting ? 'Registrando...' : 'Registrar'}</span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
