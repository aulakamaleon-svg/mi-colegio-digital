import { useCallback, useEffect, useState } from 'react';
import { AdminMasterPanel } from './components/AdminMasterPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ParentPortal } from './components/ParentPortal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { SchoolSelector } from './components/SchoolSelector';
import { SplashScreen } from './components/SplashScreen';
import { StaffPanel } from './components/StaffPanel';
import { StaffPinModal } from './components/StaffPinModal';
import { testConnection } from './firebase';
import { isFirebaseConfigured } from './firebaseConfig';
import { getGlobalAdConfig, listColegios } from './services/firestoreService';
import {
  DEFAULT_AD_CONFIG,
  type AppView,
  type Colegio,
  type GlobalAdConfig,
  type StaffRole,
} from './types';

const STORAGE_SCHOOL_KEY = 'agenda_escolar_selected_school_id';

function AgendaApp() {
  const [view, setView] = useState<AppView>('select-school');
  const [colegios, setColegios] = useState<Colegio[]>([]);
  const [loadingSchools, setLoadingSchools] = useState(true);
  const [schoolsError, setSchoolsError] = useState<string | null>(null);
  const [selectedSchool, setSelectedSchool] = useState<Colegio | null>(null);
  const [adConfig, setAdConfig] = useState<GlobalAdConfig>({ ...DEFAULT_AD_CONFIG });

  const [showStaffPinModal, setShowStaffPinModal] = useState(false);
  const [staffSession, setStaffSession] = useState<{ school: Colegio; role: StaffRole } | null>(null);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (isFirebaseConfigured) {
      void testConnection();
    }
  }, []);

  const loadBootstrapData = useCallback(async (triggerSplashIfSaved: boolean) => {
    setLoadingSchools(true);
    setSchoolsError(null);
    const forceRefresh = !triggerSplashIfSaved;
    try {
      const [activeSchools, globalAds] = await Promise.all([
        listColegios(true, forceRefresh),
        getGlobalAdConfig(forceRefresh),
      ]);
      setColegios(activeSchools);
      setAdConfig(globalAds);

      if (triggerSplashIfSaved) {
        const savedId = window.localStorage.getItem(STORAGE_SCHOOL_KEY);
        const match = savedId ? activeSchools.find((c) => c.id === savedId) : null;
        if (match) {
          setSelectedSchool(match);
          setView('splash');
        } else {
          if (savedId) window.localStorage.removeItem(STORAGE_SCHOOL_KEY);
          setView('select-school');
        }
      } else if (selectedSchool) {
        const refreshed = activeSchools.find((c) => c.id === selectedSchool.id);
        if (refreshed) {
          setSelectedSchool(refreshed);
        } else {
          window.localStorage.removeItem(STORAGE_SCHOOL_KEY);
          setSelectedSchool(null);
          setView('select-school');
        }
      }
    } catch {
      setSchoolsError('Error de conexión.');
    } finally {
      setLoadingSchools(false);
      setInitialized(true);
    }
  }, [selectedSchool]);

  useEffect(() => {
    if (!initialized) {
      void loadBootstrapData(true);
    }
  }, [initialized, loadBootstrapData]);

  const handleSelectSchool = (school: Colegio) => {
    window.localStorage.setItem(STORAGE_SCHOOL_KEY, school.id);
    setSelectedSchool(school);
    setView('splash');
  };

  const handleChangeSchool = () => {
    window.localStorage.removeItem(STORAGE_SCHOOL_KEY);
    setSelectedSchool(null);
    setView('select-school');
  };

  const handleStaffSuccess = (school: Colegio, role: StaffRole) => {
    setShowStaffPinModal(false);
    setStaffSession({ school, role });
    setView('staff-panel');
  };

  const handleExitAdmin = () => {
    if (selectedSchool) {
      setView('parent');
    } else {
      setView('select-school');
    }
  };

  const handleExitStaff = () => {
    setStaffSession(null);
    if (selectedSchool) {
      setView('parent');
    } else {
      setView('select-school');
    }
  };

  return (
    <>
      {view === 'splash' && selectedSchool && (
        <SplashScreen
          school={selectedSchool}
          adConfig={adConfig}
          onFinish={() => setView('parent')}
        />
      )}

      {view === 'select-school' && (
        <SchoolSelector
          colegios={colegios}
          loading={loadingSchools}
          error={schoolsError}
          onSelectSchool={handleSelectSchool}
          onOpenStaffAccess={() => setShowStaffPinModal(true)}
          onOpenAdminAccess={() => setView('admin-panel')}
        />
      )}

      {view === 'parent' && selectedSchool && (
        <ParentPortal
          school={selectedSchool}
          adConfig={adConfig}
          onChangeSchool={handleChangeSchool}
          onOpenStaffAccess={() => setShowStaffPinModal(true)}
          onOpenAdminAccess={() => setView('admin-panel')}
        />
      )}

      {view === 'staff-panel' && staffSession && (
        <StaffPanel
          school={staffSession.school}
          role={staffSession.role}
          onExit={handleExitStaff}
        />
      )}

      {view === 'admin-panel' && (
        <AdminMasterPanel
          onExit={handleExitAdmin}
          onDataChanged={() => void loadBootstrapData(false)}
        />
      )}

      {showStaffPinModal && (
        <StaffPinModal
          colegios={colegios}
          initialSchoolId={selectedSchool?.id || null}
          onSuccess={handleStaffSuccess}
          onClose={() => setShowStaffPinModal(false)}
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
