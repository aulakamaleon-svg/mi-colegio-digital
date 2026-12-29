/**
 * ============================================================================
 * CONFIGURACION DE FIREBASE - AGENDA ESCOLAR DIGITAL
 * ============================================================================
 *
 * Para desplegar como Static Site en Render:
 * 1. Crea un proyecto en https://console.firebase.google.com/
 * 2. Activa Firestore Database y Authentication -> Google Sign-In.
 * 3. Agrega tu dominio de Render en Authentication -> Settings -> Authorized domains.
 * 4. Reemplaza el objeto `renderFirebaseConfig` con las credenciales de tu proyecto
 *    (o configura variables VITE_FIREBASE_* en Render).
 *
 * Nota: Dentro de este entorno se carga automaticamente `firebase-applet-config.json`.
 */

import appletConfig from '../firebase-applet-config.json';

// Correos autorizados para acceder al Panel Admin Master mediante Google Auth.
// Cambia o agrega aqui tus correos de administrador para tu instancia en Render.
export const ADMIN_MASTER_EMAILS = [
  'aulakamaleon@gmail.com',
];

// Hash SHA-256 de la contraseña maestra requerida para desbloquear el acceso Admin Master.
// Puedes configurarlo también mediante la variable de entorno VITE_ADMIN_MASTER_PASSWORD_HASH.
export const ADMIN_MASTER_PASSWORD_HASH =
  import.meta.env.VITE_ADMIN_MASTER_PASSWORD_HASH ||
  '613f54e546bd523cc945edd17ac37c379b770e9de3996608b4b6c92c4308db25';

// Credenciales de Firebase (puedes reemplazar los valores por los de tu proyecto
// antes de hacer `npm run build` en Render).
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || appletConfig.apiKey || 'TU_API_KEY',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || appletConfig.authDomain || 'TU_PROYECTO.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || appletConfig.projectId || 'TU_PROJECT_ID',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || appletConfig.storageBucket || 'TU_PROYECTO.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || appletConfig.messagingSenderId || 'TU_SENDER_ID',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || appletConfig.appId || 'TU_APP_ID',
  // Si usas la base de datos por defecto "(default)" en tu propio proyecto, deja este valor vacio "".
  firestoreDatabaseId:
    import.meta.env.VITE_FIREBASE_DATABASE_ID !== undefined
      ? import.meta.env.VITE_FIREBASE_DATABASE_ID
      : appletConfig.firestoreDatabaseId || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    !firebaseConfig.apiKey.startsWith('TU_') &&
    !firebaseConfig.projectId.startsWith('TU_')
);
