import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, X } from 'lucide-react';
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
    icon: 'bg-[#0F294A] shadow-slate-900/20',
    input: 'border-slate-300 bg-slate-50 focus:ring-[#0F294A]/25 focus:border-[#0F294A]',
    button: 'bg-[#0F294A] hover:bg-[#173A66] shadow-slate-900/20',
  },
  orange: {
    icon: 'bg-[#D97706] shadow-amber-900/20',
    input: 'border-amber-200 bg-amber-50/40 focus:ring-amber-500/30 focus:border-[#D97706]',
    button: 'bg-[#D97706] hover:bg-[#B45309] shadow-amber-900/20',
  },
  emerald: {
    icon: 'bg-[#107C55] shadow-emerald-900/20',
    input: 'border-emerald-200 bg-emerald-50/40 focus:ring-emerald-500/30 focus:border-[#107C55]',
    button: 'bg-[#107C55] hover:bg-[#0D6A48] shadow-emerald-900/20',
  },
  purple: {
    icon: 'bg-[#0F294A] shadow-slate-900/20',
    input: 'border-slate-300 bg-slate-50 focus:ring-[#0F294A]/25 focus:border-[#0F294A]',
    button: 'bg-[#0F294A] hover:bg-[#173A66] shadow-slate-900/20',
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
  const [clave, setClave] = useState('');
  const [showClave, setShowClave] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const styles = ACCENT_STYLES[accent];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const clean = clave.trim();
    if (!/^[A-Za-z0-9]{5,24}$/.test(clean)) {
      setError('Ingresa una clave alfanumérica válida (mayúsculas, minúsculas y números).');
      return;
    }

    setChecking(true);
    try {
      const role = await verifyStaffPin(school.id, clean);
      if (!role) {
        setError('Clave incorrecta.');
        return;
      }
      if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(role)) {
        setError('Esta clave no tiene permiso para esta sección.');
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
                className="font-display text-lg font-extrabold text-[#0F294A] leading-tight"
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
              Clave de acceso alfanumérica
            </label>
            <div className="relative">
              <input
                type={showClave ? 'text' : 'password'}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={24}
                autoFocus
                required
                value={clave}
                onChange={(e) => setClave(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 24))}
                placeholder="Ej. Col2026X"
                className={`w-full min-h-[52px] pl-4 pr-12 rounded-xl border text-center font-mono text-base font-bold tracking-wider text-slate-900 focus:outline-none focus:ring-2 ${styles.input}`}
              />
              <button
                type="button"
                onClick={() => setShowClave((v) => !v)}
                aria-label={showClave ? 'Ocultar clave' : 'Mostrar clave'}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
              >
                {showClave ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 text-center">
              Combina letras mayúsculas, minúsculas y números
            </p>
          </div>

          {error && (
            <p className="text-xs font-semibold text-rose-700 bg-rose-50 rounded-xl px-3.5 py-2.5 text-center">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={checking || clave.trim().length < 5}
            className={`w-full min-h-[52px] rounded-2xl text-white text-sm font-bold shadow-lg disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer ${styles.button}`}
          >
            {checking && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{checking ? 'Verificando...' : 'Ingresar'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
