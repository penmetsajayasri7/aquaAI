import React, { useCallback, useState } from 'react';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import { apiRequest, setAuthToken } from './api/client';
import { AuthPage } from './components/AuthPage';
import { PortalLayout, type PageId } from './components/PortalLayout';
import { FarmerDashboard } from './components/FarmerDashboard';
import { PondsPage } from './components/PondsPage';
import { WaterReportsPage } from './components/WaterReportsPage';
import { DailyRecordsPage } from './components/DailyRecordsPage';
import { LabsPage } from './components/LabsPage';
import { AssistantPage } from './components/AssistantPage';
import { MarketsPage, SchemesPage } from './components/MarketsAndSchemes';
import { CalendarPage, ComparePage, HistoryPage } from './components/CompareAndHistory';
import { ProfilePage } from './components/ProfilePage';
import { AdminDashboard } from './components/AdminDashboard';
import type { BootstrapPayload, Language, User } from '../shared/types';

function AquaFarmApp() {
  const { setLanguage, t } = useLanguage();
  const [user, setUser] = useState<User | null>(null);
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [selectedPondId, setSelectedPondId] = useState<string>('');

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await apiRequest<BootstrapPayload>('/api/data/bootstrap');
      setData(payload);
      setUser(payload.user);
      setSelectedPondId((prev) => {
        if (prev && payload.ponds.some((p) => p.id === prev)) return prev;
        return payload.ponds[0]?.id || '';
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const handleAuthenticated = async (token: string, authedUser: User) => {
    setAuthToken(token);
    setUser(authedUser);
    setLanguage(authedUser.preferredLanguage || 'te');
    setActivePage(authedUser.role === 'admin' ? 'admin' : 'dashboard');
    await loadBootstrap();
  };

  const handleSignOut = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout network errors
    }
    setAuthToken(null);
    setUser(null);
    setData(null);
    setSelectedPondId('');
  };

  const handleLanguageChange = async (lang: Language) => {
    setLanguage(lang);
    if (user) {
      setUser({ ...user, preferredLanguage: lang });
      try {
        await apiRequest('/api/auth/profile', {
          method: 'PATCH',
          body: JSON.stringify({ preferredLanguage: lang }),
        });
      } catch {
        // non-blocking preference sync
      }
    }
  };

  if (!user) {
    return <AuthPage onAuthenticated={handleAuthenticated} />;
  }

  if (loading && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9FB] text-[#0E3A63] text-lg font-semibold">
        {t('loading')}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#F7F9FB] p-6 text-center">
        <p className="text-base text-[#14212E]">{t('networkError')}</p>
        <button
          type="button"
          onClick={loadBootstrap}
          className="min-h-[46px] px-6 rounded bg-[#0E3A63] text-white font-semibold"
        >
          {t('retry')}
        </button>
      </div>
    );
  }

  const renderPage = () => {
    if (activePage === 'admin' && user.role === 'admin') {
      return (
        <AdminDashboard
          farmers={data.adminData?.farmers || []}
          labs={data.labs}
          references={data.references}
          marketPrices={data.marketPrices}
          schemes={data.schemes}
          aiErrors={data.adminData?.aiErrors || []}
          activityLogs={data.adminData?.activityLogs || []}
          serverCapabilities={data.serverCapabilities}
          onRefresh={loadBootstrap}
        />
      );
    }

    switch (activePage) {
      case 'profile':
        return (
          <ProfilePage
            user={user}
            onUserUpdated={(updated) => {
              setUser(updated);
              setData({ ...data, user: updated });
            }}
            onLanguageChange={handleLanguageChange}
          />
        );
      case 'ponds':
        return (
          <PondsPage
            ponds={data.ponds}
            reports={data.reports}
            dailyLogs={data.dailyLogs}
            selectedPondId={selectedPondId}
            onSelectPond={setSelectedPondId}
            onPondsChange={(ponds) => setData({ ...data, ponds })}
            onNavigate={setActivePage}
          />
        );
      case 'reports':
        return (
          <WaterReportsPage
            ponds={data.ponds}
            reports={data.reports}
            analyses={data.analyses}
            selectedPondId={selectedPondId}
            onSelectPond={setSelectedPondId}
            onReportsChange={(reports) => setData({ ...data, reports })}
            onAnalysesChange={(analyses) => setData({ ...data, analyses })}
            onNavigate={setActivePage}
          />
        );
      case 'daily':
        return (
          <DailyRecordsPage
            ponds={data.ponds}
            dailyLogs={data.dailyLogs}
            selectedPondId={selectedPondId}
            onSelectPond={setSelectedPondId}
            onLogsChange={(dailyLogs) => setData({ ...data, dailyLogs })}
            onNavigate={setActivePage}
          />
        );
      case 'labs':
        return (
          <LabsPage
            labs={data.labs}
            defaultState={user.state || 'Andhra Pradesh'}
            defaultDistrict={user.district || ''}
          />
        );
      case 'assistant':
        return (
          <AssistantPage
            ponds={data.ponds}
            selectedPondId={selectedPondId}
            onSelectPond={setSelectedPondId}
            onNavigate={setActivePage}
          />
        );
      case 'markets':
        return (
          <MarketsPage
            marketPrices={data.marketPrices}
            serverCapabilities={data.serverCapabilities}
            onPricesChange={(marketPrices) => setData({ ...data, marketPrices })}
          />
        );
      case 'schemes':
        return (
          <SchemesPage
            schemes={data.schemes}
            serverCapabilities={data.serverCapabilities}
          />
        );
      case 'compare':
        return (
          <ComparePage
            ponds={data.ponds}
            reports={data.reports}
            dailyLogs={data.dailyLogs}
          />
        );
      case 'calendar':
        return (
          <CalendarPage
            ponds={data.ponds}
            tasks={data.calendarTasks}
            onTasksChange={(calendarTasks) => setData({ ...data, calendarTasks })}
          />
        );
      case 'history':
        return (
          <HistoryPage
            ponds={data.ponds}
            reports={data.reports}
            analyses={data.analyses}
            dailyLogs={data.dailyLogs}
            calendarTasks={data.calendarTasks}
            onAnalysesChange={(analyses) => setData({ ...data, analyses })}
            onNavigate={setActivePage}
          />
        );
      default:
        return (
          <FarmerDashboard
            user={user}
            ponds={data.ponds}
            reports={data.reports}
            analyses={data.analyses}
            dailyLogs={data.dailyLogs}
            calendarTasks={data.calendarTasks}
            selectedPondId={selectedPondId}
            onSelectPond={setSelectedPondId}
            onNavigate={setActivePage}
          />
        );
    }
  };

  return (
    <PortalLayout
      user={user}
      activePage={activePage}
      onNavigate={setActivePage}
      onSignOut={handleSignOut}
      onLanguageChange={handleLanguageChange}
    >
      {renderPage()}
    </PortalLayout>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AquaFarmApp />
    </LanguageProvider>
  );
}
