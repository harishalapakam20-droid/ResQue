import React, { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, Shield, Users } from 'lucide-react';
import { ScenarioKey } from '../data/demoScenario';
import { useAuth } from '../context/AuthContext';
import { useOperations } from '../context/OperationsContext';
import { UserRole } from '../types';
import { ConfirmModal } from './ConfirmModal';

const ROLES: UserRole[] = [
  'Administrator',
  'Emergency Coordinator',
  'Warehouse Manager',
  'Fleet Manager',
  'Viewer',
];

export function SettingsModule() {
  const {
    profile,
    allUsers,
    isAdmin,
    updateOwnPreferences,
    updateUserRole,
    refreshUsers,
  } = useAuth();
  const { orgSettings, auditLogs, updateOrgSettings, resetDemoData, demoResetting } = useOperations();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [notifyCritical, setNotifyCritical] = useState(profile?.notifyCritical ?? true);
  const [notifyLowStock, setNotifyLowStock] = useState(profile?.notifyLowStock ?? true);
  const [notifyMissions, setNotifyMissions] = useState(profile?.notifyMissions ?? true);
  const [savedProfile, setSavedProfile] = useState(false);

  const [orgName, setOrgName] = useState(orgSettings.orgName);
  const [regionLabel, setRegionLabel] = useState(orgSettings.regionLabel);
  const [alertThresholdPct, setAlertThresholdPct] = useState(String(orgSettings.alertThresholdPct));
  const [savedOrg, setSavedOrg] = useState(false);

  const [health, setHealth] = useState<{
    geminiConfigured: boolean;
    mapsConfigured: boolean;
    weatherApiConfigured: boolean;
    model: string;
  } | null>(null);

  const [resetConfirmScenario, setResetConfirmScenario] = useState<ScenarioKey | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateOwnPreferences({
      displayName: displayName.trim() || profile?.displayName,
      notifyCritical,
      notifyLowStock,
      notifyMissions,
    });
    setSavedProfile(true);
    setTimeout(() => setSavedProfile(false), 2500);
  };

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateOrgSettings({
      orgName: orgName.trim(),
      regionLabel: regionLabel.trim(),
      alertThresholdPct: Math.max(1, Math.min(95, Math.round(Number(alertThresholdPct) || 25))),
    });
    setSavedOrg(true);
    setTimeout(() => setSavedOrg(false), 2500);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* User Profile & Notification Preferences */}
        <form onSubmit={(e) => void handleSaveProfile(e)} className="bg-[#0F1623] border border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-100">Operator Profile &amp; Preferences</h3>
            <span className="text-xs font-mono text-yellow-300">{profile?.role}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-400 mb-1">Display Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Email</label>
              <input
                type="text"
                disabled
                value={profile?.email || ''}
                className="w-full bg-slate-900/60 border border-slate-800 rounded px-3 py-2 text-slate-400"
              />
            </div>
          </div>

          <div className="space-y-2 text-xs pt-1">
            <label className="flex items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                checked={notifyCritical}
                onChange={(e) => setNotifyCritical(e.target.checked)}
                className="accent-yellow-400"
              />
              Critical emergency &amp; AI warning alerts
            </label>
            <label className="flex items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                checked={notifyLowStock}
                onChange={(e) => setNotifyLowStock(e.target.checked)}
                className="accent-yellow-400"
              />
              Warehouse low-stock &amp; expiry notifications
            </label>
            <label className="flex items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                checked={notifyMissions}
                onChange={(e) => setNotifyMissions(e.target.checked)}
                className="accent-yellow-400"
              />
              Mission dispatch &amp; delivery completion alerts
            </label>
          </div>

          <div className="flex items-center justify-between pt-2">
            {savedProfile ? (
              <span className="text-xs text-green-400 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Preferences saved
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              className="px-4 py-2 rounded-md bg-yellow-400 text-[#080B12] text-xs font-semibold hover:bg-yellow-300"
            >
              Save Profile
            </button>
          </div>
        </form>

        {/* Organization Settings & Demo Reset */}
        <div className="space-y-6">
          <form onSubmit={(e) => void handleSaveOrg(e)} className="bg-[#0F1623] border border-slate-800 rounded-lg p-5 space-y-4">
            <h3 className="text-base font-semibold text-slate-100">Organization &amp; Demo Control</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1">Organization Name</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-slate-100 disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Active Command Region</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={regionLabel}
                  onChange={(e) => setRegionLabel(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-slate-100 disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Low-Stock Threshold (%)</label>
                <input
                  type="number"
                  min={5}
                  max={90}
                  disabled={!isAdmin}
                  value={alertThresholdPct}
                  onChange={(e) => setAlertThresholdPct(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-slate-100 disabled:opacity-60"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {isAdmin ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setResetConfirmScenario('india')}
                    disabled={demoResetting}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-cyan-500/40 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/10"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${demoResetting ? 'animate-spin' : ''}`} />
                    Load India Startpoint Scenario
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetConfirmScenario('solaris')}
                    disabled={demoResetting}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-orange-500/40 text-xs font-semibold text-orange-300 hover:bg-orange-500/10"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${demoResetting ? 'animate-spin' : ''}`} />
                    Reset Solaris US Demo
                  </button>
                </div>
              ) : (
                <span className="text-xs text-slate-500">Administrator role required to edit org settings.</span>
              )}

              {isAdmin && (
                <div className="flex items-center gap-3">
                  {savedOrg && <span className="text-xs text-green-400">Saved</span>}
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-yellow-400 text-[#080B12] text-xs font-semibold hover:bg-yellow-300"
                  >
                    Save Settings
                  </button>
                </div>
              )}
            </div>
          </form>

          {/* API Integration Status */}
          <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Shield className="w-4 h-4 text-cyan-400" /> Integration Readiness
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-300">Firebase Firestore</span>
                <span className="font-mono text-green-400">Connected</span>
              </div>
              <div className="p-2.5 rounded bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-300">Gemini Multi-Agent</span>
                <span className={`font-mono ${health?.geminiConfigured ? 'text-green-400' : 'text-orange-400'}`}>
                  {health?.geminiConfigured ? 'Ready' : 'Key Missing'}
                </span>
              </div>
              <div className="p-2.5 rounded bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-300">Google Maps JS</span>
                <span className={`font-mono ${import.meta.env.VITE_GOOGLE_MAPS_API_KEY ? 'text-green-400' : 'text-orange-400'}`}>
                  {import.meta.env.VITE_GOOGLE_MAPS_API_KEY ? 'Provisioned' : 'Unconfigured'}
                </span>
              </div>
              <div className="p-2.5 rounded bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-300">Weather Telemetry</span>
                <span className="font-mono text-cyan-300">
                  {health?.weatherApiConfigured ? 'API / Demo Fallback' : 'Demo Mode'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* RBAC Role Management (Admin Only) */}
      {isAdmin && (
        <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Users className="w-4 h-4 text-yellow-400" /> Role-Based Access Control
            </h3>
            <button
              type="button"
              onClick={() => void refreshUsers()}
              className="text-xs text-cyan-400 hover:text-cyan-300"
            >
              Refresh Users
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-mono text-[11px]">
                  <th className="py-2 px-3">Operator</th>
                  <th className="py-2 px-3">Email</th>
                  <th className="py-2 px-3">Assigned Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {allUsers.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-2.5 px-3 font-medium text-slate-100">{u.displayName}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-400">{u.email}</td>
                    <td className="py-2.5 px-3">
                      <select
                        value={u.role}
                        onChange={(e) => void updateUserRole(u.uid, e.target.value as UserRole)}
                        className="bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-100"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Audit Logs */}
      <div className="bg-[#0F1623] border border-slate-800 rounded-lg p-5 space-y-3">
        <h3 className="text-base font-semibold text-slate-100">Operational Audit Logs</h3>
        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-mono text-[11px]">
                <th className="py-2 px-3">Action</th>
                <th className="py-2 px-3">Actor</th>
                <th className="py-2 px-3">Collection</th>
                <th className="py-2 px-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {auditLogs.slice(0, 30).map((log) => (
                <tr key={log.id}>
                  <td className="py-2 px-3 font-mono text-cyan-400">{log.action}</td>
                  <td className="py-2 px-3 text-slate-200">
                    {log.actorName} ({log.actorRole})
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-400">{log.targetCollection}</td>
                  <td className="py-2 px-3 text-slate-300">{log.details}</td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500">
                    No audit actions logged yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(resetConfirmScenario)}
        title={
          resetConfirmScenario === 'solaris'
            ? 'Reset Solaris Basin Demo Scenario'
            : 'Load India Startpoint Operational Scenario'
        }
        description={
          resetConfirmScenario === 'solaris'
            ? 'This will restore the Solaris River Basin Flood demo scenario (3 disaster zones, 2 warehouses, 10 emergency requests, 8 vehicles, 12 inventory items, and 3 starter missions). Proceed?'
            : 'This will initialize the India Startpoint scenario (3 India disaster zones, 3 staging hubs in Chennai/Bengaluru/Mumbai, 8 emergency requests, 8 vehicles, 12 inventory items, and 3 starter missions). Proceed?'
        }
        confirmLabel={resetConfirmScenario === 'solaris' ? 'Reset Solaris Demo' : 'Load India Scenario'}
        destructive={false}
        busy={demoResetting}
        onConfirm={async () => {
          if (!resetConfirmScenario) return;
          await resetDemoData(resetConfirmScenario);
          setResetConfirmScenario(null);
        }}
        onCancel={() => setResetConfirmScenario(null)}
      />
    </div>
  );
}
