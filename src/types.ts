import type { Timestamp } from 'firebase/firestore';

export type StaffRole = 'direccion' | 'junta' | 'profesores';
export type NoticeIssuer = 'direccion' | 'junta';
export type LeaveReason = 'Salud' | 'Viaje' | 'Asunto Familiar';
export type LeaveDays = '1' | '2' | '3+';

export interface BannerSlide {
  imagen: string;
  url: string;
}

export interface ColegioBanners {
  superior: BannerSlide[];
  inferior: BannerSlide[];
}

export const BANNER_SLOT_COUNT = 5;

export function createEmptyBannerSlots(): BannerSlide[] {
  return Array.from({ length: BANNER_SLOT_COUNT }, () => ({ imagen: '', url: '' }));
}

export const DEFAULT_SAMPLE_BANNERS: ColegioBanners = {
  superior: [
    { imagen: '/banners/superior-1.svg', url: '' },
    { imagen: '/banners/superior-2.svg', url: '' },
  ],
  inferior: [
    { imagen: '/banners/inferior-1.svg', url: '' },
    { imagen: '/banners/inferior-2.svg', url: '' },
  ],
};

export interface Colegio {
  id: string;
  nombre: string;
  ciudad: string;
  escudo: string;
  cursos: string[];
  activo: boolean;
  gestion?: string;
  qrActivo?: boolean;
  publicidadActiva?: boolean;
  bannerSuperiorImagen?: string;
  bannerSuperiorUrl?: string;
  bannerInferiorImagen?: string;
  bannerInferiorUrl?: string;
  bannersSuperior?: BannerSlide[];
  bannersInferior?: BannerSlide[];
  legacyId?: string;
  migradoA?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ColegioPines {
  pinDireccionHash: string;
  pinJuntaHash: string;
  pinProfesoresHash: string;
  pinDireccionHint?: string;
  pinJuntaHint?: string;
  pinProfesoresHint?: string;
  updatedAt?: Timestamp | null;
}

export interface GlobalAdConfig {
  activo: boolean;
  splashImagen: string;
  splashTexto: string;
  splashUrl: string;
  bannerImagen: string;
  bannerTitulo: string;
  bannerSubtitulo: string;
  bannerUrl: string;
  bannerInferiorImagen: string;
  bannerInferiorTitulo: string;
  bannerInferiorSubtitulo: string;
  bannerInferiorUrl: string;
  gestion: string;
  qrActivo: boolean;
  updatedAt?: Timestamp | null;
}

export interface Comunicado {
  id: string;
  colegioId: string;
  titulo: string;
  emisor: NoticeIssuer;
  imagenCount: number;
  fechaCreacion?: Timestamp | null;
  fechaExpiracion?: Timestamp | null;
}

export interface ComunicadoImagen {
  id: string;
  colegioId: string;
  comunicadoId: string;
  orden: number;
  imagenBase64: string;
  fechaExpiracion?: Timestamp | null;
}

export interface Licencia {
  id: string;
  colegioId: string;
  estudiante: string;
  curso: string;
  motivo: LeaveReason;
  dias: LeaveDays;
  celular: string;
  respaldoBase64?: string;
  fechaCreacion?: Timestamp | null;
}

export interface Asistencia {
  id: string;
  colegioId: string;
  tutor: string;
  estudiante: string;
  curso: string;
  fechaCreacion?: Timestamp | null;
}

export type AppView = 'landing' | 'splash' | 'parent' | 'staff-panel' | 'admin-panel';
export type SchoolSubPage = 'home' | 'licencias' | 'asistencia' | 'direccion' | 'junta';
export type StaffTab = 'comunicados' | 'licencias' | 'asistencias' | 'qr';

export const DEFAULT_AD_CONFIG: GlobalAdConfig = {
  activo: false,
  splashImagen: '',
  splashTexto: '',
  splashUrl: '',
  bannerImagen: '',
  bannerTitulo: '',
  bannerSubtitulo: '',
  bannerUrl: '',
  bannerInferiorImagen: '',
  bannerInferiorTitulo: '',
  bannerInferiorSubtitulo: '',
  bannerInferiorUrl: '',
  gestion: 'Gestión 2026',
  qrActivo: false,
};
