import React, { useState } from 'react';
import { KeyRound, Loader2, X } from 'lucide-react';
import { verifyStaffPin } from '../services/firestoreService';
import type { Colegio, StaffRole } from '../types';

interface StaffPinModalProps {
  colegios: Colegio[];
  initialSchoolId?: string | null;
  onSuccess: (school: Colegio, role: StaffRole) => void;
  onClose: () => void;
}

export const StaffPinModal: React.FC<StaffPinModalProps> = ({
  colegios,
  initialSchoolId,
  onSuccess,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState(initialSchoolId || colegios[0]?.id || '');
  const [pin, setPin] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const school = colegios.find((c) => c.id === selectedId);
    if (!school) {
      setError('Selecciona un colegio.');
      return;
    }
    if (!/^\d{5}$/.test(pin)) {
      setError('Ingresa 5 dígitos.');
      return;
    }

    setChecking(true);
    try {
      const role = await verifyStaffPin(school.id, pin);
      if (!role) {
        setError('PIN incorrecto.');
        return;
      }
      onSuccess(school, role);
    } catch {
      setError('Error al verificar.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="staff-pin-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-sm sm:p-4"
    >
      <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl p-6 pb-safe">
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/20">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 id="staff-pin-title" className="font-display text-lg font-extrabold text-slate-900">
              Acceso Personal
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {colegios.length === 0 ? (
            <p className="text-sm font-medium text-slate-600 bg-indigo-50 rounded-xl p-4 text-center">
              Sin colegios registrados
            </p>
          ) : (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Colegio
                </label>
                <select
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                >
                  {colegios.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  PIN (5 dígitos)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="\d{5}"
                  maxLength={5}
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
                  placeholder="•••••"
                  className="w-full min-h-[52px] px-4 rounded-xl border border-indigo-200 bg-indigo-50/40 text-center text-xl font-bold tracking-[0.5em] text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                />
              </div>

              {error && (
                <p className="text-xs font-semibold text-rose-700 bg-rose-50 rounded-xl px-3.5 py-2.5 text-center">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={checking || pin.length !== 5}
                className="w-full min-h-[52px] rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-bold shadow-lg shadow-indigo-600/25 hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {checking && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{checking ? 'Verificando...' : 'Ingresar'}</span>
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
