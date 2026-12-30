import React, { useState } from 'react';
import { KeyRound, Loader2, X } from 'lucide-react';
import { verifyStaffPin } from '../services/firestoreService';
import type { Colegio, StaffRole } from '../types';

interface StaffPinModalProps {
  school: Colegio;
  allowedRoles?: StaffRole[];
  title?: string;
  subtitle?: string;
  accent?: 'blue' | 'orange' | 'emerald' | 'purple';
  onSuccess: (school: Colegio, role: StaffRole) => void;
  onClose: () => void;
}

const ACCENT_STYLES: Record<
  NonNullable<StaffPinModalProps['accent']>,
  { icon: string; input: string; button: string }
> = {
  blue: {
    icon: 'bg-gradient-to-br from-blue-600 to-blue-700 shadow-blue-600/20',
    input: 'border-blue-200 bg-blue-50/40 focus:ring-blue-500/30 focus:border-blue-500',
    button: 'bg-gradient-to-r from-blue-600 to-blue-700 shadow-blue-600/25',
  },
  orange: {
    icon: 'bg-gradient-to-br from-[#EA580C] to-[#F97316] shadow-orange-600/20',
    input: 'border-orange-200 bg-orange-50/40 focus:ring-orange-500/30 focus:border-orange-500',
    button: 'bg-gradient-to-r from-[#EA580C] to-[#F97316] shadow-orange-600/25',
  },
  emerald: {
    icon: 'bg-gradient-to-br from-[#059669] to-[#10B981] shadow-emerald-600/20',
    input: 'border-emerald-200 bg-emerald-50/40 focus:ring-emerald-500/30 focus:border-emerald-500',
    button: 'bg-gradient-to-r from-[#059669] to-[#10B981] shadow-emerald-600/25',
  },
  purple: {
    icon: 'bg-gradient-to-br from-indigo-600 to-purple-600 shadow-purple-600/20',
    input: 'border-purple-200 bg-purple-50/40 focus:ring-purple-500/30 focus:border-purple-500',
    button: 'bg-gradient-to-r from-indigo-600 to-purple-600 shadow-purple-600/25',
  },
};

export const StaffPinModal: React.FC<StaffPinModalProps> = ({
  school,
  allowedRoles,
  title = 'Acceso Personal',
  subtitle,
  accent = 'blue',
  onSuccess,
  onClose,
}) => {
  const [pin, setPin] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const styles = ACCENT_STYLES[accent];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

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
      if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(role)) {
        setError('Este PIN no tiene permiso para esta sección.');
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
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-11 w-11 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-md ${styles.icon}`}
            >
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="staff-pin-title"
                className="font-display text-lg font-extrabold text-slate-900 leading-tight"
              >
                {title}
              </h2>
              <p className="text-xs font-medium text-slate-500 truncate">
                {subtitle || school.nombre}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              PIN (5 dígitos)
            </label>
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{5}"
              maxLength={5}
              autoFocus
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
              placeholder="•••••"
              className={`w-full min-h-[52px] px-4 rounded-xl border text-center text-xl font-bold tracking-[0.5em] text-slate-900 tabular-nums focus:outline-none focus:ring-2 ${styles.input}`}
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
            className={`w-full min-h-[52px] rounded-2xl text-white text-sm font-bold shadow-lg hover:brightness-105 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer ${styles.button}`}
          >
            {checking && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{checking ? 'Verificando...' : 'Ingresar'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
