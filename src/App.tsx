import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AdminMasterPanel } from './components/AdminMasterPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ParentPortal, type PinPromptConfig } from './components/ParentPortal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { SplashScreen } from './components/SplashScreen';
import { StaffPanel } from './components/StaffPanel';
import { StaffPinModal } from './components/StaffPinModal';
import { testConnection } from './firebase';
import { isFirebaseConfigured } from './firebaseConfig';
import {
  DEMO_SCHOOL_ID,
  getColegioById,
  getGlobalAdConfig,
  listColegios,
} from './services/firestoreService';
import {
  DEFAULT_AD_CONFIG,
  type AppView,
  type Colegio,
  type GlobalAdConfig,
  type SchoolSubPage,
  type StaffRole,
  type StaffTab,
} from './types';

const DEMO_SCHOOL: Colegio = {
  id: DEMO_SCHOOL_ID,
  nombre: 'Unidad Educativa Demo',
  ciudad: 'Mi Colegio Digital',
  escudo: '',
  cursos: [
    '1ro Primaria A',
    '2do Primaria A',
    '3ro Primaria A',
    '4to Primaria A',
    '5to Primaria A',
    '6to Primaria A',
    '1ro Secundaria A',
    '2do Secundaria A',
    '3ro Secundaria A',
    '4to Secundaria A',
    '5to Secundaria A',
    '6to Secundaria A',
  ],
  activo: true,
};

function readSchoolParam(): string {
  try {
    return new URLSearchParams(window.location.search).get('c')?.trim() || '';
  } catch {
    return '';
  }
}

interface StaffSession {
  school: Colegio;
  role: StaffRole;
  initialTab: StaffTab;
  returnSubPage: SchoolSubPage;
}

function AgendaApp() {
  const [view, setView] = useState<AppView>('parent');
  const [subPage, setSubPage] = useState<SchoolSubPage>('home');
  const [loading, setLoading] = useState(true);
  const [selectedSchool, setSelectedSchool] = useState<Colegio>(DEMO_SCHOOL);
  const [adConfig, setAdConfig] = useState<GlobalAdConfig>({ ...DEFAULT_AD_CONFIG });

  const [pinPrompt, setPinPrompt] = useState<PinPromptConfig | null>(null);
  const [staffSession, setStaffSession] = useState<StaffSession | null>(null);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (isFirebaseConfigured) {
      void testConnection();
    }
  }, []);

  const loadBootstrapData = useCallback(async (isInitialBoot: boolean) => {
    if (isInitialBoot) {
      setLoading(true);
    }
    const forceRefresh = !isInitialBoot;
    const schoolParam = readSchoolParam();

    try {
      const globalAds = await getGlobalAdConfig(true);
      setAdConfig(globalAds);

      if (schoolParam) {
        const directSchool = await getColegioById(schoolParam, forceRefresh);
        if (directSchool && directSchool.activo) {
          setSelectedSchool(directSchool);
          if (isInitialBoot) {
            setSubPage('home');
            setView('splash');
          }
          return;
        }
      }

      // Sin parámetro ?c= (o enlace inexistente/pausado): cargar automáticamente el primer colegio activo o demo
      const activeSchools = await listColegios(true, forceRefresh);
      const fallbackSchool = activeSchools[0] || DEMO_SCHOOL;
      setSelectedSchool(fallbackSchool);
      if (isInitialBoot) {
        setSubPage('home');
        setView('splash');
      }
    } catch {
      setSelectedSchool(DEMO_SCHOOL);
      if (isInitialBoot) {
        setSubPage('home');
        setView('splash');
      }
    } finally {
      setLoading(false);
      setInitialized(true);
    }
  }, []);

  useEffect(() => {
    if (!initialized) {
      void loadBootstrapData(true);
    }
  }, [initialized, loadBootstrapData]);

  const handleStaffSuccess = (school: Colegio, role: StaffRole) => {
    const prompt = pinPrompt;
    setPinPrompt(null);
    setStaffSession({
      school,
      role,
      initialTab: prompt?.targetTab || 'comunicados',
      returnSubPage: prompt?.returnSubPage || 'home',
    });
    setView('staff-panel');
  };

  const handleExitAdmin = () => {
    void loadBootstrapData(false);
    setView('parent');
  };

  const handleExitStaff = () => {
    const returnTo = staffSession?.returnSubPage || 'home';
    setStaffSession(null);
    setSubPage(returnTo);
    setView('parent');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700 text-white">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <>
      {view === 'splash' && (
        <SplashScreen
          school={selectedSchool}
          adConfig={adConfig}
          onFinish={() => setView('parent')}
        />
      )}

      {view === 'parent' && (
        <ParentPortal
          school={selectedSchool}
          adConfig={adConfig}
          subPage={subPage}
          onChangeSubPage={setSubPage}
          onRequestStaffPin={(config) => setPinPrompt(config)}
          onOpenAdminAccess={() => setView('admin-panel')}
        />
      )}

      {view === 'staff-panel' && staffSession && (
        <StaffPanel
          school={staffSession.school}
          role={staffSession.role}
          initialTab={staffSession.initialTab}
          onExit={handleExitStaff}
        />
      )}

      {view === 'admin-panel' && (
        <AdminMasterPanel
          onExit={handleExitAdmin}
          onDataChanged={() => void loadBootstrapData(false)}
          onAdsUpdated={(updated) => setAdConfig(updated)}
        />
      )}

      {pinPrompt && (
        <StaffPinModal
          school={selectedSchool}
          allowedRoles={pinPrompt.allowedRoles}
          title={pinPrompt.title}
          subtitle={pinPrompt.subtitle}
          accent={pinPrompt.accent}
          onSuccess={handleStaffSuccess}
          onClose={() => setPinPrompt(null)}
        />
      )}

      <OfflineIndicator />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AgendaApp />
    </ErrorBoundary>
  );
}
