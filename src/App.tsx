import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  LogOut,
  Map as MapIcon,
  Menu,
  Package,
  RefreshCw,
  Route,
  Settings,
  Truck,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { OperationsProvider, useOperations } from './context/OperationsContext';
import { AgentControlCenter } from './components/AgentControlCenter';
import { AnalyticsModule } from './components/AnalyticsModule';
import { ConfirmModal } from './components/ConfirmModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FleetModule } from './components/FleetModule';
import { GoogleDisasterMap } from './components/GoogleDisasterMap';
import { InventoryModule } from './components/InventoryModule';
import { MissionsModule } from './components/MissionsModule';
import { NavTab, OverviewDashboard } from './components/OverviewDashboard';
import { RequestsModule } from './components/RequestsModule';
import { SettingsModule } from './components/SettingsModule';
import { SignInScreen } from './components/SignInScreen';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Command Center', icon: Activity },
  { id: 'map', label: 'Live Disaster Map', icon: MapIcon },
  { id: 'requests', label: 'Emergency Requests', icon: ClipboardList },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'fleet', label: 'Fleet & Vehicles', icon: Truck },
  { id: 'agents', label: 'AI Agent Center', icon: Bot },
  { id: 'missions', label: 'Relief Missions', icon: Route },
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings & Admin', icon: Settings },
];

function WorkspaceShell() {
  const { user, profile, authReady, profileReady, signOut, canManageDisasters } = useAuth();
  const { notifications, markNotificationRead, resetDemoData, demoResetting, syncError } = useOperations();

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  if (!authReady || (user && !profileReady)) {
    return (
      <div className="min-h-screen bg-[#080B12] text-slate-200 flex items-center justify-center text-sm font-mono">
        Initializing RESQ AI Command Center...
      </div>
    );
  }

  if (!user || !profile) {
    return <SignInScreen />;
  }

  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab)!;

  return (
    <div className="min-h-screen bg-[#080B12] text-slate-100 flex flex-col">
      {/* Google Maps Platform GHP Demo Key Quota Banner */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Desktop Collapsible Sidebar */}
        <aside
          className={`hidden md:flex flex-col border-r border-slate-800 bg-[#0B0F19] transition-all duration-200 shrink-0 ${
            sidebarCollapsed ? 'w-[72px]' : 'w-[248px]'
          }`}
        >
          <div className="h-16 px-4 border-b border-slate-800 flex items-center justify-between gap-2">
            {!sidebarCollapsed && (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded bg-yellow-400 text-[#080B12] flex items-center justify-center font-bold text-sm shrink-0">
                  R
                </div>
                <span className="font-bold tracking-tight text-slate-100 whitespace-nowrap truncate">RESQ AI</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-yellow-400 text-[#080B12] font-semibold'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-slate-800 space-y-2">
            {!sidebarCollapsed && (
              <div className="px-2 py-1 text-[11px] text-slate-400 truncate">
                <div className="text-slate-200 font-medium truncate">{profile.displayName}</div>
                <div className="font-mono text-yellow-300/90 truncate">{profile.role}</div>
              </div>
            )}
            <button
              type="button"
              onClick={() => void signOut()}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs text-slate-300 hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span>Sign Out</span>}
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
            <aside className="relative w-64 bg-[#0B0F19] border-r border-slate-800 flex flex-col z-10">
              <div className="h-16 px-4 border-b border-slate-800 flex items-center justify-between">
                <span className="font-bold text-slate-100">RESQ AI</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-100"
                  aria-label="Close navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium ${
                        activeTab === item.id ? 'bg-yellow-400 text-[#080B12] font-semibold' : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </aside>
          </div>
        )}

        {/* Main Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-16 px-4 lg:px-6 border-b border-slate-800 bg-[#0B0F19]/90 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden p-2 rounded text-slate-300 hover:bg-slate-800"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-semibold text-slate-100 truncate">{activeNav.label}</h1>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {canManageDisasters && (
                <button
                  type="button"
                  onClick={() => setResetModalOpen(true)}
                  disabled={demoResetting}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-cyan-500/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/10 transition-colors whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${demoResetting ? 'animate-spin' : ''}`} />
                  India Startpoint
                </button>
              )}

              {/* Real-time Notifications Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative p-2 rounded-md border border-slate-800 bg-[#0F1623] text-slate-300 hover:text-slate-100 transition-colors"
                  aria-label="Toggle notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full bg-red-600 text-[10px] font-mono font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-[#0F1623] border border-slate-700 rounded-lg shadow-xl z-40 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-200 pb-2 border-b border-slate-800">
                      <span>Operational Alerts ({unreadCount} unread)</span>
                      <button type="button" onClick={() => setNotifOpen(false)} className="text-slate-400 hover:text-slate-200">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="max-h-72 overflow-y-auto space-y-2">
                      {notifications.slice(0, 10).map((n) => (
                        <div
                          key={n.id}
                          onClick={() => !n.read && void markNotificationRead(n.id)}
                          className={`p-2.5 rounded border text-xs cursor-pointer transition-colors ${
                            n.read
                              ? 'bg-slate-900/40 border-slate-800 text-slate-400'
                              : 'bg-slate-900 border-cyan-500/40 text-slate-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">{n.title}</span>
                            <span className="text-[10px] font-mono text-slate-400">{n.type}</span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">{n.message}</p>
                        </div>
                      ))}
                      {notifications.length === 0 && (
                        <p className="text-xs text-slate-500 py-4 text-center">No notifications yet.</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          {syncError && (
            <div className="mx-6 mt-4 p-3 rounded bg-red-500/10 border border-red-500/40 text-xs text-red-300">
              {syncError}
            </div>
          )}

          <main className="flex-1 p-4 lg:p-6 overflow-y-auto">
            {activeTab === 'overview' && <OverviewDashboard onNavigate={setActiveTab} />}
            {activeTab === 'map' && <GoogleDisasterMap />}
            {activeTab === 'requests' && <RequestsModule />}
            {activeTab === 'inventory' && <InventoryModule />}
            {activeTab === 'fleet' && <FleetModule />}
            {activeTab === 'agents' && <AgentControlCenter onNavigateMissions={() => setActiveTab('missions')} />}
            {activeTab === 'missions' && <MissionsModule />}
            {activeTab === 'analytics' && <AnalyticsModule />}
            {activeTab === 'settings' && <SettingsModule />}
          </main>
        </div>
      </div>

      <ConfirmModal
        open={resetModalOpen}
        title="Load India Startpoint Scenario"
        description="Loading the India Startpoint scenario initializes 3 coastal disaster zones (Chennai / Coromandel), 3 India staging hubs (Chennai, Bengaluru, Mumbai), 8 requests, 8 fleet vehicles, 12 inventory items, and 3 starter missions."
        confirmLabel="Load India Scenario"
        destructive={false}
        busy={demoResetting}
        onConfirm={async () => {
          await resetDemoData('india');
          setResetModalOpen(false);
        }}
        onCancel={() => setResetModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <OperationsProvider>
          <WorkspaceShell />
        </OperationsProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
