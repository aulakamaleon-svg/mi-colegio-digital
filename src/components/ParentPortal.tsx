import React from 'react';
import {
  Building2,
  CalendarDays,
  ChevronRight,
  FileText,
  Lock,
  QrCode,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { Colegio, GlobalAdConfig, SchoolSubPage, StaffRole, StaffTab } from '../types';
import { AsistenciaQRPage } from './AsistenciaQRPage';
import { ComunicadosPage } from './ComunicadosPage';
import { LicenciasPage } from './LicenciasPage';
import { PromoCard } from './PromoCard';
import { PWAInstallButton } from './PWAInstallButton';
import { SchoolCrest } from './SchoolCrest';

export interface PinPromptConfig {
  allowedRoles: StaffRole[];
  title: string;
  subtitle: string;
  accent: 'blue' | 'orange' | 'emerald' | 'purple';
  targetTab: StaffTab;
  returnSubPage: SchoolSubPage;
}

interface ParentPortalProps {
  school: Colegio;
  adConfig: GlobalAdConfig;
  subPage: SchoolSubPage;
  onChangeSubPage: (page: SchoolSubPage) => void;
  onRequestStaffPin: (config: PinPromptConfig) => void;
  onOpenAdminAccess: () => void;
}

export const ParentPortal: React.FC<ParentPortalProps> = ({
  school,
  adConfig,
  subPage,
  onChangeSubPage,
  onRequestStaffPin,
  onOpenAdminAccess,
}) => {
  // Gestión escolar global para toda la plataforma
  const effectiveGestion = adConfig.gestion?.trim() || 'Gestión 2026';
  // Asistencia QR inactiva por defecto, activable individualmente por colegio desde Admin Master
  const qrEnabled = Boolean(school.qrActivo);

  if (subPage === 'licencias') {
    return (
      <LicenciasPage
        school={school}
        gestion={effectiveGestion}
        onBack={() => onChangeSubPage('home')}
        onOpenStaffLicenses={() =>
          onRequestStaffPin({
            allowedRoles: ['profesores', 'direccion'],
            title: 'Ver Licencias',
            subtitle: 'Profesores o Dirección',
            accent: 'emerald',
            targetTab: 'licencias',
            returnSubPage: 'licencias',
          })
        }
      />
    );
  }

  if (subPage === 'asistencia' && qrEnabled) {
    return (
      <AsistenciaQRPage
        school={school}
        onBack={() => onChangeSubPage('home')}
        onOpenQrReport={() =>
          onRequestStaffPin({
            allowedRoles: ['direccion'],
            title: 'Reporte QR',
            subtitle: 'Exclusivo Dirección',
            accent: 'emerald',
            targetTab: 'asistencias',
            returnSubPage: 'asistencia',
          })
        }
      />
    );
  }

  if (subPage === 'direccion') {
    return (
      <ComunicadosPage
        school={school}
        issuer="direccion"
        gestion={effectiveGestion}
        onBack={() => onChangeSubPage('home')}
        onOpenPublish={() =>
          onRequestStaffPin({
            allowedRoles: ['direccion'],
            title: 'Publicar Comunicado',
            subtitle: 'Clave de Dirección',
            accent: 'blue',
            targetTab: 'comunicados',
            returnSubPage: 'direccion',
          })
        }
      />
    );
  }

  if (subPage === 'junta') {
    return (
      <ComunicadosPage
        school={school}
        issuer="junta"
        gestion={effectiveGestion}
        onBack={() => onChangeSubPage('home')}
        onOpenPublish={() =>
          onRequestStaffPin({
            allowedRoles: ['junta'],
            title: 'Publicar Comunicado',
            subtitle: 'Clave de Junta Escolar',
            accent: 'orange',
            targetTab: 'comunicados',
            returnSubPage: 'junta',
          })
        }
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <main className="flex-1 w-full max-w-lg mx-auto px-4 pt-5 pb-6 space-y-5">
        {/* Encabezado abierto flotante sobre el fondo claro (sin barra ni franja sólida) */}
        <header className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#D97706] text-white text-[11px] font-bold tracking-wide shadow-xs">
              <CalendarDays className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{effectiveGestion}</span>
            </span>

            <button
              type="button"
              onClick={onOpenAdminAccess}
              className="inline-flex items-center gap-1.5 min-h-[32px] px-2 rounded-lg text-xs font-semibold text-slate-500 hover:text-[#0F294A] transition-colors cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Admin Master</span>
            </button>
          </div>

          <div className="flex items-center gap-3.5">
            <SchoolCrest
              src={school.escudo}
              name={school.nombre}
              size="md"
              className="h-14 w-14 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70"
            />
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-tight text-[#0F294A] leading-snug line-clamp-2">
                {school.nombre}
              </h1>
              {school.ciudad && (
                <p className="mt-0.5 text-xs font-medium text-slate-500 truncate">
                  {school.ciudad}
                </p>
              )}
            </div>
          </div>
        </header>

        {/* 1. Banner Superior asimétrico (angosto, alineado a la izquierda) */}
        <PromoCard school={school} variant="featured" slot="top" />

        {/* 2. Botones estilizados: compactos verticalmente y más largos horizontalmente */}
        <section className="space-y-2.5" aria-label="Menú principal del colegio">
          {/* Licencias - Verde esmeralda #107C55 */}
          <button
            type="button"
            onClick={() => onChangeSubPage('licencias')}
            className="w-full min-h-[54px] px-4 py-2.5 rounded-2xl bg-[#107C55] hover:bg-[#0D6A48] text-white flex items-center gap-3 text-left shadow-sm shadow-emerald-950/15 transition-all duration-150 active:scale-[0.99] cursor-pointer"
          >
            <div className="h-9 w-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <FileText className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block font-display text-sm sm:text-[15px] font-extrabold leading-tight">
                Licencias
              </span>
              <span className="block text-[11px] font-medium text-emerald-50/90 truncate">
                Solicitud inmediata de permiso
              </span>
            </div>
            <ChevronRight className="h-4 w-4 text-white/80 shrink-0" aria-hidden="true" />
          </button>

          {/* Asistencia QR - Inactivo por defecto hasta activación individual por colegio en Admin Master */}
          {qrEnabled ? (
            <button
              type="button"
              onClick={() => onChangeSubPage('asistencia')}
              className="w-full min-h-[54px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#0F766E] to-[#107C55] hover:brightness-105 text-white flex items-center gap-3 text-left shadow-sm shadow-emerald-950/15 transition-all duration-150 active:scale-[0.99] cursor-pointer"
            >
              <div className="h-9 w-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <QrCode className="h-5 w-5 text-white" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="block font-display text-sm sm:text-[15px] font-extrabold leading-tight">
                  Asistencia QR
                </span>
                <span className="block text-[11px] font-medium text-emerald-50/90 truncate">
                  Registro de reunión de padres
                </span>
              </div>
              <ChevronRight className="h-4 w-4 text-white/80 shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="w-full min-h-[54px] px-4 py-2.5 rounded-2xl bg-slate-200/80 border border-slate-300/80 text-slate-500 opacity-65 flex items-center gap-3 text-left cursor-not-allowed select-none"
            >
              <div className="h-9 w-9 rounded-xl bg-slate-300/75 flex items-center justify-center shrink-0">
                <Lock className="h-4 w-4 text-slate-500" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="block font-display text-sm sm:text-[15px] font-bold leading-tight text-slate-600">
                  Asistencia QR
                </span>
                <span className="block text-[11px] font-medium text-slate-500 truncate">
                  Registro de reunión de padres
                </span>
              </div>
              <span className="shrink-0 text-[10px] font-bold px-2.5 py-0.5 rounded-lg bg-slate-300 text-slate-600 whitespace-nowrap">
                Inactivo
              </span>
            </button>
          )}

          {/* Comunicación Dirección - Azul marino profundo #0F294A */}
          <button
            type="button"
            onClick={() => onChangeSubPage('direccion')}
            className="w-full min-h-[54px] px-4 py-2.5 rounded-2xl bg-[#0F294A] hover:bg-[#173A66] text-white flex items-center gap-3 text-left shadow-sm shadow-slate-900/15 transition-all duration-150 active:scale-[0.99] cursor-pointer"
          >
            <div className="h-9 w-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Building2 className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block font-display text-sm sm:text-[15px] font-extrabold leading-tight">
                Comunicación Dirección
              </span>
              <span className="block text-[11px] font-medium text-slate-200 truncate">
                Avisos y circulares oficiales
              </span>
            </div>
            <ChevronRight className="h-4 w-4 text-white/80 shrink-0" aria-hidden="true" />
          </button>

          {/* Comunicación Junta Escolar - Ámbar/Dorado #D97706 */}
          <button
            type="button"
            onClick={() => onChangeSubPage('junta')}
            className="w-full min-h-[54px] px-4 py-2.5 rounded-2xl bg-[#D97706] hover:bg-[#B45309] text-white flex items-center gap-3 text-left shadow-sm shadow-amber-950/15 transition-all duration-150 active:scale-[0.99] cursor-pointer"
          >
            <div className="h-9 w-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Users className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block font-display text-sm sm:text-[15px] font-extrabold leading-tight">
                Comunicación Junta Escolar
              </span>
              <span className="block text-[11px] font-medium text-amber-50/95 truncate">
                Avisos de representantes
              </span>
            </div>
            <ChevronRight className="h-4 w-4 text-white/80 shrink-0" aria-hidden="true" />
          </button>
        </section>

        {/* 3. Banner Inferior asimétrico (más ancho que el superior, alineado a la derecha) */}
        <PromoCard school={school} variant="featured" slot="bottom" />
      </main>

      <footer className="mt-auto">
        <div className="max-w-lg mx-auto px-4 py-4 flex items-center justify-between gap-3 text-xs font-medium text-slate-400">
          <div className="flex items-center gap-2">
            <img
              src="/logo-colegio-digital.png"
              alt="Mi Colegio Digital"
              className="h-5 w-5 rounded-md object-cover shadow-xs"
            />
            <span className="font-semibold text-[#0F294A]/70">Mi Colegio Digital</span>
          </div>
          <PWAInstallButton variant="footer" />
        </div>
      </footer>
    </div>
  );
};
