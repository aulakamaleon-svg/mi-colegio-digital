import React, { useState } from 'react';
import { CheckCircle2, FileText, Loader2, X } from 'lucide-react';
import { createLicencia } from '../services/firestoreService';
import type { Colegio, GlobalAdConfig, LeaveDays, LeaveReason } from '../types';
import { PromoCard } from './PromoCard';

interface LeaveRequestModalProps {
  school: Colegio;
  adConfig: GlobalAdConfig;
  onClose: () => void;
}

const REASONS: LeaveReason[] = ['Salud', 'Viaje', 'Asunto Familiar'];
const DAYS_OPTIONS: { value: LeaveDays; label: string }[] = [
  { value: '1', label: '1 día' },
  { value: '2', label: '2 días' },
  { value: '3+', label: '3+ días' },
];

export const LeaveRequestModal: React.FC<LeaveRequestModalProps> = ({
  school,
  adConfig,
  onClose,
}) => {
  const [estudiante, setEstudiante] = useState('');
  const [curso, setCurso] = useState(school.cursos[0] || '');
  const [motivo, setMotivo] = useState<LeaveReason>('Salud');
  const [dias, setDias] = useState<LeaveDays>('1');
  const [celular, setCelular] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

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
      });
      setSuccess(true);
      if (!adConfig.activo) {
        window.setTimeout(() => {
          onClose();
        }, 2000);
      }
    } catch {
      setError('No se pudo enviar. Revisa tu conexión.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-sm sm:p-4"
    >
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl">
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mt-3 sm:hidden" />

        {success ? (
          <div className="p-8 text-center">
            <div className="mx-auto h-16 w-16 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/30">
              <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
            </div>
            <h2 className="mt-5 font-display text-xl font-extrabold text-slate-900">
              Licencia enviada correctamente
            </h2>
            <PromoCard adConfig={adConfig} variant="post-action" />
            <button
              type="button"
              onClick={onClose}
              className="mt-6 w-full min-h-[50px] rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-sm font-bold shadow-md cursor-pointer"
            >
              Volver
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 pb-safe">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-600/20">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 id="leave-modal-title" className="font-display text-lg font-extrabold text-slate-900">
                  Pedir Licencia
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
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
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-700 hover:bg-emerald-50'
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
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-700 hover:bg-emerald-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Celular
                </label>
                <input
                  type="tel"
                  required
                  maxLength={30}
                  value={celular}
                  onChange={(e) => setCelular(e.target.value)}
                  placeholder="Número de contacto"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                />
              </div>

              {error && (
                <p className="text-xs font-semibold text-rose-700 bg-rose-50 rounded-xl px-3.5 py-2.5">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[52px] rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-sm font-bold shadow-lg shadow-emerald-600/25 hover:brightness-105 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{submitting ? 'Enviando...' : 'Enviar'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
