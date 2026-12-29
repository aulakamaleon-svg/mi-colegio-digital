import React, { useMemo, useState } from 'react';
import { ChevronRight, GraduationCap, KeyRound, Search, ShieldCheck } from 'lucide-react';
import type { Colegio } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { SchoolCrest } from './SchoolCrest';

interface SchoolSelectorProps {
  colegios: Colegio[];
  loading: boolean;
  error: string | null;
  onSelectSchool: (school: Colegio) => void;
  onOpenStaffAccess: () => void;
  onOpenAdminAccess: () => void;
}

export const SchoolSelector: React.FC<SchoolSelectorProps> = ({
  colegios,
  loading,
  error,
  onSelectSchool,
  onOpenStaffAccess,
  onOpenAdminAccess,
}) => {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return colegios;
    return colegios.filter(
      (c) =>
        c.nombre.toLowerCase().includes(q) ||
        (c.ciudad && c.ciudad.toLowerCase().includes(q))
    );
  }, [colegios, search]);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-900/15">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap truncate">
              Mi Colegio Digital
            </span>
          </div>
          <PWAInstallButton variant="inline" />
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-7 sm:py-10">
        <div className="max-w-xl">
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 text-balance">
            Elige tu colegio
          </h1>
          <p className="mt-1.5 text-sm font-medium text-indigo-700/80">
            Acceso directo · Sin contraseñas
          </p>
        </div>

        <div className="mt-5 max-w-md relative">
          <Search
            className="h-4 w-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar colegio..."
            className="w-full min-h-[48px] pl-10 pr-4 rounded-2xl bg-white shadow-sm shadow-indigo-900/5 border border-indigo-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-colors"
          />
        </div>

        <section className="mt-7" aria-label="Lista de colegios">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-24 rounded-2xl bg-white shadow-sm p-4 flex items-center gap-4 animate-pulse"
                >
                  <div className="h-12 w-12 rounded-2xl bg-indigo-100 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-3/4 rounded bg-indigo-100" />
                    <div className="h-3 w-1/3 rounded bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl bg-white shadow-sm border border-rose-200 p-5 text-sm font-medium text-rose-700">
              {error}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-3xl bg-white shadow-md shadow-indigo-900/5 border border-indigo-100 p-8 sm:p-10 text-center">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-blue-600 to-violet-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20">
                <GraduationCap className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-display text-lg font-bold text-slate-900">
                {colegios.length === 0 ? 'Sin colegios todavía' : 'Sin resultados'}
              </h2>
              {colegios.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenAdminAccess}
                  className="mt-5 inline-flex items-center gap-2 min-h-[48px] px-6 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-bold shadow-md shadow-indigo-600/25 hover:opacity-95 transition-opacity cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Abrir Admin Master</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((school) => (
                <button
                  key={school.id}
                  type="button"
                  onClick={() => onSelectSchool(school)}
                  className="group w-full min-h-[88px] text-left rounded-2xl bg-white shadow-md shadow-indigo-950/5 border border-white hover:border-indigo-300 hover:shadow-lg hover:shadow-indigo-900/10 p-4 transition-all duration-150 flex items-center gap-4 cursor-pointer active:scale-[0.98]"
                >
                  <SchoolCrest src={school.escudo} name={school.nombre} size="md" />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate group-hover:text-indigo-700 transition-colors">
                      {school.nombre}
                    </h2>
                    <p className="mt-0.5 text-xs font-medium text-slate-500 truncate tabular-nums">
                      {school.ciudad ? `${school.ciudad} · ` : ''}
                      {school.cursos.length} cursos
                    </p>
                  </div>
                  <span className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                    <ChevronRight className="h-5 w-5" aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="bg-white/80 backdrop-blur-sm border-t border-indigo-100 mt-auto">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs font-medium text-slate-600">
          <span>Mi Colegio Digital</span>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={onOpenStaffAccess}
              className="inline-flex items-center gap-1.5 min-h-[38px] hover:text-indigo-700 transition-colors cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Acceso Personal</span>
            </button>
            <button
              type="button"
              onClick={onOpenAdminAccess}
              className="inline-flex items-center gap-1.5 min-h-[38px] hover:text-indigo-700 transition-colors cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Admin Master</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
