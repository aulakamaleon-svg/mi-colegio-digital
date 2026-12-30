import React from 'react';
import { Building2, FileText, QrCode, ShieldCheck, Users } from 'lucide-react';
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
  if (subPage === 'licencias') {
    return (
      <LicenciasPage
        school={school}
        adConfig={adConfig}
        onBack={() => onChangeSubPage('home')}
        onOpenStaffLicenses={() =>
          onRequestStaffPin({
            allowedRoles: ['profesores', 'direccion'],
            title: 'Ver Licencias',
            subtitle: 'Profesores o Dirección',
            accent: 'orange',
            targetTab: 'licencias',
            returnSubPage: 'licencias',
          })
        }
      />
    );
  }

  if (subPage === 'asistencia') {
    return (
      <AsistenciaQRPage
        school={school}
        adConfig={adConfig}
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
        onBack={() => onChangeSubPage('home')}
        onOpenPublish={() =>
          onRequestStaffPin({
            allowedRoles: ['direccion'],
            title: 'Publicar Comunicado',
            subtitle: 'PIN de Dirección',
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
        onBack={() => onChangeSubPage('home')}
        onOpenPublish={() =>
          onRequestStaffPin({
            allowedRoles: ['junta'],
            title: 'Publicar Comunicado',
            subtitle: 'PIN de Junta Escolar',
            accent: 'purple',
            targetTab: 'comunicados',
            returnSubPage: 'junta',
          })
        }
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <main className="flex-1 w-full max-w-md mx-auto px-4 pt-6 pb-6 flex flex-col justify-center space-y-4">
        {/* 1. Cabecera Centrada */}
        <header className="flex flex-col items-center text-center pb-1">
          <SchoolCrest
            src={school.escudo}
            name={school.nombre}
            size="lg"
            className="h-20 w-20 rounded-2xl shadow-md ring-slate-200/80"
          />
          <h1 className="mt-3 font-display text-lg sm:text-xl font-extrabold uppercase tracking-tight text-slate-900 text-balance leading-tight">
            {school.nombre}
          </h1>
          {school.ciudad && (
            <p className="mt-0.5 text-xs font-medium text-slate-500">{school.ciudad}</p>
          )}
        </header>

        {/* 2. Espacio Publicitario 1 (Banner Superior) */}
        <PromoCard adConfig={adConfig} variant="featured" slot="top" />

        {/* 3. Cuadrícula 2x2 de 4 botones grandes y coloridos */}
        <section className="grid grid-cols-2 gap-3" aria-label="Menú principal del colegio">
          <button
            type="button"
            onClick={() => onChangeSubPage('licencias')}
            className="min-h-[144px] rounded-2xl bg-gradient-to-br from-[#EA580C] to-[#F97316] hover:brightness-105 text-white p-4 text-left flex flex-col justify-between shadow-lg shadow-orange-600/20 transition-transform duration-150 active:scale-[0.97] cursor-pointer"
          >
            <div className="h-12 w-12 rounded-2xl bg-white/20 flex items-center justify-center">
              <FileText className="h-7 w-7 text-white" aria-hidden="true" />
            </div>
            <div>
              <span className="block font-display text-base font-extrabold leading-tight">
                Licencias
              </span>
              <span className="mt-0.5 block text-[11px] font-medium text-orange-50/95">
                Solicitud inmediata
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubPage('asistencia')}
            className="min-h-[144px] rounded-2xl bg-gradient-to-br from-[#059669] to-[#10B981] hover:brightness-105 text-white p-4 text-left flex flex-col justify-between shadow-lg shadow-emerald-600/20 transition-transform duration-150 active:scale-[0.97] cursor-pointer"
          >
            <div className="h-12 w-12 rounded-2xl bg-white/20 flex items-center justify-center">
              <QrCode className="h-7 w-7 text-white" aria-hidden="true" />
            </div>
            <div>
              <span className="block font-display text-base font-extrabold leading-tight">
                Asistencia QR
              </span>
              <span className="mt-0.5 block text-[11px] font-medium text-emerald-50/95">
                Registro de reunión
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubPage('direccion')}
            className="min-h-[144px] rounded-2xl bg-gradient-to-br from-[#1D4ED8] to-[#2563EB] hover:brightness-105 text-white p-4 text-left flex flex-col justify-between shadow-lg shadow-blue-700/20 transition-transform duration-150 active:scale-[0.97] cursor-pointer"
          >
            <div className="h-12 w-12 rounded-2xl bg-white/20 flex items-center justify-center">
              <Building2 className="h-7 w-7 text-white" aria-hidden="true" />
            </div>
            <div>
              <span className="block font-display text-[15px] font-extrabold leading-tight">
                Comunicación Dirección
              </span>
              <span className="mt-0.5 block text-[11px] font-medium text-blue-50/95">
                Avisos oficiales
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubPage('junta')}
            className="min-h-[144px] rounded-2xl bg-gradient-to-br from-[#4F46E5] to-[#7C3AED] hover:brightness-105 text-white p-4 text-left flex flex-col justify-between shadow-lg shadow-purple-700/20 transition-transform duration-150 active:scale-[0.97] cursor-pointer"
          >
            <div className="h-12 w-12 rounded-2xl bg-white/20 flex items-center justify-center">
              <Users className="h-7 w-7 text-white" aria-hidden="true" />
            </div>
            <div>
              <span className="block font-display text-[15px] font-extrabold leading-tight">
                Comunicación Junta Escolar
              </span>
              <span className="mt-0.5 block text-[11px] font-medium text-indigo-50/95">
                Avisos de padres
              </span>
            </div>
          </button>
        </section>

        {/* 4. Espacio Publicitario 2 (Banner Inferior) */}
        <PromoCard adConfig={adConfig} variant="featured" slot="bottom" />
      </main>

      <footer className="mt-auto border-t border-slate-200/70 bg-white/70">
        <div className="max-w-md mx-auto px-4 py-3.5 flex items-center justify-between gap-3 text-xs font-medium text-slate-500">
          <div className="flex items-center gap-3">
            <span>Mi Colegio Digital</span>
            <PWAInstallButton variant="footer" />
          </div>
          <button
            type="button"
            onClick={onOpenAdminAccess}
            className="inline-flex items-center gap-1.5 min-h-[36px] text-slate-500 hover:text-indigo-700 transition-colors cursor-pointer"
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Admin Master</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
