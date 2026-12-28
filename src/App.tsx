import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createJellyControlClients, testAllServices, testService } from './lib/clients';
import { loadConfig, saveConfig } from './lib/storage';
import type { ServerConnectionConfig, ServiceHealth, ServiceName } from './types/api';
import { AppShell, type NavTab } from './components/AppShell';
import { ToastProvider } from './components/Toast';
import { DiscoverPage } from './pages/DiscoverPage';
import { QueuePage } from './pages/QueuePage';
import { LibraryPage } from './pages/LibraryPage';
import { SystemPage } from './pages/SystemPage';
import { SettingsPage } from './pages/SettingsPage';

const JellyControlApp: React.FC = () => {
  const [config, setConfig] = useState<ServerConnectionConfig>(() => loadConfig());
  const [activeTab, setActiveTab] = useState<NavTab>('discover');
  const [healthList, setHealthList] = useState<ServiceHealth[]>([]);
  const [testingAll, setTestingAll] = useState(false);
  const [testingService, setTestingService] = useState<ServiceName | null>(null);
  const [queueCount, setQueueCount] = useState<number>(0);

  const clients = useMemo(() => createJellyControlClients(config), [config]);

  const handleTestAll = useCallback(
    async (overrideConfig?: ServerConnectionConfig) => {
      setTestingAll(true);
      try {
        const results = await testAllServices(overrideConfig ?? config);
        setHealthList(results);
      } finally {
        setTestingAll(false);
      }
    },
    [config],
  );

  const handleSaveConfig = useCallback(
    (next: ServerConnectionConfig) => {
      const saved = saveConfig(next);
      setConfig(saved);
      void handleTestAll(saved);
    },
    [handleTestAll],
  );

  const handleToggleAutoSearch = useCallback(
    (next: boolean) => {
      const saved = saveConfig({ ...config, autoSearchOnRequest: next });
      setConfig(saved);
    },
    [config],
  );

  const handleUpdateHealth = useCallback((health: ServiceHealth) => {
    setHealthList((prev) => {
      const idx = prev.findIndex((h) => h.service === health.service);
      if (idx === -1) return [...prev, health];
      const next = [...prev];
      next[idx] = health;
      return next;
    });
  }, []);

  const handleTestSingle = useCallback(
    async (service: ServiceName) => {
      setTestingService(service);
      try {
        const res = await testService(config, service);
        handleUpdateHealth(res);
      } finally {
        setTestingService(null);
      }
    },
    [config, handleUpdateHealth],
  );

  // Run an initial silent health sweep once on startup so sidebar/header pills reflect live status.
  useEffect(() => {
    void handleTestAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      mode={config.mode}
      mediaHost={config.hosts.mediaHost}
      healthList={healthList}
      queueCount={queueCount}
      onGlobalRefresh={() => void handleTestAll()}
      refreshing={testingAll}
    >
      {activeTab === 'discover' && (
        <DiscoverPage
          config={config}
          clients={clients}
          onToggleAutoSearch={handleToggleAutoSearch}
          onOpenSettings={() => setActiveTab('settings')}
        />
      )}

      {activeTab === 'queue' && (
        <QueuePage
          config={config}
          clients={clients}
          onQueueCountChange={setQueueCount}
          onOpenSettings={() => setActiveTab('settings')}
        />
      )}

      {activeTab === 'library' && (
        <LibraryPage
          config={config}
          clients={clients}
          onOpenSettings={() => setActiveTab('settings')}
        />
      )}

      {activeTab === 'system' && (
        <SystemPage
          config={config}
          clients={clients}
          healthList={healthList}
          onTestService={handleTestSingle}
          onTestAll={() => handleTestAll()}
          testingAll={testingAll}
          testingService={testingService}
          onOpenSettings={() => setActiveTab('settings')}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsPage
          config={config}
          healthList={healthList}
          onSaveConfig={handleSaveConfig}
          onUpdateHealth={handleUpdateHealth}
          onTestAll={handleTestAll}
          testingAll={testingAll}
        />
      )}
    </AppShell>
  );
};

export default function App() {
  return (
    <ToastProvider>
      <JellyControlApp />
    </ToastProvider>
  );
}
